import { eq } from 'drizzle-orm'
import { mkdirSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

import type { Deps } from '../deps.ts'

import { image } from '../db/schema.ts'
import { newId } from '../tokens.ts'

const FULL = 1600
const THUMB = 480

export const imageDir = (dataDir: string): string => path.join(dataDir, 'images')

export const imagePath = (dataDir: string, id: string, size: 'full' | 'thumb'): string =>
  path.join(imageDir(dataDir), size === 'full' ? `${id}.jpg` : `${id}-thumb.jpg`)

export const storeImage = async (
  { db, config, now }: Pick<Deps, 'db' | 'config' | 'now'>,
  bytes: Buffer,
  accountId: string | null,
): Promise<string | undefined> => {
  const id = newId()
  mkdirSync(imageDir(config.data_dir), { recursive: true })

  try {
    const full = await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize({ width: FULL, height: FULL, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(imagePath(config.data_dir, id, 'full'))

    await sharp(bytes)
      .rotate()
      .resize({ width: THUMB, height: THUMB * 0.75, fit: 'cover' })
      .jpeg({ quality: 78, mozjpeg: true })
      .toFile(imagePath(config.data_dir, id, 'thumb'))

    db.insert(image)
      .values({
        id,
        width: full.width,
        height: full.height,
        created_by: accountId,
        created_at: now().toISOString(),
      })
      .run()

    return id
  } catch {
    await Promise.allSettled([
      unlink(imagePath(config.data_dir, id, 'full')),
      unlink(imagePath(config.data_dir, id, 'thumb')),
    ])

    return undefined
  }
}

export const imageSize = (db: Deps['db'], id: string): { width: number; height: number } | undefined =>
  db.select({ width: image.width, height: image.height }).from(image).where(eq(image.id, id)).get()

export const logoPath = (dataDir: string): string => path.join(dataDir, 'logo.png')

export const storeLogo = async ({ config }: Pick<Deps, 'config'>, bytes: Buffer): Promise<boolean> => {
  mkdirSync(config.data_dir, { recursive: true })

  try {
    const made = await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9, palette: false })
      .toBuffer()
    await writeFile(logoPath(config.data_dir), made)

    return true
  } catch {
    return false
  }
}

export const removeLogo = async ({ config }: Pick<Deps, 'config'>): Promise<void> => {
  await unlink(logoPath(config.data_dir)).catch(() => undefined)
}

export const iconPath = (dataDir: string): string => path.join(dataDir, 'icon.png')

export const storeIcon = async ({ config }: Pick<Deps, 'config'>, bytes: Buffer): Promise<boolean> => {
  mkdirSync(config.data_dir, { recursive: true })
  const clear = { r: 0, g: 0, b: 0, alpha: 0 }

  try {
    const trimmed = await sharp(bytes, { failOn: 'error' })
      .rotate()
      .ensureAlpha()
      .trim({ threshold: 1 })
      .toBuffer()
    const made = await sharp(trimmed).resize(512, 512, { fit: 'contain', background: clear }).png().toBuffer()
    await writeFile(iconPath(config.data_dir), made)

    return true
  } catch {
    return false
  }
}

export const removeIcon = async ({ config }: Pick<Deps, 'config'>): Promise<void> => {
  await unlink(iconPath(config.data_dir)).catch(() => undefined)
}
