import { foldText } from '@byggvir/shared'

export interface KnownName {
  name: string
  weight: number
}

export type KnownNames = ReadonlyMap<string, KnownName>

const SHORTEST = 4
const LONG = 8

export const editDistance = (from: string, to: string): number => {
  const a = [...from]
  const b = [...to]
  const rows = [b.map((_, index) => index + 1)]
  rows[0]?.unshift(0)

  a.forEach((letter, i) => {
    const above = rows[i] ?? []
    const row = [i + 1]
    b.forEach((other, j) => {
      const swapped = i > 0 && j > 0 && letter === b[j - 1] && a[i - 1] === other
      row.push(
        Math.min(
          (above[j + 1] ?? 0) + 1,
          (row[j] ?? 0) + 1,
          (above[j] ?? 0) + (letter === other ? 0 : 1),
          swapped ? (rows[i - 1]?.[j - 1] ?? 0) + 1 : Number.POSITIVE_INFINITY,
        ),
      )
    })
    rows.push(row)
  })

  return rows[a.length]?.[b.length] ?? 0
}

const endings = ['en', 'et', 'er', 'or', 'ar', 'na', 'es']

const isPlural = (one: string, many: string): boolean =>
  (one.endsWith('a') && many === `${one.slice(0, -1)}or`) ||
  (one.endsWith('e') && many === `${one.slice(0, -1)}ar`)

const isInflected = (word: string, known: string): boolean =>
  ['n', 's', ...endings].some((ending) => word === known + ending) ||
  endings.some((ending) => known === word + ending) ||
  isPlural(known, word) ||
  isPlural(word, known)

const isClose = (word: string, known: string, distance: number): boolean =>
  distance === 1 || (distance === 2 && Math.min(word.length, known.length) >= LONG && word[0] === known[0])

const nearest = (word: string, names: KnownNames): string | undefined => {
  if (word.length < SHORTEST) return undefined

  return [...names]
    .filter(([key]) => key.length >= SHORTEST && Math.abs(key.length - word.length) <= 2)
    .map(([key, { name, weight }]) => ({ key, name, weight, distance: editDistance(word, key) }))
    .filter(({ key, distance }) => isClose(word, key, distance))
    .toSorted((a, b) => a.distance - b.distance || b.weight - a.weight)[0]?.name
}

const isKnown = (word: string, names: KnownNames): boolean =>
  names.has(word) || (word.length >= SHORTEST && [...names.keys()].some((key) => isInflected(word, key)))

export interface Spelling {
  known: boolean
  suggestion: string | null
}

export const checkName = (name: string, names: KnownNames): Spelling => {
  const words = foldText(name).split(/\s+/)
  const tails = words.map((_, index) => words.slice(index).join(' '))
  if (tails.some((tail) => isKnown(tail, names))) return { known: true, suggestion: null }

  const whole = nearest(tails[0] ?? '', names)
  if (whole !== undefined) return { known: false, suggestion: whole }

  const last = words.length > 1 ? nearest(words.at(-1) ?? '', names) : undefined

  return {
    known: false,
    suggestion: last === undefined ? null : [...words.slice(0, -1), last].join(' '),
  }
}

export const casedLike = (suggestion: string, written: string): string => {
  const [first = ''] = written
  const [initial = '', ...rest] = foldText(suggestion)

  return first === first.toLowerCase() ? foldText(suggestion) : [initial.toUpperCase(), ...rest].join('')
}
