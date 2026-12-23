import type { Food, Lang, Recipe } from '@byggvir/shared'

import { useLocation } from 'preact-iso'
import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'
import type { Say } from '../strings.ts'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

const views = ['all', 'missing', 'own'] as const
type View = (typeof views)[number]

const inView = (food: Food, view: View): boolean =>
  view === 'all' || food.g_per_dl_source === (view === 'own' ? 'own' : null)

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
  say: Say
  lang: Lang
  changed: (food: Food) => void
}

const FoodRow = ({ food, say, lang, changed }: RowProps) => {
  const [text, setText] = useState(weightText(food, lang))
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  const save = async (g_per_dl: number | null | undefined) => {
    setSaved(false)
    setFailure(undefined)
    try {
      if (g_per_dl === undefined) throw { error: 'weight_invalid' }
      const answer = await api.patch<Food>(`/api/foods/${food.id}`, { g_per_dl })
      setText(weightText(answer, lang))
      setSaved(true)
      changed(answer)
    } catch (caught) {
      setFailure(caught)
    }
  }

  return (
    <li>
      <span class="grow">
        {food.name}
        <span class="tagline">
          {food.recipe_count} {say(food.recipe_count === 1 ? 'recipe_one' : 'recipe_many')}
          {food.g_per_dl_source === 'own' ? ` · ${say('weight_own')}` : ''}
        </span>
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
    </li>
  )
}

export const Foods = ({ say, lang }: Shared) => {
  const recipeId = useLocation().query.recipe
  const [recipe, setRecipe] = useState<Recipe>()
  const [foods, setFoods] = useState<Food[]>()
  const [view, setView] = useState<View>('all')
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
  const used = recipe && new Set(recipe.ingredients.map((row) => (row.is_header ? null : row.food)))
  const listed = waiting ? [] : (foods ?? []).filter((food) => used === undefined || used.has(food.name))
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
          <FoodRow key={food.id} food={food} say={say} lang={lang} changed={changed} />
        ))}
      </ul>
      {foods !== undefined && !waiting && shown.length === 0 ? <p class="help">{say('foods_none')}</p> : null}
    </div>
  )
}
