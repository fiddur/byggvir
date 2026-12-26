import type { Category, Ingredient, Recipe, SourceRelation, Step } from '@byggvir/shared'
import type { IngredientInput, RecipeInput, StepInput } from '@byggvir/shared/schemas'

import { measureConflict } from '@byggvir/shared'
import { useLocation } from 'preact-iso'
import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'
import type { StepDraft } from './overview.tsx'

import { api } from '../api.ts'
import { shrunk } from '../image.ts'
import { MarkdownField } from '../markdown-field.tsx'
import { errorText } from '../strings.ts'
import { IngredientHints, useWritingLine } from './ingredient-hints.tsx'
import { blankStep, blocksOf, followIngredients, followSteps, linesOf, OverviewEditor } from './overview.tsx'
import { StepPictures } from './step-pictures.tsx'

interface Draft {
  title: string
  description: string
  servings: string
  servings_text: string
  finished_weight_g: string
  prep_minutes: string
  cook_minutes: string
  source_name: string
  source_url: string
  source_relation: SourceRelation
  ingredients: string
  steps: string
  step_rows: StepDraft[]
  tags: string
  categories: string[]
  is_public: boolean
  is_draft: boolean
}

const blank: Draft = {
  title: '',
  description: '',
  servings: '4',
  servings_text: '',
  finished_weight_g: '',
  prep_minutes: '',
  cook_minutes: '',
  source_name: '',
  source_url: '',
  source_relation: 'copy',
  ingredients: '',
  steps: '',
  step_rows: [],
  tags: '',
  categories: [],
  is_public: true,
  is_draft: false,
}

const lineOf = (row: Ingredient): string => (row.is_header ? `# ${row.food ?? row.text}` : row.text)

const stepDrafts = (recipe: Recipe): StepDraft[] => {
  const numbers = new Map<string, number>()
  let from = 0

  return recipe.steps.flatMap((row, index) =>
    blocksOf(row.text).map((_, part) => {
      if (part === 0) numbers.set(row.id, from)
      from += 1

      return part > 0
        ? blankStep
        : {
            loaded: index,
            summary: row.summary ?? '',
            ingredients: recipe.ingredients.flatMap((entry, at) =>
              row.ingredient_ids.includes(entry.id) ? [at] : [],
            ),
            builds_on: row.builds_on.flatMap(
              (number) => numbers.get(recipe.steps[number - 1]?.id ?? '') ?? [],
            ),
            starts_during:
              row.starts_during === null
                ? null
                : (numbers.get(recipe.steps[row.starts_during - 1]?.id ?? '') ?? null),
            alongside:
              row.alongside === null
                ? null
                : (numbers.get(recipe.steps[row.alongside - 1]?.id ?? '') ?? null),
            image_ids: row.image_ids,
          }
    }),
  )
}

const draftOf = (recipe: Recipe): Draft => ({
  title: recipe.title,
  description: recipe.description,
  servings: recipe.servings === null ? '' : String(recipe.servings),
  servings_text: recipe.servings_text ?? '',
  finished_weight_g: recipe.finished_weight_g === null ? '' : String(recipe.finished_weight_g),
  prep_minutes: recipe.prep_minutes === null ? '' : String(recipe.prep_minutes),
  cook_minutes: recipe.cook_minutes === null ? '' : String(recipe.cook_minutes),
  source_name: recipe.source_name ?? '',
  source_url: recipe.source_url ?? '',
  source_relation: recipe.source_relation ?? 'copy',
  ingredients: recipe.ingredients.map(lineOf).join('\n'),
  steps: recipe.steps.map((row) => row.text).join('\n\n'),
  step_rows: stepDrafts(recipe),
  tags: recipe.tags.map((tag) => tag.name).join(', '),
  categories: recipe.categories.map((category) => category.name),
  is_public: recipe.is_public,
  is_draft: recipe.is_draft,
})

const numberOrNull = (text: string): number | null => {
  const value = Number(text.replace(',', '.'))

  return text.trim() === '' || !Number.isFinite(value) ? null : value
}

const numberOf = (at: number | null | undefined): number | null =>
  at === null || at === undefined ? null : at + 1

const textOrNull = (text: string): string | null => (text.trim() === '' ? null : text.trim())

