export type UnitKind = 'volume' | 'weight' | 'count'

export interface UnitDef {
  id: string
  kind: UnitKind
  base: number
  sv: string
  en: string
  aliases: readonly string[]
  fractions: boolean
}

const unit = (
  id: string,
  kind: UnitKind,
  base: number,
  sv: string,
  en: string,
  aliases: readonly string[],
  fractions = false,
): UnitDef => ({ id, kind, base, sv, en, aliases, fractions })

export const units: readonly UnitDef[] = [
  unit('krm', 'volume', 1, 'krm', 'ml', ['krm', 'kryddmått'], true),
  unit('tsk', 'volume', 5, 'tsk', 'tsp', ['tsk', 'tesked', 'teskedar'], true),
  unit('msk', 'volume', 15, 'msk', 'tbsp', ['msk', 'matsked', 'matskedar'], true),
  unit('ml', 'volume', 1, 'ml', 'ml', ['ml', 'milliliter']),
  unit('cl', 'volume', 10, 'cl', 'cl', ['cl', 'centiliter']),
  unit('dl', 'volume', 100, 'dl', 'dl', ['dl', 'deciliter'], true),
  unit('l', 'volume', 1000, 'l', 'l', ['l', 'liter', 'litre', 'liters', 'litres'], true),
  unit('tsp', 'volume', 4.93, 'tsp', 'tsp', ['tsp', 'teaspoon', 'teaspoons'], true),
  unit('tbsp', 'volume', 14.79, 'tbsp', 'tbsp', ['tbsp', 'tbs', 'tablespoon', 'tablespoons'], true),
  unit('cup', 'volume', 236.6, 'cup', 'cup', ['cup', 'cups'], true),
  unit('floz', 'volume', 29.57, 'fl oz', 'fl oz', ['floz', 'fl oz', 'fluid ounce', 'fluid ounces']),
  unit('g', 'weight', 1, 'g', 'g', ['g', 'gram', 'grams', 'gr']),
  unit('hg', 'weight', 100, 'hg', 'hg', ['hg', 'hekto']),
  unit('kg', 'weight', 1000, 'kg', 'kg', ['kg', 'kilo', 'kilogram', 'kilograms']),
  unit('oz', 'weight', 28.35, 'oz', 'oz', ['oz', 'ounce', 'ounces']),
  unit('lb', 'weight', 453.6, 'lb', 'lb', ['lb', 'lbs', 'pound', 'pounds']),
  unit('st', 'count', 1, 'st', 'pcs', ['st', 'styck', 'stycken', 'pc', 'pcs', 'piece', 'pieces']),
  unit('nypa', 'count', 1, 'nypa', 'pinch', ['nypa', 'nypor', 'pinch', 'pinches']),
  unit('klyfta', 'count', 1, 'klyfta', 'clove', ['klyfta', 'klyftor', 'clove', 'cloves']),
  unit('burk', 'count', 1, 'burk', 'can', ['burk', 'burkar', 'can', 'cans', 'tin', 'tins']),
  unit('paket', 'count', 1, 'paket', 'packet', ['paket', 'pkt', 'förp', 'förpackning', 'packet', 'packets']),
  unit('knippe', 'count', 1, 'knippe', 'bunch', ['knippe', 'knippa', 'bunch', 'bunches']),
  unit('skiva', 'count', 1, 'skiva', 'slice', ['skiva', 'skivor', 'slice', 'slices']),
  unit('sats', 'count', 1, 'sats', 'batch', ['sats', 'satser', 'batch', 'batches']),
  unit('portion', 'count', 1, 'port', 'serving', ['portion', 'portioner', 'serving', 'servings']),
]

const byAlias = new Map(units.flatMap((def) => def.aliases.map((alias) => [alias, def] as const)))
const byId = new Map(units.map((def) => [def.id, def] as const))

export const unitById = (id: string | null | undefined): UnitDef | undefined =>
  id === null || id === undefined ? undefined : byId.get(id)

export const unitByAlias = (word: string): UnitDef | undefined =>
  byAlias.get(word.toLowerCase().replace(/\.$/, ''))

