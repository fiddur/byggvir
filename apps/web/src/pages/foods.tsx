import type { Allergen, Food, Lang, Recipe } from '@byggvir/shared'

import { allergenIds, allergenName } from '@byggvir/shared'
import { useLocation } from 'preact-iso'
import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'
import type { Say } from '../strings.ts'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'
import { FoodSource, numberText, sourceText } from './food-source.tsx'

const views = ['all', 'missing', 'unchecked', 'no_nutrition', 'own'] as const
type View = (typeof views)[number]

const inView = (food: Food, view: View): boolean =>
  ({
    all: true,
    missing: food.g_per_dl_source === null,
    unchecked: food.allergens_source === null,
    no_nutrition: food.nutrition_source === null,
    own: food.g_per_dl_source === 'own' || food.allergens_source === 'own',
  })[view]

const allergenText = (food: Food, say: Say, lang: Lang): string =>
  [
    ...food.allergens.map((id) => allergenName(id, lang)),
    ...(food.allergens_source === null ? [say('allergens_unchecked')] : []),
  ].join(', ') || say('allergens_none')

const weightText = ({ g_per_dl }: Food, lang: Lang): string =>
  g_per_dl === null ? '' : String(g_per_dl).replace('.', lang === 'sv' ? ',' : '.')

export const readWeight = (text: string): number | null | undefined => {
  const typed = text.trim().replace(/\s*g$/i, '').replace(',', '.')
  if (typed === '') return null

  const weight = Number(typed)

  return weight >= 1 && weight <= 2500 ? weight : undefined
}

interface RowProps {
  food: Food
  others: Food[]
  say: Say
  lang: Lang
  changed: (food: Food) => void
}

interface AllergensProps {
  food: Food
  say: Say
  lang: Lang
  save: (allergens: Allergen[] | null) => void
}

const Allergens = ({ food, say, lang, save }: AllergensProps) => {
  const [chosen, setChosen] = useState<Allergen[]>(food.allergens)

  return (
    <fieldset class="allergens">
      <legend>
        {food.name}: {say('allergens_question')}
      </legend>
      <p class="help">{say('allergens_help')}</p>
      <div class="bar views">
        {allergenIds.map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={chosen.includes(id)}
            onClick={() =>
              setChosen((held) => (held.includes(id) ? held.filter((entry) => entry !== id) : [...held, id]))
            }
          >
            {allergenName(id, lang)}
          </button>
        ))}
      </div>
      <div class="bar">
        <button type="button" class="primary" onClick={() => save(chosen)}>
          {say('save')}
        </button>
        {food.allergens_source === 'own' ? (
          <button type="button" class="link" onClick={() => save(null)}>
            {say('weight_reset')}
          </button>
        ) : null}
      </div>
    </fieldset>
  )
}

interface SuggestionProps {
  food: Food
  say: Say
  lang: Lang
  use: (nutrition_food_id: string) => void
}

const Suggestion = ({ food, say, lang, use }: SuggestionProps) => {
  const [first] = food.nutrition_suggestions
  if (first === undefined) return null

  return (
    <span class="suggestion">
      {say('source_suggestion')}: {first.name}
      {first.energy_kcal === null ? '' : ` · ${numberText(first.energy_kcal, lang)} kcal`}{' '}
      <button type="button" onClick={() => use(first.id)}>
        {say('source_use')}
      </button>
    </span>
  )
}

