import type {
  Allergen,
  Ingredient,
  Named,
  NutritionRow,
  Recipe,
  RecipeNutrition,
  RecipeRef,
  RecipeSummary,
  Step,
} from '@byggvir/shared'
import type { IngredientInput, RecipeData, RecipePatch, StepInput } from '@byggvir/shared/schemas'
import type { SQL } from 'drizzle-orm'

import {
  allergenClaim,
  allergenIds,
  foldText,
  parseIngredientLine,
  recipeNutrition,
  rowWeight,
  slugify,
  typedClaims,
} from '@byggvir/shared'
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm'

import type { Database, Transaction } from '../db/client.ts'
import type { Assessment } from './allergens.ts'
import type { FoodChains } from './food-sources.ts'

import {
  category,
  food,
  image,
  ingredient,
  rating,
  recipe,
  recipeCategory,
  recipeSlug,
  recipeTag,
  step,
  stepImage,
  stepIngredient,
  stepSource,
  tag,
} from '../db/schema.ts'
import { newId } from '../tokens.ts'
import { assessRow, combined } from './allergens.ts'
import { foodChains, foodNutrition } from './food-sources.ts'
import { builtInPieceWeight } from './piece-weights.ts'

type Reader = Database | Transaction

export interface ListQuery {
  copies?: boolean
  editor: boolean
  q?: string
  category_slugs?: string[]
  tag_slugs?: string[]
  free_from?: Allergen[]
  limit?: number
  offset?: number
}

const visible = (editor: boolean): SQL | undefined =>
  editor
    ? isNull(recipe.deleted_at)
    : and(isNull(recipe.deleted_at), eq(recipe.is_public, true), eq(recipe.is_draft, false))

const grouped = <Row extends { recipe_id: string }>(rows: Row[]): Map<string, Row[]> => {
  const map = new Map<string, Row[]>()
  for (const row of rows) map.set(row.recipe_id, [...(map.get(row.recipe_id) ?? []), row])

  return map
}

type RecipeRow = typeof recipe.$inferSelect

const summaries = (db: Reader, rows: RecipeRow[]): RecipeSummary[] => {
  if (rows.length === 0) return []

  const ids = rows.map((row) => row.id)
  const categories = grouped(
    db
      .select({
        recipe_id: recipeCategory.recipe_id,
        id: category.id,
        name: category.name,
        slug: category.slug,
      })
      .from(recipeCategory)
      .innerJoin(category, eq(category.id, recipeCategory.category_id))
      .where(inArray(recipeCategory.recipe_id, ids))
      .orderBy(asc(category.position), asc(category.name))
      .all(),
  )
  const tags = grouped(
    db
      .select({ recipe_id: recipeTag.recipe_id, id: tag.id, name: tag.name, slug: tag.slug })
      .from(recipeTag)
      .innerJoin(tag, eq(tag.id, recipeTag.tag_id))
      .where(inArray(recipeTag.recipe_id, ids))
      .orderBy(asc(tag.name))
      .all(),
  )
  const ratings = new Map(
    db
      .select({
        recipe_id: rating.recipe_id,
        average: sql<number>`avg(${rating.score})`,
        count: sql<number>`count(*)`,
      })
      .from(rating)
      .where(inArray(rating.recipe_id, ids))
      .groupBy(rating.recipe_id)
      .all()
      .map((row) => [row.recipe_id, row] as const),
  )

  const held = allergenRows(db, ids)
  const named = ({ id, name, slug }: Named): Named => ({ id, name, slug })

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    image_id: row.image_id,
    is_public: row.is_public,
    is_draft: row.is_draft,
    variant_of: row.variant_of,
    rating: ratings.get(row.id)?.average ?? null,
    rating_count: ratings.get(row.id)?.count ?? 0,
    categories: (categories.get(row.id) ?? []).map(named),
    tags: (tags.get(row.id) ?? []).map(named),
    ...recipeAllergens(held, row.id),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }))
}

interface AllergenRow {
  id: string
  recipe_id: string
  text: string
  food: string | null
  note: string | null
  own: Allergen[] | null
  sub_recipe_id: string | null
}

const allergenRows = (db: Reader, ids: string[], held: Map<string, AllergenRow[]> = new Map()) => {
  const missing = [...new Set(ids)].filter((id) => !held.has(id))
  if (missing.length === 0) return held

  for (const id of missing) held.set(id, [])
  const chains = foodChains(db)
  const rows = db
    .select({
      id: ingredient.id,
      recipe_id: ingredient.recipe_id,
      text: ingredient.original_text,
      food_id: ingredient.food_id,
      food: food.name,
      note: ingredient.note,
      sub_recipe_id: ingredient.sub_recipe_id,
    })
    .from(ingredient)
    .leftJoin(food, eq(food.id, ingredient.food_id))
    .where(and(inArray(ingredient.recipe_id, missing), eq(ingredient.is_header, false)))
    .all()
    .map(({ food_id, ...row }) => {
      const assessed = row.food === null ? undefined : chains.allergens(food_id, row.food)
      const made_with = chains.recipeOf(food_id)

      return {
        ...row,
        food: assessed?.name ?? row.food,
        own: assessed?.own ?? null,
        sub_recipe_id: row.sub_recipe_id ?? (made_with === row.recipe_id ? null : made_with),
      }
    })
  for (const row of rows) held.get(row.recipe_id)?.push(row)

  return allergenRows(
    db,
    rows.flatMap((row) => row.sub_recipe_id ?? []),
    held,
  )
}

