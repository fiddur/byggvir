import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { builtInDensity } from './densities.ts'
import { listFoods, updateFood } from './foods.ts'
import { createRecipe, deleteRecipe, getRecipe } from './recipes.ts'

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
