import type { Recipe } from '@byggvir/shared'

import { createHmac, timingSafeEqual } from 'node:crypto'

import type { Config } from '../config.ts'

interface Sharing {
  config: Pick<Config, 'public_url' | 'session_secret'>
}

const KEY_LENGTH = 32

export const shareKey = ({ config }: Sharing, recipeId: string): string =>
  createHmac('sha256', config.session_secret).update(`share:${recipeId}`).digest('hex').slice(0, KEY_LENGTH)

export const isShareKey = (sharing: Sharing, recipeId: string, key: unknown): boolean => {
  if (typeof key !== 'string') return false

  const given = Buffer.from(key)
  const right = Buffer.from(shareKey(sharing, recipeId))

  return given.length === right.length && timingSafeEqual(given, right)
}

export const shareUrl = (
  sharing: Sharing,
  recipe: Pick<Recipe, 'id' | 'slug' | 'is_public' | 'is_draft'>,
): string => {
  const url = `${sharing.config.public_url}/r/${recipe.slug}`

  return recipe.is_public && !recipe.is_draft ? url : `${url}?key=${shareKey(sharing, recipe.id)}`
}
