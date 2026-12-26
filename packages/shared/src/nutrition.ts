import type { NutrientId, NutrientValues } from './nutrients.ts'

import { nutrientIds } from './nutrients.ts'

export interface NutritionRow {
  name: string
  grams: number | null
  values: NutrientValues | null
}

export type NutritionState = 'complete' | 'nearly' | 'at_least' | 'incomplete'

export interface NutritionGap {
  name: string
  reason: 'no_values' | 'no_weight'
  share: number | null
}

export interface RecipeNutrition {
  state: NutritionState
  weight_g: number
  weight_basis: 'ingredients' | 'finished'
  portions: number | null
  per_100_g: NutrientValues
  per_portion: NutrientValues | null
  at_least: NutrientId[]
  missing: NutritionGap[]
}

export const NEARLY = 0.02
export const AT_LEAST = 0.1

const stateOf = (missing: NutritionGap[]): NutritionState => {
  if (missing.length === 0) return 'complete'
  if (missing.some((gap) => gap.share === null)) return 'incomplete'

  const share = missing.reduce((sum, gap) => sum + (gap.share ?? 0), 0)
  if (share <= NEARLY) return 'nearly'

  return share <= AT_LEAST ? 'at_least' : 'incomplete'
}

const scaled = (totals: NutrientValues, factor: number): NutrientValues =>
  Object.fromEntries(
    nutrientIds.flatMap((id) => (totals[id] === undefined ? [] : [[id, totals[id] * factor]])),
  )

export const recipeNutrition = (
  rows: NutritionRow[],
  { servings, finished_weight_g }: { servings: number | null; finished_weight_g: number | null },
): RecipeNutrition | null => {
  const weighed = rows.flatMap((row) => (row.grams === null ? [] : [{ ...row, grams: row.grams }]))
  const weight = weighed.reduce((sum, row) => sum + row.grams, 0)
  const counted = weighed.flatMap((row) => (row.values === null ? [] : [{ ...row, values: row.values }]))
  if (weight <= 0 || counted.length === 0) return null

  const missing = rows.flatMap((row): NutritionGap[] => {
    if (row.grams === null) return [{ name: row.name, reason: 'no_weight', share: null }]

    return row.values === null ? [{ name: row.name, reason: 'no_values', share: row.grams / weight }] : []
  })
  const sums = nutrientIds.flatMap((id) => {
    const having = counted.filter((row) => row.values[id] !== undefined)
    if (having.length === 0) return []

    const total = having.reduce((sum, row) => sum + (row.grams / 100) * (row.values[id] ?? 0), 0)
    const lacking = counted.filter((row) => row.values[id] === undefined)
    const share = lacking.reduce((sum, row) => sum + row.grams, 0) / weight

    return [{ id, total, partial: share > NEARLY }]
  })
  const totals: NutrientValues = Object.fromEntries(sums.map(({ id, total }) => [id, total]))
  const used = finished_weight_g !== null && finished_weight_g > 0 ? finished_weight_g : weight
  const portions = servings !== null && servings > 0 ? servings : null

  return {
    state: stateOf(missing),
    weight_g: used,
    weight_basis: used === weight ? 'ingredients' : 'finished',
    portions,
    per_100_g: scaled(totals, 100 / used),
    per_portion: portions === null ? null : scaled(totals, 1 / portions),
    at_least: sums.filter((sum) => sum.partial).map((sum) => sum.id),
    missing,
  }
}
