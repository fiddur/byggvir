import { describe, expect, it } from 'vitest'

import { formatAmount, formatQuantity, parseIngredientLine, parseNumber, scaleNote } from './units.ts'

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

  it.each([
    ['1/2 dl senap', 0.5, null, 'dl', 'senap'],
    ['ca 3/4 dl socker', 0.75, null, 'dl', 'socker'],
    ['1 1/2 dl mjölk', 1.5, null, 'dl', 'mjölk'],
    ['1/2-1 tsk salt', 0.5, 1, 'tsk', 'salt'],
    ['1/2 citron', 0.5, null, null, 'citron'],
  ])('reads the slash fraction in %s', (text, amount, amount_max, unit, food) => {
    expect(parseIngredientLine(text)).toMatchObject({ amount, amount_max, unit, food })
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

describe('scaleNote', () => {
  const half = (note: string, unit: string | null = 'g'): string => scaleNote(note, 0.5, unit, 'sv')

  it('scales measures and keeps the words around them', () => {
    expect(half('3 dl')).toBe('1½ dl')
    expect(half('mald, 2 msk')).toBe('mald, 1 msk')
    expect(half('ca 1,8 dl, eller havregryn ca 2,7 dl')).toBe('ca 0,9 dl, eller havregryn ca 1⅓ dl')
    expect(half('smält, i stället för smör (2 msk)')).toBe('smält, i stället för smör (1 msk)')
    expect(half('½ tsk')).toBe('¼ tsk')
    expect(half('1 1/2 dl')).toBe('¾ dl')
    expect(half('4 matskedar')).toBe('2 matskedar')
    expect(half('ca 200 g utan skal', null)).toBe('ca 100 g utan skal')
  })

  it('scales both ends of a range', () => {
    expect(half('ca 50–60 g')).toBe('ca 25–30 g')
    expect(scaleNote('1–1,5 tsk', 2, 'tsk', 'sv')).toBe('2–3 tsk')
  })

  it('leaves numbers that are not measures of the ingredient', () => {
    for (const note of [
      'malt på nr 2, < 5 minuter',
      '40?',
      'skuren i 2 cm bitar',
      '200 grader',
      '2 lager',
      '1 000 g',
      'à 200 g',
      '150 g per person',
      '150 g/st',
      '3 delar',
      'i en 2 l-form',
    ]) {
      expect(half(note)).toBe(note)
    }
  })

  it('leaves the size of a package and an unscaled note as written', () => {
    expect(half('400 g', 'burk')).toBe('400 g')
    expect(scaleNote('2.50 dl', 1, 'g', 'sv')).toBe('2.50 dl')
  })
})
