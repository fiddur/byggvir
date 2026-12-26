import type { AmountParts, Lang, UnitKind } from './units.ts'

import { formatAmount, formatQuantity, parseAmount, scaleNote, unitById, unitLabel } from './units.ts'

export const measureModes = ['both', 'written', 'weight', 'over', 'spoons', 'ml'] as const

export type MeasureMode = (typeof measureModes)[number]

export interface MeasureChoice {
  mode: MeasureMode
  limit: number
}

export const defaultMeasures: MeasureChoice = { mode: 'both', limit: 50 }

export const readMeasures = (text: string | undefined): MeasureChoice => {
  const [name, over] = (text ?? '').split('-')
  const limit = Number(over)

  return {
    mode: measureModes.find((mode) => mode === name) ?? defaultMeasures.mode,
    limit:
      over !== undefined && over !== '' && Number.isFinite(limit) && limit >= 0
        ? limit
        : defaultMeasures.limit,
  }
}

export const writeMeasures = ({ mode, limit }: MeasureChoice): string => `${mode}-${limit}`

export interface MeasuredRow extends AmountParts {
  note: string | null
  g_per_dl: number | null
}

interface Amount {
  low: number
  high: number | null
}

interface Pair extends AmountParts {
  about: boolean
}

const baseAmount = (parts: AmountParts): Amount | undefined => {
  const def = unitById(parts.unit)
  if (def === undefined || def.kind === 'count' || parts.amount === null) return undefined

  return {
    low: parts.amount * def.base,
    high: parts.amount_max === null ? null : parts.amount_max * def.base,
  }
}

const kindOf = (unit: string | null): UnitKind | undefined => unitById(unit)?.kind

const splitPair = (row: MeasuredRow): { pair: Pair | undefined; rest: string | null } => {
  const wanted = { weight: 'volume', volume: 'weight', count: undefined }[kindOf(row.unit) ?? 'count']
  if (wanted === undefined || row.amount === null || row.note === null) {
    return { pair: undefined, rest: row.note }
  }

  const parts = row.note.split(/,\s+/)
  const found = parts.map(parseAmount)
  const at = found.findIndex((entry) => entry !== undefined && kindOf(entry.unit) === wanted)
  const rest = parts.filter((_, index) => index !== at).join(', ')

  return { pair: found[at], rest: rest === '' ? null : rest }
}

const middle = ({ low, high }: Amount): number => (high === null ? low : (low + high) / 2)

const pairDensity = (row: MeasuredRow, pair: Pair | undefined): number | undefined => {
  const own = baseAmount(row)
  const other = pair === undefined ? undefined : baseAmount(pair)
  if (own === undefined || other === undefined || middle(own) === 0 || middle(other) === 0) return undefined

  const ratio = middle(own) / middle(other)

  return 100 * (kindOf(row.unit) === 'weight' ? ratio : 1 / ratio)
}

const times = ({ low, high }: Amount, factor: number): Amount => ({
  low: low * factor,
  high: high === null ? null : high * factor,
})

const inKind = (
  row: MeasuredRow,
  kind: 'weight' | 'volume',
  density: number | undefined,
): Amount | undefined => {
  const own = baseAmount(row)
  if (own === undefined || kindOf(row.unit) === kind) return own
  if (density === undefined) return undefined

  return times(own, kind === 'weight' ? density / 100 : 100 / density)
}

interface Shown {
  value: string
  unit: string
}

const weightOf = (grams: number, lang: Lang): Shown => {
  if (grams >= 1000) return { value: formatAmount(grams / 1000, 'kg', lang), unit: 'kg' }

  const step = grams < 10 ? 0.1 : grams < 200 ? 1 : 5

  return { value: formatAmount(Math.round(grams / step) * step, 'g', lang), unit: 'g' }
}

const mlOf = (ml: number, lang: Lang): Shown => {
  const step = ml < 10 ? 0.1 : ml < 50 ? 0.5 : ml < 200 ? 1 : 5

  return { value: formatAmount(Math.round(ml / step) * step, 'ml', lang), unit: 'ml' }
}

const thirds = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index).flatMap((whole) =>
    [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4].map((part) => whole + part),
  )
