import type { NutrientValues, NutritionFood, NutritionFoodHit, NutritionImport } from '@byggvir/shared'

import { foldText, nutrientAmount, nutrientFor } from '@byggvir/shared'
import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'

import type { Database, Transaction } from '../db/client.ts'
import type { Deps } from '../deps.ts'

import { nutritionFood, setting } from '../db/schema.ts'
import { newId } from '../tokens.ts'

type Needs = Pick<Deps, 'db' | 'config' | 'now' | 'fetch'>
type Source = Pick<Deps, 'config' | 'fetch'>

const SOURCE = 'livsmedelsverket'
const STATUS_KEY = 'nutrition_import'
const PAGE_SIZE = 200
const WORKERS = 4
const ATTEMPTS = 2
const TIMEOUT_MS = 30_000
const STALE_MS = 3 * 60_000
const SAVE_EVERY = 25
const GIVE_UP_AFTER = 20
const SWEDISH = 1
const ENGLISH = 2

const catalogSchema = z.object({
  _meta: z.object({ totalRecords: z.number() }),
  livsmedel: z.array(z.object({ nummer: z.number(), namn: z.string(), version: z.string().nullish() })),
})

const valuesSchema = z.array(
  z.object({ euroFIRkod: z.string().nullish(), varde: z.number().nullish(), enhet: z.string().nullish() }),
)

