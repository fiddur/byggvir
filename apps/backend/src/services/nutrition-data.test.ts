import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import { setting } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import {
  getNutritionFood,
  getNutritionImport,
  importNutrition,
  nutrientsOf,
  removeNutritionData,
  searchNutritionFoods,
  startNutritionImport,
} from './nutrition-data.ts'

const names = [
  { nummer: 29, sv: 'Smör fett 80%', en: 'Butter fat 80%' },
  { nummer: 31, sv: 'Smör osaltat fett ca 80%', en: 'Butter unsalted fat 80%' },
  { nummer: 1559, sv: 'Jordnötssmör', en: 'Peanut butter' },
  { nummer: 1575, sv: 'Sötmandel', en: 'Almond' },
]

const values = [
  { euroFIRkod: 'ENERC', varde: 3203, enhet: 'kJ' },
  { euroFIRkod: 'ENERC', varde: 766, enhet: 'kcal' },
  { euroFIRkod: 'FAT', varde: 86.3, enhet: 'g' },
  { euroFIRkod: 'PROT', varde: 0.6, enhet: 'g' },
  { euroFIRkod: 'CHO', varde: 0, enhet: 'g' },
  { euroFIRkod: 'VITA', varde: 896.2, enhet: 'RE/µg' },
  { euroFIRkod: 'CA', varde: 0.019, enhet: 'g' },
  { euroFIRkod: 'WASTE', varde: 0, enhet: '%' },
  { euroFIRkod: 'VITD_x', varde: 1, enhet: 'µg' },
]

const json = (body: unknown) => Promise.resolve(Response.json(body))

const source =
  (broken: number[] = [], seen: string[] = []) =>
  (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    seen.push(url.pathname + url.search)

    const nummer = /\/livsmedel\/(\d+)\/naringsvarden$/.exec(url.pathname)?.[1]
    if (nummer !== undefined) {
      return broken.includes(Number(nummer))
        ? Promise.resolve(new Response('', { status: 500 }))
        : json(values)
    }

    const offset = Number(url.searchParams.get('offset'))
    const english = url.searchParams.get('sprak') === '2'

    return json({
      _meta: { totalRecords: names.length },
      livsmedel: names
        .slice(offset, offset + 3)
        .map(({ nummer: id, sv, en }) => ({ nummer: id, namn: english ? en : sv, version: '2026-06-29' })),
    })
  }

describe('nutrition data', () => {
  it('maps the source codes to nutrient ids and units', () => {
    expect(nutrientsOf(values)).toEqual({
      nutrients: {
        energy_kj: 3203,
        energy_kcal: 766,
        fat: 86.3,
        protein: 0.6,
        carbohydrate: 0,
        vitamin_a: 896.2,
        calcium: 19,
      },
      waste_percent: 0,
    })
  })

  it('fetches every page and every food, with both names', async () => {
    const seen: string[] = []
    const deps = testDeps({ fetch: source([], seen) })

    expect(getNutritionImport(deps)).toMatchObject({ state: 'never', food_count: 0 })

    const status = await importNutrition(deps)

    expect(status).toMatchObject({ state: 'done', total: 4, done: 4, skipped: 0, food_count: 4, error: null })
    expect(seen.filter((path) => path.includes('sprak=1') && path.includes('offset='))).toHaveLength(2)

    const [butter] = searchNutritionFoods(deps.db, 'smör')
    expect(butter).toMatchObject({ name: 'Smör fett 80%', name_en: 'Butter fat 80%', energy_kcal: 766 })
    expect(getNutritionFood(deps.db, butter?.id ?? '')?.nutrients.calcium).toBe(19)
  })

  it('puts the closest name first and finds English names', async () => {
    const deps = testDeps({ fetch: source() })
    await importNutrition(deps)

    expect(searchNutritionFoods(deps.db, 'smör').map((food) => food.name)).toEqual([
      'Smör fett 80%',
      'Smör osaltat fett ca 80%',
      'Jordnötssmör',
    ])
    expect(searchNutritionFoods(deps.db, 'smör osaltat').map((food) => food.source_id)).toEqual(['31'])
    expect(searchNutritionFoods(deps.db, 'Almond').map((food) => food.name)).toEqual(['Sötmandel'])
    expect(searchNutritionFoods(deps.db, '  ')).toEqual([])
    expect(searchNutritionFoods(deps.db, 'smör', 1)).toHaveLength(1)
  })

  it('skips a food that cannot be fetched and keeps one row per food when run again', async () => {
    const deps = testDeps({ fetch: source([1575]) })

    expect(await importNutrition(deps)).toMatchObject({ state: 'done', done: 3, skipped: 1, food_count: 3 })

    const again = await importNutrition({ ...deps, fetch: source() })
    expect(again).toMatchObject({ state: 'done', done: 4, skipped: 0, food_count: 4 })
  })

  it('stops when the source goes quiet part of the way', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({ nummer: index + 1, namn: `Mat ${index + 1}` }))
    const seen: string[] = []
    const deps = testDeps({
      fetch: (input) => {
        const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
        const nummer = /\/livsmedel\/(\d+)\/naringsvarden$/.exec(url.pathname)?.[1]
        if (nummer === undefined) {
          return json({
            _meta: { totalRecords: many.length },
            livsmedel: many.slice(Number(url.searchParams.get('offset'))),
          })
        }
        seen.push(nummer)

        return Number(nummer) <= 5 ? json(values) : Promise.resolve(new Response('', { status: 500 }))
      },
    })

    const status = await importNutrition(deps)

    expect(status).toMatchObject({ state: 'failed', error: 'unreachable', done: 5, food_count: 5 })
    expect(new Set(seen).size).toBeLessThan(40)
  })

  it('reports a source that cannot be reached', async () => {
    const deps = testDeps()

    expect(await importNutrition(deps)).toMatchObject({
      state: 'failed',
      error: 'unreachable',
      food_count: 0,
    })
  })

  it('starts one fetch at a time and gives up on one that went silent', async () => {
    const deps = testDeps({ fetch: () => new Promise(() => undefined) })

    expect(startNutritionImport(deps).state).toBe('running')
    const first = deps.db.select().from(setting).where(eq(setting.key, 'nutrition_import')).get()?.value
    expect(startNutritionImport(deps).state).toBe('running')
    expect(deps.db.select().from(setting).where(eq(setting.key, 'nutrition_import')).get()?.value).toBe(first)
    expect(removeNutritionData(deps)).toBeUndefined()

    const later = { ...deps, now: () => new Date('2026-12-22T12:04:00Z') }
    expect(getNutritionImport(later)).toMatchObject({ state: 'failed', error: 'interrupted' })
  })

  it('removes the copy', async () => {
    const deps = testDeps({ fetch: source() })
    await importNutrition(deps)

    expect(removeNutritionData(deps)).toMatchObject({ state: 'never', food_count: 0 })
    expect(searchNutritionFoods(deps.db, 'smör')).toEqual([])
  })
})
