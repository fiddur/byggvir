import type { ShoppingRow } from '@byggvir/shared'

import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { makeGrotti } from '../testing/grotti.ts'
import { testDeps } from '../testing/harness.ts'
import { createApiToken } from './accounts.ts'
import { createRecipe, getRecipe } from './recipes.ts'

const CHANGE = 'change-0000-0000-0001'

const lines = [
  '# Deg',
  '3½ dl mandelmjöl',
  '2 ägg',
  '12-15 dl mjölk',
  '4 dl rundkornigt ris, grötris',
  '2 msk smör',
  'salt',
]

const open = async (recipe: object = {}) => {
  const clock = { at: Date.parse('2026-12-28T12:00:00Z') }
  const now = () => new Date(clock.at)
  const grotti = makeGrotti(undefined, now)
  const deps = testDeps({ now, ask_outside: grotti.ask_outside })
  const created_at = now().toISOString()
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at },
      { id: 'a2', name: 'Sara', role: 'editor', created_at },
    ])
    .run()
  const made = createRecipe(
    deps,
    recipeInputSchema.parse({
      title: 'Mandelscones',
      servings: 4,
      is_public: true,
      ingredients: lines.map((text) => ({ text })),
      ...recipe,
    }),
    null,
  )
  const held = getRecipe(deps.db, { id: made.id, editor: true })
  if (held === undefined) throw new Error('No recipe')

  const app = buildApp(deps)
  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, id = 'a1') =>
    app.inject({
      method,
      url,
      headers: { cookie: `byggvir_session=${deps.sessions.issue(id)}` },
      ...(payload === undefined ? {} : { payload }),
    })
  const connect = async () => {
    const asked = await call('POST', '/api/grotti/connect', { address: grotti.address })
    await call('GET', grotti.approve(asked.json().url))
    grotti.seen.length = 0
  }
  const compare = async (changes: object = {}) => {
    const answer = await call('POST', '/api/grotti/compare', {
      recipe_id: held.id,
      servings: 4,
      household_id: 'ekbacken',
      ...changes,
    })

    return { status: answer.statusCode, ...answer.json() }
  }
  const itemsOf = (rows: ShoppingRow[]) =>
    rows.map(({ ingredient_id, to_add, thing_id }) => ({
      ingredient_id,
      amount: to_add?.amount ?? null,
      unit: to_add?.unit ?? null,
      thing_id,
    }))
  const add = async (rows: ShoppingRow[], changes: object = {}) => {
    const answer = await call('POST', '/api/grotti/add', {
      recipe_id: held.id,
      list_id: 'vecka',
      change_id: CHANGE,
      items: itemsOf(rows),
      ...changes,
    })

    return { status: answer.statusCode, ...answer.json() }
  }
  const sentTo = (path: string) =>
    grotti.seen.filter((one) => one.path === path).map(({ body }) => JSON.parse(body))
  await connect()

  return { add, app, call, clock, compare, connect, deps, grotti, recipe: held, sentTo }
}

const COMPARE = '/api/households/ekbacken/compare'
const ITEMS = '/api/lists/vecka/items'

describe('the lists to choose from', () => {
  it('come with the names of their households', async () => {
    const { call, grotti } = await open()
    grotti.lists.push(
      { id: 'presenter', name: 'Presenter', household_id: null },
      { id: 'stugan', name: 'Stugan', household_id: 'sommar' },
    )

    expect((await call('GET', '/api/grotti/lists')).json()).toEqual({
      lists: [
        { id: 'vecka', name: 'Veckohandling', household_id: 'ekbacken', household_name: 'Ekbacken' },
        { id: 'presenter', name: 'Presenter', household_id: null, household_name: null },
        { id: 'stugan', name: 'Stugan', household_id: 'sommar', household_name: null },
      ],
    })
  })

  it('come without them when the person took that right away, which the panel then knows', async () => {
    const { call, grotti } = await open()
    grotti.held.rights = ['lists:add']

    expect((await call('GET', '/api/grotti/lists')).json().lists[0].household_name).toBeNull()
    expect(grotti.seen.some(({ path }) => path === '/api/households')).toBe(false)
    expect((await call('GET', '/api/grotti')).json().connection.can_compare).toBe(false)
  })

  it('are refused when Byggvir may not add to them', async () => {
    const { call, grotti } = await open()
    grotti.held.rights = ['pantry:read']
    const answer = await call('GET', '/api/grotti/lists')

    expect([answer.statusCode, answer.json().error]).toEqual([409, 'grotti_not_allowed'])
  })
})

