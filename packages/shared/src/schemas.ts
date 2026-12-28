import { z } from 'zod'

import { allergenIds } from './allergens.ts'
import { nutrientIds } from './nutrients.ts'

const id = z.string().min(1).max(40)
const shortText = z.string().trim().max(300)
const longText = z.string().max(20_000)
const minutes = z.number().int().min(0).max(100_000).nullable()

export const roleSchema = z.enum(['admin', 'editor'])

export const ingredientInputSchema = z
  .object({
    id: id.optional().describe('Id of an existing row to keep; omit for a new row'),
    text: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .describe('The ingredient line as written, e.g. "2 dl vetemjöl, siktat"'),
    amount: z.number().min(0).nullable().optional(),
    amount_max: z.number().min(0).nullable().optional(),
    unit: z
      .string()
      .max(20)
      .nullable()
      .optional()
      .describe('Unit id such as dl, msk, g; parsed from text when omitted'),
    food: shortText.nullable().optional().describe('Food name; parsed from text when omitted'),
    note: shortText.nullable().optional(),
    is_header: z.boolean().optional().describe('A section heading, not an ingredient'),
    base_ingredient_id: id.nullable().optional(),
    sub_recipe_id: id.nullable().optional(),
  })
  .meta({ id: 'IngredientInput' })

export const stepInputSchema = z
  .object({
    id: id.optional(),
    text: longText.min(1),
    minutes: minutes
      .optional()
      .describe(
        'Length of the timer for a step whose text states no time. A time in the text, such as "20 minuter", becomes a timer by itself and is used instead',
      ),
    ingredient_ids: z
      .array(id)
      .max(200)
      .optional()
      .describe(
        'Ids of the ingredient rows that go into this step; omit to keep the links of an existing step',
      ),
    ingredient_numbers: z
      .array(z.number().int().min(1).max(300))
      .max(300)
      .optional()
      .describe(
        'The same by row number in the ingredient list, headings counted, the first row is 1. Works for new rows and wins over ingredient_ids',
      ),
    summary: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .describe(
        'A few words for the overview table, such as "Grädda 200°, 3½–5 min"; what follows the first comma is shown smaller. Null leaves the step out of the table',
      ),
    builds_on: z
      .array(z.number().int().min(1).max(200))
      .max(200)
      .optional()
      .describe(
        'Numbers of the earlier steps whose result goes into this step; the first step is 1. Leave it empty when the step starts something of its own',
      ),
    starts_during: z
      .number()
      .int()
      .min(1)
      .max(200)
      .nullable()
      .optional()
      .describe(
        'Number of an earlier step that is still going when this step starts. The overview table then shows this step further right, below the longer one. Not for a step that builds on that step',
      ),
    alongside: z
      .number()
      .int()
      .min(1)
      .max(200)
      .nullable()
      .optional()
      .describe(
        'Number of another step, earlier or later in the text, that goes on at the same time as this one. The overview table then shows both in the same column. Ignored when one of them builds on the other',
      ),
    image_ids: z
      .array(id)
      .max(20)
      .optional()
      .describe(
        'Ids of stored pictures shown with this step, in order. Omit to keep the pictures of an existing step; an empty list removes them',
      ),
    base_step_id: id.nullable().optional(),
  })
  .meta({ id: 'StepInput' })

const recipeFields = {
  title: z.string().trim().min(1).max(200),
  description: longText.describe('Markdown; raw HTML is shown as text'),
  servings: z.number().min(0).max(10_000).nullable(),
  servings_text: shortText.nullable().describe('What a serving is, e.g. "bröd" or "bitar"'),
  finished_weight_g: z
    .number()
    .min(1)
    .max(1_000_000)
    .nullable()
    .describe(
      'What the finished recipe weighs in grams, when known. Used for nutrition per 100 g; without it the weight of the ingredients is used, which is too much for anything that boils down or bakes',
    ),
  prep_minutes: minutes,
  cook_minutes: minutes,
  source_url: z.string().trim().max(2000).nullable(),
  source_name: shortText.nullable(),
  source_relation: z
    .enum(['copy', 'adapted'])
    .nullable()
    .describe(
      'What the source is to this recipe. copy: the same recipe as at the source, also when tidied or translated. adapted: originally from the source but altered here. A recipe with a source counts as a copy until told otherwise, and search engines are asked not to list public copies',
    ),
  is_public: z.boolean(),
  is_draft: z.boolean(),
  variant_of: id.nullable().describe('Id of the base recipe this is a variation of'),
  categories: z.array(z.string().trim().min(1).max(100)).max(50).describe('Category names'),
  tags: z.array(z.string().trim().min(1).max(100)).max(100).describe('Tag names'),
  ingredients: z.array(ingredientInputSchema).max(300),
  steps: z.array(stepInputSchema).max(200),
}

