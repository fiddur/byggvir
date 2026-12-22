import { describe, expect, it } from 'vitest'

import type { Deps } from '../deps.ts'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'

const started = () => {
  const clock = { at: new Date('2026-12-22T12:00:00Z') }
  const google = { subject: 'g-1' }
  const fetch: Deps['fetch'] = () =>
    Promise.resolve(Response.json({ access_token: 't', sub: google.subject, name: google.subject }))
  const base = testDeps({ fetch, now: () => clock.at })
  const deps = { ...base, config: { ...base.config, google: { client_id: 'c', client_secret: 's' } } }
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at: clock.at.toISOString() },
      { id: 'a2', name: 'Sara', role: 'editor', created_at: clock.at.toISOString() },
    ])
    .run()
  const app = buildApp(deps)
  const cookieOf = (id: string) => ({ cookie: `byggvir_session=${deps.sessions.issue(id)}` })
  const make = async (payload: object) => {
    const made = await app.inject({ method: 'POST', url: '/api/invites', payload, headers: cookieOf('a1') })
    expect(made.statusCode).toBe(201)

    return { ...made.json(), token: new URL(made.json().url).searchParams.get('token') ?? '' }
  }
  const listed = async () =>
    (await app.inject({ url: '/api/invites', headers: cookieOf('a1') })).json().invites
  const accounts = async () =>
    (await app.inject({ url: '/api/accounts', headers: cookieOf('a1') })).json().accounts.length
  const opens = async (token: string) =>
    (await app.inject({ method: 'POST', url: '/api/auth/join/check', payload: { invite_token: token } }))
      .statusCode === 200
  const begin = async (token: string) => {
    const start = await app.inject(`/api/auth/google/start?invite=${token}`)
    const state = new URL(String(start.headers.location), 'http://localhost').searchParams.get('state')
    const cookie = String(start.headers['set-cookie']).split(';')[0] ?? ''

    return async (subject: string) => {
      google.subject = subject
      const back = await app.inject({
        url: `/api/auth/google/callback?code=c&state=${state}`,
        headers: { cookie },
      })

      return String(back.headers.location)
    }
  }
  const join = async (token: string, subject: string) => (await begin(token))(subject)

  return { accounts, app, begin, clock, cookieOf, join, listed, make, opens }
}

describe('invites', () => {
  it('let several people in by default, and count them', async () => {
    const { accounts, join, listed, make, opens } = started()
    const { token } = await make({ note: 'Family' })

    expect(await join(token, 'g-1')).toBe('/app/')
    expect(await join(token, 'g-2')).toBe('/app/')
    expect(await opens(token)).toBe(true)
    expect(await accounts()).toBe(4)
    expect(await listed()).toMatchObject([{ note: 'Family', multi_use: true, use_count: 2 }])
  })

  it('sign someone who already joined in again instead of making another account', async () => {
    const { accounts, join, listed, make } = started()
    const { token } = await make({})

    await join(token, 'g-1')
    expect(await join(token, 'g-1')).toBe('/app/')
    expect(await accounts()).toBe(3)
    expect(await listed()).toMatchObject([{ use_count: 1 }])
  })

  it('can be limited to one person, also when two are joining at once', async () => {
    const { accounts, begin, make, opens } = started()
    const { token } = await make({ multi_use: false })
    const first = await begin(token)
    const second = await begin(token)

    expect(await first('g-1')).toBe('/app/')
    expect(await second('g-2')).toContain('invite_invalid')
    expect(await opens(token)).toBe(false)
    expect(await accounts()).toBe(3)
  })

  it('are for one person by default when they make administrators', async () => {
    const { make } = started()

    expect(await make({ role: 'admin' })).toMatchObject({ multi_use: false })
    expect(await make({ role: 'admin', multi_use: true })).toMatchObject({ multi_use: true })
  })

  it('stop working when they are deleted, also for someone who is just joining', async () => {
    const { accounts, app, begin, cookieOf, make, opens } = started()
    const { id, token } = await make({})
    const late = await begin(token)
    const remove = (account_id: string) =>
      app.inject({ method: 'DELETE', url: `/api/invites/${id}`, headers: cookieOf(account_id) })

    expect((await remove('a2')).statusCode).toBe(403)
    expect((await remove('a1')).statusCode).toBe(200)
    expect(await opens(token)).toBe(false)
    expect(await late('g-1')).toContain('invite_invalid')
    expect(await accounts()).toBe(2)
  })

  it('stop working after 14 days', async () => {
    const { clock, make, opens } = started()
    const { token } = await make({})
    clock.at = new Date('2027-01-05T12:00:00Z')

    expect(await opens(token)).toBe(false)
  })
})
