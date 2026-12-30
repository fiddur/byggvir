import type { Allergen } from './allergens.ts'
import type { NutrientValues } from './nutrients.ts'
import type { RecipeNutrition } from './nutrition.ts'
import type { Lang } from './units.ts'

export interface Ingredient {
  id: string
  position: number
  is_header: boolean
  text: string
  amount: number | null
  amount_max: number | null
  unit: string | null
  food: string | null
  note: string | null
  g_per_dl: number | null
  allergens: Allergen[]
  allergens_assessed: boolean
  base_ingredient_id: string | null
  sub_recipe_id: string | null
  made_with_recipe_id: string | null
}

export type FoodValueSource = 'own' | 'base' | 'built_in' | null

export type NutritionSource =
  | 'nutrition_food'
  | 'base_food'
  | 'recipe'
  | 'own'
  | 'built_in'
  | 'not_counted'
  | null

export interface Food {
  id: string
  name: string
  g_per_dl: number | null
  g_per_dl_source: FoodValueSource
  g_per_piece: number | null
  g_per_piece_source: FoodValueSource
  allergens: Allergen[]
  allergens_source: FoodValueSource
  nutrition_source: NutritionSource
  nutrition_food: NutritionFoodHit | null
  base_food: { id: string; name: string } | null
  recipe: RecipeRef | null
  energy_kcal: number | null
  nutrition_suggestions: NutritionFoodHit[]
  recipe_count: number
}

export interface FoodDetail extends Food {
  nutrition: NutrientValues
  nutrition_own: NutrientValues
}

export interface IngredientHint {
  row: number
  text: string
  food: string
  suggestion: string | null
  corrected: string | null
  is_new: boolean
  needs_weight: boolean
}

export interface NutritionCheckGap {
  food: string
  text: string
  reason: 'no_values' | 'no_weight'
  suggestion: NutritionFoodHit | null
  recipe: RecipeRef | null
  inside: string[]
}

export interface NutritionCheck {
  available: boolean
  nutrition: RecipeNutrition | null
  gaps: NutritionCheckGap[]
}

export interface Step {
  id: string
  position: number
  text: string
  minutes: number | null
  ingredient_ids: string[]
  base_step_id: string | null
  summary: string | null
  builds_on: number[]
  starts_during: number | null
  alongside: number | null
  image_ids: string[]
}

export interface Named {
  id: string
  name: string
  slug: string
}

export interface Category extends Named {
  description: string
  show_on_front: boolean
  position: number
}

export interface RecipeRef {
  id: string
  slug: string
  title: string
}

export interface RecipeSummary extends RecipeRef {
  description: string
  image_id: string | null
  is_public: boolean
  is_draft: boolean
  variant_of: string | null
  rating: number | null
  rating_count: number
  categories: Named[]
  tags: Named[]
  allergens: Allergen[]
  free_from: Allergen[]
  created_at: string
  updated_at: string
}

export type SourceRelation = 'copy' | 'adapted'

export interface Recipe extends RecipeSummary {
  servings: number | null
  servings_text: string | null
  finished_weight_g: number | null
  nutrition: RecipeNutrition | null
  prep_minutes: number | null
  cook_minutes: number | null
  source_url: string | null
  source_name: string | null
  source_relation: SourceRelation | null
  ingredients: Ingredient[]
  steps: Step[]
  base: RecipeRef | null
  variations: RecipeRef[]
  my_rating: number | null
}

export interface Account {
  id: string
  name: string
  email: string | null
  role: 'admin' | 'editor'
  created_at: string
}

export interface Me {
  account: Account | null
  needs_setup: boolean
  google_enabled: boolean
  site_name: string
  langs: Lang[]
  default_lang: Lang
  changelog_unread: number
}

export interface ChangelogEntry {
  id: number
  date: string
  title: Record<Lang, string>
  text: Record<Lang, string>
}

export interface ChangelogView {
  entries: (ChangelogEntry & { is_new: boolean })[]
  unread: number
}

export interface GoogleSettings {
  client_id: string | null
  source: 'settings' | 'environment' | null
  redirect_uri: string
}

export interface GrottiConnection {
  address: string
  name: string
  state: 'connected' | 'sign_in_again'
  can_add: boolean
  can_compare: boolean
  connected_at: string
}

export interface GrottiSettings {
  connection: GrottiConnection | null
  suggested_address: string | null
}

export interface Quantity {
  amount: number
  unit: string | null
}

export interface ShoppingList {
  id: string
  name: string
  household_id: string | null
  household_name: string | null
}

export type AtHomeState = 'missing' | 'short' | 'some' | 'enough' | 'always'

export interface ShoppingRow {
  ingredient_id: string
  name: string
  state: AtHomeState | null
  at_home: Quantity[]
  places: string[]
  to_add: Quantity | null
  thing_id: string | null
}

export type NotCompared = 'no_household' | 'no_right' | 'household_not_chosen'

export interface ShoppingComparison {
  compared: boolean
  why: NotCompared | null
  rows: ShoppingRow[]
}

export interface PasskeyInfo {
  id: string
  name: string
  created_at: string
}

export interface TokenInfo {
  id: string
  name: string
  created_at: string
  last_used_at: string | null
}

export interface InviteInfo {
  id: string
  role: 'admin' | 'editor'
  note: string
  created_at: string
  expires_at: string
  used_at: string | null
  multi_use: boolean
  use_count: number
}

export interface AndroidApp {
  size: number
  sha256: string
}

export interface VersionInfo {
  name: 'byggvir'
  version: string
  build: string
  oldest_app: string
  android_app: AndroidApp | null
}

export interface DeviceLink {
  url: string
  expires_at: string
}

export interface ImageUploadLink {
  upload_id: string
  url: string
  expires_at: string
}

export interface ImageUpload {
  upload_id: string
  status: 'waiting' | 'done' | 'expired'
  image_id: string | null
  recipe_id: string | null
  expires_at: string
}

export interface DeviceLinkInfo {
  name: string
  already_signed_in: boolean
}

export interface AppInfo extends TokenInfo {
  read_only: boolean
}

export interface Credentials {
  passkeys: PasskeyInfo[]
  google_linked: boolean
  tokens: TokenInfo[]
  apps: AppInfo[]
}

export interface NutritionFoodHit {
  id: string
  source: string
  source_id: string
  name: string
  name_en: string | null
  energy_kcal: number | null
  fat: number | null
  carbohydrate: number | null
  protein: number | null
}

export interface NutritionFood extends NutritionFoodHit {
  version: string | null
  waste_percent: number | null
  nutrients: NutrientValues
}

export interface NutritionImport {
  source: 'livsmedelsverket'
  state: 'never' | 'running' | 'done' | 'failed'
  total: number
  done: number
  skipped: number
  started_at: string | null
  finished_at: string | null
  error: 'interrupted' | 'unreachable' | null
  food_count: number
}