export const recipeInputSchema = z
  .object({
    title: recipeFields.title,
    description: recipeFields.description.default(''),
    servings: recipeFields.servings.default(null),
    servings_text: recipeFields.servings_text.default(null),
    finished_weight_g: recipeFields.finished_weight_g.default(null),
    prep_minutes: recipeFields.prep_minutes.default(null),
    cook_minutes: recipeFields.cook_minutes.default(null),
    source_url: recipeFields.source_url.default(null),
    source_name: recipeFields.source_name.default(null),
    source_relation: recipeFields.source_relation.default(null),
    is_public: recipeFields.is_public.default(false),
    is_draft: recipeFields.is_draft.default(false),
    variant_of: recipeFields.variant_of.default(null),
    categories: recipeFields.categories.default([]),
    tags: recipeFields.tags.default([]),
    ingredients: recipeFields.ingredients.default([]),
    steps: recipeFields.steps.default([]),
  })
  .meta({ id: 'RecipeInput' })

export const recipePatchSchema = z.object(recipeFields).partial().meta({ id: 'RecipePatch' })

const categoryFields = {
  name: z.string().trim().min(1).max(100),
  description: longText,
  show_on_front: z.boolean(),
  position: z.number().int().min(0).max(10_000),
}

export const categoryInputSchema = z.object({
  name: categoryFields.name,
  description: categoryFields.description.default(''),
  show_on_front: categoryFields.show_on_front.default(true),
  position: categoryFields.position.default(0),
})

export const categoryPatchSchema = z.object(categoryFields).partial()

export const allergenSchema = z.enum(allergenIds)

export const foodPatchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .optional()
    .describe(
      'The same name with other capital or small letters, changed in every recipe that uses the food. A different name is refused',
    ),
  g_per_dl: z
    .number()
    .min(1)
    .max(2500)
    .nullable()
    .optional()
    .describe('Grams that 1 dl weighs; null goes back to the built-in value'),
  allergens: z
    .array(allergenSchema)
    .max(allergenIds.length)
    .nullable()
    .optional()
    .describe(
      'Every allergen the food contains. An empty list says that it has been checked and contains none of them. Ordinary oats are not counted as gluten; null goes back to the built-in assessment',
    ),
  g_per_piece: z
    .number()
    .min(0.1)
    .max(20_000)
    .nullable()
    .optional()
    .describe('Grams that one piece weighs, without peel or shell; null goes back to the built-in value'),
  nutrition_food_id: id
    .nullable()
    .optional()
    .describe(
      'Take the nutrition values from this food in the local nutrition copy (id from search_nutrition_foods). Replaces base_food_id and not_counted. null removes the link',
    ),
  base_food_id: id
    .nullable()
    .optional()
    .describe(
      'Build on another food in the collection (id from list_foods), such as a branded butter on smör: its nutrition values, weights and allergens are used where this food has none of its own. Replaces nutrition_food_id and not_counted. null removes the link',
    ),
  recipe_id: id
    .nullable()
    .optional()
    .describe(
      'Say that the food is made with a recipe in the collection (recipe id), such as surdeg with the recipe Rågsurdeg: its nutrition per 100 g and its allergens are used, and recipe pages link to it. Replaces the other sources. null removes the link',
    ),
  not_counted: z
    .boolean()
    .optional()
    .describe(
      'true leaves the food out of nutrition sums and warnings, for things like bay leaves or frying oil that is not eaten. Removes the links',
    ),
  nutrition: z
    .partialRecord(z.enum(nutrientIds), z.number().min(0).max(100_000).nullable())
    .nullable()
    .optional()
    .describe(
      'Own values per 100 g, from the package label, by nutrient id (energy_kcal, fat, saturated_fat, carbohydrate, sugars, fibre, protein, salt and so on, in the unit get_food shows). They win over the source value by value. A number sets one, null removes one, and null for the whole field removes all',
    ),
})

