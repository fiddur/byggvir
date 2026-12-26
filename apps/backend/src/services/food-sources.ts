import type { Allergen, FoodValueSource, NutrientValues, NutritionSource } from '@byggvir/shared'

import { and, eq, inArray, isNull, or } from 'drizzle-orm'

import type { Database, Transaction } from '../db/client.ts'

import { food, nutritionFood, recipe } from '../db/schema.ts'
import { builtInAllergens } from './allergens.ts'
import { builtInDensity } from './densities.ts'
import { builtInNutritionFood } from './nutrition-names.ts'
import { builtInPieceWeight } from './piece-weights.ts'

type Reader = Database | Transaction
export type FoodRow = typeof food.$inferSelect
export type NutritionRow = typeof nutritionFood.$inferSelect

const BUILT_IN_SOURCE = 'livsmedelsverket'

interface Sourced<Value> {
  value: Value
  source: FoodValueSource
}

interface Assessed {
  name: string
  own: Allergen[] | null
  source: FoodValueSource
}

export interface FoodChains {
  rows: FoodRow[]
  chain: (id: string | null) => FoodRow[]
  recipeOf: (id: string | null) => string | null
  density: (id: string | null, name: string | null, note: string | null) => Sourced<number | null>
  pieceWeight: (id: string | null, name: string | null) => Sourced<number | null>
  allergens: (
    id: string | null,
    name: string,
  ) => { name: string; own: Allergen[] | null; source: FoodValueSource }
}

const placed = (index: number, built_in: boolean): FoodValueSource =>
  index > 0 ? 'base' : built_in ? 'built_in' : 'own'

const firstFound = <Value>(
  links: FoodRow[],
  name: string | null,
  own: (row: FoodRow) => Value | null,
  builtIn: (name: string | null) => Value | null,
): Sourced<Value | null> => {
  const names = links.length === 0 ? [name] : links.map((row, index) => (index === 0 ? name : row.name))
  const found = names.flatMap((held, index) => {
    const row = links[index]
    const typed = row === undefined ? null : own(row)
    if (typed !== null) return [{ value: typed, source: placed(index, false) }]

    const known = builtIn(held)

    return known === null ? [] : [{ value: known, source: placed(index, true) }]
  })

  return found[0] ?? { value: null, source: null }
}

export const foodChains = (db: Reader): FoodChains => {
  const rows = db.select().from(food).all()
  const byId = new Map(rows.map((row) => [row.id, row] as const))

  const chain = (id: string | null, seen: readonly string[] = []): FoodRow[] => {
    const row = id === null || seen.includes(id) ? undefined : byId.get(id)

    return row === undefined ? [] : [row, ...chain(row.base_food_id, [...seen, row.id])]
  }

  const linked = rows.flatMap((row) => row.recipe_id ?? [])
  const live = new Set(
    linked.length === 0
      ? []
      : db
          .select({ id: recipe.id })
          .from(recipe)
          .where(and(inArray(recipe.id, linked), isNull(recipe.deleted_at)))
          .all()
          .map((row) => row.id),
  )

  return {
    rows,
    chain,
    recipeOf: (id) =>
      chain(id)
        .flatMap((row) => row.recipe_id ?? [])
        .find((recipeId) => live.has(recipeId)) ?? null,
    density: (id, name, note) =>
      firstFound(
        chain(id),
        name,
        (row) => row.g_per_dl,
        (held) => builtInDensity(held, note),
      ),
    pieceWeight: (id, name) => firstFound(chain(id), name, (row) => row.g_per_piece, builtInPieceWeight),
    allergens: (id, name) => {
      const found = chain(id).flatMap((row, index): Assessed[] => {
        if (row.allergens !== null) {
          return [{ name: row.name, own: row.allergens, source: placed(index, false) }]
        }

        return builtInAllergens(row.name).assessed
          ? [{ name: index === 0 ? name : row.name, own: null, source: placed(index, true) }]
          : []
      })

      return found[0] ?? { name, own: null, source: null }
    },
  }
}

export interface FoodNutrition {
  source: NutritionSource
  nutrition_food: NutritionRow | null
  base_food: FoodRow | null
  recipe_id: string | null
  values: NutrientValues
  own: NutrientValues
}

const capitalised = (name: string): string => name.slice(0, 1).toLocaleUpperCase('sv') + name.slice(1)

const nutritionRows = (db: Reader, rows: FoodRow[], unsaved: string[]): NutritionRow[] => {
  const ids = rows.flatMap((row) => row.nutrition_food_id ?? [])
  const all = [...rows.map((row) => row.name), ...unsaved]
  const numbers = all.flatMap((name) => builtInNutritionFood(name) ?? [])
  const names = all.flatMap((name) => [name, capitalised(name)])
  if (all.length === 0) return []

  return db
    .select()
    .from(nutritionFood)
    .where(
      or(
        inArray(nutritionFood.id, ids),
        and(eq(nutritionFood.source, BUILT_IN_SOURCE), inArray(nutritionFood.source_id, numbers)),
        inArray(nutritionFood.name, names),
      ),
    )
    .all()
}

export const foodNutrition = (
  db: Reader,
  chains: FoodChains,
  unsaved: string[] = [],
): ((id: string | null, name?: string | null) => FoodNutrition) => {
  const held = nutritionRows(db, chains.rows, unsaved)
  const byId = new Map(held.map((row) => [row.id, row] as const))
  const byNumber = new Map(
    held.filter((row) => row.source === BUILT_IN_SOURCE).map((row) => [row.source_id, row] as const),
  )
  const byName = new Map(held.map((row) => [row.name.toLocaleLowerCase('sv'), row] as const))

  const builtIn = (name: string): NutritionRow | undefined =>
    byNumber.get(builtInNutritionFood(name) ?? '') ?? byName.get(name.toLocaleLowerCase('sv'))

  const none = { source: null, nutrition_food: null, base_food: null, recipe_id: null, values: {}, own: {} }
  const byNameOnly = (name: string): FoodNutrition => {
    const known = builtIn(name)

    return known === undefined
      ? none
      : { ...none, source: 'built_in', nutrition_food: known, values: known.nutrients }
  }

  const resolve = ([row, ...bases]: FoodRow[]): FoodNutrition => {
    if (row === undefined) return none

    const own = row.nutrition ?? {}
    if (row.not_counted) return { ...none, source: 'not_counted', own }

    const linked = row.nutrition_food_id === null ? undefined : byId.get(row.nutrition_food_id)
    if (linked !== undefined) {
      return {
        ...none,
        source: 'nutrition_food',
        nutrition_food: linked,
        values: { ...linked.nutrients, ...own },
        own,
      }
    }

    if (row.recipe_id !== null) {
      return { ...none, source: 'recipe', recipe_id: row.recipe_id, values: own, own }
    }

    const [base] = bases
    if (base !== undefined) {
      const inner = resolve(bases)

      return {
        source: 'base_food',
        nutrition_food: inner.nutrition_food,
        base_food: base,
        recipe_id: inner.recipe_id,
        values: { ...inner.values, ...own },
        own,
      }
    }
    if (Object.keys(own).length > 0) return { ...none, source: 'own', values: own, own }

    return byNameOnly(row.name)
  }

  return (id, name) => {
    const links = chains.chain(id)

    return links.length === 0 && typeof name === 'string' ? byNameOnly(name) : resolve(links)
  }
}