const halves = (from: number, to: number): number[] =>
  Array.from({ length: (to - from) * 2 + 1 }, (_, index) => from + index / 2)

const spoonSizes = (
  sizes: readonly { unit: string; base: number; sizes: number[] }[],
): { unit: string; size: number; ml: number }[] =>
  sizes.flatMap(({ unit, base, sizes: all }) => all.map((size) => ({ unit, size, ml: size * base })))

const plainSpoons = spoonSizes([
  { unit: 'dl', base: 100, sizes: [1 / 2, 2 / 3, 3 / 4, ...thirds(1, 9), ...halves(10, 20)] },
  { unit: 'msk', base: 15, sizes: halves(1, 6) },
  { unit: 'tsk', base: 5, sizes: halves(0.5, 2.5) },
  { unit: 'krm', base: 1, sizes: halves(0.5, 4) },
])
const fineSpoons = spoonSizes([
  { unit: 'msk', base: 15, sizes: thirds(1, 6) },
  { unit: 'tsk', base: 5, sizes: thirds(1, 2) },
  { unit: 'krm', base: 1, sizes: [1 / 8, 1 / 4, 1 / 3, ...halves(0.5, 4)] },
])

const CLOSE = 0.04

const spoonsOf = (ml: number, lang: Lang): Shown => {
  if (ml >= 2000) return { value: formatAmount(ml / 1000, 'l', lang), unit: 'l' }

  const off = (spoon: { ml: number }): number => Math.abs(spoon.ml - ml) / ml
  const nearest = (sizes: typeof plainSpoons) =>
    sizes.reduce((best, spoon) => (off(spoon) < off(best) - 1e-9 ? spoon : best))
  const close = ['dl', 'msk', 'tsk', 'krm']
    .map((unit) => nearest(plainSpoons.filter((spoon) => spoon.unit === unit)))
    .find((spoon) => off(spoon) <= CLOSE)
  if (close === undefined && ml >= 100) {
    return { value: formatAmount(Math.round(ml / 10) / 10, 'dl', lang), unit: 'dl' }
  }

  const { unit, size } = close ?? nearest([...plainSpoons, ...fineSpoons])

  return { value: formatAmount(size, unit, lang), unit }
}

const formatRange = (
  { low, high }: Amount,
  format: (value: number, lang: Lang) => Shown,
  lang: Lang,
): string => {
  const from = format(low, lang)
  const to = high === null ? from : format(high, lang)
  const last = `${to.value} ${unitLabel(to.unit, lang)}`
  if (from.value === to.value && from.unit === to.unit) return last

  return from.unit === to.unit
    ? `${from.value}–${last}`
    : `${from.value} ${unitLabel(from.unit, lang)}–${last}`
}

export interface ShownMeasures {
  quantity: string
  also: string
  note: string
  estimated: boolean
}

const metricWeights = ['g', 'hg', 'kg']
const metricSpoons = ['krm', 'tsk', 'msk', 'dl', 'l']

interface Reading {
  row: MeasuredRow
  pair: Pair | undefined
  density: number | undefined
  factor: number
  lang: Lang
}

const asWeight = ({ row, pair, density, factor, lang }: Reading): string | undefined => {
  const held = [row, pair].find((parts) => metricWeights.includes(parts?.unit ?? ''))
  if (held !== undefined) return formatQuantity(held, factor, lang)

  const amount = inKind(row, 'weight', density)

  return amount === undefined ? undefined : formatRange(times(amount, factor), weightOf, lang)
}

const asSpoons = ({ row, pair, density, factor, lang }: Reading): string | undefined => {
  const held = [row, pair].find((parts) => metricSpoons.includes(parts?.unit ?? ''))
  if (held !== undefined && factor === 1) return formatQuantity(held, factor, lang)

  const amount = inKind(row, 'volume', density)

  return amount === undefined ? undefined : formatRange(times(amount, factor), spoonsOf, lang)
}

const asMl = ({ row, density, factor, lang }: Reading): string | undefined => {
  const amount = inKind(row, 'volume', density)

  return amount === undefined ? undefined : formatRange(times(amount, factor), mlOf, lang)
}

