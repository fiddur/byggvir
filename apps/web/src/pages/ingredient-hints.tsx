import type { Food, IngredientHint, NutritionCheck, Recipe } from '@byggvir/shared'
import type { IngredientInput } from '@byggvir/shared/schemas'

import { useEffect, useRef, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'
import type { Say } from '../strings.ts'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'
import { readWeight } from './foods.tsx'
import { NutritionHints } from './nutrition-hints.tsx'

const PAUSE = 500
const AFTER_LEAVING = 300

export const lineAt = (text: string, position: number): string => {
  const from = text.lastIndexOf('\n', position - 1) + 1
  const to = text.indexOf('\n', position)

  return text.slice(from, to === -1 ? undefined : to).trim()
}

export const useWritingLine = () => {
  const [line, setLine] = useState<string>()
  const leaving = useRef<number>()
  const follow = (event: { currentTarget: HTMLTextAreaElement }) => {
    clearTimeout(leaving.current)
    setLine(lineAt(event.currentTarget.value, event.currentTarget.selectionStart))
  }

  useEffect(() => () => clearTimeout(leaving.current), [])

  return {
    line,
    follow: {
      onFocus: follow,
      onKeyUp: follow,
      onClick: follow,
      onBlur: () => {
        clearTimeout(leaving.current)
        leaving.current = window.setTimeout(() => setLine(undefined), AFTER_LEAVING)
      },
    },
  }
}

interface Portions {
  servings: number | null
  finished_weight_g: number | null
}

const useHints = (rows: IngredientInput[], recipeId: string | undefined, portions: Portions) => {
  const [hints, setHints] = useState<IngredientHint[]>([])
  const [nutrition, setNutrition] = useState<NutritionCheck>()
  const [round, setRound] = useState(0)
  const asking = { ingredients: rows, recipe_id: recipeId, ...portions }
  const asked = JSON.stringify(asking)

  useEffect(() => {
    if (rows.length === 0) {
      setHints([])
      setNutrition(undefined)
      return
    }

    let current = true
    const timer = setTimeout(() => {
      api
        .post<{ hints: IngredientHint[]; nutrition: NutritionCheck }>('/api/foods/check', asking)
        .then((answer) => {
          if (!current) return
          setHints(answer.hints)
          setNutrition(answer.nutrition)
        })
        .catch(() => {
          if (current) setHints([])
        })
    }, PAUSE)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [asked, round])

  return { hints, nutrition, again: () => setRound((count) => count + 1) }
}

const onePerFood = (hints: IngredientHint[]): IngredientHint[] => [
  ...new Map(hints.map((hint) => [hint.food.toLowerCase(), hint])).values(),
]

interface WeightProps {
  food: string
  say: Say
  save: (g_per_dl: number) => Promise<void>
}

const WeightRow = ({ food, say, save }: WeightProps) => {
  const [failure, setFailure] = useState<unknown>()

  const read = async (text: string) => {
    setFailure(undefined)
    try {
      const weight = readWeight(text)
      if (weight === undefined) throw { error: 'weight_invalid' }
      if (weight !== null) await save(weight)
    } catch (caught) {
      setFailure(caught)
    }
  }

  return (
    <li>
      <span class="grow">{food}</span>
      <label class="weight">
        1 dl =
        <input
          type="text"
          inputMode="decimal"
          enterkeyhint="done"
          placeholder="?"
          aria-label={`${food}, ${say('weight_label')}`}
          onChange={(event) => void read(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            event.currentTarget.blur()
          }}
        />
        g
      </label>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </li>
  )
}

interface Props extends Pick<Shared, 'say' | 'lang'> {
  portions: Portions
  rows: IngredientInput[]
  recipe: Recipe | undefined
  writing: string | undefined
  correct: (line: string, corrected: string) => void
}

export const IngredientHints = ({ say, lang, rows, recipe, writing, portions, correct }: Props) => {
  const { hints, nutrition, again } = useHints(rows, recipe?.id, portions)
  const [failure, setFailure] = useState<unknown>()

  const written = new Set(rows.map((row) => row.text))
  const current = hints.filter((hint) => written.has(hint.text) && hint.text !== writing)
  const misspelled = onePerFood(current.filter((hint) => hint.corrected !== null))
  const added = onePerFood(current.filter((hint) => hint.is_new))
  const unweighed = onePerFood(current.filter((hint) => hint.needs_weight))

  const keep = async (name: string, g_per_dl?: number) => {
    await api.post<Food>('/api/foods', { name, ...(g_per_dl === undefined ? {} : { g_per_dl }) })
    again()
  }

  const correctAll = (food: string) => {
    for (const hint of current) {
      if (hint.corrected !== null && hint.food.toLowerCase() === food.toLowerCase()) {
        correct(hint.text, hint.corrected)
      }
    }
  }

  return (
    <div class="ingredient-hints" aria-live="polite">
      {misspelled.map(({ food, suggestion }) => (
        <div class="misspelled" key={food}>
          <span class="grow">
            <strong>{food}</strong>: {say('did_you_mean')} <strong>{suggestion}</strong>?
          </span>
          <span class="choices">
            <button type="button" class="primary" onClick={() => correctAll(food)}>
              {say('correct_it')}
            </button>
            <button
              type="button"
              onClick={() => {
                setFailure(undefined)
                keep(food).catch(setFailure)
              }}
            >
              {say('it_is_right')}
            </button>
          </span>
        </div>
      ))}
      {added.length === 0 ? null : (
        <p class="help">
          {say('new_foods')} <strong>{added.map(({ food }) => food).join(', ')}</strong>.{' '}
          {say('new_foods_help')}
        </p>
      )}
      {unweighed.length === 0 ? null : (
        <details>
          <summary class="help">
            {say('no_weight')} <strong>{unweighed.map(({ food }) => food).join(', ')}</strong>
          </summary>
          <p class="help">{say('no_weight_help')}</p>
          <ul class="list foods">
            {unweighed.map(({ food }) => (
              <WeightRow key={food} food={food} say={say} save={(weight) => keep(food, weight)} />
            ))}
          </ul>
        </details>
      )}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <NutritionHints check={nutrition} writing={writing} say={say} lang={lang} again={again} />
    </div>
  )
}
