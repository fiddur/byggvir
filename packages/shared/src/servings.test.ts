import { describe, expect, it } from 'vitest'

import { editableServings, formatServings, parseServings, stepServings } from './servings.ts'

const walk = (from: number, base: number, direction: 1 | -1, times: number): number[] => {
  const values = [from]
  for (let count = 0; count < times; count += 1) {
    values.push(stepServings(values.at(-1) ?? from, base, direction))
  }

  return values
}

describe('stepServings', () => {
  it.each([
    ['batches up', 1 / 4, 1, 1, [1 / 4, 1 / 2, 1, 2, 3]],
    ['batches down to a quarter', 3, 1, -1, [3, 2, 1, 1 / 2, 1 / 4, 1 / 4]],
    ['a typed batch to the next whole one', 1.5, 1, 1, [1.5, 2, 3]],
    ['a typed batch to the whole one below', 1.5, 1, -1, [1.5, 1, 1 / 2]],
    ['servings one at a time', 4, 4, 1, [4, 5, 6]],
    ['many servings two at a time', 12, 12, -1, [12, 10, 8, 6, 4, 2, 1, 1 / 2]],
    ['back up to the same servings', 1, 12, 1, [1, 2, 4, 6]],
    ['a typed serving in between', 4.7, 4, -1, [4.7, 4, 3]],
    ['a typed amount below a quarter stays', 0.1, 1, -1, [0.1, 0.1]],
  ] as const)('steps %s', (_, from, base, direction, expected) => {
    expect(walk(from, base, direction, expected.length - 1)).toEqual(expected)
  })
})

describe('formatServings', () => {
  it.each([
    [1, '1'],
    [1.5, '1½'],
    [1 / 3, '⅓'],
    [0.3, '0,3'],
    [1.02, '1,02'],
    [100.5, '100½'],
    [100.4, '100,4'],
  ])('shows %s as %s', (value, text) => {
    expect(formatServings(value, 'sv')).toBe(text)
  })

  it('is edited as a decimal number', () => {
    expect(editableServings(1.5, 'sv')).toBe('1,5')
    expect(editableServings(1.5, 'en')).toBe('1.5')
  })
})

describe('parseServings', () => {
  it.each([
    ['1,75', 1.75],
    ['1.75', 1.75],
    ['', undefined],
    ['0', undefined],
    ['-2', undefined],
    ['två', undefined],
  ])('reads "%s"', (text, value) => {
    expect(parseServings(text)).toBe(value)
  })
})