const assessIn = (
  held: Map<string, AllergenRow[]>,
  row: AllergenRow,
  path: readonly string[] = [row.recipe_id],
): Assessment => {
  const inner = row.sub_recipe_id === null ? [] : (held.get(row.sub_recipe_id) ?? [])
  if (inner.length === 0) return assessRow(row.food ?? row.text, row.own, row.note)

  return combined(
    inner
      .filter((entry) => entry.sub_recipe_id === null || !path.includes(entry.sub_recipe_id))
      .map((entry) => assessIn(held, entry, [...path, entry.recipe_id])),
  )
}

const recipeAllergens = (held: Map<string, AllergenRow[]>, id: string) => {
  const rows = held.get(id) ?? []
  const { allergens, assessed } = combined(rows.map((row) => assessIn(held, row)))

  return {
    allergens,
    free_from: assessed && rows.length > 0 ? allergenIds.filter((entry) => !allergens.includes(entry)) : [],
  }
}

const isCopy = sql`(coalesce(${recipe.source_url}, '') <> '' or coalesce(${recipe.source_name}, '') <> '') and coalesce(${recipe.source_relation}, 'copy') = 'copy'`

const claimTags = (db: Reader): string[] =>
  db
    .select({ id: tag.id, name: tag.name })
    .from(tag)
    .all()
    .filter((row) => allergenClaim(row.name) !== undefined)
    .map((row) => row.id)

const idsFreeFrom = (db: Reader, typed: Allergen[]): string[] => {
  const ids = db
    .select({ id: recipe.id })
    .from(recipe)
    .where(isNull(recipe.deleted_at))
    .all()
    .map((row) => row.id)
  const held = allergenRows(db, ids)

  return ids.filter((id) => {
    const { free_from } = recipeAllergens(held, id)

    return typed.some((entry) => free_from.includes(entry))
  })
}

const containing = (db: Reader, word: string): SQL | undefined => {
  const typed = typedClaims(word)
  const like = `%${foldText(word).replaceAll(/[%_]/g, '')}%`

  return or(
    sql`fold(${recipe.title}) like ${like}`,
    sql`fold(${recipe.description}) like ${like}`,
    sql`exists (select 1 from ${ingredient} where ${ingredient.recipe_id} = ${recipe.id} and fold(${ingredient.original_text}) like ${like})`,
    sql`exists (select 1 from ${recipeTag} join ${tag} on ${tag.id} = ${recipeTag.tag_id} where ${recipeTag.recipe_id} = ${recipe.id} and ${notInArray(tag.id, claimTags(db))} and fold(${tag.name}) like ${like})`,
    sql`exists (select 1 from ${recipeCategory} join ${category} on ${category.id} = ${recipeCategory.category_id} where ${recipeCategory.recipe_id} = ${recipe.id} and fold(${category.name}) like ${like})`,
    typed.length === 0 ? undefined : inArray(recipe.id, idsFreeFrom(db, typed)),
  )
}

const matching = (db: Reader, q: string): (SQL | undefined)[] =>
  q
    .split(/\s+/)
    .filter((word) => word !== '')
    .map((word) => containing(db, word))

export const listRecipes = (db: Reader, query: ListQuery): RecipeSummary[] => {
  const conditions = [
    visible(query.editor),
    query.copies === false ? sql`not (${isCopy})` : undefined,
    ...matching(db, query.q ?? ''),
    ...(query.category_slugs ?? []).map(
      (slug) =>
        sql`exists (select 1 from ${recipeCategory} join ${category} on ${category.id} = ${recipeCategory.category_id} where ${recipeCategory.recipe_id} = ${recipe.id} and ${category.slug} = ${slug})`,
    ),
    ...(query.tag_slugs ?? []).map(
      (slug) =>
        sql`exists (select 1 from ${recipeTag} join ${tag} on ${tag.id} = ${recipeTag.tag_id} where ${recipeTag.recipe_id} = ${recipe.id} and ${tag.slug} = ${slug})`,
    ),
  ]

  const free_from = query.free_from ?? []
  const limit = Math.min(query.limit ?? 200, 500)
  const offset = query.offset ?? 0
  const matches = db
    .select()
    .from(recipe)
    .where(and(...conditions))
    .orderBy(desc(recipe.created_at), asc(recipe.id))

  if (free_from.length === 0) return summaries(db, matches.limit(limit).offset(offset).all())

  return summaries(db, matches.all())
    .filter((entry) => free_from.every((id) => entry.free_from.includes(id)))
    .slice(offset, offset + limit)
}

