import type { Allergen, NutrientValues } from '@byggvir/shared'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email'),
  role: text('role', { enum: ['admin', 'editor'] }).notNull(),
  created_at: text('created_at').notNull(),
  changelog_seen_id: integer('changelog_seen_id').notNull().default(0),
})

export const passkey = sqliteTable(
  'passkey',
  {
    id: text('id').primaryKey(),
    account_id: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    credential_id: text('credential_id').notNull().unique(),
    public_key: text('public_key').notNull(),
    counter: integer('counter').notNull().default(0),
    transports: text('transports'),
    name: text('name').notNull(),
    created_at: text('created_at').notNull(),
  },
  (table) => [index('passkey_account_idx').on(table.account_id)],
)

export const identity = sqliteTable(
  'identity',
  {
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
    account_id: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    email: text('email'),
    created_at: text('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.subject] }),
    index('identity_account_idx').on(table.account_id),
  ],
)

export const challenge = sqliteTable('challenge', {
  challenge: text('challenge').primaryKey(),
  purpose: text('purpose', { enum: ['login', 'add', 'join', 'link'] }).notNull(),
  nonce: text('nonce'),
  account_id: text('account_id'),
  invite_token_hash: text('invite_token_hash'),
  name: text('name'),
  expires_at: text('expires_at').notNull(),
})

export const deviceLink = sqliteTable('device_link', {
  account_id: text('account_id')
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  token_hash: text('token_hash').notNull().unique(),
  expires_at: text('expires_at').notNull(),
})

export const invite = sqliteTable('invite', {
  id: text('id').primaryKey(),
  token_hash: text('token_hash').notNull().unique(),
  role: text('role', { enum: ['admin', 'editor'] }).notNull(),
  note: text('note').notNull().default(''),
  created_by: text('created_by').references(() => account.id, { onDelete: 'set null' }),
  created_at: text('created_at').notNull(),
  expires_at: text('expires_at').notNull(),
  used_at: text('used_at'),
  multi_use: integer('multi_use', { mode: 'boolean' }).notNull().default(false),
  use_count: integer('use_count').notNull().default(0),
  used_by: text('used_by').references(() => account.id, { onDelete: 'set null' }),
})

export const apiToken = sqliteTable(
  'api_token',
  {
    id: text('id').primaryKey(),
    account_id: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    token_hash: text('token_hash').notNull().unique(),
    created_at: text('created_at').notNull(),
    last_used_at: text('last_used_at'),
  },
  (table) => [index('api_token_account_idx').on(table.account_id)],
)

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const category = sqliteTable('category', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  show_on_front: integer('show_on_front', { mode: 'boolean' }).notNull().default(true),
  position: integer('position').notNull().default(0),
})

export const tag = sqliteTable('tag', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
})

