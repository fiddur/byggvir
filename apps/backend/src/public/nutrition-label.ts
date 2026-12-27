import type { Lang, NutrientId, NutrientValues, Recipe, RecipeNutrition } from '@byggvir/shared'

import { nutrients, t } from '@byggvir/shared'

import type { Html } from './html.ts'

import { html } from './html.ts'

const SOURCE_URL = 'https://www.livsmedelsverket.se/livsmedelsdatabasen'
const SMALL_SHARE = 0.01
const NBSP = '\u00a0'

const amount = (value: number, lang: Lang): string =>
  value.toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-GB', {
    maximumFractionDigits: value >= 10 ? 0 : value >= 1 ? 1 : 2,
    useGrouping: value >= 10_000,
  })

const cell = (values: NutrientValues | null, id: NutrientId, prefix: string, lang: Lang): Html | '' => {
  const value = values?.[id]

  return values === null
    ? ''
    : html`<td>${value === undefined ? '–' : `${prefix}${amount(value, lang)}${NBSP}g`}</td>`
}

const pieces = (recipe: Recipe): boolean => recipe.servings_text?.trim().toLowerCase() === 'st'

const labelRows: readonly (readonly [NutrientId, boolean])[] = [
  ['fat', false],
  ['saturated_fat', true],
  ['monounsaturated_fat', true],
  ['polyunsaturated_fat', true],
  ['carbohydrate', false],
  ['sugars', true],
  ['fibre', false],
  ['protein', false],
  ['salt', false],
]

const byId = new Map(nutrients.map((entry) => [entry.id, entry] as const))

const mainTable = (lang: Lang, recipe: Recipe, held: RecipeNutrition): Html => {
  const least = (id: NutrientId) => (held.at_least.includes(id) ? `${t(lang, 'nutrition_at_least')} ` : '')
  const energy = (values: NutrientValues | null): Html | '' =>
    values === null
      ? ''
      : html`<td>
          ${`${amount(values.energy_kj ?? (values.energy_kcal ?? 0) * 4.184, lang)}${NBSP}kJ${NBSP}/`}
          ${`${amount(values.energy_kcal ?? 0, lang)}${NBSP}kcal`}
        </td>`

  return html`<table class="nutrition-table">
    <thead>
      <tr>
        <td></td>
        <th scope="col">${t(lang, 'per_100_g')}</th>
        ${held.per_portion === null ? '' : html`<th scope="col">${t(lang, pieces(recipe) ? 'per_piece' : 'per_portion')}</th>`}
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope="row">${byId.get('energy_kcal')?.name[lang]}</th>
        ${energy(held.per_100_g)}${energy(held.per_portion)}
      </tr>
      ${labelRows.map(([id, part]) => {
        const name = byId.get(id)?.name[lang] ?? id

        return html`<tr class="${part ? 'part' : ''}">
          <th scope="row">${part ? `${t(lang, 'of_which')} ${name.toLowerCase()}` : name}</th>
          ${cell(held.per_100_g, id, least(id), lang)}${cell(held.per_portion, id, least(id), lang)}
        </tr>`
      })}
    </tbody>
  </table>`
}

const micros = (lang: Lang, recipe: Recipe, held: RecipeNutrition): Html | '' => {
  const values = held.per_portion ?? held.per_100_g
  const listed = nutrients.flatMap((entry) => {
    const value = values[entry.id]

    return entry.daily_reference === null || value === undefined
      ? []
      : [{ ...entry, value, share: value / entry.daily_reference }]
  })
  const shown = listed.filter((entry) => entry.share >= SMALL_SHARE)
  const small = listed.filter((entry) => entry.share < SMALL_SHARE)
  if (shown.length === 0) return ''

  const basis = held.per_portion === null ? 'per_100_g' : pieces(recipe) ? 'per_piece' : 'per_portion'

  return html`<details class="nutrition-micros">
    <summary>${t(lang, 'nutrition_micros')}</summary>
    <table class="nutrition-table">
      <thead>
        <tr>
          <td></td>
          <th scope="col">${t(lang, basis)}</th>
          <th scope="col">${t(lang, 'nutrition_dri')}</th>
        </tr>
      </thead>
      <tbody>
        ${shown.map(
          (entry) =>
            html`<tr>
              <th scope="row">${entry.name[lang]}</th>
              <td>
                ${held.at_least.includes(entry.id) ? `${t(lang, 'nutrition_at_least')} ` : ''}${`${amount(entry.value, lang)}${NBSP}${entry.unit}`}
              </td>
              <td>${`${Math.round(entry.share * 100)}${NBSP}%`}</td>
            </tr>`,
        )}
      </tbody>
    </table>
    ${small.length === 0 ? '' : html`<p class="small">${t(lang, 'nutrition_small')}: ${small.map((entry) => entry.name[lang]).join(', ')}.</p>`}
  </details>`
}

