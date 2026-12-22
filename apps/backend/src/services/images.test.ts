import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { testDeps } from '../testing/harness.ts'
import { storeIcon } from './images.ts'
import { setIconVersion } from './site.ts'

const dir = mkdtempSync(path.join(tmpdir(), 'byggvir-icon-'))
const base = testDeps()
const deps = { ...base, config: { ...base.config, data_dir: dir } }

const pixels = async (body: Buffer) => {
  const { data, info } = await sharp(body).raw().toBuffer({ resolveWithObject: true })
  const coloured = Array.from({ length: info.width * info.height }, (_, index) => index).filter(
    (index) => (data[index * info.channels + 1] ?? 255) < 200,
  )
  const farthest = Math.max(
    ...coloured.map((index) =>
      Math.hypot(
        (index % info.width) + 0.5 - info.width / 2,
        Math.floor(index / info.width) + 0.5 - info.height / 2,
      ),
    ),
  )

  return { info, farthest: farthest / info.width }
}

beforeAll(async () => {
  const square = await sharp({
    create: { width: 300, height: 300, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer()
  expect(await storeIcon(deps, square)).toBe(true)
  setIconVersion(deps.db, '7')
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('app icons', () => {
  it('keeps an uploaded icon inside the circle that phones never crop', async () => {
    const app = buildApp(deps)
    const { icons } = (await app.inject({ url: '/manifest.webmanifest' })).json()
    const maskable = icons.filter((icon: { purpose?: string }) => icon.purpose === 'maskable')

    expect(maskable).toHaveLength(2)
    for (const { src, sizes } of maskable) {
      const reply = await app.inject({ url: src })
      const { info, farthest } = await pixels(reply.rawPayload)

      expect(`${info.width}x${info.height}`).toBe(sizes)
      expect(info.channels).toBe(3)
      expect(farthest).toBeLessThanOrEqual(0.4)
      expect(farthest).toBeGreaterThan(0.35)
    }
  })

  it('serves an opaque icon for iPhones and an untouched one for the browser', async () => {
    const app = buildApp(deps)
    const apple = await pixels((await app.inject({ url: '/icon-apple-180.png' })).rawPayload)
    const plain = await pixels((await app.inject({ url: '/icon-192.png' })).rawPayload)

    expect(apple.info).toMatchObject({ width: 180, height: 180, channels: 3 })
    expect(plain.farthest).toBeGreaterThan(0.7)
    expect((await app.inject({ url: '/' })).body).toContain('/icon-apple-180.png?v=7')
    expect((await app.inject({ url: '/icon-99.png' })).statusCode).toBe(404)
  })
})