export const foodInputSchema = z.object({
  name: z.string().trim().min(1).max(300),
  g_per_dl: foodPatchSchema.shape.g_per_dl.optional(),
})

export const ingredientCheckSchema = z.object({
  ingredients: recipeFields.ingredients,
  recipe_id: id
    .optional()
    .describe('The recipe the lines belong to, so that its own saved spelling does not count as known'),
  servings: recipeFields.servings.optional(),
  finished_weight_g: recipeFields.finished_weight_g.optional(),
})

export const ratingInputSchema = z.object({ score: z.number().int().min(1).max(5).nullable() })

export const changelogSeenSchema = z.object({
  id: z.number().int().min(0).describe('Id of the newest entry that has been read'),
})

export const inviteInputSchema = z.object({
  role: roleSchema.default('editor'),
  note: shortText.default(''),
  multi_use: z.boolean().optional(),
})

export const joinSchema = z.object({
  invite_token: z.string().min(10).max(200),
  name: z.string().trim().min(1).max(100),
})

export const deviceLinkSchema = z.object({ token: z.string().min(10).max(200) })

const serverAddress = z
  .string()
  .trim()
  .max(300)
  .regex(/^(|https?:\/\/[a-z0-9.-]+(:\d+)?)\/*$/i)

export const siteSettingsSchema = z.object({
  site_name: z.string().trim().min(1).max(100),
  intro: longText,
  langs: z
    .array(z.enum(['sv', 'en']))
    .min(1)
    .max(2),
  default_lang: z.enum(['sv', 'en']),
  comments_url: serverAddress,
  comments_site: z
    .string()
    .trim()
    .max(100)
    .regex(/^[a-z0-9_-]*$/i),
  grotti_url: serverAddress,
  contact_name: z.string().trim().max(100),
  contact_email: z.union([z.literal(''), z.email().max(200)]),
})

export const googleSettingsSchema = z.object({
  client_id: z
    .string()
    .trim()
    .max(300)
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/),
  client_secret: z.string().trim().min(1).max(300).optional(),
})

export const grottiConnectSchema = z.object({
  address: z.string().trim().min(1).max(300),
  back: z
    .string()
    .max(200)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
})

const grottiId = z.string().regex(/^[\w-]{1,60}$/)

export const grottiCompareSchema = z.object({
  recipe_id: id,
  servings: z.number().positive().max(100_000),
  household_id: grottiId.nullable(),
})

export const grottiAddSchema = z.object({
  recipe_id: id,
  list_id: grottiId,
  change_id: z.string().regex(/^[\w-]{16,60}$/),
  items: z
    .array(
      z.object({
        ingredient_id: id,
        amount: z.number().min(0).max(1_000_000).nullable(),
        unit: z.string().trim().min(1).max(40).nullable(),
        thing_id: grottiId.nullable(),
      }),
    )
    .min(1)
    .max(300),
})

export const tokenInputSchema = z.object({ name: z.string().trim().min(1).max(100) })

export const imageUploadInputSchema = z.object({
  recipe_id: z.string().optional().describe('Makes the uploaded picture the main picture of this recipe'),
})

export const importUrlSchema = z.object({ url: z.url().max(2000) })

export type FoodPatch = z.output<typeof foodPatchSchema>
export type Role = z.infer<typeof roleSchema>
export type IngredientInput = z.input<typeof ingredientInputSchema>
export type StepInput = z.input<typeof stepInputSchema>
export type FoodInput = z.output<typeof foodInputSchema>
export type IngredientCheckInput = z.input<typeof ingredientCheckSchema>
export type RecipeInput = z.input<typeof recipeInputSchema>
export type RecipeData = z.output<typeof recipeInputSchema>
export type RecipePatch = z.input<typeof recipePatchSchema>
export type CategoryInput = z.input<typeof categoryInputSchema>
export type SiteSettings = z.infer<typeof siteSettingsSchema>
export type GoogleSettingsInput = z.output<typeof googleSettingsSchema>
