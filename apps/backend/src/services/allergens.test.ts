import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { assessRow, builtInAllergens } from './allergens.ts'
import { listFoods, updateFood } from './foods.ts'
import { createRecipe, getRecipe, updateRecipe } from './recipes.ts'

const known = (...allergens: string[]) => ({ allergens, assessed: true })
const unsure = (...allergens: string[]) => ({ allergens, assessed: false })

describe('built-in allergens', () => {
  it('knows common foods, also with a describing word', () => {
    expect(builtInAllergens('Vetemjöl')).toEqual(known('gluten'))
    expect(builtInAllergens('osaltat smör')).toEqual(known('milk'))
    expect(builtInAllergens('laktosfri mjölk')).toEqual(known('milk'))
    expect(builtInAllergens('japansk soja')).toEqual(known('soy'))
    expect(builtInAllergens('kruka färsk koriander')).toEqual(known())
    expect(builtInAllergens('muskotnöt')).toEqual(known())
  })

  it('says it is unsure rather than calling an unknown food free', () => {
    expect(builtInAllergens('buljongpulver')).toEqual(unsure())
    expect(builtInAllergens('rostad lök')).toEqual(unsure())
    expect(builtInAllergens('mandel potatis')).toEqual(unsure())
    expect(builtInAllergens('vegetabilisk grädde')).toEqual(unsure())
    expect(builtInAllergens('konstig mjölk')).toEqual(unsure('milk'))
    expect(builtInAllergens('')).toEqual(unsure())
  })

  it('takes every food on the line', () => {
    expect(builtInAllergens('Salt och peppar')).toEqual(known())
    expect(builtInAllergens('smör eller margarin')).toEqual(unsure('milk'))
    expect(builtInAllergens('tonfisk i olja')).toEqual(known('fish'))
  })

  it('does not count ordinary oats as gluten, but every other gluten grain', () => {
    expect(builtInAllergens('Havregryn')).toEqual(known())
    expect(builtInAllergens('iMat')).toEqual(known())
    expect(builtInAllergens('rågflingor')).toEqual(known('gluten'))
  })

  it('does not count the traces in soy sauce and malt extract as gluten, but malt and beer', () => {
    expect(builtInAllergens('sojasås')).toEqual(known('soy'))
    expect(builtInAllergens('maltextrakt')).toEqual(known())
    expect(builtInAllergens('brödsirap')).toEqual(known())
    expect(builtInAllergens('malt')).toEqual(known('gluten'))
    expect(builtInAllergens('öl')).toEqual(known('gluten'))
  })

  it('believes that something is gluten-free only when it is said outright', () => {
    expect(builtInAllergens('glutenfritt vetemjöl')).toEqual(known())
    expect(builtInAllergens('glutenfri mjölmix')).toEqual(unsure())
    expect(assessRow('vetemjöl', null, 'glutenfritt')).toEqual(known())
    expect(assessRow('vetemjöl', null, 'gärna glutenfritt')).toEqual(known('gluten'))
  })

  it('reads the note', () => {
    expect(assessRow('rapsolja', null, 'eller smör')).toEqual(known('milk'))
    expect(assessRow('potatis', null, 'stor som ett ägg')).toEqual(known())
  })
})

describe('allergens of a recipe', () => {
  const recipeWith = (deps: ReturnType<typeof testDeps>, title: string, ...lines: string[]) =>
    createRecipe(deps, recipeInputSchema.parse({ title, ingredients: lines.map((text) => ({ text })) }), null)

  it('is free from something only when every ingredient is assessed', () => {
    const deps = testDeps()
    const made = recipeWith(deps, 'Soppa', '# Grund', '2 dl grädde', '1 msk buljongpulver')
    expect(made).toMatchObject({ allergens: ['milk'], free_from: [] })
    expect(made.ingredients.map((row) => row.allergens_assessed)).toEqual([true, true, false])

    const stock = listFoods(deps.db).find((row) => row.name === 'buljongpulver')
    expect(stock).toMatchObject({ allergens: [], allergens_source: null })
    expect(updateFood(deps.db, stock?.id ?? '', { allergens: ['celery'] })).toMatchObject({
      allergens: ['celery'],
      allergens_source: 'own',
      g_per_dl: null,
    })

    const checked = getRecipe(deps.db, { id: made.id, editor: true })
    expect(checked?.allergens).toEqual(['milk', 'celery'])
    expect(checked?.free_from).toContain('gluten')
    expect(checked?.free_from).not.toContain('celery')

    updateFood(deps.db, stock?.id ?? '', { allergens: null })
    expect(getRecipe(deps.db, { id: made.id, editor: true })?.free_from).toEqual([])
  })

  it('says nothing about a recipe without ingredients', () => {
    expect(recipeWith(testDeps(), 'Tom')).toMatchObject({ allergens: [], free_from: [] })
  })

  it('counts what is in a recipe used as an ingredient, also when recipes use each other', () => {
    const deps = testDeps()
    const dough = recipeWith(deps, 'Deg', '3 dl vetemjöl')
    const pie = createRecipe(
      deps,
      recipeInputSchema.parse({
        title: 'Paj',
        ingredients: [{ text: '1 sats deg', sub_recipe_id: dough.id }, { text: '2 ägg' }],
      }),
      null,
    )
    expect(pie.allergens).toEqual(['gluten', 'egg'])
    expect(pie.free_from).toContain('milk')

    updateRecipe(deps, dough.id, {
      ingredients: [{ text: '3 dl rågmjöl' }, { text: 'paj', sub_recipe_id: pie.id }],
    })
    expect(getRecipe(deps.db, { id: dough.id, editor: true })?.allergens).toEqual(['gluten', 'egg'])
  })
})
