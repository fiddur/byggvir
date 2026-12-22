import { describe, expect, it } from 'vitest'

import type { MeasureMode } from './measures.ts'

import { measureConflict, readMeasures, showMeasures, writeMeasures } from './measures.ts'
import { parseIngredientLine } from './units.ts'

const row = (line: string, g_per_dl: number | null = null) => ({ ...parseIngredientLine(line), g_per_dl })
const show = (line: string, mode: MeasureMode, factor = 1, g_per_dl: number | null = null, limit = 50) => {
  const { quantity, also, note } = showMeasures(row(line, g_per_dl), factor, { mode, limit }, 'sv')

  return [quantity, also, note]
}

describe('showMeasures', () => {
  it('shows a written pair together and scales both', () => {
    expect(show('420 g sirap, 3 dl', 'both')).toEqual(['420 g', '3 dl', ''])
    expect(show('420 g sirap, 3 dl', 'both', 0.5)).toEqual(['210 g', '1½ dl', ''])
    expect(show('15 g kryddnejlika, mald, 2 msk', 'both')).toEqual(['15 g', '2 msk', 'mald'])
    expect(show('100 g havremjöl, ca 1,8 dl, eller havregryn ca 2,7 dl', 'both', 2)).toEqual([
      '200 g',
      'ca 3,6 dl',
      'eller havregryn ca 5,4 dl',
    ])
  })

  it('works out the other measure from the weight of the food', () => {
    expect(show('350 g smör', 'both', 1, 96)).toEqual(['350 g', '3⅔ dl', ''])
    expect(show('1 msk ingefära', 'both', 1, 37)).toEqual(['1 msk', '5,5 g', ''])
    expect(show('2–3 dl socker', 'both', 1, 85)).toEqual(['2–3 dl', '170–255 g', ''])
  })

  it('shows only what is written when the weight is unknown', () => {
    expect(show('5 dl äpple, tärnade', 'both')).toEqual(['5 dl', '', 'tärnade'])
    expect(show('5 dl äpple, tärnade', 'weight')).toEqual(['5 dl', '', 'tärnade'])
    expect(show('5 dl äpple, tärnade', 'over')).toEqual(['5 dl', '', 'tärnade'])
    expect(show('4 ägg, ca 200 g utan skal', 'weight', 2, 100)).toEqual(['8', '', 'ca 400 g utan skal'])
    expect(show('salt', 'weight', 2, 120)).toEqual(['', '', ''])
  })

  it('does not take an alternative for the same ingredient', () => {
    expect(show('15 g jäst, eller ca 2 tsk torrjäst', 'both', 2)).toEqual([
      '30 g',
      '',
      'eller ca 4 tsk torrjäst',
    ])
  })

  it('shows everything in weight', () => {
    expect(show('5 dl socker', 'weight', 1, 85)).toEqual(['425 g', '', ''])
    expect(show('12 dl vatten', 'weight', 1, 100)).toEqual(['1,2 kg', '', ''])
    expect(show('3 dl sirap, 420 g', 'weight', 0.5, 100)).toEqual(['210 g', '', ''])
    expect(show('1,5 kg vetemjöl', 'weight', 1, 58)).toEqual(['1,5 kg', '', ''])
  })

  it('uses weight above the limit and spoons below it', () => {
    expect(show('400 g socker', 'over', 1, 85)).toEqual(['400 g', '', ''])
    expect(show('30 g ingefära, 4 msk', 'over')).toEqual(['4 msk', '', ''])
    expect(show('30 g ingefära, 4 msk', 'over', 2)).toEqual(['60 g', '', ''])
  })

  it('picks measures that exist in a Swedish kitchen', () => {
    expect(show('420 g sirap, 3 dl', 'spoons', 0.5)).toEqual(['1½ dl', '', ''])
    expect(show('30 g ingefära, 4 msk', 'spoons', 0.5)).toEqual(['2 msk', '', ''])
    expect(show('3 g salt, ½ tsk', 'spoons')).toEqual(['½ tsk', '', ''])
    expect(show('4 g kryddnejlika', 'spoons', 1, 43)).toEqual(['1¾ tsk', '', ''])
    expect(show('1 cup milk', 'spoons')).toEqual(['2⅓ dl', '', ''])
    expect(show('30 ml olja', 'spoons')).toEqual(['2 msk', '', ''])
  })

  it('shows millilitres', () => {
    expect(show('1½ msk salt', 'ml')).toEqual(['22,5 ml', '', ''])
    expect(show('420 g sirap, 3 dl', 'ml')).toEqual(['300 ml', '', ''])
  })

  it('leaves the recipe as written when asked', () => {
    expect(show('420 g sirap, 3 dl', 'written', 0.5, 140)).toEqual(['210 g', '', '1½ dl'])
  })

  it('keeps the shown weight and volume within a few percent of each other', () => {
    for (let grams = 4; grams < 1500; grams += 7) {
      const { also } = showMeasures(row(`${grams} g mjöl`, 58), 1, { mode: 'both', limit: 50 }, 'en')
      const back = parseIngredientLine(`${also} x`)
      const size =
        { l: 1000, dl: 100, msk: 15, tbsp: 15, tsk: 5, tsp: 5, krm: 1, ml: 1 }[back.unit ?? ''] ?? 0
      const off = Math.abs(((back.amount ?? 0) * size * 0.58) / grams - 1)
      expect(off, `${grams} g as ${also}`).toBeLessThan(0.09)
      if (grams >= 58) expect(off, `${grams} g as ${also}`).toBeLessThan(0.06)
    }
  })
})

describe('measureConflict', () => {
  it('points out a pair that cannot be right', () => {
    expect(measureConflict(row('240 g mandelmjöl (3½ dl)', 45), 'sv')).toBe('3½ dl ≈ 158 g')
  })

  it('accepts ordinary differences and unknown foods', () => {
    expect(measureConflict(row('400 g socker, 5 dl', 85), 'sv')).toBeUndefined()
    expect(measureConflict(row('240 g mandelmjöl (3½ dl)'), 'sv')).toBeUndefined()
  })
})

describe('the saved choice', () => {
  it('is read back, and falls back to showing both', () => {
    expect(readMeasures(writeMeasures({ mode: 'over', limit: 20 }))).toEqual({ mode: 'over', limit: 20 })
    expect(readMeasures('over-0')).toEqual({ mode: 'over', limit: 0 })
    expect(readMeasures('nonsense')).toEqual({ mode: 'both', limit: 50 })
    expect(readMeasures(undefined)).toEqual({ mode: 'both', limit: 50 })
  })
})
