import type { Food, FoodDetail, Lang, NutrientId, NutritionFoodHit, RecipeSummary } from '@byggvir/shared'

import { nutrients } from '@byggvir/shared'
import { useEffect, useState } from 'preact/hooks'

import type { Say } from '../strings.ts'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

const labelled: readonly NutrientId[] = [
  'energy_kcal',
  'fat',
  'saturated_fat',
  'carbohydrate',
  'sugars',
  'fibre',
  'protein',
  'salt',
]

const fields = nutrients.filter((entry) => labelled.includes(entry.id))

export const numberText = (value: number | null | undefined, lang: Lang): string =>
  value === null || value === undefined
    ? ''
    : String(Math.round(value * 100) / 100).replace('.', lang === 'sv' ? ',' : '.')

export const readNumber = (text: string, least: number, most: number): number | null | undefined => {
  const typed = text
    .trim()
    .replace(/\s*(?:g|kcal)$/i, '')
    .replace(',', '.')
  if (typed === '') return null

  const value = Number(typed)

  return value >= least && value <= most ? value : undefined
}

export const sourceText = (food: Food, say: Say, lang: Lang): string => {
  const energy = food.energy_kcal === null ? '' : ` · ${numberText(food.energy_kcal, lang)} kcal`
  if (food.nutrition_source === 'not_counted') return say('nutrition_not_counted')
  if (food.nutrition_source === 'base_food') {
    return `${say('nutrition_builds_on')} ${food.base_food?.name ?? ''}${energy}`
  }
  if (food.nutrition_source === 'recipe') {
    return `${say('nutrition_made_with')} ${food.recipe?.title ?? ''}${energy}`
  }
  if (food.nutrition_source === 'own') return `${say('nutrition_own_only')}${energy}`

  return food.nutrition_food === null ? say('nutrition_missing') : `${food.nutrition_food.name}${energy}`
}

type Patch = Record<string, unknown>

interface PartProps {
  food: FoodDetail
  say: Say
  lang: Lang
  send: (patch: Patch) => void
}

const Hits = ({ hits, say, lang, send }: Omit<PartProps, 'food'> & { hits: NutritionFoodHit[] }) => (
  <ul class="list hits">
    {hits.map((hit) => (
      <li key={hit.id}>
        <span class="grow">
          {hit.name}
          <span class="tagline">
            {hit.energy_kcal === null ? '' : `${numberText(hit.energy_kcal, lang)} kcal ${say('per_100_g')}`}
          </span>
        </span>
        <button type="button" onClick={() => send({ nutrition_food_id: hit.id })}>
          {say('source_use')}
        </button>
      </li>
    ))}
  </ul>
)

const Search = ({ food, say, lang, send }: PartProps) => {
  const [q, setQ] = useState(food.name)
  const [hits, setHits] = useState<NutritionFoodHit[]>()

  useEffect(() => {
    const wanted = q.trim()
    if (wanted === '') return setHits(undefined)

    const timer = setTimeout(() => {
      void api
        .get<{ foods: NutritionFoodHit[] }>(`/api/nutrition/foods?limit=8&q=${encodeURIComponent(wanted)}`)
        .then((answer) => setHits(answer.foods))
        .catch(() => setHits([]))
    }, 250)

    return () => clearTimeout(timer)
  }, [q])

  return (
    <div class="stack">
      <label>
        {say('source_search')}
        <input type="search" value={q} onInput={(event) => setQ(event.currentTarget.value)} />
      </label>
      {hits === undefined ? null : hits.length === 0 ? (
        <p class="help">{say('source_no_hits')}</p>
      ) : (
        <Hits hits={hits} say={say} lang={lang} send={send} />
      )}
    </div>
  )
}