export type Lang = 'sv' | 'en'

export const unitLabel = (id: string | null | undefined, lang: Lang): string => {
  const def = unitById(id)
  if (def === undefined) return id ?? ''

  return lang === 'sv' ? def.sv : def.en
}

const glyphs: Record<string, number> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅛': 1 / 8,
}

export const NUMBER = String.raw`(?:\d+\/\d+|\d+(?:[.,]\d+)?(?:\s+\d+\/\d+|\s*[½⅓⅔¼¾⅛])?|[½⅓⅔¼¾⅛])`
const AMOUNT = new RegExp(
  String.raw`^(?:ca\.?\s+|about\s+)?(${NUMBER})(?:\s*(?:-|–|—|to|till)\s*(${NUMBER}))?\s*`,
  'i',
)

const fraction = (text: string): number => {
  const [over, under] = text.split('/').map(Number)
  if (over === undefined || under === undefined || under === 0) return Number.NaN

  return over / under
}

export const parseNumber = (text: string): number | undefined => {
  const trimmed = text.trim()
  const glyph = [...trimmed].find((letter) => letter in glyphs)

  const value =
    glyph !== undefined
      ? Number((trimmed.replace(glyph, '').trim() || '0').replace(',', '.')) + (glyphs[glyph] ?? 0)
      : /\s/.test(trimmed)
        ? trimmed
            .split(/\s+/)
            .reduce((sum, part) => sum + (part.includes('/') ? fraction(part) : Number(part)), 0)
        : trimmed.includes('/')
          ? fraction(trimmed)
          : Number(trimmed.replace(',', '.'))

  return Number.isFinite(value) ? value : undefined
}

export interface ParsedIngredient {
  is_header: boolean
  amount: number | null
  amount_max: number | null
  unit: string | null
  food: string | null
  note: string | null
}

const header = (text: string): ParsedIngredient => ({
  is_header: true,
  amount: null,
  amount_max: null,
  unit: null,
  food: text,
  note: null,
})