export const food = sqliteTable(
  'food',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    name_key: text('name_key'),
    source: text('source'),
    source_id: text('source_id'),
    g_per_dl: real('g_per_dl'),
    g_per_piece: real('g_per_piece'),
    allergens: text('allergens', { mode: 'json' }).$type<Allergen[]>(),
    spelling_ok: integer('spelling_ok', { mode: 'boolean' }).notNull().default(false),
    nutrition_food_id: text('nutrition_food_id'),
    base_food_id: text('base_food_id'),
    recipe_id: text('recipe_id'),
    nutrition: text('nutrition', { mode: 'json' }).$type<NutrientValues>(),
    not_counted: integer('not_counted', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [uniqueIndex('food_name_key_idx').on(table.name_key)],
)

export const nutritionFood = sqliteTable(
  'nutrition_food',
  {
    id: text('id').primaryKey(),
    source: text('source').notNull(),
    source_id: text('source_id').notNull(),
    name: text('name').notNull(),
    name_en: text('name_en'),
    search_key: text('search_key').notNull(),
    version: text('version'),
    waste_percent: real('waste_percent'),
    nutrients: text('nutrients', { mode: 'json' }).$type<NutrientValues>().notNull(),
  },
  (table) => [uniqueIndex('nutrition_food_source_idx').on(table.source, table.source_id)],
)

export const image = sqliteTable('image', {
  id: text('id').primaryKey(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  created_by: text('created_by').references(() => account.id, { onDelete: 'set null' }),
  created_at: text('created_at').notNull(),
})

export const imageUpload = sqliteTable('image_upload', {
  id: text('id').primaryKey(),
  token_hash: text('token_hash').notNull().unique(),
  account_id: text('account_id')
    .notNull()
    .references(() => account.id, { onDelete: 'cascade' }),
  recipe_id: text('recipe_id').references((): AnySQLiteColumn => recipe.id, { onDelete: 'cascade' }),
  expires_at: text('expires_at').notNull(),
  claimed_at: text('claimed_at'),
  image_id: text('image_id').references(() => image.id, { onDelete: 'set null' }),
})

export const recipe = sqliteTable(
  'recipe',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    servings: real('servings'),
    servings_text: text('servings_text'),
    finished_weight_g: real('finished_weight_g'),
    prep_minutes: integer('prep_minutes'),
    cook_minutes: integer('cook_minutes'),
    source_url: text('source_url'),
    source_name: text('source_name'),
    source_relation: text('source_relation', { enum: ['copy', 'adapted'] }),
    is_public: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    is_draft: integer('is_draft', { mode: 'boolean' }).notNull().default(false),
    variant_of: text('variant_of').references((): AnySQLiteColumn => recipe.id, { onDelete: 'set null' }),
    image_id: text('image_id').references(() => image.id, { onDelete: 'set null' }),
    legacy_ref: text('legacy_ref').unique(),
    created_by: text('created_by').references(() => account.id, { onDelete: 'set null' }),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (table) => [
    index('recipe_variant_idx').on(table.variant_of),
    index('recipe_created_idx').on(table.created_at),
  ],
)

export const recipeSlug = sqliteTable('recipe_slug', {
  slug: text('slug').primaryKey(),
  recipe_id: text('recipe_id')
    .notNull()
    .references(() => recipe.id, { onDelete: 'cascade' }),
})

export const ingredient = sqliteTable(
  'ingredient',
  {
    id: text('id').primaryKey(),
    recipe_id: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    is_header: integer('is_header', { mode: 'boolean' }).notNull().default(false),
    original_text: text('original_text').notNull(),
    amount: real('amount'),
    amount_max: real('amount_max'),
    unit: text('unit'),
    food_id: text('food_id').references(() => food.id, { onDelete: 'set null' }),
    note: text('note'),
    base_ingredient_id: text('base_ingredient_id').references((): AnySQLiteColumn => ingredient.id, {
      onDelete: 'set null',
    }),
    sub_recipe_id: text('sub_recipe_id').references(() => recipe.id, { onDelete: 'set null' }),
  },
  (table) => [index('ingredient_recipe_idx').on(table.recipe_id, table.position)],
)

export const step = sqliteTable(
  'step',
  {
    id: text('id').primaryKey(),
    recipe_id: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    minutes: integer('minutes'),
    base_step_id: text('base_step_id').references((): AnySQLiteColumn => step.id, { onDelete: 'set null' }),
    summary: text('summary'),
    during_step_id: text('during_step_id').references((): AnySQLiteColumn => step.id, {
      onDelete: 'set null',
    }),
    alongside_step_id: text('alongside_step_id').references((): AnySQLiteColumn => step.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [index('step_recipe_idx').on(table.recipe_id, table.position)],
)

export const stepIngredient = sqliteTable(
  'step_ingredient',
  {
    step_id: text('step_id')
      .notNull()
      .references(() => step.id, { onDelete: 'cascade' }),
    ingredient_id: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.step_id, table.ingredient_id] })],
)

export const stepSource = sqliteTable(
  'step_source',
  {
    step_id: text('step_id')
      .notNull()
      .references(() => step.id, { onDelete: 'cascade' }),
    source_step_id: text('source_step_id')
      .notNull()
      .references(() => step.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.step_id, table.source_step_id] })],
)

