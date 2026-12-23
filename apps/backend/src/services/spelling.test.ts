import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { foodNames } from './food-names.ts'
import { addFood, checkIngredients, listFoods } from './foods.ts'
import { createRecipe } from './recipes.ts'
import { checkName, editDistance } from './spelling.ts'

const names = new Map(foodNames.map((name) => [name, { name, weight: 0 }]))
const suggested = (name: string) => checkName(name, names).suggestion

const save = (deps: ReturnType<typeof testDeps>, title: string, lines: string[]) =>
  createRecipe(deps, recipeInputSchema.parse({ title, ingredients: lines.map((text) => ({ text })) }), null)
const check = (deps: ReturnType<typeof testDeps>, lines: string[], recipe_id?: string) =>
  checkIngredients(deps.db, { ingredients: lines.map((text) => ({ text })), recipe_id })

describe('spelling of food names', () => {
  it('counts typed mistakes', () => {
    expect(editDistance('smör', 'smör')).toBe(0)
    expect(editDistance('smröa', 'smöra')).toBe(1)
    expect(editDistance('', 'ägg')).toBe(3)
    expect(editDistance('kanel', 'kane')).toBe(1)
  })

  it.each([
    ['vetmjöl', 'vetemjöl'],
    ['Basilka', 'basilika'],
    ['kardemuma', 'kardemumma'],
    ['bakpluver', 'bakpulver'],
    ['svart pepar', 'svartpeppar'],
    ['färsk basilka', 'färsk basilika'],
    ['peppa', 'peppar'],
  ])('sees that %s is meant to be %s', (written, meant) => {
    expect(suggested(written)).toBe(meant)
  })

  it.each([
    'Bovetemjöl',
    'havremjölk',
    'tomater',
    'japansk soja',
    'majsolja',
    'pumpafrön',
    'dinkelmjöl',
    'ox',
    'rismjöl',
    'färska örter',
    'krossade tomater',
    'smör eller margarin',
  ])('leaves %s alone', (written) => {
    expect(suggested(written)).toBeNull()
  })

  it('knows every one of its own names', () => {
    expect(foodNames.filter((name) => !checkName(name, names).known)).toEqual([])
  })
})

describe('hints for ingredient lines', () => {
  it('corrects a misspelled food within the line and says nothing about good ones', () => {
    const hints = check(testDeps(), ['# Degg', '2 dl socker', '3 dl Vetmjöl, siktat', '2 ägg'])

    expect(hints).toEqual([
      {
        row: 2,
        text: '3 dl Vetmjöl, siktat',
        food: 'Vetmjöl',
        suggestion: 'Vetemjöl',
        corrected: '3 dl Vetemjöl, siktat',
        is_new: false,
        needs_weight: false,
      },
    ])
  })

  it('still hints about a mistake that is already saved, until someone says it is right', () => {
    const deps = testDeps()
    const made = save(deps, 'Kaka', ['3 dl vetmjöl'])

    expect(check(deps, ['3 dl vetmjöl'], made.id)[0]?.suggestion).toBe('vetemjöl')
    expect(check(deps, ['3 dl vetmjöl'])[0]?.suggestion).toBe('vetemjöl')

    addFood(deps.db, { name: 'Vetmjöl' })
    expect(check(deps, ['3 dl vetmjöl'], made.id)[0]?.suggestion ?? null).toBeNull()
    expect(listFoods(deps.db).map((row) => row.name)).toEqual(['vetmjöl'])
  })

  it('learns the names the collection uses often', () => {
    const deps = testDeps()
    save(deps, 'Ett', ['1 msk umeboshi'])
    expect(check(deps, ['1 st umebosi'])[0]).toMatchObject({ suggestion: null, is_new: true })

    save(deps, 'Två', ['1 msk umeboshi'])
    expect(check(deps, ['1 st umebosi'])[0]).toMatchObject({ suggestion: 'umeboshi', is_new: false })
  })

  it('tells new foods and missing weights apart', () => {
    const deps = testDeps()
    const found = () =>
      check(deps, ['1 dl umeboshi', '1 dl persilja', '200 g köttfärs', '1 dl hallon (60 g)']).map((hint) => [
        hint.food,
        hint.is_new,
        hint.needs_weight,
      ])

    expect(found()).toEqual([
      ['umeboshi', true, true],
      ['persilja', false, true],
    ])

    expect(addFood(deps.db, { name: 'umeboshi', g_per_dl: 110 })).toMatchObject({ g_per_dl: 110 })
    expect(found()).toEqual([['persilja', false, true]])

    addFood(deps.db, { name: 'umeboshi' })
    expect(found()).toEqual([['persilja', false, true]])
  })
})
