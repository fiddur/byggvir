import type { ImageUpload, ImageUploadLink } from '@byggvir/shared'

import { and, eq, gt, isNull, lt } from 'drizzle-orm'

import type { Deps } from '../deps.ts'

import { imageUpload } from '../db/schema.ts'
import { digestOf, mintToken, newId } from '../tokens.ts'
import { storeImage } from './images.ts'
import { getRecipe, setRecipeImage } from './recipes.ts'

const LINK_MINUTES = 60
const KEPT_DAYS = 7

type Uploading = Pick<Deps, 'db' | 'now' | 'config'>

export interface OpenUpload {
  id: string
  account_id: string
  recipe_id: string | null
}

export const createImageUpload = (
  { db, now, config }: Uploading,
  { recipe_id }: { recipe_id?: string | undefined },
  accountId: string,
): ImageUploadLink | undefined => {
  if (recipe_id !== undefined && getRecipe(db, { id: recipe_id, editor: true }) === undefined) {
    return undefined
  }

  const id = newId()
  const { token, token_hash } = mintToken()
  const expires_at = new Date(now().getTime() + LINK_MINUTES * 60_000).toISOString()
  const stale = new Date(now().getTime() - KEPT_DAYS * 86_400_000).toISOString()

  db.delete(imageUpload).where(lt(imageUpload.expires_at, stale)).run()
  db.insert(imageUpload)
    .values({ id, token_hash, account_id: accountId, recipe_id: recipe_id ?? null, expires_at })
    .run()

  return { upload_id: id, url: `${config.public_url}/upload/${token}`, expires_at }
}

export const getImageUpload = (
  { db, now }: Pick<Deps, 'db' | 'now'>,
  id: string,
  accountId: string,
): ImageUpload | undefined => {
  const found = db
    .select()
    .from(imageUpload)
    .where(and(eq(imageUpload.id, id), eq(imageUpload.account_id, accountId)))
    .get()
  if (found === undefined) return undefined

  const { image_id, recipe_id, expires_at } = found
  const waiting = expires_at > now().toISOString()

  return {
    upload_id: id,
    status: image_id === null ? (waiting ? 'waiting' : 'expired') : 'done',
    image_id,
    recipe_id,
    expires_at,
  }
}

const usable = ({ now }: Pick<Deps, 'now'>, token: string) =>
  and(
    eq(imageUpload.token_hash, digestOf(token)),
    isNull(imageUpload.claimed_at),
    gt(imageUpload.expires_at, now().toISOString()),
  )

const opened = {
  id: imageUpload.id,
  account_id: imageUpload.account_id,
  recipe_id: imageUpload.recipe_id,
}

export const openImageUpload = (deps: Pick<Deps, 'db' | 'now'>, token: string): OpenUpload | undefined =>
  deps.db.select(opened).from(imageUpload).where(usable(deps, token)).get()

export const receiveImageUpload = async (
  deps: Uploading,
  token: string,
  bytes: Buffer,
): Promise<
  { image_id: string; recipe_id: string | null } | { error: 'link_expired' | 'image_unreadable' }
> => {
  const { db, now } = deps
  const claimed = db
    .update(imageUpload)
    .set({ claimed_at: now().toISOString() })
    .where(usable(deps, token))
    .returning(opened)
    .get()
  if (claimed === undefined) return { error: 'link_expired' }

  const image_id = await storeImage(deps, bytes, claimed.account_id)
  db.update(imageUpload)
    .set(image_id === undefined ? { claimed_at: null } : { image_id })
    .where(eq(imageUpload.id, claimed.id))
    .run()
  if (image_id === undefined) return { error: 'image_unreadable' }

  const { recipe_id } = claimed
  const placed = recipe_id !== null && setRecipeImage(deps, recipe_id, image_id)

  return { image_id, recipe_id: placed ? recipe_id : null }
}