const refs = (db: Reader, condition: SQL | undefined): RecipeRef[] =>
  db
    .select({ id: recipe.id, slug: recipe.slug, title: recipe.title })
    .from(recipe)
    .where(condition)
    .orderBy(asc(recipe.title))
    .all()

const headingOf = (text: string): string => {
  const parsed = parseIngredientLine(text)

  return (parsed.is_header ? parsed.food : null) ?? text
}

const nameAt = (text: string, name: string): number => text.toLowerCase().indexOf(name.toLowerCase())

const writtenName = (text: string, name: string | null): string | null => {
  const at = name === null ? -1 : nameAt(text, name)

  return name === null || at === -1 ? name : text.slice(at, at + name.length)
}

export const respelled = (text: string, name: string): string => {
  const at = nameAt(text, name)

  return at === -1 ? text : text.slice(0, at) + name + text.slice(at + name.length)
}

const ingredientsOf = (db: Reader, recipeId: string): Ingredient[] => {
  const held = allergenRows(db, [recipeId])
  const assessments = new Map((held.get(recipeId) ?? []).map((row) => [row.id, assessIn(held, row)] as const))
  const chains = foodChains(db)
  const made = (id: string | null) => (id === recipeId ? null : id)

  return db
    .select({
      id: ingredient.id,
      position: ingredient.position,
      is_header: ingredient.is_header,
      text: ingredient.original_text,
      amount: ingredient.amount,
      amount_max: ingredient.amount_max,
      unit: ingredient.unit,
      food_id: ingredient.food_id,
      food: food.name,
      note: ingredient.note,
      base_ingredient_id: ingredient.base_ingredient_id,
      sub_recipe_id: ingredient.sub_recipe_id,
    })
    .from(ingredient)
    .leftJoin(food, eq(food.id, ingredient.food_id))
    .where(eq(ingredient.recipe_id, recipeId))
    .orderBy(asc(ingredient.position))
    .all()
    .map(({ food_id, ...row }) => ({
      ...row,
      food: row.is_header ? headingOf(row.text) : writtenName(row.text, row.food),
      g_per_dl: row.is_header ? null : chains.density(food_id, row.food, row.note).value,
      made_with_recipe_id: made(chains.recipeOf(food_id)),
      allergens: assessments.get(row.id)?.allergens ?? [],
      allergens_assessed: row.is_header || (assessments.get(row.id)?.assessed ?? false),
    }))
}

const pieceOf = (chains: FoodChains, unit: string | null, foodId: string | null, name: string | null) =>
  unit === null || unit === 'st'
    ? chains.pieceWeight(foodId, name).value
    : builtInPieceWeight(name === null ? null : `${unit} ${name}`)

export interface CountedRow {
  text: string
  amount: number | null
  amount_max: number | null
  unit: string | null
  note: string | null
  food_id: string | null
  food: string | null
}

const batchOf = (unit: string | null, linked: RecipeNutrition | null): number | null => {
  if (linked === null) return null
  if (unit === 'sats') return linked.weight_g

  return unit === 'portion' && linked.portions !== null ? linked.weight_g / linked.portions : null
}

export const nutritionRowsOf = (
  db: Reader,
  rows: CountedRow[],
  inside: readonly string[] = [],
  named = true,
): (NutritionRow & { text: string; food: string; inside: string[]; by_piece: boolean })[] => {
  const chains = foodChains(db)
  const valuesOf = foodNutrition(
    db,
    chains,
    rows.flatMap((row) => (row.food_id === null && row.food !== null ? [row.food] : [])),
  )
  const recipes = new Map<string, RecipeNutrition | null>()
  const recipeValues = (id: string | null): RecipeNutrition | null => {
    if (id === null || inside.includes(id)) return null
    if (!recipes.has(id)) recipes.set(id, nutritionById(db, id, inside))

    return recipes.get(id) ?? null
  }

  return rows.flatMap((row) => {
    const facts = valuesOf(row.food_id, row.food)
    const linked = facts.source === 'not_counted' ? null : recipeValues(chains.recipeOf(row.food_id))
    const usable = linked !== null && linked.state !== 'incomplete'
    const values = { ...(usable ? linked.per_100_g : {}), ...facts.values }
    const g_per_dl = chains.density(row.food_id, row.food, row.note).value
    const piece = batchOf(row.unit, linked) ?? pieceOf(chains, row.unit, row.food_id, row.food)
    const weight = rowWeight({ ...row, g_per_dl }, piece)
    if (facts.source === 'not_counted' || weight === 'no_amount') return []

    const name = row.food ?? row.text
    const lacking = linked === null || usable ? [] : [...new Set(linked.missing.map((gap) => gap.name))]

    return [
      {
        name: lacking.length === 0 || !named ? name : `${name} (${lacking.join(', ')})`,
        food: name,
        inside: lacking,
        grams: weight === 'no_weight' ? null : weight.grams,
        values: Object.keys(values).length === 0 ? null : values,
        text: row.text,
        by_piece: row.unit === null || row.unit === 'st',
      },
    ]
  })
}