const FoodRow = ({ food, others, say, lang, changed }: RowProps) => {
  const [text, setText] = useState(weightText(food, lang))
  const [saved, setSaved] = useState(false)
  const [open, setOpen] = useState(false)
  const [sourcing, setSourcing] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  const send = async (
    patch: { g_per_dl: number | null } | { allergens: Allergen[] | null } | { nutrition_food_id: string },
  ) => {
    setSaved(false)
    setFailure(undefined)
    try {
      const answer = await api.patch<Food>(`/api/foods/${food.id}`, patch)
      setOpen(false)
      setText(weightText(answer, lang))
      setSaved(true)
      changed(answer)
    } catch (caught) {
      setFailure(caught)
    }
  }

  const save = async (g_per_dl: number | null | undefined) => {
    if (g_per_dl !== undefined) return send({ g_per_dl })
    setSaved(false)
    setFailure({ error: 'weight_invalid' })
  }

  return (
    <li>
      <span class="grow">
        {food.name}
        <span class="tagline">
          {food.recipe_count} {say(food.recipe_count === 1 ? 'recipe_one' : 'recipe_many')}
          {food.g_per_dl_source === 'own' ? ` · ${say('weight_own')}` : ''}
        </span>
        <button
          type="button"
          class={food.allergens_source === null ? 'link unchecked' : 'link'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {say('allergens_edit')}: {allergenText(food, say, lang)}
        </button>
        <button
          type="button"
          class={food.nutrition_source === null ? 'link unchecked' : 'link'}
          aria-expanded={sourcing}
          onClick={() => setSourcing(!sourcing)}
        >
          {say('nutrition_edit')}: {sourceText(food, say, lang)}
        </button>
        {sourcing ? null : (
          <Suggestion
            food={food}
            say={say}
            lang={lang}
            use={(nutrition_food_id) => void send({ nutrition_food_id })}
          />
        )}
      </span>
      {food.g_per_dl_source === 'own' ? (
        <button type="button" class="link" onClick={() => void save(null)}>
          {say('weight_reset')}
        </button>
      ) : null}
      <label class="weight">
        1 dl =
        <input
          type="text"
          inputMode="decimal"
          enterkeyhint="done"
          placeholder="?"
          aria-label={`${food.name}, ${say('weight_label')}`}
          value={text}
          onInput={(event) => {
            setSaved(false)
            setText(event.currentTarget.value)
          }}
          onChange={(event) => void save(readWeight(event.currentTarget.value))}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
        />
        g
      </label>
      <span class="ok mark" role="status">
        {saved ? <span aria-label={say('saved')}>✓</span> : null}
      </span>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      {open ? (
        <Allergens food={food} say={say} lang={lang} save={(allergens) => void send({ allergens })} />
      ) : null}
      {sourcing ? <FoodSource food={food} others={others} say={say} lang={lang} changed={changed} /> : null}
    </li>
  )
}

export const Foods = ({ say, lang }: Shared) => {
  const { query } = useLocation()
  const recipeId = query.recipe
  const [recipe, setRecipe] = useState<Recipe>()
  const [foods, setFoods] = useState<Food[]>()
  const [view, setView] = useState<View>(query.view === 'no_nutrition' ? 'no_nutrition' : 'all')
  const [filter, setFilter] = useState('')
  const [kept, setKept] = useState<string[]>([])
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    void api
      .get<{ foods: Food[] }>('/api/foods')
      .then((answer) => setFoods(answer.foods))
      .catch(setFailure)
  }, [])

  useEffect(() => {
    setRecipe(undefined)
    setKept([])
    if (recipeId === undefined) return
    void api
      .get<Recipe>(`/api/recipes/${encodeURIComponent(recipeId)}`)
      .then(setRecipe)
      .catch(setFailure)
  }, [recipeId])

  const waiting = recipeId !== undefined && recipe === undefined && failure === undefined
  const used =
    recipe && new Set(recipe.ingredients.map((row) => (row.is_header ? null : row.food?.toLowerCase())))
  const listed = waiting
    ? []
    : (foods ?? []).filter((food) => used === undefined || used.has(food.name.toLowerCase()))
  const wanted = filter.trim().toLowerCase()
  const shown = listed.filter(
    (food) => (inView(food, view) || kept.includes(food.id)) && food.name.toLowerCase().includes(wanted),
  )

  const changed = (food: Food) => {
    setKept((current) => [...current, food.id])
    setFoods((current) => current?.map((held) => (held.id === food.id ? food : held)))
  }

  return (
    <div class="stack">
      <h1 class="small">{say('foods_title')}</h1>
      <p class="help">{say('foods_help')}</p>
      {recipe === undefined ? null : (
        <div class="bar">
          <span>
            {say('foods_in')} <a href={`/r/${recipe.slug}`}>{recipe.title}</a>
          </span>
          <a class="button" href="/app/foods">
            {say('foods_show_all')}
          </a>
        </div>
      )}
      <input
        type="search"
        placeholder={say('foods_filter')}
        aria-label={say('foods_filter')}
        value={filter}
        onInput={(event) => setFilter(event.currentTarget.value)}
      />
      <div class="bar views">
        {views.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={view === name}
            onClick={() => {
              setKept([])
              setView(name)
            }}
          >
            {say(`foods_${name}`)} ({listed.filter((food) => inView(food, name)).length})
          </button>
        ))}
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <ul class="list foods">
        {shown.map((food) => (
          <FoodRow key={food.id} food={food} others={foods ?? []} say={say} lang={lang} changed={changed} />
        ))}
      </ul>
      {foods !== undefined && !waiting && shown.length === 0 ? <p class="help">{say('foods_none')}</p> : null}
    </div>
  )
}
