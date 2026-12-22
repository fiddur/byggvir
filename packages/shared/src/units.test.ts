import { describe, expect, it } from 'vitest'

import { formatAmount, formatQuantity, parseIngredientLine, parseNumber } from './units.ts'

describe('parseNumber', () => {
  it.each([
    ['1', 1],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['½', 0.5],
    ['1½', 1.5],
    ['2 ¼', 2.25],
  ])('reads %s', (text, value) => {
    expect(parseNumber(text)).toBeCloseTo(value)
  })
})

describe('parseIngredientLine', () => {
  it('reads amount, unit, food and note from a Swedish line', () => {
    expect(parseIngredientLine('2 dl vetemjöl, siktat')).toEqual({
      is_header: false,
      amount: 2,
      amount_max: null,
      unit: 'dl',
      food: 'vetemjöl',
      note: 'siktat',
    })
  })

  it('reads a range', () => {
    expect(parseIngredientLine('2-3 msk honung')).toMatchObject({
      amount: 2,
      amount_max: 3,
      unit: 'msk',
      food: 'honung',
    })
  })

  it('reads a glyph fraction joined to its number', () => {
    expect(parseIngredientLine('1½ tsk salt')).toMatchObject({ amount: 1.5, unit: 'tsk', food: 'salt' })
  })

  it('keeps a countable food without a unit', () => {
    expect(parseIngredientLine('3 ägg')).toMatchObject({ amount: 3, unit: null, food: 'ägg' })
  })

  it('does not take the first letters of a food for a unit', () => {
    expect(parseIngredientLine('2 gula lökar')).toMatchObject({ amount: 2, unit: null, food: 'gula lökar' })
  })

  it('reads a note in brackets', () => {
    expect(parseIngredientLine('500 g rågmjöl (fint)')).toMatchObject({
      amount: 500,
      unit: 'g',
      food: 'rågmjöl',
      note: 'fint',
    })
  })

  it('reads an English line with a two-word unit', () => {
    expect(parseIngredientLine('4 fl oz milk')).toMatchObject({ amount: 4, unit: 'floz', food: 'milk' })
  })

  it('leaves a line without an amount whole', () => {
    expect(parseIngredientLine('salt och peppar')).toMatchObject({
      amount: null,
      unit: null,
      food: 'salt och peppar',
    })
  })

  it('takes a hash line and a colon line as section headings', () => {
    expect(parseIngredientLine('# Degen')).toMatchObject({ is_header: true, food: 'Degen' })
    expect(parseIngredientLine('Fyllning:')).toMatchObject({ is_header: true, food: 'Fyllning' })
  })
})

describe('formatAmount', () => {
  it('shows spoon and dl measures as fractions a person can measure', () => {
    expect(formatAmount(1.5, 'msk', 'sv')).toBe('1½')
    expect(formatAmount(0.75, 'dl', 'sv')).toBe('¾')
    expect(formatAmount(2, 'dl', 'sv')).toBe('2')
  })

  it('shows weights as decimals with the language decimal mark', () => {
    expect(formatAmount(187.5, 'g', 'sv')).toBe('188')
    expect(formatAmount(1.25, 'kg', 'sv')).toBe('1,25')
    expect(formatAmount(1.25, 'kg', 'en')).toBe('1.25')
  })

  it('falls back to a decimal when no fraction is near', () => {
    expect(formatAmount(1.4, 'dl', 'sv')).toBe('1,4')
  })
})

describe('formatQuantity', () => {
  it('scales and names the unit in the language', () => {
    expect(formatQuantity({ amount: 1, amount_max: null, unit: 'msk' }, 1.5, 'en')).toBe('1½ tbsp')
    expect(formatQuantity({ amount: 2, amount_max: 3, unit: null }, 2, 'sv')).toBe('4–6')
    expect(formatQuantity({ amount: null, amount_max: null, unit: null }, 2, 'sv')).toBe('')
  })
})