const statusSchema = z.object({
  state: z.enum(['running', 'done', 'failed']),
  total: z.number(),
  done: z.number(),
  skipped: z.number(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
  error: z.enum(['interrupted', 'unreachable']).nullable(),
  heartbeat_at: z.string(),
})

type Status = z.output<typeof statusSchema>
type CatalogEntry = z.output<typeof catalogSchema>['livsmedel'][number]
type Values = z.output<typeof valuesSchema>

const fetchJson = async <Schema extends z.ZodType>(
  deps: Source,
  path: string,
  schema: Schema,
): Promise<z.output<Schema>> => {
  const response = await deps.fetch(`${deps.config.livsmedelsverket_url}${path}`, {
    headers: { accept: 'application/json', 'user-agent': 'byggvir' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Livsmedelsverket answered ${response.status} for ${path}`)

  return schema.parse(await response.json())
}

const catalog = async (
  deps: Source,
  language: number,
  held: CatalogEntry[] = [],
): Promise<CatalogEntry[]> => {
  const page = await fetchJson(
    deps,
    `/livsmedel?offset=${held.length}&limit=${PAGE_SIZE}&sprak=${language}`,
    catalogSchema,
  )
  const all = [...held, ...page.livsmedel]

  return page.livsmedel.length === 0 || all.length >= page._meta.totalRecords
    ? all
    : catalog(deps, language, all)
}

export const nutrientsOf = (values: Values): { nutrients: NutrientValues; waste_percent: number | null } => {
  const waste = values.find((row) => row.euroFIRkod === 'WASTE')?.varde ?? null
  const entries = values.flatMap((row) => {
    const nutrient = nutrientFor(row.euroFIRkod ?? '', row.enhet ?? '')
    const amount =
      nutrient === undefined || typeof row.varde !== 'number'
        ? undefined
        : nutrientAmount(nutrient, row.varde, row.enhet ?? '')

    return nutrient === undefined || amount === undefined || !Number.isFinite(amount)
      ? []
      : [[nutrient.id, amount] as const]
  })

  return { nutrients: Object.fromEntries(entries), waste_percent: waste }
}

const stored = (db: Database): Status | undefined => {
  const value = db.select().from(setting).where(eq(setting.key, STATUS_KEY)).get()?.value
  if (value === undefined) return undefined

  try {
    return statusSchema.parse(JSON.parse(value))
  } catch {
    return undefined
  }
}

const save = (db: Database, status: Status): void => {
  const value = JSON.stringify(status)

  db.insert(setting)
    .values({ key: STATUS_KEY, value })
    .onConflictDoUpdate({ target: setting.key, set: { value } })
    .run()
}

const foodCount = (db: Database): number =>
  db
    .select({ count: sql<number>`count(*)` })
    .from(nutritionFood)
    .where(eq(nutritionFood.source, SOURCE))
    .get()?.count ?? 0

export const getNutritionImport = ({ db, now }: Pick<Deps, 'db' | 'now'>): NutritionImport => {
  const held = stored(db)
  const food_count = foodCount(db)
  if (held === undefined) {
    return {
      source: SOURCE,
      state: 'never',
      total: 0,
      done: 0,
      skipped: 0,
      started_at: null,
      finished_at: null,
      error: null,
      food_count,
    }
  }

  const { heartbeat_at, ...status } = held
  const stale = held.state === 'running' && now().getTime() - Date.parse(heartbeat_at) > STALE_MS

  return {
    source: SOURCE,
    ...status,
    ...(stale ? { state: 'failed' as const, error: 'interrupted' as const } : {}),
    food_count,
  }
}

const valuesFor = async (deps: Source, nummer: number, attempt = 1): Promise<Values | undefined> => {
  try {
    return await fetchJson(deps, `/livsmedel/${nummer}/naringsvarden?sprak=${SWEDISH}`, valuesSchema)
  } catch {
    return attempt < ATTEMPTS ? valuesFor(deps, nummer, attempt + 1) : undefined
  }
}

const importOne = async (
  deps: Needs,
  entry: CatalogEntry,
  english: Map<number, string>,
): Promise<boolean> => {
  const values = await valuesFor(deps, entry.nummer)
  if (values === undefined) return false

  const name_en = english.get(entry.nummer) ?? null
  const row = {
    name: entry.namn,
    name_en,
    search_key: foldText(`${entry.namn} ${name_en ?? ''}`),
    version: entry.version ?? null,
    ...nutrientsOf(values),
  }

  deps.db
    .insert(nutritionFood)
    .values({ id: newId(), source: SOURCE, source_id: String(entry.nummer), ...row })
    .onConflictDoUpdate({ target: [nutritionFood.source, nutritionFood.source_id], set: row })
    .run()

  return true
}

const begin = ({ db, now }: Pick<Deps, 'db' | 'now'>): Status => {
  const at = now().toISOString()
  const status: Status = {
    state: 'running',
    total: 0,
    done: 0,
    skipped: 0,
    started_at: at,
    finished_at: null,
    error: null,
    heartbeat_at: at,
  }
  save(db, status)

  return status
}

const run = async (deps: Needs, started: Status, report: (line: string) => void): Promise<void> => {
  const { db, now } = deps
  const progress = { done: 0, skipped: 0 }
  const failing = { in_a_row: 0 }
  const at = () => now().toISOString()

  try {
    const foods = await catalog(deps, SWEDISH)
    const english = await catalog(deps, ENGLISH).then(
      (entries) => new Map(entries.map((entry) => [entry.nummer, entry.namn] as const)),
      () => new Map<number, string>(),
    )
    const running = (): Status => ({ ...started, total: foods.length, ...progress, heartbeat_at: at() })
    save(db, running())
    report(`${foods.length} foods to fetch`)

    const queue = foods.values()
    const work = async (): Promise<void> => {
      for (const entry of queue) {
        if (failing.in_a_row >= GIVE_UP_AFTER) return

        const fetched = await importOne(deps, entry, english)
        failing.in_a_row = fetched ? 0 : failing.in_a_row + 1
        if (fetched) progress.done += 1
        else progress.skipped += 1

        if ((progress.done + progress.skipped) % SAVE_EVERY === 0) {
          save(db, running())
          report(`${progress.done + progress.skipped} of ${foods.length}`)
        }
      }
    }
    await Promise.all(Array.from({ length: WORKERS }, work))

    const failed = foods.length === 0 || progress.done === 0 || failing.in_a_row >= GIVE_UP_AFTER
    save(db, {
      ...running(),
      state: failed ? 'failed' : 'done',
      error: failed ? 'unreachable' : null,
      finished_at: at(),
    })
  } catch {
    save(db, {
      ...started,
      ...progress,
      state: 'failed',
      error: 'unreachable',
      finished_at: at(),
      heartbeat_at: at(),
    })
  }
}

export const importNutrition = async (
  deps: Needs,
  report: (line: string) => void = () => undefined,
): Promise<NutritionImport> => {
  if (getNutritionImport(deps).state !== 'running') await run(deps, begin(deps), report)

  return getNutritionImport(deps)
}

export const startNutritionImport = (deps: Needs): NutritionImport => {
  if (getNutritionImport(deps).state !== 'running') void run(deps, begin(deps), () => undefined)

  return getNutritionImport(deps)
}

export const removeNutritionData = (deps: Pick<Deps, 'db' | 'now'>): NutritionImport | undefined => {
  if (getNutritionImport(deps).state === 'running') return undefined

  deps.db.transaction((tx) => {
    tx.delete(nutritionFood).where(eq(nutritionFood.source, SOURCE)).run()
    tx.delete(setting).where(eq(setting.key, STATUS_KEY)).run()
  })

  return getNutritionImport(deps)
}

type Row = typeof nutritionFood.$inferSelect

export const nutritionFoodHit = (row: Row): NutritionFoodHit => ({
  id: row.id,
  source: row.source,
  source_id: row.source_id,
  name: row.name,
  name_en: row.name_en,
  energy_kcal: row.nutrients.energy_kcal ?? null,
  fat: row.nutrients.fat ?? null,
  carbohydrate: row.nutrients.carbohydrate ?? null,
  protein: row.nutrients.protein ?? null,
})

const rankOf = (name: string, wanted: string, first: string): number => {
  const folded = foldText(name)
  if (folded === wanted) return 0
  if (folded.startsWith(wanted)) return 1

  return folded.split(/\s+/).some((word) => word.startsWith(first)) ? 2 : 3
}

const CANDIDATES = 500

export const searchNutritionFoods = (
  db: Database | Transaction,
  q: string,
  limit = 20,
): NutritionFoodHit[] => {
  const wanted = foldText(q).replaceAll(/\s+/g, ' ')
  const words = wanted.split(' ').filter((word) => word !== '')
  const [first] = words
  if (first === undefined) return []

  const rank = (row: Row): number =>
    Math.min(rankOf(row.name, wanted, first), row.name_en === null ? 3 : rankOf(row.name_en, wanted, first))

  return db
    .select()
    .from(nutritionFood)
    .where(and(...words.map((word) => sql`instr(${nutritionFood.search_key}, ${word}) > 0`)))
    .limit(CANDIDATES)
    .all()
    .map((row) => ({ row, rank: rank(row) }))
    .toSorted(
      (a, b) =>
        a.rank - b.rank ||
        a.row.name.length - b.row.name.length ||
        a.row.name.localeCompare(b.row.name, 'sv'),
    )
    .slice(0, limit)
    .map(({ row }) => nutritionFoodHit(row))
}

export const getNutritionFood = (db: Database | Transaction, id: string): NutritionFood | undefined => {
  const row = db.select().from(nutritionFood).where(eq(nutritionFood.id, id)).get()

  return row === undefined
    ? undefined
    : {
        ...nutritionFoodHit(row),
        version: row.version,
        waste_percent: row.waste_percent,
        nutrients: row.nutrients,
      }
}