const splitNote = (rest: string): { food: string | null; note: string | null } => {
  const at = rest.search(/,|\s\(/)
  if (at === -1) return { food: rest === '' ? null : rest, note: null }

  const food = rest.slice(0, at).trim()
  const note = rest
    .slice(at)
    .replace(/^,\s*/, '')
    .replace(/^\s*\((.*)\)\s*$/, '$1')
    .trim()

  return { food: food === '' ? null : food, note: note === '' ? null : note }
}

const twoWordUnit = (rest: string): { def: UnitDef; after: string } | undefined => {
  const match = /^(\S+\s+\S+)\s*(.*)$/.exec(rest)
  const def = match?.[1] === undefined ? undefined : unitByAlias(match[1])

  return def === undefined || match?.[2] === undefined ? undefined : { def, after: match[2] }
}

const oneWordUnit = (rest: string): { def: UnitDef; after: string } | undefined => {
  const match = /^(\S+)\s+(.*)$/.exec(rest)
  const def = match?.[1] === undefined ? undefined : unitByAlias(match[1])

  return def === undefined || match?.[2] === undefined ? undefined : { def, after: match[2] }
}

export const parseIngredientLine = (line: string): ParsedIngredient => {
  const text = line.trim()
  if (text.startsWith('#')) return header(text.replace(/^#+\s*/, ''))
  if (text.endsWith(':') && !/\d/.test(text)) return header(text.slice(0, -1).trim())

  const amounts = AMOUNT.exec(text)
  const amount = amounts?.[1] === undefined ? undefined : parseNumber(amounts[1])
  if (amounts === null || amount === undefined) {
    return { is_header: false, amount: null, amount_max: null, unit: null, ...splitNote(text) }
  }

  const upper = amounts[2] === undefined ? undefined : parseNumber(amounts[2])
  const rest = text.slice(amounts[0].length)
  const found = twoWordUnit(rest) ?? oneWordUnit(rest)

  return {
    is_header: false,
    amount,
    amount_max: upper ?? null,
    unit: found?.def.id ?? null,
    ...splitNote(found?.after ?? rest),
  }
}

export const parseAmount = (text: string): (AmountParts & { about: boolean }) | undefined => {
  const match = AMOUNT.exec(text.trim())
  const amount = match?.[1] === undefined ? undefined : parseNumber(match[1])
  if (match === null || amount === undefined) return undefined

  const def = unitByAlias(text.trim().slice(match[0].length))
  const upper = match[2] === undefined ? undefined : parseNumber(match[2])

  return def === undefined
    ? undefined
    : { amount, amount_max: upper ?? null, unit: def.id, about: /^(?:ca|about)/i.test(match[0]) }
}

const shown: readonly (readonly [number, string])[] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
]

const decimal = (value: number, lang: Lang): string => {
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  const text = String(Number(value.toFixed(digits)))

  return lang === 'sv' ? text.replace('.', ',') : text
}

const asFraction = (value: number): string | undefined => {
  const whole = Math.floor(value + 1e-9)
  const part = value - whole
  if (part < 0.04) return whole === 0 ? undefined : String(whole)
  if (part > 0.96) return String(whole + 1)

  const near = shown.find(([size]) => Math.abs(size - part) < 0.035)
  if (near === undefined) return undefined

  return whole === 0 ? near[1] : `${whole}${near[1]}`
}

export const formatFraction = (value: number): string | undefined => {
  const whole = Math.floor(value + 1e-6)
  const part = value - whole
  if (Math.abs(part) < 1e-6) return String(whole)

  const exact = shown.find(([size]) => Math.abs(size - part) < 1e-6)
  if (exact === undefined) return undefined

  return whole === 0 ? exact[1] : `${whole}${exact[1]}`
}

export const formatAmount = (value: number, unitId: string | null, lang: Lang): string => {
  const def = unitById(unitId)
  const fractions = def === undefined ? value < 20 : def.fractions

  return (fractions ? asFraction(value) : undefined) ?? decimal(value, lang)
}

export interface AmountParts {
  amount: number | null
  amount_max: number | null
  unit: string | null
}

export const formatQuantity = (parts: AmountParts, factor: number, lang: Lang): string => {
  if (parts.amount === null) return ''

  const low = formatAmount(parts.amount * factor, parts.unit, lang)
  const range =
    parts.amount_max === null ? low : `${low}–${formatAmount(parts.amount_max * factor, parts.unit, lang)}`
  const label = unitLabel(parts.unit, lang)

  return label === '' ? range : `${range} ${label}`
}

const measureWords = units
  .filter((def) => def.kind !== 'count')
  .flatMap((def) => def.aliases)
  .toSorted((a, b) => b.length - a.length)
  .join('|')

const MEASURE = new RegExp(
  String.raw`(?<![\p{L}\d.,/]|\d\s|(?:^|[^\p{L}])(?:à|á|a|per|varje|each)\s+)` +
    String.raw`(${NUMBER})(?:(\s*(?:-|–|—|to|till)\s*)(${NUMBER}))?(\s*)(${measureWords})` +
    String.raw`(?![\p{L}\d/]|-\p{L}|\.?\s*(?:/|per|vardera|styck|st|each)(?!\p{L}))`,
  'giu',
)

const packages: readonly (string | null)[] = ['burk', 'paket']

export const scaleNote = (note: string, factor: number, unitId: string | null, lang: Lang): string => {
  if (factor === 1 || packages.includes(unitId)) return note

  return note.replaceAll(
    MEASURE,
    (
      whole: string,
      low: string,
      between: string | undefined,
      high: string | undefined,
      gap: string,
      word: string,
    ) => {
      const id = unitByAlias(word)?.id ?? null
      const from = parseNumber(low)
      const to = high === undefined ? undefined : parseNumber(high)
      if (from === undefined || (high !== undefined && to === undefined)) return whole

      const upper = to === undefined ? '' : `${between ?? '–'}${formatAmount(to * factor, id, lang)}`

      return `${formatAmount(from * factor, id, lang)}${upper}${gap}${word}`
    },
  )
}