describe('comparing a recipe with what is at home', () => {
  it('sends the whole recipe for the chosen servings, without its headings', async () => {
    const { compare, sentTo } = await open()
    await compare({ servings: 2 })

    expect(sentTo(COMPARE)).toEqual([
      {
        ingredients: [
          expect.objectContaining({ name: 'mandelmjöl', amount: 1.75, unit: 'dl' }),
          expect.objectContaining({ name: 'ägg', amount: 1 }),
          expect.objectContaining({ name: 'mjölk', amount: 6, amount_max: 7.5, unit: 'dl' }),
          expect.objectContaining({ name: 'rundkornigt ris', note: 'grötris', amount: 2, unit: 'dl' }),
          expect.objectContaining({ name: 'smör', amount: 1, unit: 'msk' }),
          { name: 'salt', grams_per_dl: 122 },
        ],
      },
    ])
  })

  it('says how it is at home and what to add, by the ids of the ingredients here', async () => {
    const { compare, grotti, recipe } = await open()
    grotti.pantry.set('mandelmjöl', { thing_id: 't1', amount: 2.5, unit: 'dl', place: 'Skafferiet' })
    grotti.pantry.set('ägg', { thing_id: 't2', amount: 8, unit: null })
    grotti.pantry.set('smör', { thing_id: 't3', amount: 250, unit: 'g' })
    grotti.pantry.set('salt', { thing_id: 't4', amount: null, unit: null, is_always: true })
    const { compared, why, rows } = await compare()

    expect([compared, why]).toEqual([true, null])
    expect(rows).toEqual([
      {
        ingredient_id: recipe.ingredients[1]?.id,
        name: 'mandelmjöl',
        state: 'short',
        at_home: [{ amount: 2.5, unit: 'dl' }],
        places: ['Skafferiet'],
        to_add: { amount: 1, unit: 'dl' },
        thing_id: 't1',
      },
      expect.objectContaining({ name: 'ägg', state: 'enough', to_add: { amount: 2, unit: null } }),
      expect.objectContaining({ name: 'mjölk', state: 'missing', to_add: { amount: 15, unit: 'dl' } }),
      expect.objectContaining({ name: 'rundkornigt ris', state: 'missing' }),
      expect.objectContaining({ name: 'smör', state: 'some', to_add: { amount: 2, unit: 'msk' } }),
      expect.objectContaining({ name: 'salt', state: 'always', to_add: null, thing_id: 't4' }),
    ])
  })

  it('counts batches for a recipe without a number of servings', async () => {
    const { compare, sentTo } = await open({ servings: null })
    await compare({ servings: 2.5 })

    expect(sentTo(COMPARE)[0].ingredients[1]).toMatchObject({ name: 'ägg', amount: 5 })
  })

  it('goes on without comparing when it cannot, and says why', async () => {
    const { call, compare, grotti } = await open()
    const outside = await compare({ household_id: null })
    expect(outside).toMatchObject({ status: 200, compared: false, why: 'no_household' })
    expect(outside.rows.map(({ name, state, to_add }: ShoppingRow) => [name, state, to_add])).toEqual([
      ['mandelmjöl', null, { amount: 3.5, unit: 'dl' }],
      ['ägg', null, { amount: 2, unit: null }],
      ['mjölk', null, { amount: 15, unit: 'dl' }],
      ['rundkornigt ris', null, { amount: 4, unit: 'dl' }],
      ['smör', null, { amount: 2, unit: 'msk' }],
      ['salt', null, null],
    ])
    expect(await compare({ household_id: 'sommar' })).toMatchObject({
      compared: false,
      why: 'household_not_chosen',
    })

    grotti.held.rights = ['lists:add']
    expect(await compare()).toMatchObject({ compared: false, why: 'no_right' })
    await call('GET', '/api/grotti/lists')
    grotti.seen.length = 0
    expect(await compare()).toMatchObject({ compared: false, why: 'no_right' })
    expect(grotti.seen).toEqual([])
  })

  it('refuses an id that could lead to another address', async () => {
    const { add, compare, grotti } = await open()
    const { rows } = await compare({ household_id: null })
    expect((await compare({ household_id: '../me' })).status).toBe(400)
    expect((await add(rows, { list_id: 'a/b' })).status).toBe(400)
    expect(grotti.seen).toEqual([])
  })
})

