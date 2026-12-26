import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { nutritionFood } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import { builtInDensity } from './densities.ts'
import { checkNutrition, getFood, listFoods, updateFood } from './foods.ts'
import { createRecipe, deleteRecipe, getRecipe, updateRecipe } from './recipes.ts'

describe('built-in weights', () => {
  it('knows foods by name, also with a describing word in front', () => {
    expect(builtInDensity('Socker', null)).toBe(85)
    expect(builtInDensity('ljus sirap', null)).toBe(142)
    expect(builtInDensity('japansk soja', null)).toBe(115)
    expect(builtInDensity('mandelmjöl', null)).toBe(45)
  })

  it('says nothing about foods it does not know or that are prepared differently', () => {
    expect(builtInDensity('äpple', null)).toBeNull()
    expect(builtInDensity(null, null)).toBeNull()
    expect(builtInDensity('ingefära', 'riven')).toBeNull()
    expect(builtInDensity('ingefära', 'mald')).toBe(37)
    expect(builtInDensity('Hasselnötter', 'malda')).toBeNull()
    expect(builtInDensity('ris', 'kokt')).toBeNull()
  })
})

describe('foods', () => {
  it('uses the weight an editor sets in every recipe, and can go back', () => {
    const deps = testDeps()
    const made = createRecipe(
      deps,
      recipeInputSchema.parse({ title: 'Kaka', ingredients: [{ text: '# Smet' }, { text: '2 dl socker' }] }),
      null,
    )
    const weight = () => getRecipe(deps.db, { id: made.id, editor: true })?.ingredients[1]?.g_per_dl

    const [sugar, ...others] = listFoods(deps.db)
    expect(others).toEqual([])
    expect(sugar).toMatchObject({
      name: 'socker',
      g_per_dl: 85,
      g_per_dl_source: 'built_in',
      recipe_count: 1,
    })
    expect(weight()).toBe(85)

    expect(updateFood(deps.db, sugar?.id ?? '', { g_per_dl: 90 })).toMatchObject({
      g_per_dl: 90,
      g_per_dl_source: 'own',
    })
    expect(weight()).toBe(90)

    updateFood(deps.db, sugar?.id ?? '', { g_per_dl: null })
    expect(weight()).toBe(85)

    expect(updateFood(deps.db, 'missing', { g_per_dl: 90 })).toBeUndefined()
    deleteRecipe(deps, made.id)
    expect(listFoods(deps.db)).toEqual([])
  })

  it('changes the capital letters of a name in every recipe, but not the name itself', () => {
    const deps = testDeps()
    const made = createRecipe(
      deps,
      recipeInputSchema.parse({ title: 'Kaka', ingredients: [{ text: '1 Äggula, från Ägghuset' }] }),
      null,
    )
    const id = listFoods(deps.db)[0]?.id ?? ''

    expect(updateFood(deps.db, id, { name: 'socker' })).toBe('other_name')
    expect(updateFood(deps.db, id, { name: 'äggula' })).toMatchObject({ name: 'äggula' })
    expect(getRecipe(deps.db, { id: made.id, editor: true })?.ingredients[0]).toMatchObject({
      text: '1 äggula, från Ägghuset',
      food: 'äggula',
    })
  })
})

