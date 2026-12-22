import type { RecipeData } from '@byggvir/shared/schemas'

import { unitByAlias } from '@byggvir/shared'
import { recipeInputSchema } from '@byggvir/shared/schemas'
import { eq } from 'drizzle-orm'

import type { Deps } from '../deps.ts'

import { account } from '../db/schema.ts'
import { storeImage } from './images.ts'
import { categoryIdFor, createRecipe, rateRecipe, recipeIdForLegacyRef } from './recipes.ts'

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const records = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : [])
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const number = (value: unknown): number | null => {
  const held = typeof value === 'string' ? Number(value) : value

  return typeof held === 'number' && Number.isFinite(held) ? held : null
}

export interface TandoorKeyword {
  id: number
  name: string
  parent: number | null
}

export interface KeywordRoles {
  public_id: number | undefined
  category_root_id: number | undefined
  by_id: Map<number, TandoorKeyword>
}

export const keywordRoles = (
  keywords: TandoorKeyword[],
  names: { public_keyword: string; category_keyword: string },
): KeywordRoles => {
  const named = (name: string) =>
    keywords.find((keyword) => keyword.name.toLowerCase() === name.toLowerCase())?.id

  return {
    public_id: named(names.public_keyword),
    category_root_id: named(names.category_keyword),
    by_id: new Map(keywords.map((keyword) => [keyword.id, keyword] as const)),
  }
}

const generic = new Set(['', 'servings', 'serving', 'portioner', 'portion'])

const trimmed = (value: number): string => String(Number(value.toFixed(3)))
const orNull = (value: string): string | null => (value === '' ? null : value)
const positive = (value: number | null): number | null => (value === null || value <= 0 ? null : value)
const minutes = (value: unknown): number | null => {
  const held = positive(number(value))

  return held === null ? null : Math.round(held)
}
const nameIn = (value: unknown): string => (isRecord(value) ? text(value.name) : '')
const ordered = (value: unknown): Json[] =>
  records(value).toSorted((a, b) => (number(a.order) ?? 0) - (number(b.order) ?? 0))

const header = (title: string) => ({
  text: `# ${title}`,
  is_header: true,
  food: title,
  amount: null,
  unit: null,
  note: null,
})

const lineOf = (parts: string[], note: string): string => {
  const composed = parts.filter((part) => part !== '').join(' ')
  if (composed === '') return note

  return note === '' ? composed : `${composed}, ${note}`
}

const ingredientOf = (row: Json) => {
  const food = nameIn(row.food)
  const unitName = nameIn(row.unit)
  const note = text(row.note)

  if (row.is_header === true) return header(note || food || text(row.original_text))

  const amount = row.no_amount === true ? null : positive(number(row.amount))
  const line = lineOf([amount === null ? '' : trimmed(amount), unitName, food], note)

  return {
    text: (text(row.original_text) || line || '?').slice(0, 500),
    is_header: false,
    amount,
    unit: unitName === '' ? null : (unitByAlias(unitName)?.id ?? unitName.slice(0, 20)),
    food: orNull(food),
    note: orNull(note.slice(0, 300)),
  }
}

type Row = ReturnType<typeof ingredientOf>

interface Flat {
  ingredients: Row[]
  steps: { text: string; minutes: number | null }[]
  positions: number[][]
}

const flatten = (steps: Json[]): Flat => {
  const flat: Flat = { ingredients: [], steps: [], positions: [] }

  for (const step of steps) {
    const rows = ordered(step.ingredients).map(ingredientOf)
    const name = text(step.name)

    if (name !== '' && rows.length > 0 && steps.length > 1 && rows[0]?.is_header !== true) {
      flat.ingredients.push(header(name))
    }

    const start = flat.ingredients.length
    flat.ingredients.push(...rows)

    const body = [name, text(step.instruction)].filter((part) => part !== '').join('\n')
    if (body !== '') {
      flat.steps.push({ text: body, minutes: minutes(step.time) })
      flat.positions.push(rows.flatMap((row, index) => (row.is_header ? [] : [start + index])))
    }
  }

  return flat
}

const labelsOf = (detail: Json, roles: KeywordRoles) => {
  const ids = records(detail.keywords).flatMap((keyword) =>
    typeof keyword.id === 'number' ? [keyword.id] : [],
  )
  const held = ids.flatMap((id) => roles.by_id.get(id) ?? [])
  const isCategory = (keyword: TandoorKeyword) =>
    roles.category_root_id !== undefined && keyword.parent === roles.category_root_id
  const isRole = (keyword: TandoorKeyword) =>
    keyword.id === roles.public_id || keyword.id === roles.category_root_id

  return {
    is_public: roles.public_id !== undefined && ids.includes(roles.public_id),
    categories: held.filter(isCategory).map((keyword) => keyword.name),
    tags: held.filter((keyword) => !isRole(keyword) && !isCategory(keyword)).map((keyword) => keyword.name),
  }
}

const hostOf = (source: string): string | null =>
  URL.canParse(source) && /^https?:/i.test(source) ? new URL(source).hostname.replace(/^www\./, '') : null

export interface Mapped {
  data: RecipeData
  step_ingredient_positions: number[][]
  image_url: string | undefined
  rating: number | null
  legacy_ref: string
  created_at: string | undefined
}

const isoOf = (value: unknown): string | undefined => {
  const at = new Date(text(value))

  return text(value) === '' || Number.isNaN(at.getTime()) ? undefined : at.toISOString()
}