const nutritionOf = (
  db: Reader,
  held: { id: string; servings: number | null; finished_weight_g: number | null },
  inside: readonly string[] = [],
  named = true,
): RecipeNutrition | null => {
  const rows = db
    .select({
      text: ingredient.original_text,
      amount: ingredient.amount,
      amount_max: ingredient.amount_max,
      unit: ingredient.unit,
      note: ingredient.note,
      food_id: ingredient.food_id,
      food: food.name,
    })
    .from(ingredient)
    .leftJoin(food, eq(food.id, ingredient.food_id))
    .where(and(eq(ingredient.recipe_id, held.id), eq(ingredient.is_header, false)))
    .orderBy(asc(ingredient.position))
    .all()

  return recipeNutrition(nutritionRowsOf(db, rows, [...inside, held.id], named), held)
}

export const nutritionById = (
  db: Reader,
  id: string,
  inside: readonly string[] = [],
): RecipeNutrition | null => {
  const held = db
    .select({ id: recipe.id, servings: recipe.servings, finished_weight_g: recipe.finished_weight_g })
    .from(recipe)
    .where(and(eq(recipe.id, id), isNull(recipe.deleted_at)))
    .get()

  return held === undefined ? null : nutritionOf(db, held, inside)
}

export const recipeRef = (db: Reader, id: string): RecipeRef | undefined =>
  refs(db, and(eq(recipe.id, id), isNull(recipe.deleted_at)))[0]

export const recipeFoodIds = (db: Reader, id: string): string[] =>
  db
    .select({ food_id: ingredient.food_id })
    .from(ingredient)
    .where(and(eq(ingredient.recipe_id, id), eq(ingredient.is_header, false)))
    .all()
    .flatMap((row) => row.food_id ?? [])

