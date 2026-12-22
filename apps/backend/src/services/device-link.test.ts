import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import { createApiToken, deleteAccount } from './accounts.ts'

const started = () => {
  const clock = { at: new Date('2026-12-22T12:00:00Z') }
  const deps = testDeps({ now: () => clock.at })
  const created_at = clock.at.toISOString()
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at },
      { id: 'a2', name: 'Sara', role: 'editor', created_at },
    ])
    .run()
  const app = buildApp(deps)
  const post = (url: string, payload: object = {}, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url, payload, headers })
  const cookieOf = (id: string) => ({ cookie: `byggvir_session=${deps.sessions.issue(id)}` })
  const make = async (id: string) => {
    const made = await post('/api/auth/device-link', {}, cookieOf(id))
    expect(made.statusCode).toBe(201)

    return new URL(made.json().url).hash.slice(1)
  }

  return { app, clock, cookieOf, deps, make, post }
}

describe('device links', () => {
  it('sign the same account in on another device, once', async () => {
    const { app, make, post } = started()
    const token = await make('a2')

    const checked = await post('/api/auth/device-link/check', { token })
    expect(checked.json()).toEqual({ name: 'Sara', already_signed_in: false })
    expect(checked.headers['set-cookie']).toBeUndefined()

    const used = await post('/api/auth/device-link/use', { token })
    expect(used.statusCode).toBe(200)
    const cookie = String(used.headers['set-cookie']).split(';')[0] ?? ''
    const me = await app.inject({ url: '/api/me', headers: { cookie } })
    expect(me.json().account.id).toBe('a2')

    const again = await post('/api/auth/device-link/use', { token })
    expect(again.statusCode).toBe(404)
    expect(again.headers['set-cookie']).toBeUndefined()
  })

  it('stop working after ten minutes', async () => {
    const { clock, make, post } = started()
    const token = await make('a1')
    clock.at = new Date('2026-12-22T12:10:00Z')

    expect((await post('/api/auth/device-link/check', { token })).statusCode).toBe(404)
    expect((await post('/api/auth/device-link/use', { token })).statusCode).toBe(404)
  })

  it('replace the earlier link of that account only', async () => {
    const { make, post } = started()
    const first = await make('a1')
    const other = await make('a2')
    const second = await make('a1')

    expect((await post('/api/auth/device-link/use', { token: first })).statusCode).toBe(404)
    expect((await post('/api/auth/device-link/use', { token: second })).statusCode).toBe(200)
    expect((await post('/api/auth/device-link/use', { token: other })).statusCode).toBe(200)
  })

  it('are only made for someone signed in, not for a visitor or an API token', async () => {
    const { deps, post } = started()
    const authorization = `Bearer ${createApiToken(deps, 'a1', 'script')}`

    expect((await post('/api/auth/device-link')).statusCode).toBe(401)
    expect((await post('/api/auth/device-link', {}, { authorization })).statusCode).toBe(401)
  })

  it('tell the device that made them apart, and end with the account', async () => {
    const { cookieOf, deps, make, post } = started()
    const token = await make('a2')

    expect((await post('/api/auth/device-link/check', { token }, cookieOf('a2'))).json()).toEqual({
      name: 'Sara',
      already_signed_in: true,
    })
    deleteAccount(deps.db, 'a2')
    expect((await post('/api/auth/device-link/use', { token })).statusCode).toBe(404)
  })
})
