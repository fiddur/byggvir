import type { Lang } from './units.ts'

import { formatFraction, parseNumber } from './units.ts'

const small: readonly number[] = [1 / 4, 1 / 2, 1]
const EVEN = 1e-6

export const stepServings = (current: number, base: number, direction: 1 | -1): number => {
  const size = base >= 8 ? 2 : 1
  const steps = (current - base) / size
  const near = direction === 1 ? Math.floor(steps + EVEN) + 1 : Math.ceil(steps - EVEN) - 1
  const grid = base + near * size

  if (direction === 1) {
    return small.find((value) => value > current + EVEN) ?? grid
  }

  return grid > 1 ? grid : (small.findLast((value) => value < current - EVEN) ?? current)
}

export const editableServings = (value: number, lang: Lang): string => {
  const text = String(Number(value.toPrecision(6)))

  return lang === 'sv' ? text.replace('.', ',') : text
}

export const formatServings = (value: number, lang: Lang): string =>
  formatFraction(value) ?? editableServings(value, lang)

export const parseServings = (text: string): number | undefined => {
  const value = parseNumber(text)

  return value === undefined || value <= 0 ? undefined : value
}
