import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { importFromTandoor } from './import-tandoor.ts'
import { getRecipe, listRecipes, recipeIdForLegacyRef } from './recipes.ts'

const keywords = [
  { id: 1, name: 'Public', parent: null },
  { id: 2, name: 'Categories', parent: null },
  { id: 3, name: 'Bröd', parent: 2 },
  { id: 4, name: 'jul', parent: null },
]

const detail = {
  id: 48,
  name: 'Glutenfritt vörtbröd',
  description: 'Mjukt julbröd.',
  image: null,
  keywords: [{ id: 1 }, { id: 3 }, { id: 4 }],
  working_time: 20,
  waiting_time: 60,
  servings: 2,
  servings_text: 'limpor',
  source_url: 'https://www.example.org/vort',
  rating: null,
  created_at: '2026-12-19T10:00:00+01:00',
  steps: [
    {
      name: 'Deg',
      instruction: 'Blanda allt.',
      order: 0,
      time: 0,
      ingredients: [
        {
          food: { name: 'vörtmix' },
          unit: { name: 'dl' },
          amount: 3,
          note: '',
          order: 0,
          is_header: false,
          no_amount: false,
          original_text: null,
        },
        {
          food: { name: 'salt' },
          unit: null,
          amount: 0,
          note: 'en nypa',
          order: 1,
          is_header: false,
          no_amount: true,
          original_text: null,
        },
      ],
    },
    {
      name: '',
      instruction: 'Grädda i 200 grader.',
      order: 1,
      time: 45,
      ingredients: [
        {
          food: { name: 'smör' },
          unit: { name: 'g' },
          amount: 25,
          note: 'till formen',
          order: 0,
          is_header: false,
          no_amount: false,
          original_text: '25 g smör till formen',
        },
      ],
    },
  ],
}

const tandoor = (seen: string[]): typeof fetch => {
  const answer = (body: unknown) => Promise.resolve(Response.json(body))

  return (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    seen.push(`${new Headers(init?.headers).get('authorization') ?? ''} ${url.pathname}`)

    if (url.pathname === '/api/keyword/') return answer({ results: keywords, next: null })
    if (url.pathname === '/api/recipe/') {
      return answer({ results: [{ id: 48, name: detail.name }], next: null })
    }
    if (url.pathname === '/api/recipe/48/') return answer(detail)

    return Promise.resolve(new Response('', { status: 404 }))
  }
}

const options = {
  url: 'https://old.example/',
  token: 'tda_x',
  public_keyword: 'Public',
  category_keyword: 'Categories',
}

describe('Tandoor import', () => {
  it('copies a recipe with its keywords, groups and step links', async () => {
    const seen: string[] = []
    const deps = testDeps({ fetch: tandoor(seen) })
    const report = await importFromTandoor(deps, options, () => undefined)

    expect(report).toEqual({ imported: ['Glutenfritt vörtbröd'], skipped: [], failed: [], without_image: [] })
    expect(seen.every((line) => line.startsWith('Bearer tda_x '))).toBe(true)

    const id = recipeIdForLegacyRef(deps.db, 'tandoor:48')
    const made = getRecipe(deps.db, { id, editor: true })
    if (made === undefined) throw new Error('not imported')

    expect(made).toMatchObject({
      is_public: true,
      is_draft: false,
      servings: 2,
      servings_text: 'limpor',
      prep_minutes: 20,
      cook_minutes: 60,
      source_name: 'example.org',
      created_at: '2026-12-19T09:00:00.000Z',
    })
    expect(made.categories.map((entry) => entry.name)).toEqual(['Bröd'])
    expect(made.tags.map((entry) => entry.name)).toEqual(['jul'])
    expect(made.ingredients.map((row) => [row.text, row.amount, row.unit, row.food])).toEqual([
      ['# Deg', null, null, 'Deg'],
      ['3 dl vörtmix', 3, 'dl', 'vörtmix'],
      ['salt, en nypa', null, null, 'salt'],
      ['25 g smör till formen', 25, 'g', 'smör'],
    ])
    expect(made.steps.map((row) => [row.text, row.minutes])).toEqual([
      ['Deg\nBlanda allt.', null],
      ['Grädda i 200 grader.', 45],
    ])

    const rowIds = made.ingredients.map((row) => row.id)
    expect(new Set(made.steps[0]?.ingredient_ids)).toEqual(new Set(rowIds.slice(1, 3)))
    expect(made.steps[1]?.ingredient_ids).toEqual(rowIds.slice(3))
  })

  it('skips what an earlier run already imported', async () => {
    const deps = testDeps({ fetch: tandoor([]) })
    await importFromTandoor(deps, options, () => undefined)
    const again = await importFromTandoor(deps, options, () => undefined)

    expect(again.imported).toEqual([])
    expect(again.skipped).toEqual(['Glutenfritt vörtbröd'])
    expect(listRecipes(deps.db, { editor: true })).toHaveLength(1)
  })
})
