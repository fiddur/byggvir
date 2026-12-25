import type { Food, IngredientHint, ParsedIngredient } from '@byggvir/shared'
import type { FoodInput, FoodPatch, IngredientCheckInput, IngredientInput } from '@byggvir/shared/schemas'

import { allergenIds, defaultMeasures, foldText, showMeasures, unitById } from '@byggvir/shared'
import { and, asc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'

import type { Database, Transaction } from '../db/client.ts'
import type { KnownNames } from './spelling.ts'

import { food, ingredient, recipe } from '../db/schema.ts'
import { builtInAllergens } from './allergens.ts'
import { builtInDensity } from './densities.ts'
import { foodNames } from './food-names.ts'
import { foodIdFor, resolvedIngredient, respelled } from './recipes.ts'
import { casedLike, checkName } from './spelling.ts'

const select = (db: Database | Transaction, id?: string): Food[] =>
  db
    .select({
      id: food.id,
      name: food.name,
      g_per_dl: food.g_per_dl,
      allergens: food.allergens,
      recipe_count: sql<number>`(select count(distinct ${ingredient.recipe_id}) from ${ingredient} join ${recipe} on ${recipe.id} = ${ingredient.recipe_id} where ${ingredient.food_id} = ${food.id} and ${ingredient.is_header} = 0 and ${recipe.deleted_at} is null)`,
    })
    .from(food)
    .where(id === undefined ? undefined : eq(food.id, id))
    .orderBy(asc(food.name_key))
    .all()
    .map((row) => {
      const built_in = builtInDensity(row.name, null)
      const source = row.g_per_dl !== null ? 'own' : built_in !== null ? 'built_in' : null

      const known = builtInAllergens(row.name)

      return {
        ...row,
        g_per_dl: row.g_per_dl ?? built_in,
        g_per_dl_source: source,
        allergens: row.allergens ?? known.allergens,
        allergens_source: row.allergens !== null ? 'own' : known.assessed ? 'built_in' : null,
      }
    })

export const listFoods = (db: Database): Food[] => select(db).filter((row) => row.recipe_count > 0)

const respellLines = (tx: Transaction, id: string, name: string): void => {
  const lines = tx
    .select({ id: ingredient.id, text: ingredient.original_text })
    .from(ingredient)
    .where(and(eq(ingredient.food_id, id), eq(ingredient.is_header, false)))
    .all()

  for (const line of lines) {
    tx.update(ingredient)
      .set({ original_text: respelled(line.text, name) })
      .where(eq(ingredient.id, line.id))
      .run()
  }
}

export const updateFood = (
  db: Database,
  id: string,
  { name, g_per_dl, allergens }: FoodPatch,
): Food | 'other_name' | undefined => {
  const held = select(db, id)[0]
  if (held === undefined) return undefined
  if (name !== undefined && foldText(name) !== foldText(held.name)) return 'other_name'

  const changes = {
    ...(name === undefined ? {} : { name }),
    ...(g_per_dl === undefined ? {} : { g_per_dl }),
    ...(allergens === undefined
      ? {}
      : { allergens: allergens === null ? null : allergenIds.filter((entry) => allergens.includes(entry)) }),
  }
  if (Object.keys(changes).length > 0) {
    db.transaction((tx) => {
      tx.update(food).set(changes).where(eq(food.id, id)).run()
      if (name !== undefined) respellLines(tx, id, name)
    })
  }

  return select(db, id)[0]
}

export const addFood = (db: Database, { name, g_per_dl }: FoodInput): Food | undefined =>
  db.transaction((tx) => {
    const id = foodIdFor(tx, name)
    if (id === null) return undefined

    tx.update(food)
      .set({ spelling_ok: true, ...(g_per_dl === undefined ? {} : { g_per_dl }) })
      .where(eq(food.id, id))
      .run()

    return select(tx, id)[0]
  })

const OFTEN = 2

interface Collection {
  used: Map<string, number>
  weights: Map<string, number>
  names: KnownNames
}

const collection = (db: Database, recipeId: string | undefined): Collection => {
  const uses = db
    .select({ food_id: ingredient.food_id, count: sql<number>`count(distinct ${ingredient.recipe_id})` })
    .from(ingredient)
    .innerJoin(recipe, eq(recipe.id, ingredient.recipe_id))
    .where(
      and(
        isNotNull(ingredient.food_id),
        eq(ingredient.is_header, false),
        isNull(recipe.deleted_at),
        recipeId === undefined ? undefined : ne(recipe.id, recipeId),
      ),
    )
    .groupBy(ingredient.food_id)
    .all()
  const counts = new Map(uses.map((row) => [row.food_id, row.count]))
  const foods = db
    .select()
    .from(food)
    .all()
    .map((row) => ({ ...row, key: foldText(row.name), count: counts.get(row.id) ?? 0 }))
  const trusted = foods.filter(
    (row) => row.spelling_ok || row.g_per_dl !== null || row.allergens !== null || row.count >= OFTEN,
  )

  return {
    used: new Map(foods.map((row) => [row.key, row.count])),
    weights: new Map(
      foods.flatMap((row) => (row.g_per_dl === null ? [] : [[row.key, row.g_per_dl] as const])),
    ),
    names: new Map([
      ...foodNames.map((name) => [name, { name, weight: 0 }] as const),
      ...trusted.map((row) => [row.key, { name: row.name, weight: row.count }] as const),
    ]),
  }
}

const correctionOf = (
  text: string,
  written: string,
  near: string | null,
): Pick<IngredientHint, 'suggestion' | 'corrected'> => {
  const at = text.toLowerCase().indexOf(written.toLowerCase())
  if (near === null || at === -1) return { suggestion: null, corrected: null }

  const suggestion = casedLike(near, written)

  return { suggestion, corrected: text.slice(0, at) + suggestion + text.slice(at + written.length) }
}

const lacksWeight = (parts: ParsedIngredient, g_per_dl: number | null): boolean =>
  parts.amount !== null &&
  parts.amount > 0 &&
  unitById(parts.unit)?.kind === 'volume' &&
  showMeasures({ ...parts, g_per_dl }, 1, defaultMeasures, 'sv').also === ''

const hintFor = (
  input: IngredientInput,
  row: number,
  { used, weights, names }: Collection,
): IngredientHint[] => {
  const parts = resolvedIngredient(input)
  const written = parts.food?.trim() ?? ''
  if (parts.is_header || written === '') return []

  const { known, suggestion: near } = checkName(written, names)
  const correction = correctionOf(input.text, written, near)
  const hint = { row, text: input.text, food: written, ...correction }
  if (correction.corrected !== null) return [{ ...hint, is_new: false, needs_weight: false }]

  const key = foldText(written)
  const is_new = !known && (used.get(key) ?? 0) === 0
  const needs_weight = lacksWeight(parts, weights.get(key) ?? builtInDensity(written, parts.note))

  return is_new || needs_weight ? [{ ...hint, is_new, needs_weight }] : []
}

export const checkIngredients = (
  db: Database,
  { ingredients, recipe_id }: IngredientCheckInput,
): IngredientHint[] => {
  const held = collection(db, recipe_id)

  return ingredients.flatMap((input, row) => hintFor(input, row, held))
}
