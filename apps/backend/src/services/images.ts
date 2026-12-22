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

const SAFE_RADIUS = 0.39
const APPLE_SHARE = 0.8

const farthestFromCentre = async (motif: Buffer): Promise<number> => {
  const { data, info } = await sharp(motif)
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true })

  return data.reduce((farthest, alpha, index) => {
    if (alpha < 16) return farthest
    const x = (index % info.width) + 0.5 - info.width / 2
    const y = Math.floor(index / info.width) + 0.5 - info.height / 2

    return Math.max(farthest, Math.hypot(x, y) / info.width)
  }, 0)
}

export const iconWithMargin = async (
  motif: Buffer,
  size: number,
  mask: 'circle' | 'rounded',
): Promise<Buffer> => {
  const farthest = mask === 'circle' ? await farthestFromCentre(motif) : 0
  const share = mask === 'circle' ? Math.min(1, SAFE_RADIUS / Math.max(farthest, SAFE_RADIUS)) : APPLE_SHARE
  const input = await sharp(motif)
    .resize(Math.round(size * share))
    .png()
    .toBuffer()

  return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
    .composite([{ input }])
    .removeAlpha()
    .png()
    .toBuffer()
}

export const removeIcon = async ({ config }: Pick<Deps, 'config'>): Promise<void> => {
  await unlink(iconPath(config.data_dir)).catch(() => undefined)
}
