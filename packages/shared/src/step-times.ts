import { NUMBER, parseNumber } from './units.ts'

const words: Record<string, number> = {
  'en och en halv': 1.5,
  'en halv': 0.5,
  'half an': 0.5,
  en: 1,
  ett: 1,
  an: 1,
  one: 1,
  två: 2,
  two: 2,
  tre: 3,
  three: 3,
  fyra: 4,
  four: 4,
  fem: 5,
  five: 5,
  sex: 6,
  six: 6,
  åtta: 8,
  eight: 8,
  tio: 10,
  ten: 10,
  tolv: 12,
  twelve: 12,
  femton: 15,
  fifteen: 15,
  tjugo: 20,
  twenty: 20,
  trettio: 30,
  thirty: 30,
}

const HALF_HOUR = 'halvtimm(?:es?|ar)'
const QUARTER = String.raw`kvart(?!\s+(?:liter|l|dl|kilo|kg)(?!\p{L}))`
const HOUR = 'timm(?:es?|ars?)|tim|hours?|hrs?|h'
const MINUTE = 'minut(?:ers|er|s)?|minutes?|mins?'
const SECOND = 'sekund(?:ers|er)?|sek|seconds?|secs?'
const COUNT = `(?:${NUMBER}|(?:${Object.keys(words).join('|')})(?=\\s))`
const END = String.raw`(?!\p{L}|\d)`

const timePattern = (): RegExp =>
  new RegExp(
    String.raw`(?<![\p{L}\d.,:/])(${COUNT})(?:\s*(?:-|–|—|till|to|eller|or)\s*(${COUNT}))?\??\s*-?\s*(${HALF_HOUR}|${QUARTER}|${HOUR}|${MINUTE}|${SECOND})${END}` +
      String.raw`(?:\s*(?:och\s+|and\s+)?(${COUNT})\s*(${QUARTER}|${MINUTE}|${SECOND})${END})?`,
    'giu',
  )

const unitPattern = (names: string): RegExp => new RegExp(`^(?:${names})$`, 'iu')
const unitSeconds: readonly (readonly [RegExp, number])[] = [
  [unitPattern(HALF_HOUR), 1800],
  [/^kvart$/i, 900],
  [unitPattern(HOUR), 3600],
  [unitPattern(MINUTE), 60],
  [unitPattern(SECOND), 1],
]

const secondsPer = (unit: string): number => unitSeconds.find(([pattern]) => pattern.test(unit))?.[1] ?? 0

const countOf = (text: string): number =>
  words[text.toLowerCase().replaceAll(/\s+/g, ' ')] ?? parseNumber(text) ?? 0

export const LONGEST_TIMER = 24 * 3600

export interface TextPart {
  text: string
  seconds: number | null
}

export const splitTimes = (text: string): TextPart[] => {
  const parts: TextPart[] = []
  let from = 0

  const pattern = timePattern()

  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    const [whole, first = '', second, unit = '', extra, extraUnit] = match
    const size = secondsPer(unit)
    const extraSize = extraUnit === undefined ? 0 : secondsPer(extraUnit)
    const joined = extra !== undefined && extraSize < size
    const shown =
      extra === undefined || joined
        ? whole
        : whole.slice(0, whole.lastIndexOf(extra)).replace(/\s*(?:och|and)?\s*$/i, '')
    pattern.lastIndex = match.index + shown.length
    const least = second === undefined ? countOf(first) : Math.min(countOf(first), countOf(second))
    const seconds = Math.round(least * size + (joined ? countOf(extra) * extraSize : 0))
    if (seconds <= 0 || seconds > LONGEST_TIMER) continue

    if (match.index > from) parts.push({ text: text.slice(from, match.index), seconds: null })
    parts.push({ text: shown, seconds })
    from = match.index + shown.length
  }

  if (from < text.length) parts.push({ text: text.slice(from), seconds: null })

  return parts
}