const stepsOf = (db: Reader, recipeId: string): Step[] => {
  const rows = db.select().from(step).where(eq(step.recipe_id, recipeId)).orderBy(asc(step.position)).all()
  if (rows.length === 0) return []

  const links = db
    .select()
    .from(stepIngredient)
    .where(
      inArray(
        stepIngredient.step_id,
        rows.map((row) => row.id),
      ),
    )
    .all()
  const sources = db
    .select()
    .from(stepSource)
    .where(
      inArray(
        stepSource.step_id,
        rows.map((row) => row.id),
      ),
    )
    .all()
  const pictures = db
    .select()
    .from(stepImage)
    .where(
      inArray(
        stepImage.step_id,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(stepImage.position))
    .all()

  return rows.map((row, index) => ({
    id: row.id,
    position: row.position,
    text: row.text,
    minutes: row.minutes,
    base_step_id: row.base_step_id,
    ingredient_ids: links.filter((link) => link.step_id === row.id).map((link) => link.ingredient_id),
    summary: row.summary,
    starts_during: rows.slice(0, index).findIndex((earlier) => earlier.id === row.during_step_id) + 1 || null,
    alongside: rows.findIndex((other) => other.id === row.alongside_step_id) + 1 || null,
    builds_on: rows
      .slice(0, index)
      .flatMap((earlier, at) =>
        sources.some((link) => link.step_id === row.id && link.source_step_id === earlier.id) ? [at + 1] : [],
      ),
    image_ids: pictures.filter((link) => link.step_id === row.id).map((link) => link.image_id),
  }))
}

export interface Lookup {
  id?: string
  slug?: string
  editor: boolean
  has_link?: boolean
  account_id?: string
}

export const getRecipe = (db: Reader, lookup: Lookup): Recipe | undefined => {
  const by = lookup.id !== undefined ? eq(recipe.id, lookup.id) : eq(recipe.slug, lookup.slug ?? '')
  const row = db
    .select()
    .from(recipe)
    .where(and(by, visible(lookup.editor || lookup.has_link === true)))
    .get()
  if (row === undefined) return undefined

  const [summary] = summaries(db, [row])
  if (summary === undefined) return undefined

  const base =
    row.variant_of === null
      ? undefined
      : refs(db, and(eq(recipe.id, row.variant_of), visible(lookup.editor)))[0]
  const mine =
    lookup.account_id === undefined
      ? undefined
      : db
          .select({ score: rating.score })
          .from(rating)
          .where(and(eq(rating.recipe_id, row.id), eq(rating.account_id, lookup.account_id)))
          .get()

  return {
    ...summary,
    servings: row.servings,
    servings_text: row.servings_text,
    finished_weight_g: row.finished_weight_g,
    nutrition: nutritionOf(db, row, [], lookup.editor),
    prep_minutes: row.prep_minutes,
    cook_minutes: row.cook_minutes,
    source_url: row.source_url,
    source_name: row.source_name,
    source_relation: hasSource(row) ? (row.source_relation ?? 'copy') : null,
    ingredients: ingredientsOf(db, row.id),
    steps: stepsOf(db, row.id),
    base: base ?? null,
    variations: refs(db, and(eq(recipe.variant_of, row.id), visible(lookup.editor))),
    my_rating: mine?.score ?? null,
  }
}

const hasSource = (row: { source_url: string | null; source_name: string | null }): boolean =>
  [row.source_url, row.source_name].some((value) => value !== null && value !== '')

const recipeIdForOldSlug = (db: Reader, slug: string): string | undefined =>
  db.select({ recipe_id: recipeSlug.recipe_id }).from(recipeSlug).where(eq(recipeSlug.slug, slug)).get()
    ?.recipe_id

export const recipeIdForSlug = (db: Reader, slug: string): string | undefined =>
  db.select({ id: recipe.id }).from(recipe).where(eq(recipe.slug, slug)).get()?.id ??
  recipeIdForOldSlug(db, slug)

export const visibleSlugs = (db: Reader, ids: string[], editor: boolean): Map<string, string> =>
  ids.length === 0
    ? new Map()
    : new Map(
        refs(db, and(inArray(recipe.id, ids), visible(editor))).map((row) => [row.id, row.slug] as const),
      )

export const recipeIdForLegacyRef = (db: Reader, ref: string): string | undefined =>
  db.select({ id: recipe.id }).from(recipe).where(eq(recipe.legacy_ref, ref)).get()?.id

const freeSlug = (tx: Reader, wanted: string, ownId: string): string => {
  const taken = (slug: string) =>
    tx
      .select({ id: recipe.id })
      .from(recipe)
      .where(and(eq(recipe.slug, slug), ne(recipe.id, ownId)))
      .get() !== undefined ||
    tx
      .select({ recipe_id: recipeSlug.recipe_id })
      .from(recipeSlug)
      .where(and(eq(recipeSlug.slug, slug), ne(recipeSlug.recipe_id, ownId)))
      .get() !== undefined

  if (!taken(wanted)) return wanted

  for (let count = 2; count < 1000; count += 1) {
    if (!taken(`${wanted}-${count}`)) return `${wanted}-${count}`
  }

  return `${wanted}-${newId()}`
}

const freeNameSlug = (tx: Reader, table: typeof category | typeof tag, name: string): string => {
  const wanted = slugify(name)
  const taken = (slug: string) =>
    tx.select({ id: table.id }).from(table).where(eq(table.slug, slug)).get() !== undefined
  if (!taken(wanted)) return wanted

  for (let count = 2; count < 1000; count += 1) {
    if (!taken(`${wanted}-${count}`)) return `${wanted}-${count}`
  }

  return `${wanted}-${newId()}`
}

export const foodIdFor = (tx: Reader, name: string | null): string | null => {
  const trimmed = name?.trim().normalize('NFC') ?? ''
  if (trimmed === '') return null

  const found = tx
    .select({ id: food.id })
    .from(food)
    .where(eq(food.name_key, foldText(trimmed)))
    .get()
  if (found !== undefined) return found.id

  const id = newId()
  tx.insert(food)
    .values({ id, name: trimmed, name_key: foldText(trimmed) })
    .run()

  return id
}

const writtenFoodId = (tx: Reader, name: string | null): string | null => {
  const id = foodIdFor(tx, name)
  if (id !== null && name !== null) {
    tx.update(food)
      .set({ name: name.trim().normalize('NFC') })
      .where(eq(food.id, id))
      .run()
  }

  return id
}

export const categoryIdFor = (tx: Reader, name: string): string => {
  const found = tx
    .select({ id: category.id })
    .from(category)
    .where(sql`fold(${category.name}) = ${foldText(name)}`)
    .get()
  if (found !== undefined) return found.id

  const id = newId()
  const last = tx
    .select({ position: sql<number>`coalesce(max(${category.position}), 0)` })
    .from(category)
    .get()
  tx.insert(category)
    .values({ id, name, slug: freeNameSlug(tx, category, name), position: (last?.position ?? 0) + 1 })
    .run()

  return id
}

const tagIdFor = (tx: Reader, name: string): string => {
  const found = tx
    .select({ id: tag.id })
    .from(tag)
    .where(sql`fold(${tag.name}) = ${foldText(name)}`)
    .get()
  if (found !== undefined) return found.id

  const id = newId()
  tx.insert(tag)
    .values({ id, name, slug: freeNameSlug(tx, tag, name) })
    .run()

  return id
}

export const resolvedIngredient = (input: IngredientInput) => {
  const parsed = parseIngredientLine(input.text)
  const given = input.food !== undefined || input.amount !== undefined || input.unit !== undefined

  return {
    is_header: input.is_header ?? (given ? false : parsed.is_header),
    amount: given ? (input.amount ?? null) : parsed.amount,
    amount_max: given ? (input.amount_max ?? null) : parsed.amount_max,
    unit: given ? (input.unit ?? null) : parsed.unit,
    food: given ? (input.food ?? null) : parsed.food,
    note: given ? (input.note ?? null) : parsed.note,
  }
}

const writeIngredients = (
  tx: Transaction,
  recipeId: string,
  rows: IngredientInput[],
): Map<number, string> => {
  const existing = new Set(
    tx
      .select({ id: ingredient.id })
      .from(ingredient)
      .where(eq(ingredient.recipe_id, recipeId))
      .all()
      .map((row) => row.id),
  )
  const kept = new Set<string>()
  const ids = new Map<number, string>()

  rows.forEach((input, position) => {
    const parts = resolvedIngredient(input)
    const values = {
      position,
      is_header: parts.is_header,
      original_text: input.text,
      amount: parts.amount,
      amount_max: parts.amount_max,
      unit: parts.unit,
      food_id: parts.is_header ? null : writtenFoodId(tx, parts.food),
      note: parts.note,
      base_ingredient_id: input.base_ingredient_id ?? null,
      sub_recipe_id: input.sub_recipe_id ?? null,
    }

    if (input.id !== undefined && existing.has(input.id) && !kept.has(input.id)) {
      tx.update(ingredient).set(values).where(eq(ingredient.id, input.id)).run()
      kept.add(input.id)
      ids.set(position, input.id)
    } else {
      const id = newId()
      tx.insert(ingredient)
        .values({ id, recipe_id: recipeId, ...values })
        .run()
      kept.add(id)
      ids.set(position, id)
    }
  })

  const gone = [...existing].filter((id) => !kept.has(id))
  if (gone.length > 0) tx.delete(ingredient).where(inArray(ingredient.id, gone)).run()

  return ids
}

const writeSources = (tx: Transaction, rows: StepInput[], ids: string[]): void => {
  rows.forEach((input, position) => {
    const id = ids[position]
    if (input.builds_on === undefined || id === undefined) return

    tx.delete(stepSource).where(eq(stepSource.step_id, id)).run()
    const earlier = [...new Set(input.builds_on)]
      .filter((number) => number <= position)
      .flatMap((number) => ids[number - 1] ?? [])
    if (earlier.length === 0) return

    tx.insert(stepSource)
      .values(earlier.map((source_step_id) => ({ step_id: id, source_step_id })))
      .run()
  })
}

const writeStepImages = (tx: Transaction, stepId: string, imageIds: string[]): void => {
  tx.delete(stepImage).where(eq(stepImage.step_id, stepId)).run()
  if (imageIds.length === 0) return

  const stored = new Set(
    tx
      .select({ id: image.id })
      .from(image)
      .where(inArray(image.id, imageIds))
      .all()
      .map((row) => row.id),
  )
  const wanted = [...new Set(imageIds)].filter((id) => stored.has(id))
  if (wanted.length === 0) return

  tx.insert(stepImage)
    .values(wanted.map((image_id, position) => ({ step_id: stepId, image_id, position })))
    .run()
}

const writeOverlaps = (tx: Transaction, rows: StepInput[], ids: string[]): void => {
  const idOf = (number: number | null, allowed: (number: number) => boolean): string | null =>
    number !== null && allowed(number) ? (ids[number - 1] ?? null) : null

  rows.forEach(({ starts_during, alongside }, position) => {
    const id = ids[position]
    if (id === undefined || (starts_during === undefined && alongside === undefined)) return

    tx.update(step)
      .set({
        ...(starts_during === undefined
          ? {}
          : { during_step_id: idOf(starts_during, (number) => number <= position) }),
        ...(alongside === undefined
          ? {}
          : { alongside_step_id: idOf(alongside, (number) => number !== position + 1) }),
      })
      .where(eq(step.id, id))
      .run()
  })
}

const stepValues = (input: StepInput, position: number) => ({
  position,
  text: input.text,
  minutes: input.minutes ?? null,
  base_step_id: input.base_step_id ?? null,
  ...(input.summary === undefined ? {} : { summary: input.summary === '' ? null : input.summary }),
})

const writeSteps = (tx: Transaction, recipeId: string, rows: StepInput[]): void => {
  const existing = new Set(
    tx
      .select({ id: step.id })
      .from(step)
      .where(eq(step.recipe_id, recipeId))
      .all()
      .map((row) => row.id),
  )
  const ingredientIds = tx
    .select({ id: ingredient.id })
    .from(ingredient)
    .where(eq(ingredient.recipe_id, recipeId))
    .orderBy(asc(ingredient.position))
    .all()
    .map((row) => row.id)
  const own = new Set(ingredientIds)
  const kept = new Set<string>()
  const ids: string[] = []

  rows.forEach((input, position) => {
    const values = stepValues(input, position)
    const reuse = input.id !== undefined && existing.has(input.id) && !kept.has(input.id)
    const id = reuse && input.id !== undefined ? input.id : newId()

    if (reuse) tx.update(step).set(values).where(eq(step.id, id)).run()
    else {
      tx.insert(step)
        .values({ id, recipe_id: recipeId, ...values })
        .run()
    }
    kept.add(id)
    ids.push(id)
    if (input.image_ids !== undefined) writeStepImages(tx, id, input.image_ids)

    const wanted =
      input.ingredient_numbers?.flatMap((number) => ingredientIds[number - 1] ?? []) ?? input.ingredient_ids
    if (wanted !== undefined || !reuse) {
      tx.delete(stepIngredient).where(eq(stepIngredient.step_id, id)).run()
      const linked = [...new Set(wanted ?? [])].filter((ingredientId) => own.has(ingredientId))
      if (linked.length > 0) {
        tx.insert(stepIngredient)
          .values(linked.map((ingredient_id) => ({ step_id: id, ingredient_id })))
          .run()
      }
    }
  })

  writeSources(tx, rows, ids)
  writeOverlaps(tx, rows, ids)

  const gone = [...existing].filter((id) => !kept.has(id))
  if (gone.length > 0) tx.delete(step).where(inArray(step.id, gone)).run()
}

const writeLabels = (tx: Transaction, recipeId: string, patch: RecipePatch): void => {
  if (patch.categories !== undefined) {
    tx.delete(recipeCategory).where(eq(recipeCategory.recipe_id, recipeId)).run()
    const ids = [...new Set(patch.categories.map((name) => categoryIdFor(tx, name)))]
    if (ids.length > 0) {
      tx.insert(recipeCategory)
        .values(ids.map((category_id) => ({ recipe_id: recipeId, category_id })))
        .run()
    }
  }

  if (patch.tags !== undefined) {
    tx.delete(recipeTag).where(eq(recipeTag.recipe_id, recipeId)).run()
    const ids = [...new Set(patch.tags.map((name) => tagIdFor(tx, name)))]
    if (ids.length > 0) {
      tx.insert(recipeTag)
        .values(ids.map((tag_id) => ({ recipe_id: recipeId, tag_id })))
        .run()
    }
  }
}

export interface Writing {
  db: Database
  now: () => Date
}

export interface CreateExtras {
  step_ingredient_positions?: number[][]
  legacy_ref?: string
  created_at?: string
  image_id?: string
}

export const createRecipe = (
  { db, now }: Writing,
  input: RecipeData,
  accountId: string | null,
  extras: CreateExtras = {},
): Recipe => {
  const id = newId()
  const at = now().toISOString()

  db.transaction((tx) => {
    tx.insert(recipe)
      .values({
        id,
        slug: freeSlug(tx, slugify(input.title), id),
        title: input.title,
        description: input.description,
        servings: input.servings,
        servings_text: input.servings_text,
        finished_weight_g: input.finished_weight_g,
        prep_minutes: input.prep_minutes,
        cook_minutes: input.cook_minutes,
        source_url: input.source_url,
        source_name: input.source_name,
        source_relation: input.source_relation,
        is_public: input.is_public,
        is_draft: input.is_draft,
        variant_of: input.variant_of,
        image_id: extras.image_id ?? null,
        legacy_ref: extras.legacy_ref ?? null,
        created_by: accountId,
        created_at: extras.created_at ?? at,
        updated_at: at,
      })
      .run()

    const rowIds = writeIngredients(tx, id, input.ingredients)
    const positions = extras.step_ingredient_positions
    writeSteps(
      tx,
      id,
      positions === undefined
        ? input.steps
        : input.steps.map((row, index) => ({
            ...row,
            ingredient_ids: (positions[index] ?? []).flatMap((position) => rowIds.get(position) ?? []),
          })),
    )
    writeLabels(tx, id, input)
  })

  const made = getRecipe(db, { id, editor: true, ...(accountId === null ? {} : { account_id: accountId }) })
  if (made === undefined) throw new Error(`Recipe ${id} was written but cannot be read back`)

  return made
}

const columns = (patch: RecipePatch) => {
  const { title, description, servings, servings_text, prep_minutes, cook_minutes } = patch
  const { finished_weight_g } = patch
  const { source_url, source_name, source_relation, is_public, is_draft, variant_of } = patch
  const all = {
    title,
    description,
    servings,
    servings_text,
    finished_weight_g,
    prep_minutes,
    cook_minutes,
    source_url,
    source_name,
    source_relation,
    is_public,
    is_draft,
    variant_of,
  }

  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined))
}

