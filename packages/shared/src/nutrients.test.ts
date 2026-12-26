import { describe, expect, it } from 'vitest'

import { nutrientAmount, nutrientFor, nutrientIds, nutrients } from './nutrients.ts'

describe('nutrients', () => {
  it('lists every nutrient once with its own source code, energy apart', () => {
    expect(nutrients).toHaveLength(nutrientIds.length)

    const codes = nutrients.filter((entry) => entry.group !== 'energy').map((entry) => entry.code)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('tells energy in kJ from energy in kcal by the unit', () => {
    expect(nutrientFor('ENERC', 'kJ')?.id).toBe('energy_kj')
    expect(nutrientFor('ENERC', 'kcal')?.id).toBe('energy_kcal')
    expect(nutrientFor('VITA', 'RE/µg')?.id).toBe('vitamin_a')
    expect(nutrientFor('WASTE', '%')).toBeUndefined()
  })

  it('reads the unit after a slash and converts between g, mg and µg', () => {
    const [vitaminA] = nutrients.filter((entry) => entry.id === 'vitamin_a')
    const [calcium] = nutrients.filter((entry) => entry.id === 'calcium')
    if (vitaminA === undefined || calcium === undefined) throw new Error('missing nutrient')

    expect(nutrientAmount(vitaminA, 896.2, 'RE/µg')).toBe(896.2)
    expect(nutrientAmount(calcium, 0.5, 'g')).toBe(500)
    expect(nutrientAmount(calcium, 19, '%')).toBeUndefined()
  })
})