const aboveOrBelow = (reading: Reading, limit: number): string | undefined => {
  const grams = inKind(reading.row, 'weight', reading.density)
  if (grams === undefined) return undefined

  return middle(grams) * reading.factor > limit ? asWeight(reading) : asSpoons(reading)
}

const otherMeasure = (reading: Reading): string | undefined => {
  const { row, pair, density, factor, lang } = reading
  if (pair !== undefined) {
    const about = pair.about ? `${lang === 'sv' ? 'ca' : 'about'} ` : ''

    return `${about}${formatQuantity(pair, factor, lang)}`
  }
  if (density === undefined) return undefined

  return kindOf(row.unit) === 'weight' ? asSpoons(reading) : asWeight(reading)
}

const chosen = (reading: Reading, { mode, limit }: MeasureChoice): string | undefined => {
  if (mode === 'weight') return asWeight(reading)
  if (mode === 'over') return aboveOrBelow(reading, limit)

  return mode === 'ml' ? asMl(reading) : asSpoons(reading)
}

const isMeasured = (row: MeasuredRow): boolean =>
  (row.amount ?? 0) > 0 && ['weight', 'volume'].includes(kindOf(row.unit) ?? '')

export const showMeasures = (
  row: MeasuredRow,
  factor: number,
  choice: MeasureChoice,
  lang: Lang,
): ShownMeasures => {
  const scaled = (note: string | null): string =>
    note === null ? '' : scaleNote(note, factor, row.unit, lang)
  const quantity = formatQuantity(row, factor, lang)
  const written = { quantity, also: '', note: scaled(row.note), estimated: false }
  if (choice.mode === 'written' || !isMeasured(row)) return written

  const { pair, rest } = splitPair(row)
  const known = pairDensity(row, pair)
  const reading = { row, pair, density: known ?? row.g_per_dl ?? undefined, factor, lang }
  const guessed = known === undefined && reading.density !== undefined

  if (choice.mode === 'both') {
    const also = otherMeasure(reading) ?? ''

    return { quantity, also, note: scaled(rest), estimated: guessed && also !== '' }
  }

  const shown = chosen(reading, choice)
  if (shown === undefined) return written

  const own = kindOf(parseAmount(shown)?.unit ?? null) === kindOf(row.unit)

  return { quantity: shown, also: '', note: scaled(rest), estimated: guessed && !own }
}

const PINCH_G = 0.4
const SPOON_ML = 15
const SPOON_G_PER_DL = 60

export type RowWeight = { grams: number } | 'no_amount' | 'no_weight'

export const rowWeight = (row: MeasuredRow, g_per_piece: number | null): RowWeight => {
  if (row.amount === null || row.amount <= 0) return 'no_amount'

  const count = middle({ low: row.amount, high: row.amount_max })
  if (row.unit === 'nypa') return { grams: count * PINCH_G }
  if (!isMeasured(row)) return g_per_piece === null ? 'no_weight' : { grams: count * g_per_piece }

  const { pair } = splitPair(row)
  const weight = inKind(row, 'weight', pairDensity(row, pair) ?? row.g_per_dl ?? undefined)
  if (weight !== undefined) return { grams: middle(weight) }

  const volume = baseAmount(row)

  return volume !== undefined && middle(volume) <= SPOON_ML
    ? { grams: (middle(volume) * SPOON_G_PER_DL) / 100 }
    : 'no_weight'
}

const FAR = 1.4

export const measureConflict = (row: MeasuredRow, lang: Lang): string | undefined => {
  const { pair } = splitPair(row)
  const written = pairDensity(row, pair)
  if (pair === undefined || written === undefined || row.g_per_dl === null) return undefined
  if (Math.max(written / row.g_per_dl, row.g_per_dl / written) < FAR) return undefined

  const volume = kindOf(row.unit) === 'volume' ? row : pair
  const amount = baseAmount(volume)
  if (amount === undefined) return undefined

  const usual = formatRange(times(amount, row.g_per_dl / 100), weightOf, lang)

  return `${formatQuantity(volume, 1, lang)} ≈ ${usual}`
}

export const measureText = {
  also: (also: string): string => (also === '' ? '' : ` (${also})`),
  note: (note: string): string => (note === '' ? '' : `, ${note}`),
}

export const MEASURES_COOKIE = 'byggvir_measures'