export const updateRecipe = (
  { db, now }: Writing,
  id: string,
  patch: RecipePatch,
  accountId?: string,
): Recipe | undefined => {
  const current = db
    .select()
    .from(recipe)
    .where(and(eq(recipe.id, id), isNull(recipe.deleted_at)))
    .get()
  if (current === undefined) return undefined
  if (patch.variant_of === id) return undefined

  db.transaction((tx) => {
    const slug =
      patch.title === undefined || patch.title === current.title
        ? current.slug
        : freeSlug(tx, slugify(patch.title), id)

    if (slug !== current.slug) {
      tx.delete(recipeSlug).where(eq(recipeSlug.slug, slug)).run()
      tx.insert(recipeSlug).values({ slug: current.slug, recipe_id: id }).onConflictDoNothing().run()
    }

    tx.update(recipe)
      .set({ ...columns(patch), slug, updated_at: now().toISOString() })
      .where(eq(recipe.id, id))
      .run()

    if (patch.ingredients !== undefined) writeIngredients(tx, id, patch.ingredients)
    if (patch.steps !== undefined) writeSteps(tx, id, patch.steps)
    writeLabels(tx, id, patch)
  })

  return getRecipe(db, { id, editor: true, ...(accountId === undefined ? {} : { account_id: accountId }) })
}