export const stepImage = sqliteTable(
  'step_image',
  {
    step_id: text('step_id')
      .notNull()
      .references(() => step.id, { onDelete: 'cascade' }),
    image_id: text('image_id')
      .notNull()
      .references(() => image.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (table) => [primaryKey({ columns: [table.step_id, table.image_id] })],
)

export const recipeCategory = sqliteTable(
  'recipe_category',
  {
    recipe_id: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    category_id: text('category_id')
      .notNull()
      .references(() => category.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.recipe_id, table.category_id] })],
)

export const recipeTag = sqliteTable(
  'recipe_tag',
  {
    recipe_id: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    tag_id: text('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.recipe_id, table.tag_id] })],
)

export const rating = sqliteTable(
  'rating',
  {
    recipe_id: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    account_id: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    score: integer('score').notNull(),
    created_at: text('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.recipe_id, table.account_id] }),
    check('rating_score_check', sql`${table.score} between 1 and 5`),
  ],
)

export const sourceSnapshot = sqliteTable('source_snapshot', {
  recipe_id: text('recipe_id')
    .primaryKey()
    .references(() => recipe.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  fetched_at: text('fetched_at').notNull(),
  html: text('html').notNull(),
  extracted: text('extracted').notNull(),
})

export const oauthClient = sqliteTable('oauth_client', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  redirect_uris: text('redirect_uris').notNull(),
  created_at: text('created_at').notNull(),
})

export const oauthCode = sqliteTable('oauth_code', {
  code_hash: text('code_hash').primaryKey(),
  client_id: text('client_id').notNull(),
  client_name: text('client_name').notNull(),
  account_id: text('account_id')
    .notNull()
    .references(() => account.id, { onDelete: 'cascade' }),
  redirect_uri: text('redirect_uri').notNull(),
  code_challenge: text('code_challenge').notNull(),
  read_only: integer('read_only', { mode: 'boolean' }).notNull().default(false),
  expires_at: text('expires_at').notNull(),
})

export const oauthGrant = sqliteTable(
  'oauth_grant',
  {
    id: text('id').primaryKey(),
    account_id: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    client_id: text('client_id').notNull(),
    client_name: text('client_name').notNull(),
    read_only: integer('read_only', { mode: 'boolean' }).notNull().default(false),
    access_hash: text('access_hash').notNull().unique(),
    access_expires_at: text('access_expires_at').notNull(),
    refresh_hash: text('refresh_hash').notNull().unique(),
    refresh_expires_at: text('refresh_expires_at').notNull(),
    previous_refresh_hash: text('previous_refresh_hash'),
    created_at: text('created_at').notNull(),
    last_used_at: text('last_used_at'),
  },
  (table) => [
    index('oauth_grant_account_idx').on(table.account_id),
    index('oauth_grant_previous_idx').on(table.previous_refresh_hash),
  ],
)

export const grottiConnection = sqliteTable('grotti_connection', {
  id: text('id').primaryKey(),
  account_id: text('account_id')
    .notNull()
    .unique()
    .references(() => account.id, { onDelete: 'cascade' }),
  address: text('address').notNull(),
  client_id: text('client_id').notNull(),
  name: text('name').notNull(),
  rights: text('rights').notNull(),
  access_token: text('access_token'),
  refresh_token: text('refresh_token'),
  access_expires_at: text('access_expires_at').notNull(),
  connected_at: text('connected_at').notNull(),
})

export const grottiAttempt = sqliteTable('grotti_attempt', {
  state: text('state').primaryKey(),
  account_id: text('account_id')
    .notNull()
    .references(() => account.id, { onDelete: 'cascade' }),
  address: text('address').notNull(),
  issuer: text('issuer').notNull(),
  client_id: text('client_id').notNull(),
  code_verifier: text('code_verifier').notNull(),
  back: text('back'),
  expires_at: text('expires_at').notNull(),
})
