import type { Food, Lang, NutritionCheck, NutritionCheckGap } from '@byggvir/shared'

import { useState } from 'preact/hooks'

import type { Say } from '../strings.ts'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'
import { numberText, readNumber } from './food-source.tsx'

interface Props {
  check: NutritionCheck | undefined
  writing: string | undefined
  say: Say
  lang: Lang
  again: () => void
}

const change = async (name: string, patch: Record<string, unknown>): Promise<void> => {
  const { id } = await api.post<Food>('/api/foods', { name })
  await api.patch<Food>(`/api/foods/${id}`, patch)
}

const statusText = ({ nutrition }: NutritionCheck, say: Say, lang: Lang): string => {
  if (nutrition === null) return ''

  const values = nutrition.per_portion ?? nutrition.per_100_g
  const energy = `${numberText(Math.round(values.energy_kcal ?? 0), lang)} kcal ${say(nutrition.per_portion === null ? 'per_100_g' : 'per_portion')}`
  if (nutrition.state === 'incomplete') return say('status_incomplete')

  return `${say(nutrition.state === 'at_least' ? 'status_at_least' : 'status_complete')} ${energy}.`
}

interface RowProps {
  gap: NutritionCheckGap
  say: Say
  lang: Lang
  act: (patch: Record<string, unknown>) => void
}

const ValueRow = ({ gap, say, lang, act }: RowProps) => (
  <li>
    <span class="grow">
      {gap.food}
      {gap.inside.length === 0 ? null : (
        <span class="tagline">
          {say('hint_inside')} {gap.inside.join(', ')}
        </span>
      )}
      {gap.suggestion === null ? null : (
        <span class="tagline">
          {say('source_suggestion')}: {gap.suggestion.name}
          {gap.suggestion.energy_kcal === null
            ? ''
            : ` · ${numberText(gap.suggestion.energy_kcal, lang)} kcal`}
        </span>
      )}
    </span>
    {gap.suggestion === null ? null : (
      <button type="button" onClick={() => act({ nutrition_food_id: gap.suggestion?.id })}>
        {say('source_use')}
      </button>
    )}
    {gap.recipe === null ? null : (
      <button type="button" onClick={() => act({ recipe_id: gap.recipe?.id })}>
        {say('hint_made_with')} {gap.recipe.title}
      </button>
    )}
    <button type="button" onClick={() => act({ not_counted: true })}>
      {say('source_not_counted')}
    </button>
  </li>
)

const PieceRow = ({ gap, say, act }: RowProps) => {
  const [invalid, setInvalid] = useState(false)

  const read = (text: string) => {
    const weight = readNumber(text, 0.1, 20_000)
    setInvalid(weight === undefined)
    if (typeof weight === 'number') act({ g_per_piece: weight })
  }

  return (
    <li>
      <span class="grow">{gap.food}</span>
      <label class="weight">
        {say('piece_label')}
        <input
          type="text"
          inputMode="decimal"
          enterkeyhint="done"
          placeholder="?"
          aria-label={`${gap.food}, ${say('piece_label')}`}
          onChange={(event) => read(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            event.currentTarget.blur()
          }}
        />
        g
      </label>
      {invalid ? <p class="error">{say('number_invalid')}</p> : null}
    </li>
  )
}

export const NutritionHints = ({ check, writing, say, lang, again }: Props) => {
  const [failure, setFailure] = useState<unknown>()
  if (check === undefined || !check.available) return null

  const settled = check.gaps.filter((gap) => gap.text !== writing)

  const unvalued = settled.filter((gap) => gap.reason === 'no_values')
  const unweighed = settled.filter((gap) => gap.reason === 'no_weight')
  const actOn = (gap: NutritionCheckGap) => (patch: Record<string, unknown>) => {
    setFailure(undefined)
    change(gap.food, patch).then(again).catch(setFailure)
  }
  const status = writing === undefined ? statusText(check, say, lang) : ''

  return (
    <>
      {unvalued.length === 0 ? null : (
        <details>
          <summary class="help">
            {say('hint_no_nutrition')} <strong>{unvalued.map((gap) => gap.food).join(', ')}</strong>
          </summary>
          <p class="help">{say('hint_no_nutrition_help')}</p>
          <ul class="list foods">
            {unvalued.map((gap) => (
              <ValueRow key={gap.food} gap={gap} say={say} lang={lang} act={actOn(gap)} />
            ))}
          </ul>
        </details>
      )}
      {unweighed.length === 0 ? null : (
        <details>
          <summary class="help">
            {say('hint_no_piece')} <strong>{unweighed.map((gap) => gap.food).join(', ')}</strong>
          </summary>
          <p class="help">{say('hint_no_piece_help')}</p>
          <ul class="list foods">
            {unweighed.map((gap) => (
              <PieceRow key={gap.food} gap={gap} say={say} lang={lang} act={actOn(gap)} />
            ))}
          </ul>
        </details>
      )}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      {status === '' ? null : (
        <p class="help" role="status">
          {say('nutrition_edit')}: {status}
        </p>
      )}
    </>
  )
}
