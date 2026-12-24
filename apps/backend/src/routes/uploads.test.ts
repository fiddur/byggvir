import { recipeInputSchema } from '@byggvir/shared/schemas'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { createImageUpload } from '../services/image-uploads.ts'
import { createRecipe, getRecipe } from '../services/recipes.ts'
import { testDeps } from '../testing/harness.ts'

const picture = () =>
  sharp({ create: { width: 60, height: 40, channels: 3, background: '#aa3311' } })
    .jpeg()
    .toBuffer()

const setup = () => {
  const clock = { now: new Date('2026-12-24T12:00:00Z') }
  const deps = testDeps({ now: () => clock.now })
  deps.db
    .insert(account)
    .values(
      ['a1', 'a2'].map((id) => ({
        id,
        name: id,
        email: null,
        role: 'editor' as const,
        created_at: clock.now.toISOString(),
      })),
    )
    .run()
  const app = buildApp(deps)
  const cookieOf = (id: string) => ({ cookie: `byggvir_session=${deps.sessions.issue(id)}` })
  const recipe = createRecipe(deps, recipeInputSchema.parse({ title: 'Limpa' }), 'a1')
  const link = async (payload: Record<string, string> = {}) => {
    const made = await app.inject({
      method: 'POST',
      url: '/api/image-uploads',
      headers: cookieOf('a1'),
      payload,
    })
    const { url, upload_id }: { url: string; upload_id: string } = made.json()

    return { path: new URL(url).pathname, upload_id }
  }
  const status = async (id: string, as = 'a1') =>
    app.inject({ url: `/api/image-uploads/${id}`, headers: cookieOf(as) })

  return { app, deps, clock, recipe, link, status }
}

describe('picture upload links', () => {
  it('takes a raw file once, without sign-in, and makes it the picture of the recipe', async () => {
    const { app, deps, recipe, link, status } = setup()
    const { path, upload_id } = await link({ recipe_id: recipe.id })
    expect((await status(upload_id)).json()).toMatchObject({ status: 'waiting', image_id: null })

    const sent = await app.inject({ method: 'PUT', url: path, payload: await picture() })
    expect(sent.statusCode).toBe(201)
    const { image_id } = sent.json()
    expect(sent.json()).toMatchObject({ recipe_id: recipe.id })
    expect(getRecipe(deps.db, { id: recipe.id, editor: true })?.image_id).toBe(image_id)
    expect((await status(upload_id)).json()).toMatchObject({ status: 'done', image_id })

    const again = await app.inject({ method: 'PUT', url: path, payload: await picture() })
    expect(again.statusCode).toBe(410)
  })

  it('accepts whatever content type a script sends', async () => {
    const { app, link } = setup()
    for (const type of ['application/x-www-form-urlencoded', 'image/jpeg', 'application/octet-stream']) {
      const { path } = await link()
      const sent = await app.inject({
        method: 'POST',
        url: path,
        headers: { 'content-type': type },
        payload: await picture(),
      })
      expect(sent.statusCode).toBe(201)
    }
  })

  it('serves a page and answers its form with a page', async () => {
    const { app, recipe, link } = setup()
    const { path } = await link({ recipe_id: recipe.id })
    const headers = { accept: 'text/html', 'accept-language': 'sv' }
    const page = await app.inject({ url: path, headers })
    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('Limpa')

    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(await picture())], { type: 'image/jpeg' }), 'a.jpg')
    const sent = await app.inject({ method: 'POST', url: path, headers, payload: form })
    expect(sent.statusCode).toBe(201)
    expect(sent.body).toContain('Bilden är uppladdad')
    expect((await app.inject({ url: path, headers })).statusCode).toBe(410)
  })

  it('keeps the link after an unreadable file, and accepts only one of two at once', async () => {
    const { app, link } = setup()
    const { path } = await link()
    const bad = await app.inject({ method: 'PUT', url: path, payload: Buffer.from('not a picture') })
    expect(bad.statusCode).toBe(415)
    expect((await app.inject({ method: 'PUT', url: path })).statusCode).toBe(400)

    const payload = await picture()
    const both = await Promise.all([
      app.inject({ method: 'PUT', url: path, payload }),
      app.inject({ method: 'PUT', url: path, payload }),
    ])
    expect(both.map((one) => one.statusCode).toSorted()).toEqual([201, 410])
  })

  it('expires, hides links from others, and refuses strangers and unknown recipes', async () => {
    const { app, deps, clock, link, status } = setup()
    const { path, upload_id } = await link()
    expect((await status(upload_id, 'a2')).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url: '/api/image-uploads', payload: {} })).statusCode).toBe(
      401,
    )
    expect(createImageUpload(deps, { recipe_id: 'nope' }, 'a1')).toBeUndefined()

    clock.now = new Date('2026-12-24T13:00:01Z')
    expect((await app.inject({ method: 'PUT', url: path, payload: await picture() })).statusCode).toBe(410)
    expect((await status(upload_id)).json()).toMatchObject({ status: 'expired' })
  })
})
