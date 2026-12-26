import type { NutrientId, NutrientUnit, Recipe, RecipeNutrition } from '@byggvir/shared'

import { nutrients } from '@byggvir/shared'

export const RECIPE_FORMAT = 'byggvir-recipe'
export const RECIPE_FORMAT_VERSION = 1

interface PublishedNutrition extends RecipeNutrition {
  portion_weight_g: number | null
  units: Partial<Record<NutrientId, NutrientUnit>>
}

export type PublishedRecipe = Omit<Recipe, 'my_rating' | 'nutrition'> & {
  format: typeof RECIPE_FORMAT
  format_version: typeof RECIPE_FORMAT_VERSION
  url: string
  nutrition: PublishedNutrition | null
}

const publishedNutrition = (held: RecipeNutrition): PublishedNutrition => ({
  ...held,
  portion_weight_g: held.portions === null ? null : held.weight_g / held.portions,
  units: Object.fromEntries(
    nutrients.flatMap((entry) => (held.per_100_g[entry.id] === undefined ? [] : [[entry.id, entry.unit]])),
  ),
})

export const publishedRecipe = (recipe: Recipe, base: string): PublishedRecipe => {
  const { my_rating: _mine, nutrition, ...shared } = recipe

  return {
    format: RECIPE_FORMAT,
    format_version: RECIPE_FORMAT_VERSION,
    url: `${base}/r/${recipe.slug}`,
    ...shared,
    nutrition: nutrition === null ? null : publishedNutrition(nutrition),
  }
}
