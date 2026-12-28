import type { NotCompared, Recipe, ShoppingComparison, ShoppingList, ShoppingRow } from '@byggvir/shared'
import type { grottiAddSchema, grottiCompareSchema } from '@byggvir/shared/schemas'

import { batchesFor, grottiIngredient, shoppingName, startsOnList, wholeAmount } from '@byggvir/shared'
import { createHash } from 'node:crypto'
import { z } from 'zod'

import type { Deps } from '../deps.ts'
import type { GrottiUser } from './grotti.ts'
import type { OutsideAnswer } from './outgoing.ts'

import { errorIn, problem, readAnswer } from './grotti-client.ts'
import { askGrotti, heldConnection, refreshGrotti } from './grotti.ts'

const MOST_AT_ONCE = 200

const listsSchema = z.object({
  lists: z.array(z.object({ id: z.string(), name: z.string(), household_id: z.string().nullable() })),
})

const householdsSchema = z.object({
  households: z.array(z.object({ id: z.string(), name: z.string() })),
})

const quantitySchema = z.object({ amount: z.number(), unit: z.string().nullable() })

const comparisonSchema = z.object({
  ingredients: z.array(
    z.object({
      id: z.string(),
      thing_id: z.string().nullable(),
      needed: quantitySchema.nullable(),
      state: z.enum(['missing', 'short', 'some', 'enough', 'always']),
      at_home: z.array(quantitySchema),
      places: z.array(z.string()),
      to_buy: quantitySchema.nullable(),
    }),
  ),
})

const changesSchema = z.object({ changes: z.array(z.object({ kind: z.string(), id: z.string() })) })

const isRefused = (answer: OutsideAnswer): boolean =>
  answer.status === 403 && errorIn(answer) === 'not_allowed'

const allowed = (answer: OutsideAnswer): OutsideAnswer => {
  if (isRefused(answer)) throw problem('grotti_not_allowed')

  return answer
}

const householdNames = async (deps: GrottiUser, account_id: string): Promise<Map<string, string>> => {
  const answer = await askGrotti(deps, account_id, '/api/households')
  if (answer.status !== 200) return new Map()

  const { households } = readAnswer(householdsSchema, answer, 'the households')

  return new Map(households.map(({ id, name }) => [id, name]))
}

export const shoppingLists = async (deps: GrottiUser, account_id: string): Promise<ShoppingList[]> => {
  const { can_add, can_compare } = await refreshGrotti(deps, account_id)
  if (!can_add) throw problem('grotti_not_allowed')

  const [answer, names] = await Promise.all([
    askGrotti(deps, account_id, '/api/lists'),
    can_compare ? householdNames(deps, account_id) : new Map<string, string>(),
  ])

  return readAnswer(listsSchema, allowed(answer), 'the lists').lists.map(({ id, name, household_id }) => ({
    id,
    name,
    household_id,
    household_name: household_id === null ? null : (names.get(household_id) ?? null),
  }))
}

const withoutComparing = (recipe: Recipe, batches: number, why: NotCompared): ShoppingComparison => ({
  compared: false,
  why,
  rows: recipe.ingredients.flatMap((row) => {
    const name = shoppingName(row)

    return name === undefined
      ? []
      : [
          {
            ingredient_id: row.id,
            name,
            state: null,
            at_home: [],
            places: [],
            to_add: wholeAmount(row, batches),
            thing_id: null,
          },
        ]
  }),
})

export const compareRecipe = async (
  deps: GrottiUser,
  account_id: string,
  recipe: Recipe,
  { servings, household_id }: z.output<typeof grottiCompareSchema>,
): Promise<ShoppingComparison> => {
  const { can_compare } = heldConnection(deps.db, account_id)
  const batches = batchesFor(servings, recipe.servings)
  if (household_id === null) return withoutComparing(recipe, batches, 'no_household')
  if (!can_compare) return withoutComparing(recipe, batches, 'no_right')

  const sent = recipe.ingredients.flatMap((row) => {
    const ingredient = grottiIngredient(row, batches)

    return ingredient === undefined ? [] : [{ ingredient_id: row.id, ingredient }]
  })
  if (sent.length === 0) return { compared: true, why: null, rows: [] }

  const answer = await askGrotti(deps, account_id, `/api/households/${household_id}/compare`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ingredients: sent.map(({ ingredient }) => ingredient) }),
  })
  if (answer.status === 403) return withoutComparing(recipe, batches, 'no_right')
  if (answer.status === 404) return withoutComparing(recipe, batches, 'household_not_chosen')

  const found = new Map(
    readAnswer(comparisonSchema, answer, 'what is at home').ingredients.map((one) => [one.id, one]),
  )

  return {
    compared: true,
    why: null,
    rows: sent.map(({ ingredient_id, ingredient: { name } }, index): ShoppingRow => {
      const one = found.get(String(index + 1))
      if (one === undefined) throw problem('grotti_no_answer', 'Grotti left out an ingredient')

      const { state, at_home, places, to_buy, needed, thing_id } = one

      return {
        ingredient_id,
        name,
        state,
        at_home,
        places,
        to_add: startsOnList({ state }) ? to_buy : needed,
        thing_id,
      }
    }),
  }
}

const inParts = <One>(all: readonly One[]): One[][] =>
  Array.from({ length: Math.ceil(all.length / MOST_AT_ONCE) }, (_, index) =>
    all.slice(index * MOST_AT_ONCE, (index + 1) * MOST_AT_ONCE),
  )

const changeIdFor = (change_id: string, part: number): string =>
  part === 0
    ? change_id
    : createHash('sha256').update(`${change_id} ${part}`).digest('base64url').slice(0, 40)

const isGone = ({ status }: OutsideAnswer): boolean => status === 404 || status === 410

export const addToList = async (
  deps: GrottiUser & Pick<Deps, 'config'>,
  account_id: string,
  recipe: Recipe,
  { list_id, change_id, items }: z.output<typeof grottiAddSchema>,
): Promise<{ added: number }> => {
  const names = new Map(recipe.ingredients.map((row) => [row.id, shoppingName(row)]))
  const from = {
    recipe_name: recipe.title.slice(0, 200),
    recipe_url: `${deps.config.public_url}/r/${recipe.slug}`,
    recipe_private: !recipe.is_public || recipe.is_draft,
  }
  const sent = items.map(({ ingredient_id, amount, unit, thing_id }) => {
    const name = names.get(ingredient_id)
    if (name === undefined) throw problem('grotti_recipe_changed')

    return {
      name,
      ...(amount === null ? {} : { amount }),
      ...(amount === null || unit === null ? {} : { unit }),
      ...(thing_id === null ? {} : { thing_id }),
      ...from,
    }
  })
  const made_at = deps.now().toISOString()

  for (const [part, some] of inParts(sent).entries()) {
    const answer = await askGrotti(deps, account_id, `/api/lists/${list_id}/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: some, change: { id: changeIdFor(change_id, part), made_at } }),
    })
    if (isGone(answer)) throw problem('grotti_list_gone')

    const { changes } = readAnswer(changesSchema, allowed(answer), 'what was added')
    if (changes.some(({ kind, id }) => kind === 'list_gone' && id === list_id)) {
      throw problem('grotti_list_gone')
    }
  }

  return { added: sent.length }
}
