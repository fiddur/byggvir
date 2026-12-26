import { describe, expect, it } from 'vitest'

import { rowWeight } from './measures.ts'
import { recipeNutrition } from './nutrition.ts'

const row = (
  amount: number | null,
  unit: string | null,
  g_per_dl: number | null = null,
  note: string | null = null,
) => ({
  amount,
  amount_max: null,
  unit,
  note,
  g_per_dl,
})

describe('the weight of a row', () => {
  it('comes from grams, from volume and weight per dl, or from pieces', () => {
    expect(rowWeight(row(2, 'hg'), null)).toEqual({ grams: 200 })
    expect(rowWeight(row(2, 'dl', 85), null)).toEqual({ grams: 170 })
    expect(rowWeight(row(2, 'dl', 85, '150 g'), null)).toEqual({ grams: 150 })
    expect(rowWeight(row(2, null), 53)).toEqual({ grams: 106 })
    expect(rowWeight({ ...row(2, 'st'), amount_max: 4 }, 100)).toEqual({ grams: 300 })
    expect(rowWeight(row(1, 'nypa'), null)).toEqual({ grams: 0.4 })
    expect(rowWeight(row(1, 'tsk'), null)).toEqual({ grams: 3 })
  })

  it('says when it cannot be known', () => {
    expect(rowWeight(row(2, 'dl'), null)).toBe('no_weight')
    expect(rowWeight(row(2, null), null)).toBe('no_weight')
    expect(rowWeight(row(null, null), 53)).toBe('no_amount')
  })
})

describe('the nutrition of a recipe', () => {
  const butter = { name: 'smör', grams: 100, values: { energy_kcal: 700, fat: 80, vitamin_a: 800 } }
  const sugar = { name: 'socker', grams: 300, values: { energy_kcal: 400, fat: 0 } }
  const plain = { servings: 10, finished_weight_g: null }

  it('sums the ingredients per 100 g and per portion', () => {
    const held = recipeNutrition([butter, { ...sugar, values: { ...sugar.values, vitamin_a: 0 } }], plain)

    expect(held).toMatchObject({
      state: 'complete',
      weight_g: 400,
      weight_basis: 'ingredients',
      portions: 10,
      per_100_g: { energy_kcal: 475, fat: 20, vitamin_a: 200 },
      per_portion: { energy_kcal: 190, fat: 8, vitamin_a: 80 },
      at_least: [],
      missing: [],
    })
  })

  it('uses the finished weight for the 100 g column only', () => {
    const held = recipeNutrition([butter, sugar], { servings: 10, finished_weight_g: 200 })

    expect(held).toMatchObject({ weight_g: 200, weight_basis: 'finished' })
    expect(held?.per_100_g.energy_kcal).toBe(950)
    expect(held?.per_portion?.energy_kcal).toBe(190)
  })

  it('marks a value that a large ingredient lacks', () => {
    expect(recipeNutrition([butter, sugar], plain)?.at_least).toEqual(['vitamin_a'])
  })

  it('grades what is missing by its share of the weight', () => {
    const without = (grams: number | null) =>
      recipeNutrition([butter, sugar, { name: 'krydda', grams, values: null }], {
        servings: null,
        finished_weight_g: null,
      })

    expect(without(4)).toMatchObject({ state: 'nearly', per_portion: null })
    expect(without(30)).toMatchObject({
      state: 'at_least',
      missing: [{ name: 'krydda', reason: 'no_values' }],
    })
    expect(without(100)?.state).toBe('incomplete')
    expect(without(null)).toMatchObject({
      state: 'incomplete',
      missing: [{ reason: 'no_weight', share: null }],
    })
    expect(recipeNutrition([{ name: 'krydda', grams: 5, values: null }], plain)).toBeNull()
    expect(recipeNutrition([], plain)).toBeNull()
  })
})