const summaryLine = (lang: Lang, recipe: Recipe, held: RecipeNutrition, without: string[]): string => {
  const values = held.per_portion ?? held.per_100_g
  const heading =
    held.per_portion === null
      ? 'nutrition_for_100'
      : pieces(recipe)
        ? 'nutrition_for_piece'
        : 'nutrition_for_portion'
  const partial = held.state === 'at_least'
  const lacking =
    without.length > 3
      ? t(lang, 'nutrition_partial_some')
      : `${without.join(', ')} ${t(lang, 'nutrition_partial_lacks')}`
  const least = partial ? `${t(lang, 'nutrition_at_least')} ` : ''
  const marked = partial ? ` (${t(lang, 'nutrition_partial')}, ${lacking})` : ''
  const part = (id: NutrientId, unit: string) => `${amount(values[id] ?? 0, lang)} ${unit}`

  return `${t(lang, heading)}${marked}: ${least}${[
    part('energy_kcal', 'kcal'),
    part('fat', t(lang, 'nutrition_fat')),
    part('protein', t(lang, 'nutrition_protein')),
    part('carbohydrate', t(lang, 'nutrition_carbohydrate')),
  ].join(' · ')}`
}

const gaps = (lang: Lang, held: RecipeNutrition): Html => {
  const named = (reason: 'no_values' | 'no_weight') => [
    ...new Set(held.missing.filter((gap) => gap.reason === reason).map((gap) => gap.name)),
  ]
  const line = (key: 'nutrition_no_values' | 'nutrition_no_weight', names: string[]) =>
    names.length === 0 ? '' : html`<p><strong>${t(lang, key)}:</strong> ${names.join(', ')}</p>`

  return html`${line('nutrition_no_values', named('no_values'))}${line('nutrition_no_weight', named('no_weight'))}`
}

interface Viewer {
  lang: Lang
  signed_in: boolean
}

export const nutritionSection = ({ lang, signed_in }: Viewer, recipe: Recipe): Html | '' => {
  const held = recipe.nutrition
  if (held === null) return ''

  const fix = signed_in ? html`<a href="/app/foods?recipe=${recipe.id}">${t(lang, 'nutrition_fix')}</a>` : ''
  if (held.state === 'incomplete') {
    return signed_in
      ? html`<div class="nutrition hidden-nutrition">
          <p>${t(lang, 'nutrition_hidden')} ${fix}</p>
          ${gaps(lang, held)}
        </div>`
      : ''
  }

  const without = [...new Set(held.missing.map((gap) => gap.name))]
  const weight = `${t(lang, held.weight_basis === 'finished' ? 'nutrition_basis_finished' : 'nutrition_basis_ingredients')}, ${amount(Math.round(held.weight_g), lang)} g.`

  return html`<details class="nutrition">
    <summary>${summaryLine(lang, recipe, held, without)}</summary>
    ${
      held.state === 'at_least'
        ? html`<p class="partial">
            <strong>${t(lang, 'nutrition_partial_title')}</strong> ${t(lang, 'nutrition_without')}:
            ${without.join(', ')}.
          </p>`
        : ''
    }
    <div class="nutrition-body">${mainTable(lang, recipe, held)} ${micros(lang, recipe, held)}</div>
    ${without.length === 0 || held.state === 'at_least' ? '' : html`<p class="small">${t(lang, 'nutrition_without')}: ${without.join(', ')}.</p>`}
    <p class="small">
      ${weight} ${t(lang, 'nutrition_note')}
      <a href="${SOURCE_URL}" rel="noopener">Livsmedelsverkets livsmedelsdatabas</a>, CC BY 4.0. ${fix}
    </p>
  </details>`
}