describe('adding to a list', () => {
  it('sends what the person saw, with the recipe and a stamp but never what has been seen', async () => {
    const { add, compare, grotti, sentTo } = await open()
    grotti.pantry.set('mandelmjöl', { thing_id: 't1', amount: 2.5, unit: 'dl' })
    const { rows } = await compare()
    const chosen = rows.filter(({ name }: ShoppingRow) => ['mandelmjöl', 'ägg', 'salt'].includes(name))
    const from = {
      recipe_name: 'Mandelscones',
      recipe_url: 'http://localhost:3000/r/mandelscones',
      recipe_private: false,
    }

    expect(await add(chosen)).toEqual({ status: 200, added: 3 })
    expect(sentTo(ITEMS)).toEqual([
      {
        items: [
          { name: 'mandelmjöl', amount: 1, unit: 'dl', thing_id: 't1', ...from },
          { name: 'ägg', amount: 2, ...from },
          { name: 'salt', ...from },
        ],
        change: { id: CHANGE, made_at: '2026-12-28T12:00:00.000Z' },
      },
    ])
  })

  it('says that a private recipe or a draft is private, without a share key', async () => {
    for (const hidden of [{ is_public: false }, { is_draft: true }]) {
      const { add, compare, sentTo } = await open(hidden)
      const { rows } = await compare()
      await add(rows)

      expect(sentTo(ITEMS)[0].items[0]).toMatchObject({
        recipe_private: true,
        recipe_url: 'http://localhost:3000/r/mandelscones',
      })
    }
  })

  it('adds once when the answer was lost and it is sent again', async () => {
    const { add, compare, grotti } = await open()
    const { rows } = await compare()
    grotti.held.loses_answer = true
    expect(await add(rows)).toMatchObject({ status: 502, error: 'grotti_no_answer' })
    grotti.held.loses_answer = false
    expect(await add(rows)).toEqual({ status: 200, added: 6 })
    expect(grotti.on_lists.get('vecka')).toHaveLength(6)
  })

  it('sends a long recipe in parts, each with an id that stays the same', async () => {
    const { add, compare, grotti, sentTo } = await open({
      ingredients: Array.from({ length: 250 }, (_, index) => ({ text: `1 dl sak${index}` })),
    })
    const { rows } = await compare()
    expect(await add(rows)).toEqual({ status: 200, added: 250 })
    expect(await add(rows)).toEqual({ status: 200, added: 250 })
    expect(grotti.on_lists.get('vecka')).toHaveLength(250)
    expect(sentTo(ITEMS).map(({ items }) => items.length)).toEqual([200, 50, 200, 50])
    expect(new Set(sentTo(ITEMS).map(({ change }) => change.id)).size).toBe(2)
  })

  it('refuses an ingredient that is not in the recipe', async () => {
    const { add, compare, grotti } = await open()
    const { rows } = await compare()
    expect(await add([{ ...rows[0], ingredient_id: 'other' }])).toMatchObject({
      status: 409,
      error: 'grotti_recipe_changed',
    })
    expect(grotti.on_lists.size).toBe(0)
  })

  it('tells each thing that can go wrong apart, and never says that it is done', async () => {
    const { add, compare, grotti } = await open()
    const { rows } = await compare()
    const answers = [
      [{ status: 403, body: '{"error":"not_allowed"}' }, 'grotti_not_allowed'],
      [{ status: 404, body: '{"error":"not_found"}' }, 'grotti_list_gone'],
      [{ status: 410, body: '{"error":"deleted"}' }, 'grotti_list_gone'],
      [{ status: 429, body: '{"error":"too_many"}' }, 'grotti_no_answer'],
      [{ status: 503, body: '' }, 'grotti_no_answer'],
      [{ status: 200, body: '<html>Sign in to the wifi</html>' }, 'grotti_no_answer'],
      [{ status: 200, body: '{"changes":[{"kind":"list_gone","id":"vecka"}],"seen":3}' }, 'grotti_list_gone'],
    ] as const
    for (const [answer, error] of answers) {
      grotti.held.answer = (path) => (path === ITEMS ? answer : undefined)
      expect(await add(rows)).toMatchObject({ error })
    }
    grotti.held.answer = undefined
    grotti.held.is_down = true
    expect(await add(rows)).toMatchObject({ status: 502, error: 'grotti_no_answer' })
  })

  it('renews an old key by itself, and asks to connect again when Byggvir was removed', async () => {
    const { add, call, clock, compare, grotti } = await open()
    const { rows } = await compare()
    grotti.access.clear()
    expect((await add(rows)).status).toBe(200)
    clock.at += 2 * 3_600_000
    expect((await compare()).status).toBe(200)

    grotti.forget()
    expect(await add(rows, { change_id: 'change-0000-0000-0002' })).toMatchObject({
      status: 409,
      error: 'grotti_sign_in_again',
    })
    expect((await call('GET', '/api/grotti')).json().connection.state).toBe('sign_in_again')
  })
})

describe('who may use it', () => {
  it('is the person with the connection, signed in here, and nobody else', async () => {
    const { app, call, compare, deps, recipe } = await open()
    const { rows } = await compare()
    const token = createApiToken(deps, 'a1', 'script')
    const items = [{ ingredient_id: rows[0].ingredient_id, amount: 1, unit: 'dl', thing_id: null }]
    const calls = [
      ['GET', '/api/grotti/lists', undefined],
      ['POST', '/api/grotti/compare', { recipe_id: recipe.id, servings: 4, household_id: 'ekbacken' }],
      ['POST', '/api/grotti/add', { recipe_id: recipe.id, list_id: 'vecka', change_id: CHANGE, items }],
    ] as const
    for (const [method, url, payload] of calls) {
      const body = payload === undefined ? {} : { payload }
      const statuses = [
        (await app.inject({ method, url, ...body })).statusCode,
        (await app.inject({ method, url, ...body, headers: { authorization: `Bearer ${token}` } }))
          .statusCode,
      ]
      const other = await call(method, url, payload, 'a2')

      expect(statuses).toEqual([401, 403])
      expect([other.statusCode, other.json().error]).toEqual([409, 'grotti_not_connected'])
    }
  })

  it('shows the button only to those who are signed in', async () => {
    const { app, call, grotti } = await open()
    grotti.held.is_down = true

    expect((await app.inject('/r/mandelscones')).body).not.toContain('shopping')
    expect((await call('GET', '/r/mandelscones')).body).toContain('class="shopping-open"')
  })
})
