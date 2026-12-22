import type { Food } from '@byggvir/shared'

import { asc, eq, sql } from 'drizzle-orm'

import type { Database } from '../db/client.ts'

import { food, ingredient, recipe } from '../db/schema.ts'
import { builtInDensity } from './densities.ts'

const select = (db: Database, id?: string): Food[] =>
  db
    .select({
      id: food.id,
      name: food.name,
      g_per_dl: food.g_per_dl,
      recipe_count: sql<number>`(select count(distinct ${ingredient.recipe_id}) from ${ingredient} join ${recipe} on ${recipe.id} = ${ingredient.recipe_id} where ${ingredient.food_id} = ${food.id} and ${ingredient.is_header} = 0 and ${recipe.deleted_at} is null)`,
    })
    .from(food)
    .where(id === undefined ? undefined : eq(food.id, id))
    .orderBy(asc(food.name_key))
    .all()
    .map((row) => {
      const built_in = builtInDensity(row.name, null)
      const source = row.g_per_dl !== null ? 'own' : built_in !== null ? 'built_in' : null

      return { ...row, g_per_dl: row.g_per_dl ?? built_in, g_per_dl_source: source }
    })

export const listFoods = (db: Database): Food[] => select(db).filter((row) => row.recipe_count > 0)

export const updateFood = (db: Database, id: string, g_per_dl: number | null): Food | undefined => {
  db.update(food).set({ g_per_dl }).where(eq(food.id, id)).run()

  return select(db, id)[0]
}
