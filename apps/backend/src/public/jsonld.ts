import type { Lang, NutrientId, NutrientUnit, Recipe, RecipeNutrition } from '@byggvir/shared'

import { allergenClaim, formatQuantity, nutrients } from '@byggvir/shared'
import { markdownText } from '@byggvir/shared/markdown'

const duration = (minutes: number | null): string | undefined =>
  minutes === null ? undefined : `PT${minutes}M`

const total = (recipe: Recipe): number | null =>
  recipe.prep_minutes === null && recipe.cook_minutes === null
    ? null
    : (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)

export const ingredientLine = (row: Recipe['ingredients'][number]): string => {
  const quantity = formatQuantity(row, 1, 'sv')
  const named = [quantity, row.food ?? ''].filter((part) => part !== '').join(' ')
  const line = row.note === null ? named : `${named}, ${row.note}`

  return line === '' ? row.text : line
}

export const webSource = (recipe: Recipe): string | null =>
  recipe.source_url !== null && /^https?:\/\//i.test(recipe.source_url) ? recipe.source_url : null

const basis = (recipe: Recipe): unknown[] => {
  if (recipe.source_relation === null) return []

  return [webSource(recipe) ?? { '@type': 'CreativeWork', name: recipe.source_name ?? recipe.source_url }]
}

const grams = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : `${Math.round(value * 10) / 10} g`

const milligrams = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : `${Math.round(value)} mg`

const inStandardFields: ReadonlySet<NutrientId> = new Set([
  'energy_kcal',
  'fat',
  'saturated_fat',
  'carbohydrate',
  'sugars',
  'fibre',
  'protein',
  'sodium',
  'cholesterol',
])

const unitCodes: Record<NutrientUnit, string> = { kJ: 'KJO', kcal: 'E14', g: 'GRM', mg: 'MGM', µg: 'MC' }

const moreNutrients = (held: RecipeNutrition, lang: Lang): Record<string, unknown>[] =>
  nutrients.flatMap(({ id, name, unit }) => {
    const value = held.per_portion?.[id]
    if (value === undefined || inStandardFields.has(id)) return []

    return [
      {
        '@type': 'PropertyValue',
        propertyID: id,
        name: name[lang],
        [held.at_least.includes(id) ? 'minValue' : 'value']: Number(value.toPrecision(3)),
        unitText: unit,
        unitCode: unitCodes[unit],
      },
    ]
  })

const nutritionOf = ({ nutrition }: Recipe, lang: Lang): Record<string, unknown> | undefined => {
  const values = nutrition?.per_portion
  if (nutrition?.state !== 'complete' || values === null || values === undefined) return undefined

  const { monounsaturated_fat: mono, polyunsaturated_fat: poly } = values

  return {
    '@type': 'NutritionInformation',
    servingSize: nutrition.portions === null ? undefined : grams(nutrition.weight_g / nutrition.portions),
    calories: values.energy_kcal === undefined ? undefined : `${Math.round(values.energy_kcal)} kcal`,
    fatContent: grams(values.fat),
    saturatedFatContent: grams(values.saturated_fat),
    unsaturatedFatContent: mono === undefined || poly === undefined ? undefined : grams(mono + poly),
    carbohydrateContent: grams(values.carbohydrate),
    sugarContent: grams(values.sugars),
    fiberContent: grams(values.fibre),
    proteinContent: grams(values.protein),
    cholesterolContent: milligrams(values.cholesterol),
    sodiumContent: milligrams(values.sodium),
    additionalProperty: moreNutrients(nutrition, lang),
  }
}

export const recipeJsonLd = (
  recipe: Recipe,
  base: string,
  siteName: string,
  lang: Lang,
): Record<string, unknown> => {
  const url = `${base}/r/${recipe.slug}`
  const tags = recipe.tags.filter((entry) => allergenClaim(entry.name) === undefined)
  const entries = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    '@id': url,
    url,
    name: recipe.title,
    description: markdownText(recipe.description) || undefined,
    inLanguage: lang,
    image: recipe.image_id === null ? undefined : [`${base}/img/${recipe.image_id}.jpg`],
    datePublished: recipe.created_at.slice(0, 10),
    dateModified: recipe.updated_at.slice(0, 10),
    publisher: { '@type': 'Organization', name: siteName, url: base },
    recipeYield:
      recipe.servings === null
        ? undefined
        : [String(recipe.servings), `${recipe.servings} ${recipe.servings_text ?? 'portioner'}`],
    prepTime: duration(recipe.prep_minutes),
    cookTime: duration(recipe.cook_minutes),
    totalTime: duration(total(recipe)),
    recipeCategory: recipe.categories.length === 0 ? undefined : recipe.categories.map((entry) => entry.name),
    keywords: tags.length === 0 ? undefined : tags.map((entry) => entry.name).join(', '),
    recipeIngredient: recipe.ingredients.filter((row) => !row.is_header).map(ingredientLine),
    recipeInstructions: recipe.steps.map((row, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      text: row.text,
      url: `${url}#steg-${index + 1}`,
      image: row.image_ids.length === 0 ? undefined : row.image_ids.map((id) => `${base}/img/${id}.jpg`),
    })),
    aggregateRating:
      recipe.rating === null
        ? undefined
        : {
            '@type': 'AggregateRating',
            ratingValue: Number(recipe.rating.toFixed(1)),
            ratingCount: recipe.rating_count,
            bestRating: 5,
            worstRating: 1,
          },
    nutrition: nutritionOf(recipe, lang),
    sameAs: recipe.source_relation === 'copy' ? (webSource(recipe) ?? undefined) : undefined,
    isBasedOn: [...basis(recipe), ...(recipe.base === null ? [] : [`${base}/r/${recipe.base.slug}`])],
  }

  return Object.fromEntries(
    Object.entries(entries).filter(
      ([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0),
    ),
  )
}
