import { describe, expect, it } from 'vitest'

import type { Deps } from '../deps.ts'

import { buildApp } from '../app.ts'
import { account, identity, passkey } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import { createApiToken } from './accounts.ts'

const URL_PATH = '/api/settings/google'
const client_id = '123-abc.apps.googleusercontent.com'
const other_id = '456-def.apps.googleusercontent.com'
const from_env = { client_id: 'env.apps.googleusercontent.com', client_secret: 'env-secret' }

const started = (overrides: Partial<Deps> = {}, google?: typeof from_env) => {
  const base = testDeps(overrides)
  const deps = google === undefined ? base : { ...base, config: { ...base.config, google } }
  const created_at = deps.now().toISOString()
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at },
      { id: 'a2', name: 'Sara', role: 'editor', created_at },
    ])
    .run()
  const app = buildApp(deps)
  const cookieOf = (id: string) => ({ cookie: `byggvir_session=${deps.sessions.issue(id)}` })
  const call = (method: 'GET' | 'PUT' | 'DELETE', payload?: object, headers = cookieOf('a1')) =>
    app.inject({ method, url: URL_PATH, headers, ...(payload === undefined ? {} : { payload }) })
  const linkGoogle = (account_id: string) =>
    deps.db
      .insert(identity)
      .values({ provider: 'google', subject: `g-${account_id}`, account_id, email: null, created_at })
      .run()
  const addPasskey = (account_id: string) =>
    deps.db
      .insert(passkey)
      .values({
        id: `p-${account_id}`,
        account_id,
        credential_id: `c-${account_id}`,
        public_key: 'k',
        counter: 0,
        transports: null,
        name: 'Passkey',
        created_at,
      })
      .run()

  return { addPasskey, app, call, cookieOf, deps, linkGoogle }
}

describe('Google settings', () => {
  it('turn sign-in on without a restart and never give the secret back', async () => {
    const { app, call } = started()
    expect((await call('GET')).json()).toEqual({
      client_id: null,
      source: null,
      redirect_uri: 'http://localhost:3000/api/auth/google/callback',
    })
    expect((await app.inject('/api/me')).json().google_enabled).toBe(false)

    const saved = await call('PUT', { client_id: ` ${client_id} `, client_secret: ' top-secret ' })
    expect(saved.statusCode).toBe(200)
    expect(saved.json()).toMatchObject({ client_id, source: 'settings' })

    expect((await app.inject('/api/me')).json().google_enabled).toBe(true)
    for (const answer of [saved, await call('GET'), await app.inject('/api/settings')]) {
      expect(answer.body).not.toContain('top-secret')
    }

    expect((await call('DELETE')).json().source).toBeNull()
    expect((await app.inject('/api/me')).json().google_enabled).toBe(false)
  })

  it('are used for the whole sign-in', async () => {
    const sent: string[] = []
    const fetch: Deps['fetch'] = (_url, init) => {
      if (init?.body instanceof URLSearchParams) sent.push(init.body.toString())

      return Promise.resolve(Response.json({ access_token: 't', sub: 'g-a2' }))
    }
    const { app, call, linkGoogle } = started({ fetch }, from_env)
    linkGoogle('a2')
    await call('PUT', { client_id, client_secret: 'top-secret' })

    const start = await app.inject('/api/auth/google/start')
    const target = new URL(String(start.headers.location))
    expect(target.searchParams.get('client_id')).toBe(client_id)

    const back = await app.inject({
      url: `/api/auth/google/callback?code=c&state=${target.searchParams.get('state')}`,
      headers: { cookie: String(start.headers['set-cookie']).split(';')[0] ?? '' },
    })
    expect(back.headers.location).toBe('/app/')
    expect(String(back.headers['set-cookie'])).toContain('byggvir_session=')
    expect(Object.fromEntries(new URLSearchParams(sent[0]))).toMatchObject({
      client_id,
      client_secret: 'top-secret',
      redirect_uri: 'http://localhost:3000/api/auth/google/callback',
    })
  })

  it('win over the environment, which is used again when they are removed', async () => {
    const { call } = started({}, from_env)
    expect((await call('GET')).json()).toMatchObject({ client_id: from_env.client_id, source: 'environment' })

    await call('PUT', { client_id, client_secret: 's' })
    expect((await call('GET')).json()).toMatchObject({ client_id, source: 'settings' })
    expect((await call('DELETE')).json()).toMatchObject({
      client_id: from_env.client_id,
      source: 'environment',
    })
  })

  it('keep the secret only for the same client', async () => {
    const { call } = started()
    expect((await call('PUT', { client_id })).json().error).toBe('google_secret_missing')
    await call('PUT', { client_id, client_secret: 's' })

    expect((await call('PUT', { client_id })).statusCode).toBe(200)
    expect((await call('PUT', { client_id: other_id })).json().error).toBe('google_secret_missing')
    expect((await call('PUT', { client_id: 'GOCSPX-x', client_secret: 's' })).json().error).toBe(
      'google_client_invalid',
    )
    expect((await call('GET')).json().client_id).toBe(client_id)
  })

  it('are only for a signed-in administrator, not for editors, visitors or API tokens', async () => {
    const { app, cookieOf, deps } = started()
    const authorization = `Bearer ${createApiToken(deps, 'a1', 'script')}`
    const payload = { client_id, client_secret: 's' }

    for (const method of ['GET', 'PUT', 'DELETE'] as const) {
      const status = async (headers: Record<string, string>) =>
        (await app.inject({ method, url: URL_PATH, headers, ...(method === 'PUT' ? { payload } : {}) }))
          .statusCode
      expect(await status({})).toBe(401)
      expect(await status(cookieOf('a2'))).toBe(403)
      expect(await status({ authorization })).toBe(403)
    }
    expect((await app.inject('/api/me')).json().google_enabled).toBe(false)
  })

  it('stay while someone would be locked out without them', async () => {
    const { addPasskey, app, call, cookieOf, linkGoogle } = started()
    await call('PUT', { client_id, client_secret: 's' })
    linkGoogle('a2')
    expect((await call('DELETE')).json().error).toBe('google_in_use')

    addPasskey('a2')
    expect((await call('DELETE')).statusCode).toBe(200)

    const removed = await app.inject({
      method: 'DELETE',
      url: '/api/credentials/passkeys/p-a2',
      headers: cookieOf('a2'),
    })
    expect(removed.json().error).toBe('last_way_in')
  })
})