export const recipeFromTandoor = (detail: Json, roles: KeywordRoles): Mapped => {
  const flat = flatten(ordered(detail.steps))
  const servingsText = text(detail.servings_text).toLowerCase()
  const source = text(detail.source_url)

  return {
    data: recipeInputSchema.parse({
      title: text(detail.name).slice(0, 200) || 'Recept',
      description: text(detail.description),
      servings: positive(number(detail.servings)),
      servings_text: generic.has(servingsText) ? null : servingsText,
      prep_minutes: minutes(detail.working_time),
      cook_minutes: minutes(detail.waiting_time),
      source_url: orNull(source),
      source_name: hostOf(source),
      is_draft: false,
      ...labelsOf(detail, roles),
      ingredients: flat.ingredients,
      steps: flat.steps,
    }),
    step_ingredient_positions: flat.positions,
    image_url: orNull(text(detail.image)) ?? undefined,
    rating: number(detail.rating),
    legacy_ref: `tandoor:${String(detail.id)}`,
    created_at: isoOf(detail.created_at),
  }
}

export interface TandoorOptions {
  url: string
  token: string
  public_keyword: string
  category_keyword: string
}

export interface ImportReport {
  imported: string[]
  skipped: string[]
  failed: { name: string; reason: string }[]
  without_image: string[]
}

interface Source {
  base: string
  get: (path: string) => Promise<unknown>
  picture: (url: string) => Promise<Buffer | undefined>
}

const sourceOf = (fetcher: typeof fetch, options: TandoorOptions): Source => {
  const base = options.url.replace(/\/+$/, '')
  const authorization = `Bearer ${options.token}`

  return {
    base,
    get: async (path) => {
      const response = await fetcher(`${base}${path}`, {
        headers: { authorization, accept: 'application/json' },
      })
      if (!response.ok) throw new Error(`Tandoor answered ${response.status} for ${path}`)

      return response.json()
    },
    picture: (url) =>
      fetcher(new URL(url, base), { headers: { authorization } })
        .then(async (response) => (response.ok ? Buffer.from(await response.arrayBuffer()) : undefined))
        .catch(() => undefined),
  }
}

const everything = async (source: Source, path: string): Promise<Json[]> => {
  const found: Json[] = []
  for (let page = 1; page < 500; page += 1) {
    const answered = await source.get(`${path}?page=${page}&page_size=100`)
    if (Array.isArray(answered)) return records(answered)
    if (!isRecord(answered)) break

    found.push(...records(answered.results))
    if (answered.next === null || answered.next === undefined) break
  }

  return found
}

type ImportDeps = Pick<Deps, 'db' | 'config' | 'now' | 'fetch'>

const importOne = async (
  deps: ImportDeps,
  source: Source,
  roles: KeywordRoles,
  owner: string | null,
  id: unknown,
): Promise<{ picture_missing: boolean }> => {
  const detail = await source.get(`/api/recipe/${String(id)}/`)
  if (!isRecord(detail)) throw new Error('unexpected answer')

  const mapped = recipeFromTandoor(detail, roles)
  const picture = mapped.image_url === undefined ? undefined : await source.picture(mapped.image_url)
  const image_id = picture === undefined ? undefined : await storeImage(deps, picture, owner)

  const made = createRecipe(deps, mapped.data, owner, {
    legacy_ref: mapped.legacy_ref,
    step_ingredient_positions: mapped.step_ingredient_positions,
    ...(mapped.created_at === undefined ? {} : { created_at: mapped.created_at }),
    ...(image_id === undefined ? {} : { image_id }),
  })

  if (owner !== null && mapped.rating !== null && mapped.rating >= 1) {
    rateRecipe(deps, made.id, owner, Math.min(5, Math.round(mapped.rating)))
  }

  return { picture_missing: mapped.image_url !== undefined && image_id === undefined }
}

export const importFromTandoor = async (
  deps: ImportDeps,
  options: TandoorOptions,
  log: (line: string) => void,
): Promise<ImportReport> => {
  const source = sourceOf(deps.fetch, options)
  const keywords = (await everything(source, '/api/keyword/')).flatMap((row): TandoorKeyword[] =>
    typeof row.id === 'number' ? [{ id: row.id, name: text(row.name), parent: number(row.parent) }] : [],
  )
  const roles = keywordRoles(keywords, options)
  const found = (id: number | undefined) => (id === undefined ? 'NOT FOUND' : 'found')
  log(
    `Found ${keywords.length} keywords; public keyword ${found(roles.public_id)}, category keyword ${found(roles.category_root_id)}.`,
  )

  const categories = keywords.filter(
    (keyword) => keyword.parent !== null && keyword.parent === roles.category_root_id,
  )
  for (const keyword of categories) categoryIdFor(deps.db, keyword.name)

  const owner =
    deps.db.select({ id: account.id }).from(account).where(eq(account.role, 'admin')).get()?.id ?? null
  const report: ImportReport = { imported: [], skipped: [], failed: [], without_image: [] }

  for (const listed of await everything(source, '/api/recipe/')) {
    const name = text(listed.name)
    if (recipeIdForLegacyRef(deps.db, `tandoor:${String(listed.id)}`) !== undefined) {
      report.skipped.push(name)
      continue
    }

    try {
      const { picture_missing } = await importOne(deps, source, roles, owner, listed.id)
      if (picture_missing) report.without_image.push(name)
      report.imported.push(name)
      log(`Imported: ${name}`)
    } catch (failure) {
      report.failed.push({ name, reason: failure instanceof Error ? failure.message : String(failure) })
      log(`FAILED: ${name}`)
    }
  }

  return report
}