export const setRecipeImage = ({ db, now }: Writing, id: string, imageId: string | null): boolean =>
  db
    .update(recipe)
    .set({ image_id: imageId, updated_at: now().toISOString() })
    .where(and(eq(recipe.id, id), isNull(recipe.deleted_at)))
    .run().changes > 0

export const deleteRecipe = ({ db, now }: Writing, id: string): boolean =>
  db
    .update(recipe)
    .set({ deleted_at: now().toISOString() })
    .where(and(eq(recipe.id, id), isNull(recipe.deleted_at)))
    .run().changes > 0

export const restoreRecipe = ({ db }: Writing, id: string): boolean =>
  db.update(recipe).set({ deleted_at: null }).where(eq(recipe.id, id)).run().changes > 0

export const rateRecipe = (
  { db, now }: Writing,
  id: string,
  accountId: string,
  score: number | null,
): boolean => {
  const found = db
    .select({ id: recipe.id })
    .from(recipe)
    .where(and(eq(recipe.id, id), isNull(recipe.deleted_at)))
    .get()
  if (found === undefined) return false

  if (score === null) {
    db.delete(rating)
      .where(and(eq(rating.recipe_id, id), eq(rating.account_id, accountId)))
      .run()
  } else {
    db.insert(rating)
      .values({ recipe_id: id, account_id: accountId, score, created_at: now().toISOString() })
      .onConflictDoUpdate({ target: [rating.recipe_id, rating.account_id], set: { score } })
      .run()
  }

  return true
}

