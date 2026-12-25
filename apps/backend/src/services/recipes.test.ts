import { recipeInputSchema, recipePatchSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { account, food, image } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import {
  createRecipe,
  createVariation,
  deleteRecipe,
  getRecipe,
  listRecipes,
  rateRecipe,
  recipeIdForSlug,
  updateRecipe,
} from './recipes.ts'

const bread = (extra: Record<string, unknown> = {}) =>
  recipeInputSchema.parse({
    title: 'Surdegsbröd med råg',
    servings: 2,
    servings_text: 'bröd',
    is_public: true,
    categories: ['Bröd'],
    tags: ['surdeg'],
    ingredients: [{ text: '# Fördeg' }, { text: '2 dl rågsurdeg' }, { text: '500 g rågmjöl' }],
    steps: [{ text: 'Blanda.' }, { text: 'Grädda.' }],
    ...extra,
  })

const person = (deps: ReturnType<typeof testDeps>, id: string): string => {
  deps.db
    .insert(account)
    .values({ id, name: id, email: null, role: 'editor', created_at: deps.now().toISOString() })
    .run()

  return id
}

describe('recipes', () => {
  it('stores a recipe with parsed ingredient rows', () => {
    const deps = testDeps()
    const made = createRecipe(deps, bread(), null)

    expect(made.slug).toBe('surdegsbrod-med-rag')
    expect(made.ingredients.map((row) => [row.is_header, row.amount, row.unit, row.food])).toEqual([
      [true, null, null, 'Fördeg'],
      [false, 2, 'dl', 'rågsurdeg'],
      [false, 500, 'g', 'rågmjöl'],
    ])
    expect(made.categories.map((entry) => entry.name)).toEqual(['Bröd'])
  })

  it('keeps every field a patch does not mention', () => {
    const deps = testDeps()
    const made = createRecipe(deps, bread(), null)

    updateRecipe(deps, made.id, recipePatchSchema.parse({ description: 'Saftigt.' }))
    const after = getRecipe(deps.db, { id: made.id, editor: true })

    expect(after?.description).toBe('Saftigt.')
    expect(after?.is_public).toBe(true)
    expect(after?.servings).toBe(2)
    expect(after?.ingredients).toHaveLength(3)
    expect(after?.tags.map((entry) => entry.name)).toEqual(['surdeg'])
  })

  it('remembers which step is going when another starts', () => {
    const deps = testDeps()
    const steps = [
      { text: 'Rör.', starts_during: 1 },
      { text: 'Vispa.', starts_during: 1 },
      { text: 'Baka.' },
    ]
    const made = createRecipe(deps, bread({ steps }), null)
    const [first, second, third] = made.steps

    expect(made.steps.map((row) => row.starts_during)).toEqual([null, 1, null])

    const moved = updateRecipe(
      deps,
      made.id,
      recipePatchSchema.parse({
        steps: [third, first, second].map((row) => ({ id: row?.id, text: row?.text })),
      }),
    )
    expect(moved?.steps.map((row) => row.starts_during)).toEqual([null, null, 2])
  })

  it('remembers a step that goes on at the same time, also one further down', () => {
    const deps = testDeps()
    const steps = [{ text: 'Rosta.', alongside: 2 }, { text: 'Rör.', alongside: 2 }, { text: 'Blanda.' }]
    const made = createRecipe(deps, bread({ steps }), null)

    expect(made.steps.map((row) => row.alongside)).toEqual([2, null, null])

    const moved = updateRecipe(
      deps,
      made.id,
      recipePatchSchema.parse({
        steps: made.steps.toReversed().map((row) => ({ id: row.id, text: row.text })),
      }),
    )
    expect(moved?.steps.map((row) => row.alongside)).toEqual([null, null, 2])

    const variation = createVariation(deps, made.id, 'Variant', person(deps, 'a1'))
    expect(variation?.steps.map((row) => row.alongside)).toEqual([null, null, 2])
  })

  it('links steps to rows and earlier steps by number, and keeps the links of steps that move', () => {
    const deps = testDeps()
    const made = createRecipe(
      deps,
      bread({
        steps: [
          { text: 'Rör.', summary: 'Rör', ingredient_numbers: [2] },
          { text: 'Knåda.', summary: 'Knåda', ingredient_numbers: [3, 99], builds_on: [1, 2, 7] },
          { text: 'Tips.' },
        ],
      }),
      null,
    )
    const [first, second] = made.steps

    expect(made.steps.map((row) => [row.summary, row.builds_on])).toEqual([
      ['Rör', []],
      ['Knåda', [1]],
      [null, []],
    ])
    expect(second?.ingredient_ids).toEqual([made.ingredients[2]?.id])

    const after = updateRecipe(
      deps,
      made.id,
      recipePatchSchema.parse({
        steps: [{ text: 'Väg upp.' }, { id: first?.id, text: 'Rör om.' }, { id: second?.id, text: 'Knåda.' }],
      }),
    )
    expect(after?.steps.map((row) => [row.summary, row.builds_on, row.ingredient_ids.length])).toEqual([
      [null, [], 0],
      ['Rör', [], 1],
      ['Knåda', [2], 1],
    ])

    const variation = createVariation(deps, made.id, 'Variant', person(deps, 'a1'))
    expect(variation?.steps.map((row) => [row.summary, row.builds_on, row.ingredient_ids.length])).toEqual([
      [null, [], 0],
      ['Rör', [], 1],
      ['Knåda', [2], 1],
    ])
  })

  it('counts a recipe with a source as a copy until told otherwise, and a variation of it as adapted', () => {
    const deps = testDeps()
    const made = createRecipe(deps, bread({ source_name: 'Brödboken' }), null)
    const patch = (fields: object) =>
      updateRecipe(deps, made.id, recipePatchSchema.parse(fields))?.source_relation

    expect(made.source_relation).toBe('copy')
    expect(createVariation(deps, made.id, 'Variant', person(deps, 'a1'))?.source_relation).toBe('adapted')
    expect(patch({ source_relation: 'adapted' })).toBe('adapted')
    expect(patch({ title: 'Bröd' })).toBe('adapted')
    expect(patch({ source_name: null })).toBeNull()
    expect(createRecipe(deps, bread(), null).source_relation).toBeNull()
  })

  it('keeps the pictures of a step until they are taken away, and copies them to a variation', () => {
    const deps = testDeps()
    const picture = (id: string) =>
      deps.db.insert(image).values({ id, width: 4, height: 3, created_at: '2026-12-22' }).run()
    picture('p1')
    picture('p2')
    const made = createRecipe(
      deps,
      bread({ steps: [{ text: 'Rör.', image_ids: ['p2', 'gone', 'p1', 'p2'] }, { text: 'Knåda.' }] }),
      null,
    )
    const [first] = made.steps
    const save = (steps: object[]) => updateRecipe(deps, made.id, recipePatchSchema.parse({ steps }))

    expect(made.steps.map((row) => row.image_ids)).toEqual([['p2', 'p1'], []])
    expect(
      createVariation(deps, made.id, 'Variant', person(deps, 'a1'))?.steps.map((row) => row.image_ids),
    ).toEqual([['p2', 'p1'], []])
    expect(save([{ id: first?.id, text: 'Rör om.' }])?.steps[0]?.image_ids).toEqual(['p2', 'p1'])
    expect(save([{ id: first?.id, text: 'Rör om.', image_ids: [] }])?.steps[0]?.image_ids).toEqual([])
  })

  it('redirects the old slug after a rename', () => {
    const deps = testDeps()
    const made = createRecipe(deps, bread(), null)

    updateRecipe(deps, made.id, recipePatchSchema.parse({ title: 'Rågbröd' }))

    expect(getRecipe(deps.db, { id: made.id, editor: true })?.slug).toBe('ragbrod')
    expect(recipeIdForSlug(deps.db, 'surdegsbrod-med-rag')).toBe(made.id)
  })

  it('hides drafts, private and deleted recipes from visitors', () => {
    const deps = testDeps()
    const open = createRecipe(deps, bread(), null)
    createRecipe(deps, bread({ title: 'Utkast', is_draft: true }), null)
    createRecipe(deps, bread({ title: 'Privat', is_public: false }), null)

    expect(listRecipes(deps.db, { editor: false }).map((entry) => entry.title)).toEqual([
      'Surdegsbröd med råg',
    ])
    expect(listRecipes(deps.db, { editor: true })).toHaveLength(3)

    deleteRecipe(deps, open.id)
    expect(listRecipes(deps.db, { editor: false })).toHaveLength(0)
    expect(getRecipe(deps.db, { slug: open.slug, editor: false })).toBeUndefined()
  })

  it('makes a variation that points back at its base rows', () => {
    const deps = testDeps()
    const owner = person(deps, 'owner')
    const base = createRecipe(deps, bread(), owner)
    const variation = createVariation(deps, base.id, 'Surdegsbröd med vört', owner)

    expect(variation?.variant_of).toBe(base.id)
    expect(variation?.base?.title).toBe(base.title)
    expect(variation?.ingredients.map((row) => row.base_ingredient_id)).toEqual(
      base.ingredients.map((row) => row.id),
    )
    expect(getRecipe(deps.db, { id: base.id, editor: true })?.variations.map((entry) => entry.title)).toEqual(
      ['Surdegsbröd med vört'],
    )
  })

  it('averages ratings', () => {
    const deps = testDeps()
    const one = person(deps, 'one')
    const two = person(deps, 'two')
    const made = createRecipe(deps, bread(), one)

    rateRecipe(deps, made.id, one, 5)
    rateRecipe(deps, made.id, two, 4)

    const after = getRecipe(deps.db, { id: made.id, editor: true })
    expect(after?.rating).toBeCloseTo(4.5)
    expect(after?.rating_count).toBe(2)
  })

  it('shares one food between recipes whatever the case of Å, Ä and Ö', () => {
    const deps = testDeps()
    for (const [title, line] of [
      ['Ett', '2 Äggula'],
      ['Två', '1 Äggula'],
      ['Tre', '3 äggula'],
    ]) {
      createRecipe(deps, bread({ title, ingredients: [{ text: line }] }), null)
    }

    expect(deps.db.select({ name: food.name, name_key: food.name_key }).from(food).all()).toEqual([
      { name: 'äggula', name_key: 'äggula' },
    ])
  })

  it('shows ingredient names with the letters used in that recipe', () => {
    const deps = testDeps()
    const names = (id: string) => getRecipe(deps.db, { id, editor: true })?.ingredients.map((row) => row.food)
    const first = createRecipe(
      deps,
      bread({ ingredients: [{ text: '# Fyllning' }, { text: '2 dl Socker, helst Dansukker' }] }),
      null,
    )
    const other = createRecipe(deps, bread({ ingredients: [{ text: '1 dl Socker' }] }), null)

    updateRecipe(deps, first.id, {
      ingredients: [{ text: '# Fyllning' }, { text: '2 dl socker, helst Dansukker' }, { text: '1 fyllning' }],
    })

    expect(names(first.id)).toEqual(['Fyllning', 'socker', 'fyllning'])
    expect(names(other.id)).toEqual(['Socker'])
  })

  it('finds recipes and reuses tags and categories across the case of Å, Ä and Ö', () => {
    const deps = testDeps()
    createRecipe(deps, bread({ title: 'Äppelkaka', tags: ['Äpple'], categories: ['Öl'] }), null)
    const again = createRecipe(deps, bread({ title: 'Paj', tags: ['äpple'], categories: ['öl'] }), null)

    expect(again.tags.map((entry) => entry.name)).toEqual(['Äpple'])
    expect(again.categories.map((entry) => entry.name)).toEqual(['Öl'])
    expect(listRecipes(deps.db, { editor: true, q: 'äppelkaka' }).map((entry) => entry.title)).toEqual([
      'Äppelkaka',
    ])
    expect(listRecipes(deps.db, { editor: true, q: 'ÄPPLE' })).toHaveLength(2)
  })
})
