import type { Ingredient, Quantity, ShoppingRow } from './types.ts'
import type { Lang } from './units.ts'

import { formatAmount, unitByAlias, unitById, unitLabel } from './units.ts'

type Written = Pick<
  Ingredient,
  'is_header' | 'text' | 'food' | 'amount' | 'amount_max' | 'unit' | 'note' | 'g_per_dl'
>

export interface GrottiIngredient {
  name: string
  amount?: number
  amount_max?: number
  unit?: string
  note?: string
  grams_per_dl?: number
}

const tidy = (amount: number): number => Number(amount.toFixed(6))

const given = (text: string | null): string | undefined => {
  const kept = text?.trim() ?? ''

  return kept === '' ? undefined : kept
}

export const batchesFor = (servings: number, base: number | null): number =>
  servings / (base === null || base === 0 ? 1 : base)

export const shoppingName = ({ is_header, food, text }: Written): string | undefined =>
  is_header ? undefined : given((given(food) ?? text).trim().slice(0, 200))

export const grottiIngredient = (row: Written, batches: number): GrottiIngredient | undefined => {
  const name = shoppingName(row)
  if (name === undefined) return undefined

  const unit = given(row.unit)
  const note = given(row.note)

  return {
    name,
    ...(row.amount === null ? {} : { amount: tidy(row.amount * batches) }),
    ...(row.amount_max === null ? {} : { amount_max: tidy(row.amount_max * batches) }),
    ...(unit === undefined ? {} : { unit }),
    ...(note === undefined ? {} : { note }),
    ...(row.g_per_dl === null || row.g_per_dl <= 0 ? {} : { grams_per_dl: row.g_per_dl }),
  }
}

export const wholeAmount = (row: Written, batches: number): Quantity | null => {
  const amount = row.amount_max ?? row.amount

  return amount === null ? null : { amount: tidy(amount * batches), unit: given(row.unit) ?? null }
}

export const startsOnList = ({ state }: Pick<ShoppingRow, 'state'>): boolean =>
  state === null || state === 'missing' || state === 'short'

export const quantityText = ({ amount, unit }: Quantity, lang: Lang): string => {
  const known = unit === null ? undefined : (unitById(unit) ?? unitByAlias(unit))
  const label = known === undefined ? (unit ?? '') : unitLabel(known.id, lang)
  const number = formatAmount(amount, known?.id ?? unit, lang)

  return label === '' ? number : `${number} ${label}`
}

const stateWords = {
  sv: {
    missing: 'Finns inte hemma',
    short: 'fattas',
    not_enough: 'Räcker inte',
    some: 'Finns hemma, oklart hur mycket',
    enough: 'Räcker',
    always: 'Finns alltid hemma',
    home: 'hemma',
  },
  en: {
    missing: 'Not at home',
    short: 'short',
    not_enough: 'Not enough',
    some: 'At home, but not how much',
    enough: 'Enough',
    always: 'Always at home',
    home: 'at home',
  },
} as const

export const atHomeText = (
  { state, at_home, places, to_add }: Pick<ShoppingRow, 'state' | 'at_home' | 'places' | 'to_add'>,
  lang: Lang,
): string => {
  if (state === null) return ''

  const words = stateWords[lang]
  const amounts = at_home.map((one) => quantityText(one, lang)).join(' + ')
  const home = amounts === '' ? '' : `${amounts} ${words.home}`
  const short = to_add === null ? words.not_enough : `${quantityText(to_add, lang)} ${words.short}`
  const parts = {
    missing: [words.missing],
    short: [short, home],
    some: [home === '' ? words.some : home],
    enough: [words.enough, home],
    always: [words.always],
  }[state]
  const text = parts.filter((part) => part !== '').join(', ')

  return places.length === 0 ? text : `${text} (${places.join(', ')})`
}
