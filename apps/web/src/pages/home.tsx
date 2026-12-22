import type { Recipe, RecipeSummary } from '@byggvir/shared'

import { useLocation } from 'preact-iso'
import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

export const Home = ({ say }: Shared) => {
  const { route } = useLocation()
  const [recipes, setRecipes] = useState<RecipeSummary[]>()
  const [filter, setFilter] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    void api
      .get<{ recipes: RecipeSummary[] }>('/api/recipes?limit=500')
      .then((answer) => setRecipes(answer.recipes))
  }, [])

  const importUrl = async () => {
    setBusy(true)
    setFailure(undefined)
    try {
      const made = await api.post<{ recipe: Recipe; structured: boolean }>('/api/import/url', { url })
      route(`/app/r/${made.recipe.id}${made.structured ? '' : '?unstructured=1'}`)
    } catch (caught) {
      setFailure(caught)
    } finally {
      setBusy(false)
    }
  }

  const wanted = filter.trim().toLowerCase()
  const shown = (recipes ?? []).filter(
    (recipe) =>
      wanted === '' ||
      recipe.title.toLowerCase().includes(wanted) ||
      recipe.tags.some((tag) => tag.name.toLowerCase().includes(wanted)) ||
      recipe.categories.some((category) => category.name.toLowerCase().includes(wanted)),
  )

  return (
    <div class="stack">
      <div class="bar spread">
        <a class="button primary" href="/app/new">
          {say('new_recipe')}
        </a>
        <form
          class="bar"
          onSubmit={(event) => {
            event.preventDefault()
            void importUrl()
          }}
        >
          <input
            type="url"
            required
            style="width: 16rem"
            placeholder={say('import_placeholder')}
            aria-label={say('import_url')}
            value={url}
            onInput={(event) => setUrl(event.currentTarget.value)}
          />
          <button type="submit" disabled={busy}>
            {say('import_url')}
          </button>
        </form>
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <input
        type="search"
        placeholder={say('filter')}
        aria-label={say('filter')}
        value={filter}
        onInput={(event) => setFilter(event.currentTarget.value)}
      />
      <ul class="list">
        {shown.map((recipe) => (
          <li key={recipe.id}>
            {recipe.image_id === null ? (
              <img alt="" />
            ) : (
              <img src={`/img/${recipe.image_id}-thumb.jpg`} alt="" loading="lazy" />
            )}
            <a class="grow" href={`/r/${recipe.slug}`}>
              {recipe.title}
              <div class="tagline">{recipe.categories.map((category) => category.name).join(' · ')}</div>
            </a>
            {recipe.is_draft ? <span class="pill">{say('draft')}</span> : null}
            {recipe.is_public ? null : <span class="pill">{say('hidden')}</span>}
            <a class="button" href={`/app/r/${recipe.id}`} aria-label={`${say('edit')} ${recipe.title}`}>
              {say('edit')}
            </a>
          </li>
        ))}
      </ul>
      {recipes !== undefined && shown.length === 0 ? <p class="help">{say('none_yet')}</p> : null}
    </div>
  )
}