const ingredientRows = (text: string, loaded: Ingredient[]): IngredientInput[] => {
  const free = [...loaded]

  return linesOf(text).map((line) => {
    const at = free.findIndex((row) => lineOf(row) === line)
    const [kept] = at === -1 ? [] : free.splice(at, 1)
    if (kept === undefined) return { text: line }

    return {
      id: kept.id,
      text: kept.text,
      amount: kept.amount,
      amount_max: kept.amount_max,
      unit: kept.unit,
      food: kept.food,
      note: kept.note,
      is_header: kept.is_header,
      base_ingredient_id: kept.base_ingredient_id,
      sub_recipe_id: kept.sub_recipe_id,
    }
  })
}

const stepRows = (text: string, rows: StepDraft[], loaded: Step[]): StepInput[] =>
  blocksOf(text).map((block, index) => {
    const row = rows[index]
    const kept = row?.loaded === undefined ? undefined : loaded[row.loaded]

    return {
      text: block,
      ...(kept === undefined ? {} : { id: kept.id, minutes: kept.minutes, base_step_id: kept.base_step_id }),
      summary: textOrNull(row?.summary ?? ''),
      ingredient_numbers: (row?.ingredients ?? []).map((at) => at + 1),
      builds_on: (row?.builds_on ?? []).map((at) => at + 1),
      starts_during: numberOf(row?.starts_during),
      alongside: numberOf(row?.alongside),
      image_ids: row?.image_ids ?? [],
    }
  })

const hasSource = (draft: Draft): boolean => draft.source_name.trim() !== '' || draft.source_url.trim() !== ''

const inputOf = (draft: Draft, loaded: Recipe | undefined): RecipeInput => ({
  title: draft.title.trim(),
  description: draft.description.trim(),
  servings: numberOrNull(draft.servings),
  servings_text: textOrNull(draft.servings_text),
  finished_weight_g: numberOrNull(draft.finished_weight_g),
  prep_minutes: numberOrNull(draft.prep_minutes),
  cook_minutes: numberOrNull(draft.cook_minutes),
  source_name: textOrNull(draft.source_name),
  source_url: textOrNull(draft.source_url),
  source_relation: hasSource(draft) ? draft.source_relation : null,
  is_public: draft.is_public,
  is_draft: draft.is_draft,
  categories: draft.categories,
  tags: draft.tags
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== ''),
  ingredients: ingredientRows(draft.ingredients, loaded?.ingredients ?? []),
  steps: stepRows(draft.steps, draft.step_rows, loaded?.steps ?? []),
})

const SourceRelationField = ({
  say,
  shown,
  value,
  onChange,
}: Pick<Shared, 'say'> & {
  shown: boolean
  value: SourceRelation
  onChange: (value: SourceRelation) => void
}) =>
  shown ? (
    <label>
      {say('source_relation')}
      <select
        value={value}
        onChange={(event) => onChange(event.currentTarget.value === 'adapted' ? 'adapted' : 'copy')}
      >
        <option value="copy">{say('source_copy')}</option>
        <option value="adapted">{say('source_adapted')}</option>
      </select>
      <span class="help">{say('source_relation_help')}</span>
    </label>
  ) : null

const Conflicts = ({ say, lang, rows }: Pick<Shared, 'say' | 'lang'> & { rows: Ingredient[] }) => {
  const conflicts = rows.flatMap((row) => {
    const usual = measureConflict(row, lang)

    return usual === undefined ? [] : [{ row, usual }]
  })

  return conflicts.length === 0 ? null : (
    <span class="help conflicts">
      {say('measures_disagree')}
      {conflicts.map(({ row, usual }) => (
        <span key={row.id}>
          <strong>{row.text}</strong> ({say('measures_usual')} {usual})
        </span>
      ))}
    </span>
  )
}