export const createVariation = (
  writing: Writing,
  baseId: string,
  title: string,
  accountId: string,
): Recipe | undefined => {
  const base = getRecipe(writing.db, { id: baseId, editor: true })
  if (base === undefined) return undefined

  const made = createRecipe(
    writing,
    {
      title,
      description: base.description,
      servings: base.servings,
      servings_text: base.servings_text,
      finished_weight_g: base.finished_weight_g,
      prep_minutes: base.prep_minutes,
      cook_minutes: base.cook_minutes,
      source_url: base.source_url,
      source_name: base.source_name,
      source_relation: base.source_relation === null ? null : 'adapted',
      is_public: false,
      is_draft: true,
      variant_of: base.variant_of ?? base.id,
      categories: base.categories.map((entry) => entry.name),
      tags: base.tags.map((entry) => entry.name),
      ingredients: base.ingredients.map((row) => ({
        text: row.text,
        amount: row.amount,
        amount_max: row.amount_max,
        unit: row.unit,
        food: row.food,
        note: row.note,
        is_header: row.is_header,
        base_ingredient_id: row.id,
        sub_recipe_id: row.sub_recipe_id,
      })),
      steps: base.steps.map((row) => ({
        text: row.text,
        minutes: row.minutes,
        base_step_id: row.id,
        summary: row.summary,
        builds_on: row.builds_on,
        starts_during: row.starts_during,
        alongside: row.alongside,
        image_ids: row.image_ids,
        ingredient_numbers: base.ingredients.flatMap((entry, index) =>
          row.ingredient_ids.includes(entry.id) ? [index + 1] : [],
        ),
      })),
    },
    accountId,
    base.image_id === null ? {} : { image_id: base.image_id },
  )

  return made
}

export const listTags = (db: Reader, editor: boolean): (Named & { count: number })[] =>
  db
    .select({ id: tag.id, name: tag.name, slug: tag.slug, count: sql<number>`count(${recipe.id})` })
    .from(tag)
    .leftJoin(recipeTag, eq(recipeTag.tag_id, tag.id))
    .leftJoin(recipe, and(eq(recipe.id, recipeTag.recipe_id), visible(editor)))
    .groupBy(tag.id)
    .orderBy(asc(tag.name))
    .all()
    .filter((row) => editor || row.count > 0)