const Base = ({ food, say, send, others }: PartProps & { others: Food[] }) => {
  const [chosen, setChosen] = useState(food.base_food?.id ?? '')

  return (
    <div class="stack">
      <label>
        {say('source_base')}
        <select value={chosen} onChange={(event) => setChosen(event.currentTarget.value)}>
          <option value="">{say('source_base_none')}</option>
          {others
            .filter((other) => other.id !== food.id)
            .map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
        </select>
      </label>
      <p class="help">{say('source_base_help')}</p>
      <div class="bar">
        <button
          type="button"
          disabled={chosen === (food.base_food?.id ?? '')}
          onClick={() => send({ base_food_id: chosen === '' ? null : chosen })}
        >
          {say('source_choose')}
        </button>
      </div>
    </div>
  )
}

const Made = ({ food, say, send }: PartProps) => {
  const [chosen, setChosen] = useState(food.recipe?.id ?? '')
  const [recipes, setRecipes] = useState<RecipeSummary[]>([])

  useEffect(() => {
    void api
      .get<{ recipes: RecipeSummary[] }>('/api/recipes?limit=500')
      .then((answer) => setRecipes(answer.recipes))
      .catch(() => setRecipes([]))
  }, [])
  useEffect(() => setChosen(food.recipe?.id ?? ''), [food])

  return (
    <div class="stack">
      <label>
        {say('source_recipe')}
        <select value={chosen} onChange={(event) => setChosen(event.currentTarget.value)}>
          <option value="">{say('source_base_none')}</option>
          {recipes.map((recipe) => (
            <option key={recipe.id} value={recipe.id}>
              {recipe.title}
            </option>
          ))}
        </select>
      </label>
      <p class="help">{say('source_recipe_help')}</p>
      <div class="bar">
        <button
          type="button"
          disabled={chosen === (food.recipe?.id ?? '')}
          onClick={() => send({ recipe_id: chosen === '' ? null : chosen })}
        >
          {say('source_choose')}
        </button>
      </div>
    </div>
  )
}

const OwnValues = ({ food, say, lang, send }: PartProps) => {
  const typed = () =>
    Object.fromEntries(fields.map((entry) => [entry.id, numberText(food.nutrition_own[entry.id], lang)]))
  const [texts, setTexts] = useState<Record<string, string>>(typed)
  const [invalid, setInvalid] = useState(false)

  useEffect(() => setTexts(typed()), [food])

  const save = () => {
    const read = fields.map((entry) => [entry.id, readNumber(texts[entry.id] ?? '', 0, 100_000)] as const)
    const wrong = read.some(([, value]) => value === undefined)
    setInvalid(wrong)
    if (!wrong) send({ nutrition: Object.fromEntries(read) })
  }

  return (
    <fieldset class="own-values">
      <legend>{say('own_title')}</legend>
      <p class="help">{say('own_help')}</p>
      {fields.map((entry) => (
        <label key={entry.id}>
          <span>
            {entry.name[lang]}, {entry.unit}
          </span>
          <input
            type="text"
            inputMode="decimal"
            placeholder={numberText(food.nutrition[entry.id], lang)}
            value={texts[entry.id] ?? ''}
            onInput={(event) => setTexts({ ...texts, [entry.id]: event.currentTarget.value })}
          />
        </label>
      ))}
      {invalid ? <p class="error">{say('number_invalid')}</p> : null}
      <div class="bar">
        <button type="button" class="primary" onClick={save}>
          {say('save')}
        </button>
      </div>
    </fieldset>
  )
}

const Piece = ({ food, say, lang, send }: PartProps) => {
  const [text, setText] = useState(numberText(food.g_per_piece, lang))
  const [invalid, setInvalid] = useState(false)

  const save = (typed: string) => {
    const weight = readNumber(typed, 0.1, 20_000)
    setInvalid(weight === undefined)
    if (weight !== undefined) send({ g_per_piece: weight })
  }

  return (
    <div class="stack">
      <label class="weight">
        {say('piece_label')}
        <input
          type="text"
          inputMode="decimal"
          placeholder="?"
          value={text}
          onInput={(event) => setText(event.currentTarget.value)}
          onChange={(event) => save(event.currentTarget.value)}
        />
        g
      </label>
      {invalid ? <p class="error">{say('number_invalid')}</p> : null}
    </div>
  )
}

const Current = ({ food, say, lang, send }: PartProps) => {
  const linked =
    food.nutrition_source === 'nutrition_food' ||
    food.nutrition_source === 'base_food' ||
    food.nutrition_source === 'recipe'

  return (
    <div class="bar">
      <span class="grow">
        {say('source_now')}: {sourceText(food, say, lang)}
        {food.nutrition_source === 'built_in' ? ` (${say('source_by_name')})` : ''}
      </span>
      {linked ? (
        <button
          type="button"
          class="link"
          onClick={() => send({ nutrition_food_id: null, base_food_id: null, recipe_id: null })}
        >
          {say('source_remove')}
        </button>
      ) : null}
      <button
        type="button"
        aria-pressed={food.nutrition_source === 'not_counted'}
        onClick={() => send({ not_counted: food.nutrition_source !== 'not_counted' })}
      >
        {say('source_not_counted')}
      </button>
    </div>
  )
}

interface SourceProps {
  food: Food
  others: Food[]
  say: Say
  lang: Lang
  changed: (food: Food) => void
}

export const FoodSource = ({ food, others, say, lang, changed }: SourceProps) => {
  const [held, setHeld] = useState<FoodDetail>()
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    void api.get<FoodDetail>(`/api/foods/${food.id}`).then(setHeld).catch(setFailure)
  }, [food.id])

  const send = (patch: Patch) => {
    setFailure(undefined)
    api
      .patch<FoodDetail>(`/api/foods/${food.id}`, patch)
      .then((answer) => {
        setHeld(answer)
        changed(answer)
      })
      .catch(setFailure)
  }

  if (held === undefined) {
    return failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>
  }

  const part = { food: held, say, lang, send }

  return (
    <fieldset class="source stack">
      <legend>
        {food.name}: {say('source_question')}
      </legend>
      <Current {...part} />
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      {held.nutrition_source === 'not_counted' ? (
        <p class="help">{say('source_not_counted_help')}</p>
      ) : (
        <>
          <Search {...part} />
          <Base {...part} others={others} />
          <Made {...part} />
          <OwnValues {...part} />
        </>
      )}
      <Piece {...part} />
    </fieldset>
  )
}
