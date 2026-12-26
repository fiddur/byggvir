import type {
  Food,
  FoodDetail,
  IngredientHint,
  NutrientValues,
  NutritionCheck,
  NutritionCheckGap,
  NutritionFoodHit,
  ParsedIngredient,
} from '@byggvir/shared'
import type { FoodInput, FoodPatch, IngredientCheckInput, IngredientInput } from '@byggvir/shared/schemas'

import {
  allergenIds,
  defaultMeasures,
  foldText,
  nutrientIds,
  recipeNutrition,
  showMeasures,
  unitById,
} from '@byggvir/shared'
import { and, asc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'

import type { Database, Transaction } from '../db/client.ts'
import type { KnownNames } from './spelling.ts'

import { food, ingredient, recipe } from '../db/schema.ts'
import { builtInAllergens } from './allergens.ts'
import { builtInDensity } from './densities.ts'
import { foodNames } from './food-names.ts'
import { foodChains, foodNutrition } from './food-sources.ts'
import { getNutritionFood, nutritionFoodHit, searchNutritionFoods } from './nutrition-data.ts'
import { foodIdFor, nutritionRowsOf, resolvedIngredient, respelled } from './recipes.ts'
import { casedLike, checkName } from './spelling.ts'

type Reader = Database | Transaction

const SUGGESTIONS = 3

const suggestionsFor = (db: Reader, name: string): NutritionFoodHit[] => {
  const words = name.trim().split(/\s+/)
  const tries = [name, words.at(-1) ?? '', words[0] ?? ''].filter(
    (text, index, all) => text !== '' && all.indexOf(text) === index,
  )

  return (
    tries.map((text) => searchNutritionFoods(db, text, SUGGESTIONS)).find((hits) => hits.length > 0) ?? []
  )
}

const select = (db: Reader, id?: string): (FoodDetail & { suggest: () => NutritionFoodHit[] })[] => {
  const chains = foodChains(db)
  const nutritionOf = foodNutrition(db, chains)

  return db
    .select({
      id: food.id,
      name: food.name,
      recipe_count: sql<number>`(select count(distinct ${ingredient.recipe_id}) from ${ingredient} join ${recipe} on ${recipe.id} = ${ingredient.recipe_id} where ${ingredient.food_id} = ${food.id} and ${ingredient.is_header} = 0 and ${recipe.deleted_at} is null)`,
    })
    .from(food)
    .where(id === undefined ? undefined : eq(food.id, id))
    .orderBy(asc(food.name_key))
    .all()
    .map((row) => {
      const density = chains.density(row.id, row.name, null)
      const piece = chains.pieceWeight(row.id, row.name)
      const assessed = chains.allergens(row.id, row.name)
      const nutrition = nutritionOf(row.id)

      return {
        ...row,
        g_per_dl: density.value,
        g_per_dl_source: density.source,
        g_per_piece: piece.value,
        g_per_piece_source: piece.source,
        allergens: assessed.own ?? builtInAllergens(assessed.name).allergens,
        allergens_source: assessed.source,
        nutrition_source: nutrition.source,
        nutrition_food: nutrition.nutrition_food === null ? null : nutritionFoodHit(nutrition.nutrition_food),
        base_food:
          nutrition.base_food === null
            ? null
            : { id: nutrition.base_food.id, name: nutrition.base_food.name },
        energy_kcal: nutrition.values.energy_kcal ?? null,
        nutrition_suggestions: [],
        nutrition: nutrition.values,
        nutrition_own: nutrition.own,
        suggest: () => (nutrition.source === null ? suggestionsFor(db, row.name) : []),
      }
    })
}

const detail = ({ suggest, ...held }: ReturnType<typeof select>[number]): FoodDetail => ({
  ...held,
  nutrition_suggestions: suggest(),
})

export const listFoods = (db: Database, { without_nutrition = false } = {}): Food[] =>
  select(db)
    .filter((row) => row.recipe_count > 0 && (!without_nutrition || row.nutrition_source === null))
    .map((row) => {
      const { nutrition: _values, nutrition_own: _own, ...listed } = detail(row)

      return listed
    })

export const getFood = (db: Reader, id: string): FoodDetail | undefined => {
  const [held] = select(db, id)

  return held === undefined ? undefined : detail(held)
}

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

export type FoodRefusal = 'other_name' | 'unknown_source' | 'loop' | 'one_source'

const ownValues = (held: NutrientValues, typed: FoodPatch['nutrition']): NutrientValues | null => {
  if (typed === null || typed === undefined) return null

  const kept = nutrientIds.flatMap((key) => {
    const value = key in typed ? typed[key] : held[key]

    return typeof value === 'number' ? [[key, value] as const] : []
  })

  return kept.length === 0 ? null : Object.fromEntries(kept)
}

const sourceChanges = (
  db: Database,
  id: string,
  { nutrition_food_id, base_food_id, not_counted }: FoodPatch,
): Partial<typeof food.$inferInsert> | FoodRefusal => {
  const chosen = [
    typeof nutrition_food_id === 'string',
    typeof base_food_id === 'string',
    not_counted === true,
  ]
  if (chosen.filter(Boolean).length > 1) return 'one_source'
  if (typeof nutrition_food_id === 'string') {
    return getNutritionFood(db, nutrition_food_id) === undefined
      ? 'unknown_source'
      : { nutrition_food_id, base_food_id: null, not_counted: false }
  }
  if (typeof base_food_id === 'string') {
    const links = foodChains(db).chain(base_food_id)
    if (links.length === 0) return 'unknown_source'

    return base_food_id === id || links.some((row) => row.id === id)
      ? 'loop'
      : { base_food_id, nutrition_food_id: null, not_counted: false }
  }

  return {
    ...(not_counted === true ? { not_counted, nutrition_food_id: null, base_food_id: null } : {}),
    ...(not_counted === false ? { not_counted } : {}),
    ...(nutrition_food_id === null ? { nutrition_food_id } : {}),
    ...(base_food_id === null ? { base_food_id } : {}),
  }
}

export const updateFood = (
  db: Database,
  id: string,
  patch: FoodPatch,
): FoodDetail | FoodRefusal | undefined => {
  const { name, g_per_dl, g_per_piece, allergens, nutrition } = patch
  const held = getFood(db, id)
  if (held === undefined) return undefined
  if (name !== undefined && foldText(name) !== foldText(held.name)) return 'other_name'

  const source = sourceChanges(db, id, patch)
  if (typeof source === 'string') return source

  const changes = {
    ...source,
    ...(name === undefined ? {} : { name }),
    ...(g_per_dl === undefined ? {} : { g_per_dl }),
    ...(g_per_piece === undefined ? {} : { g_per_piece }),
    ...(nutrition === undefined ? {} : { nutrition: ownValues(held.nutrition_own, nutrition) }),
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

  return getFood(db, id)
}

export const addFood = (db: Database, { name, g_per_dl }: FoodInput): FoodDetail | undefined =>
  db.transaction((tx) => {
    const id = foodIdFor(tx, name)
    if (id === null) return undefined

    tx.update(food)
      .set({ spelling_ok: true, ...(g_per_dl === undefined ? {} : { g_per_dl }) })
      .where(eq(food.id, id))
      .run()

    return getFood(tx, id)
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

export const checkNutrition = (
  db: Database,
  { ingredients, servings, finished_weight_g }: IngredientCheckInput,
): NutritionCheck => {
  if (searchNutritionFoods(db, 'a', 1).length === 0) return { available: false, nutrition: null, gaps: [] }

  const foods = new Map(
    db
      .select({ id: food.id, key: food.name_key })
      .from(food)
      .all()
      .map((row) => [row.key, row.id] as const),
  )
  const rows = nutritionRowsOf(
    db,
    ingredients.flatMap((input) => {
      const parts = resolvedIngredient(input)
      const name = parts.food?.trim() ?? ''

      return parts.is_header || name === ''
        ? []
        : [{ ...parts, text: input.text, food: name, food_id: foods.get(foldText(name)) ?? null }]
    }),
  )
  const gaps = [
    ...new Map(
      rows
        .flatMap((row): NutritionCheckGap[] => {
          const values: NutritionCheckGap[] =
            row.values === null
              ? [
                  {
                    food: row.name,
                    text: row.text,
                    reason: 'no_values',
                    suggestion: suggestionsFor(db, row.name)[0] ?? null,
                  },
                ]
              : []
          const weight: NutritionCheckGap[] =
            row.grams === null && row.by_piece
              ? [{ food: row.name, text: row.text, reason: 'no_weight', suggestion: null }]
              : []

          return [...values, ...weight]
        })
        .map((gap) => [`${gap.reason} ${foldText(gap.food)}`, gap] as const),
    ).values(),
  ]

  return {
    available: true,
    nutrition: recipeNutrition(rows, {
      servings: servings ?? null,
      finished_weight_g: finished_weight_g ?? null,
    }),
    gaps,
  }
}