describe('where nutrition values come from', () => {
  const rounded = (value: number | null | undefined) => Math.round(value ?? 0)
  const butter = { energy_kcal: 766, fat: 86.3, protein: 0.6, salt: 1.2 }

  const stocked = () => {
    const deps = testDeps()
    const copy = [
      { id: 'n-butter', source_id: '29', name: 'Smör fett 80%', nutrients: butter },
      { id: 'n-raisin', source_id: '610', name: 'Russin', nutrients: { energy_kcal: 285 } },
      { id: 'n-ghee', source_id: '7269', name: 'Klarnat smör ghee', nutrients: { energy_kcal: 875 } },
    ]
    deps.db
      .insert(nutritionFood)
      .values(copy.map((row) => ({ ...row, source: 'livsmedelsverket', search_key: row.name.toLowerCase() })))
      .run()
    const made = createRecipe(
      deps,
      recipeInputSchema.parse({
        title: 'Kaka',
        ingredients: [
          { text: '100 g smör' },
          { text: '1 dl Xoxos bredbara' },
          { text: '1 dl russin' },
          { text: '2 ägg' },
          { text: '1 lagerblad' },
        ],
      }),
      null,
    )
    const named = (name: string) => listFoods(deps.db).find((food) => food.name === name)
    const id = (name: string) => named(name)?.id ?? ''

    return { deps, made, named, id }
  }

  it('links everyday names and exact names by itself, and suggests for the rest', () => {
    const { deps, named } = stocked()

    expect(named('smör')).toMatchObject({
      nutrition_source: 'built_in',
      nutrition_food: { name: 'Smör fett 80%' },
      energy_kcal: 766,
      nutrition_suggestions: [],
    })
    expect(named('russin')).toMatchObject({ nutrition_source: 'built_in', energy_kcal: 285 })
    expect(named('ägg')).toMatchObject({
      nutrition_source: null,
      g_per_piece: 53,
      g_per_piece_source: 'built_in',
    })
    expect(named('Xoxos bredbara')).toMatchObject({ nutrition_source: null, energy_kcal: null })
    expect(named('lagerblad')?.nutrition_suggestions).toEqual([])
    expect(listFoods(deps.db, { without_nutrition: true }).map((food) => food.name)).toEqual([
      'lagerblad',
      'Xoxos bredbara',
      'ägg',
    ])
  })

  it('lets a food build on another, with own values on top', () => {
    const { deps, made, id } = stocked()
    const spread = id('Xoxos bredbara')

    expect(updateFood(deps.db, spread, { base_food_id: id('smör') })).toMatchObject({
      nutrition_source: 'base_food',
      base_food: { name: 'smör' },
      nutrition_food: { name: 'Smör fett 80%' },
      nutrition: butter,
      nutrition_own: {},
      g_per_dl: 96,
      g_per_dl_source: 'base',
      allergens: ['milk'],
      allergens_source: 'base',
    })
    const recipe = getRecipe(deps.db, { id: made.id, editor: true })
    expect(recipe?.ingredients[1]).toMatchObject({
      g_per_dl: 96,
      allergens: ['milk'],
      allergens_assessed: true,
    })

    expect(updateFood(deps.db, spread, { nutrition: { energy_kcal: 540, fat: 60 } })).toMatchObject({
      nutrition: { ...butter, energy_kcal: 540, fat: 60 },
      nutrition_own: { energy_kcal: 540, fat: 60 },
      energy_kcal: 540,
    })
    expect(updateFood(deps.db, spread, { nutrition: { fat: null, salt: 0.9 } })).toMatchObject({
      nutrition_own: { energy_kcal: 540, salt: 0.9 },
      nutrition: { fat: 86.3, salt: 0.9 },
    })
    expect(updateFood(deps.db, spread, { g_per_dl: 90, allergens: [] })).toMatchObject({
      g_per_dl: 90,
      g_per_dl_source: 'own',
      allergens: [],
      allergens_source: 'own',
    })

    expect(updateFood(deps.db, id('smör'), { base_food_id: spread })).toBe('loop')
    expect(updateFood(deps.db, spread, { base_food_id: spread })).toBe('loop')
    expect(updateFood(deps.db, spread, { base_food_id: 'missing' })).toBe('unknown_source')
    expect(updateFood(deps.db, spread, { nutrition_food_id: 'missing' })).toBe('unknown_source')
    expect(updateFood(deps.db, spread, { nutrition_food_id: 'n-ghee', not_counted: true })).toBe('one_source')
  })

  it('keeps one source at a time', () => {
    const { deps, id } = stocked()
    const spread = id('Xoxos bredbara')
    updateFood(deps.db, spread, { base_food_id: id('smör') })

    expect(updateFood(deps.db, spread, { nutrition_food_id: 'n-ghee' })).toMatchObject({
      nutrition_source: 'nutrition_food',
      nutrition_food: { name: 'Klarnat smör ghee' },
      base_food: null,
      energy_kcal: 875,
      g_per_dl_source: null,
    })
    expect(updateFood(deps.db, spread, { not_counted: true })).toMatchObject({
      nutrition_source: 'not_counted',
      nutrition_food: null,
      nutrition: {},
    })
    expect(
      updateFood(deps.db, spread, { not_counted: false, nutrition: { energy_kcal: 700 } }),
    ).toMatchObject({
      nutrition_source: 'own',
      nutrition: { energy_kcal: 700 },
    })
    expect(updateFood(deps.db, spread, { nutrition: null })).toMatchObject({ nutrition_source: null })
    expect(updateFood(deps.db, id('ägg'), { g_per_piece: 60 })).toMatchObject({
      g_per_piece: 60,
      g_per_piece_source: 'own',
    })
    expect(getFood(deps.db, 'missing')).toBeUndefined()
  })

  it('works out the nutrition of a recipe from its ingredients', () => {
    const { deps, made, id } = stocked()
    const nutrition = () => getRecipe(deps.db, { id: made.id, editor: true })?.nutrition

    expect(nutrition()).toMatchObject({
      state: 'incomplete',
      missing: [
        { name: 'Xoxos bredbara', reason: 'no_weight' },
        { name: 'ägg', reason: 'no_values' },
        { name: 'lagerblad', reason: 'no_weight' },
      ],
    })

    updateFood(deps.db, id('lagerblad'), { not_counted: true })
    updateFood(deps.db, id('Xoxos bredbara'), { base_food_id: id('smör') })
    updateFood(deps.db, id('ägg'), { nutrition: { energy_kcal: 136, protein: 12 } })

    const held = nutrition()
    expect(held).toMatchObject({
      state: 'complete',
      weight_g: 363,
      portions: null,
      per_portion: null,
      missing: [],
    })
    expect(Math.round(held?.per_100_g.energy_kcal ?? 0)).toBe(501)
    expect(held?.at_least).toContain('fat')

    updateRecipe(deps, made.id, { servings: 10, finished_weight_g: 300 })
    expect(Math.round(nutrition()?.per_portion?.energy_kcal ?? 0)).toBe(182)
    expect(nutrition()).toMatchObject({ weight_g: 300, weight_basis: 'finished' })
  })

  it('tells the editor what unsaved lines lack', () => {
    const { deps } = stocked()
    const lines = (...texts: string[]) => ({ ingredients: texts.map((text) => ({ text })), servings: 4 })

    expect(checkNutrition(testDeps().db, lines('100 g smör'))).toEqual({
      available: false,
      nutrition: null,
      gaps: [],
    })
    expect(checkNutrition(deps.db, lines('100 g smör', '50 g Russin'))).toMatchObject({
      available: true,
      nutrition: { state: 'complete', per_portion: { energy_kcal: 227.125 } },
      gaps: [],
    })
    expect(
      checkNutrition(deps.db, lines('100 g smör', '1 dl ghee', '3 ägg', '2 kumquat', '# Till servering')),
    ).toMatchObject({
      nutrition: { state: 'incomplete' },
      gaps: [
        { food: 'ägg', reason: 'no_values', suggestion: null },
        { food: 'kumquat', reason: 'no_values' },
        { food: 'kumquat', reason: 'no_weight' },
      ],
    })
    expect(checkNutrition(deps.db, lines('100 g saltat smör')).gaps).toMatchObject([
      { food: 'saltat smör', reason: 'no_values', suggestion: { name: 'Smör fett 80%' } },
    ])
  })

  it('lets a food be made with a recipe in the collection', () => {
    const { deps, id } = stocked()
    const input = (title: string, servings: number | null, ...texts: string[]) =>
      recipeInputSchema.parse({ title, servings, ingredients: texts.map((text) => ({ text })) })
    const paste = createRecipe(deps, input('Smörkräm', 4, '100 g smör', '100 g russin', '1 dl mjölk'), null)
    const cake = createRecipe(deps, input('Tårta', null, '50 g smörkräm', '100 g smör'), null)
    const shown = () => getRecipe(deps.db, { id: cake.id, editor: true })
    const lines = (...texts: string[]) => ({ ingredients: texts.map((text) => ({ text })) })

    expect(checkNutrition(deps.db, lines('50 g smörkräm')).gaps).toMatchObject([
      { food: 'smörkräm', reason: 'no_values', recipe: { id: paste.id, title: 'Smörkräm' }, inside: [] },
    ])
    expect(
      checkNutrition(deps.db, { ...lines('50 g smörkräm'), recipe_id: paste.id }).gaps[0]?.recipe,
    ).toBeNull()

    expect(updateFood(deps.db, id('smörkräm'), { recipe_id: 'nowhere' })).toBe('unknown_source')
    expect(updateFood(deps.db, id('smör'), { recipe_id: cake.id })).toBe('loop')
    expect(updateFood(deps.db, id('smörkräm'), { recipe_id: paste.id })).toMatchObject({
      nutrition_source: 'recipe',
      recipe: { id: paste.id, slug: paste.slug, title: 'Smörkräm' },
    })
    expect(updateFood(deps.db, id('smör'), { recipe_id: cake.id })).toBe('loop')

    expect(shown()?.ingredients[0]).toMatchObject({ sub_recipe_id: null, made_with_recipe_id: paste.id })
    expect(shown()?.allergens).toContain('milk')
    expect(shown()?.nutrition).toMatchObject({
      state: 'incomplete',
      missing: [{ name: 'smörkräm (mjölk)', reason: 'no_values' }],
    })
    expect(checkNutrition(deps.db, lines('50 g smörkräm')).gaps).toMatchObject([
      { food: 'smörkräm', reason: 'no_values', suggestion: null, recipe: null, inside: ['mjölk'] },
    ])
    updateRecipe(deps, cake.id, { is_public: true, is_draft: false })
    expect(getRecipe(deps.db, { id: cake.id, editor: false })?.nutrition?.missing).toMatchObject([
      { name: 'smörkräm' },
    ])

    updateFood(deps.db, id('mjölk'), { nutrition: { energy_kcal: 60 } })
    expect(rounded(getFood(deps.db, id('smörkräm'))?.nutrition.energy_kcal)).toBe(370)
    expect(rounded(shown()?.nutrition?.per_100_g.energy_kcal)).toBe(634)

    const whole = createRecipe(deps, input('Hel', null, '1 sats smörkräm'), null)
    const two = createRecipe(deps, input('Två', null, '2 portioner smörkräm'), null)
    const weight = (made: { id: string }) =>
      getRecipe(deps.db, { id: made.id, editor: true })?.nutrition?.weight_g

    expect(rounded(weight(whole))).toBe(300)
    expect(rounded(weight(two))).toBe(150)

    updateFood(deps.db, id('smörkräm'), { nutrition_food_id: 'n-butter' })
    expect(getFood(deps.db, id('smörkräm'))).toMatchObject({
      nutrition_source: 'nutrition_food',
      recipe: null,
    })
    expect(shown()?.ingredients[0]?.made_with_recipe_id).toBeNull()
  })
})