export const Editor = ({ say, lang, id }: Shared & { id?: string }) => {
  const { route } = useLocation()
  const [loaded, setLoaded] = useState<Recipe>()
  const [draft, setDraft] = useState<Draft>(blank)
  const [categories, setCategories] = useState<Category[]>([])
  const [newCategory, setNewCategory] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const writing = useWritingLine()

  const take = (recipe: Recipe) => {
    setLoaded(recipe)
    setDraft(draftOf(recipe))
  }

  useEffect(() => {
    void api
      .get<{ categories: Category[] }>('/api/categories')
      .then((answer) => setCategories(answer.categories))
    if (id !== undefined) void api.get<Recipe>(`/api/recipes/${id}`).then(take).catch(setFailure)
  }, [id])

  const set = <Key extends keyof Draft>(key: Key, value: Draft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const writeIngredients = (edit: (text: string) => string) => {
    setDraft((current) => {
      const text = edit(current.ingredients)

      return {
        ...current,
        ingredients: text,
        step_rows: followIngredients(current.step_rows, current.ingredients, text),
      }
    })
  }

  const field = (
    key:
      | 'title'
      | 'servings'
      | 'servings_text'
      | 'finished_weight_g'
      | 'prep_minutes'
      | 'cook_minutes'
      | 'source_name'
      | 'source_url'
      | 'tags',
    label: string,
    mode: 'text' | 'decimal' | 'numeric' | 'url' = 'text',
  ) => (
    <label>
      {label}
      <input
        type="text"
        inputMode={mode}
        value={draft[key]}
        onInput={(event) => set(key, event.currentTarget.value)}
      />
    </label>
  )

  const save = async () => {
    setSaving(true)
    setFailure(undefined)
    try {
      const body = inputOf(draft, loaded)
      const saved =
        loaded === undefined
          ? await api.post<Recipe>('/api/recipes', body)
          : await api.patch<Recipe>(`/api/recipes/${loaded.id}`, body)
      location.replace(`/r/${saved.slug}`)
    } catch (caught) {
      setFailure(caught)
      setSaving(false)
    }
  }

  const acting = (action: () => Promise<unknown>) => () => {
    setFailure(undefined)
    void action().catch(setFailure)
  }

  const upload = async (file: File) => {
    if (loaded === undefined) return

    const form = new FormData()
    form.append('file', await shrunk(file), 'image.jpg')
    await api.put(`/api/recipes/${loaded.id}/image`, form)
    setLoaded(await api.get<Recipe>(`/api/recipes/${loaded.id}`))
  }

  const rate = async (score: number) => {
    if (loaded === undefined) return

    const next = loaded.my_rating === score ? null : score
    await api.put(`/api/recipes/${loaded.id}/rating`, { score: next })
    setLoaded({ ...loaded, my_rating: next })
  }

  const vary = async () => {
    const title = loaded === undefined ? null : prompt(say('variation_title'), `${loaded.title} – `)
    if (loaded === undefined || title === null || title.trim() === '') return

    const made = await api.post<Recipe>(`/api/recipes/${loaded.id}/variations`, { title })
    route(`/app/r/${made.id}`)
  }

  const remove = async () => {
    if (loaded === undefined || !confirm(say('confirm_delete'))) return

    await api.delete(`/api/recipes/${loaded.id}`)
    route('/app/')
  }

  const savedRows = loaded?.ingredients ?? []
  const names = [...new Set([...categories.map((category) => category.name), ...draft.categories])]

  return (
    <form
      class="stack"
      inert={saving}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      {new URLSearchParams(location.search).has('unstructured') ? (
        <p class="banner">{say('import_unstructured')}</p>
      ) : null}
      {loaded?.base == null ? null : (
        <p class="help">
          {say('variation_of')} <a href={`/r/${loaded.base.slug}`}>{loaded.base.title}</a>
        </p>
      )}
      {field('title', say('title'))}
      <MarkdownField
        label={say('description')}
        say={say}
        value={draft.description}
        short
        change={(description) => set('description', description)}
      />
      <div class="form-grid">
        {field('servings', say('servings'), 'decimal')}
        {field('servings_text', say('servings_text'))}
        {field('prep_minutes', say('prep_minutes'), 'numeric')}
        {field('cook_minutes', say('cook_minutes'), 'numeric')}
        {field('finished_weight_g', say('finished_weight'), 'decimal')}
      </div>
      <div class="editor-columns">
        <div class="stack">
          <label>
            {say('ingredients')}
            <textarea
              class="tall"
              value={draft.ingredients}
              {...writing.follow}
              onInput={(event) => {
                writing.follow.onFocus(event)
                const text = event.currentTarget.value
                writeIngredients(() => text)
              }}
            />
            <span class="help">{say('ingredients_help')}</span>
            <Conflicts say={say} lang={lang} rows={savedRows} />
          </label>
          <IngredientHints
            say={say}
            lang={lang}
            portions={{
              servings: numberOrNull(draft.servings),
              finished_weight_g: numberOrNull(draft.finished_weight_g),
            }}
            rows={ingredientRows(draft.ingredients, savedRows)}
            recipe={loaded}
            writing={writing.line}
            correct={(line, corrected) =>
              writeIngredients((text) =>
                text
                  .split('\n')
                  .map((held) => (held.trim() === line ? corrected : held))
                  .join('\n'),
              )
            }
          />
        </div>
        <label>
          {say('steps')}
          <textarea
            class="tall"
            value={draft.steps}
            onInput={(event) => {
              const text = event.currentTarget.value
              set('step_rows', followSteps(draft.step_rows, draft.steps, text))
              set('steps', text)
            }}
          />
          <span class="help">{say('steps_help')}</span>
        </label>
      </div>
      <StepPictures
        say={say}
        steps={draft.steps}
        rows={draft.step_rows}
        change={(index, edit) => {
          setDraft((current) => ({
            ...current,
            step_rows: current.step_rows.map((row, at) =>
              at === index ? { ...row, image_ids: edit(row.image_ids) } : row,
            ),
          }))
        }}
        fail={setFailure}
      />
      <OverviewEditor
        say={say}
        ingredients={draft.ingredients}
        steps={draft.steps}
        rows={draft.step_rows}
        change={(rows) => set('step_rows', rows)}
      />
      <div class="panel stack">
        <div class="bar">
          {names.map((name) => (
            <label class="check" key={name}>
              <input
                type="checkbox"
                checked={draft.categories.includes(name)}
                onChange={(event) =>
                  set(
                    'categories',
                    event.currentTarget.checked
                      ? [...draft.categories, name]
                      : draft.categories.filter((held) => held !== name),
                  )
                }
              />
              {name}
            </label>
          ))}
        </div>
        <div class="bar">
          <input
            type="text"
            style="width: 14rem"
            placeholder={say('new_category')}
            aria-label={say('new_category')}
            value={newCategory}
            onInput={(event) => setNewCategory(event.currentTarget.value)}
          />
          <button
            type="button"
            disabled={newCategory.trim() === ''}
            onClick={() => {
              set('categories', [...new Set([...draft.categories, newCategory.trim()])])
              setNewCategory('')
            }}
          >
            {say('add')}
          </button>
        </div>
        <label>
          {say('tags')}
          <input type="text" value={draft.tags} onInput={(event) => set('tags', event.currentTarget.value)} />
          <span class="help">{say('tags_help')}</span>
        </label>
      </div>
      <div class="form-grid">
        {field('source_name', say('source_name'))}
        {field('source_url', say('source_url'), 'url')}
      </div>
      <SourceRelationField
        say={say}
        shown={hasSource(draft)}
        value={draft.source_relation}
        onChange={(value) => set('source_relation', value)}
      />
      <div class="bar">
        <label class="check">
          <input
            type="checkbox"
            checked={draft.is_public}
            onChange={(event) => set('is_public', event.currentTarget.checked)}
          />
          {say('is_public')}
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={draft.is_draft}
            onChange={(event) => set('is_draft', event.currentTarget.checked)}
          />
          {say('is_draft')}
        </label>
      </div>
      <div class="bar">
        <button type="submit" class="primary" disabled={saving || draft.title.trim() === ''}>
          {saving ? <span class="spinner" aria-hidden="true" /> : null}
          {say('save')}
        </button>
        {loaded === undefined ? null : (
          <a class="button" href={`/r/${loaded.slug}`}>
            {say('view')}
          </a>
        )}
        {loaded === undefined ? null : (
          <button type="button" class="danger" onClick={acting(remove)}>
            {say('delete')}
          </button>
        )}
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      {loaded === undefined ? null : (
        <div class="editor-columns">
          <div class="panel stack">
            <strong>{say('image')}</strong>
            {loaded.image_id === null ? null : (
              <img class="preview" src={`/img/${loaded.image_id}-thumb.jpg`} alt="" />
            )}
            <div class="bar">
              <label class="button">
                {say('choose_image')}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => {
                    const [file] = event.currentTarget.files ?? []
                    if (file !== undefined) acting(() => upload(file))()
                  }}
                />
              </label>
              {loaded.image_id === null ? null : (
                <button
                  type="button"
                  onClick={acting(async () => {
                    await api.delete(`/api/recipes/${loaded.id}/image`)
                    setLoaded({ ...loaded, image_id: null })
                  })}
                >
                  {say('remove_image')}
                </button>
              )}
            </div>
          </div>
          <div class="panel stack">
            <div class="bar rate">
              <strong>{say('my_rating')}</strong>
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  type="button"
                  key={score}
                  class={(loaded.my_rating ?? 0) >= score ? '' : 'off'}
                  aria-label={`${score}`}
                  onClick={acting(() => rate(score))}
                >
                  ★
                </button>
              ))}
            </div>
            <strong>{say('variations')}</strong>
            <ul class="list">
              {loaded.variations.map((entry) => (
                <li key={entry.id}>
                  <a href={`/r/${entry.slug}`}>{entry.title}</a>
                </li>
              ))}
            </ul>
            <div>
              <button type="button" onClick={acting(vary)}>
                {say('new_variation')}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  )
}
