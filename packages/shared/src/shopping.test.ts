import { describe, expect, it } from 'vitest'

import type { ShoppingRow } from './types.ts'

import {
  atHomeText,
  batchesFor,
  grottiIngredient,
  quantityText,
  shoppingName,
  startsOnList,
  wholeAmount,
} from './shopping.ts'

const row = {
  is_header: false,
  text: '3½ dl mandelmjöl, finmalt',
  food: 'mandelmjöl',
  amount: 3.5,
  amount_max: null,
  unit: 'dl',
  note: 'finmalt',
  g_per_dl: 40,
}

const plain = { ...row, amount: null, unit: null, note: null, g_per_dl: null }

describe('what Grotti is told about an ingredient', () => {
  it('has the scaled amount, and the note as it is', () => {
    expect(grottiIngredient(row, 2)).toEqual({
      name: 'mandelmjöl',
      amount: 7,
      unit: 'dl',
      note: 'finmalt',
      grams_per_dl: 40,
    })
  })

  it('scales both ends of a range', () => {
    expect(grottiIngredient({ ...row, amount: 12, amount_max: 15, g_per_dl: null, note: null }, 0.5)).toEqual(
      {
        name: 'mandelmjöl',
        amount: 6,
        amount_max: 7.5,
        unit: 'dl',
      },
    )
  })

  it('leaves out what is empty', () => {
    expect(grottiIngredient({ ...plain, food: 'salt' }, 3)).toEqual({ name: 'salt' })
    expect(grottiIngredient({ ...plain, food: 'salt', unit: ' ', note: '' }, 3)).toEqual({ name: 'salt' })
  })

  it('uses the line itself when there is no food, and at most 200 characters', () => {
    expect(grottiIngredient({ ...plain, food: null, text: 'Lite av varje' }, 1)).toEqual({
      name: 'Lite av varje',
    })
    expect(shoppingName({ ...plain, food: 'å'.repeat(250) })).toHaveLength(200)
  })

  it('skips headers and rows without a name', () => {
    expect(grottiIngredient({ ...row, is_header: true }, 1)).toBeUndefined()
    expect(grottiIngredient({ ...plain, food: null, text: '  ' }, 1)).toBeUndefined()
  })

  it('has at most six decimals', () => {
    expect(grottiIngredient({ ...row, amount: 1 }, 1 / 3)?.amount).toBe(0.333333)
  })
})

describe('the amounts', () => {
  it('count portions against the recipe, and batches when it has no number', () => {
    expect(batchesFor(6, 4)).toBe(1.5)
    expect(batchesFor(2.5, null)).toBe(2.5)
    expect(batchesFor(2, 0)).toBe(2)
  })

  it('are the most a recipe asks for when nothing is compared', () => {
    expect(wholeAmount({ ...row, amount: 12, amount_max: 15 }, 2)).toEqual({ amount: 30, unit: 'dl' })
    expect(wholeAmount(row, 1)).toEqual({ amount: 3.5, unit: 'dl' })
    expect(wholeAmount({ ...row, unit: null }, 1)).toEqual({ amount: 3.5, unit: null })
    expect(wholeAmount(plain, 2)).toBeNull()
  })

  it('are written the way the reader writes them, also in units only Grotti knows', () => {
    expect(quantityText({ amount: 3.5, unit: 'dl' }, 'sv')).toBe('3½ dl')
    expect(quantityText({ amount: 2.13, unit: 'kg' }, 'sv')).toBe('2,13 kg')
    expect(quantityText({ amount: 8, unit: null }, 'sv')).toBe('8')
    expect(quantityText({ amount: 1, unit: 'flaska' }, 'sv')).toBe('1 flaska')
    expect(quantityText({ amount: 1, unit: 'pkt' }, 'sv')).toBe('1 paket')
  })
})

describe('how it is at home', () => {
  const at = (state: ShoppingRow['state'], changes: Partial<ShoppingRow> = {}) => ({
    state,
    at_home: [],
    places: [],
    to_add: null,
    ...changes,
  })

  it('is said in words', () => {
    const short = at('short', { to_add: { amount: 1, unit: 'dl' }, at_home: [{ amount: 100, unit: 'g' }] })

    expect(atHomeText(at('missing'), 'sv')).toBe('Finns inte hemma')
    expect(atHomeText(short, 'sv')).toBe('1 dl fattas, 100 g hemma')
    expect(atHomeText(short, 'en')).toBe('1 dl short, 100 g at home')
    expect(atHomeText({ ...short, at_home: [] }, 'sv')).toBe('1 dl fattas')
    expect(atHomeText(at('some'), 'sv')).toBe('Finns hemma, oklart hur mycket')
    expect(atHomeText(at('some', { at_home: [{ amount: 250, unit: 'g' }] }), 'sv')).toBe('250 g hemma')
    expect(atHomeText(at('enough', { at_home: [{ amount: 8, unit: null }] }), 'sv')).toBe('Räcker, 8 hemma')
    expect(atHomeText(at('enough'), 'en')).toBe('Enough')
    expect(atHomeText(at('always', { places: ['Skafferiet'] }), 'sv')).toBe('Finns alltid hemma (Skafferiet)')
    expect(atHomeText(at(null), 'sv')).toBe('')
  })

  it('decides what is chosen from the start', () => {
    const states = ['missing', 'short', 'some', 'enough', 'always', null] as const

    expect(states.map((state) => startsOnList({ state }))).toEqual([true, true, false, false, false, true])
  })
})
