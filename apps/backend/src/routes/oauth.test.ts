import { recipeInputSchema } from '@byggvir/shared/schemas'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { clientOf, redirectAllowed } from '../services/oauth.ts'
import { createRecipe } from '../services/recipes.ts'
import { testDeps } from '../testing/harness.ts'

const ORIGIN = 'http://localhost:3000'
const verifier = 'v'.repeat(64)
const challenge = createHash('sha256').update(verifier).digest('base64url')
const form = { 'content-type': 'application/x-www-form-urlencoded' }
const encoded = (values: Record<string, string>) => new URLSearchParams(values).toString()

const setup = async (scope?: string) => {
  const clock = { at: new Date('2026-12-22T12:00:00Z') }
  const deps = testDeps({ now: () => clock.at })
  deps.db
    .insert(account)
    .values({ id: 'a1', name: 'Fredrik', email: null, role: 'admin', created_at: deps.now().toISOString() })
    .run()
  const app = buildApp(deps)
  const cookie = `byggvir_session=${deps.sessions.issue('a1')}`
  const registered = await app.inject({
    method: 'POST',
    url: '/oauth/register',
    headers: { origin: 'https://assistant.example' },
    payload: { client_name: 'Assistant', redirect_uris: ['https://assistant.example/callback'] },
  })
  const client_id: string = registered.json().client_id
  const query = encoded({
    response_type: 'code',
    client_id,
    redirect_uri: 'https://assistant.example/callback',
    state: 'xyz',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: `${ORIGIN}/mcp`,
    ...(scope === undefined ? {} : { scope }),
  })

  const approve = async (decision = 'allow') => {
    const consent = await app.inject({ url: `/oauth/authorize?${query}`, headers: { cookie } })
    const sealed = /name="request" value="([^"]+)"/.exec(consent.body)?.[1] ?? ''
    const answered = await app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      headers: { ...form, cookie, origin: ORIGIN },
      payload: encoded({ request: sealed, decision }),
    })

    return { consent, sealed, back: new URL(String(answered.headers.location)) }
  }

  const token = (values: Record<string, string>) =>
    app.inject({ method: 'POST', url: '/oauth/token', headers: form, payload: encoded(values) })

  const list = (bearer: string) =>
    app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${bearer}`,
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    })

  const connect = async () => {
    const { consent, back } = await approve()
    const code = back.searchParams.get('code') ?? ''
    const answered = await token({
      grant_type: 'authorization_code',
      code,
      client_id,
      code_verifier: verifier,
    })

    return { consent, tokens: answered.json() }
  }

  return { app, clock, connect, deps, cookie, client_id, query, approve, token, list }
}

describe('MCP sign-in', () => {
  it('publishes discovery documents', async () => {
    const { app } = await setup()
    const resource = (await app.inject({ url: '/.well-known/oauth-protected-resource/mcp' })).json()
    const server = (await app.inject({ url: '/.well-known/oauth-authorization-server' })).json()

    expect(resource).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [ORIGIN] })
    expect(server).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['recipes:read', 'recipes:write'],
      client_id_metadata_document_supported: true,
    })
  })

  it('sends a visitor to sign in first, then back to the consent page', async () => {
    const { app, query } = await setup()
    const answered = await app.inject({ url: `/oauth/authorize?${query}` })

    expect(answered.statusCode).toBe(302)
    expect(answered.headers.location).toBe(
      `/app/login?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`,
    )
  })

  it('runs the whole flow: consent, code, tokens, MCP call, refresh', async () => {
    const { approve, token, list, client_id, app, cookie } = await setup()
    const { consent, back } = await approve()

    expect(consent.body).toContain('Assistant')
    expect(consent.headers['x-frame-options']).toBe('DENY')
    expect(back.origin + back.pathname).toBe('https://assistant.example/callback')
    expect(back.searchParams.get('state')).toBe('xyz')
    expect(back.searchParams.get('iss')).toBe(ORIGIN)

    const code = back.searchParams.get('code') ?? ''
    const exchange = { grant_type: 'authorization_code', code, client_id, code_verifier: verifier }
    const first = await token(exchange)
    const tokens = first.json()

    expect(first.statusCode).toBe(200)
    expect(tokens.token_type).toBe('Bearer')
    expect((await list(tokens.access_token)).body).toContain('create_recipe')
    expect((await token(exchange)).statusCode).toBe(400)

    const rest = await app.inject({
      url: '/api/me',
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    expect(rest.json().account).toBeNull()

    const renewed = (
      await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id })
    ).json()
    expect((await list(renewed.access_token)).statusCode).toBe(200)
    expect((await list(tokens.access_token)).statusCode).toBe(401)
    expect(
      (await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })).statusCode,
    ).toBe(400)

    const held = (await app.inject({ url: '/api/credentials', headers: { cookie } })).json()
    expect(held.apps).toHaveLength(1)
    expect(held.apps[0].name).toBe('Assistant')

    await app.inject({
      method: 'DELETE',
      url: `/api/credentials/apps/${held.apps[0].id}`,
      headers: { cookie, origin: ORIGIN },
    })
    expect((await list(renewed.access_token)).statusCode).toBe(401)
  })

  it('lets an app that asked only to read see private recipes and change nothing', async () => {
    const { app, connect, cookie, client_id, deps, list, token } = await setup('recipes:read')
    const input = { title: 'Hemlig', is_public: false, is_draft: true }
    const { id, slug } = createRecipe(deps, recipeInputSchema.parse(input), 'a1')
    const { consent, tokens } = await connect()

    expect(consent.body).toContain('men inte skapa eller ändra något')
    expect(tokens.scope).toBe('recipes:read')

    const renewed = (
      await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id })
    ).json()
    expect(renewed.scope).toBe('recipes:read')

    const headers = { authorization: `Bearer ${renewed.access_token}` }
    const get = (url: string) => app.inject({ url, headers })
    expect((await get('/api/recipes?q=hemlig')).json().recipes).toHaveLength(1)
    expect((await get(`/r/${slug}.json`)).json().title).toBe('Hemlig')
    expect((await get(`/api/recipes/${id}`)).json()).not.toHaveProperty('share_url')
    expect((await get(`/r/${slug}`)).statusCode).toBe(404)
    expect((await get('/api/accounts')).statusCode).toBe(401)
    expect((await get('/api/credentials')).statusCode).toBe(401)

    for (const [method, url] of [
      ['POST', '/api/recipes'],
      ['PATCH', `/api/recipes/${id}`],
      ['DELETE', `/api/recipes/${id}`],
      ['PUT', `/api/recipes/${id}/rating`],
      ['POST', '/api/categories'],
    ] as const) {
      const answered = await app.inject({
        method,
        url,
        headers,
        payload: { title: 'Ny', name: 'Ny', score: 5 },
      })
      expect(answered.statusCode).toBe(401)
    }

    const offered: { name: string; annotations: { readOnlyHint: boolean } }[] = (
      await list(renewed.access_token)
    ).json().result.tools
    expect(offered.map((tool) => tool.name)).toContain('search_recipes')
    expect(offered.filter((tool) => !tool.annotations.readOnlyHint)).toEqual([])

    const call = async (name: string, given: Record<string, unknown>) =>
      (
        await app.inject({
          method: 'POST',
          url: '/mcp',
          headers: { ...headers, accept: 'application/json, text/event-stream' },
          payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } },
        })
      ).body
    expect(await call('get_recipe', { id })).toContain('Hemlig')
    expect(await call('get_recipe', { id })).not.toContain('share_url')
    await call('delete_recipe', { id })
    expect((await get(`/r/${slug}.json`)).statusCode).toBe(200)

    const held = (await app.inject({ url: '/api/credentials', headers: { cookie } })).json()
    expect(held.apps[0].read_only).toBe(true)
  })

  it('answers 401 for an expired or revoked app token instead of the public view', async () => {
    const { app, clock, connect } = await setup('recipes:read')
    const { tokens } = await connect()
    const search = () =>
      app.inject({ url: '/api/recipes', headers: { authorization: `Bearer ${tokens.access_token}` } })

    expect((await search()).statusCode).toBe(200)
    clock.at = new Date('2026-12-22T13:00:01Z')
    const expired = await search()
    expect(expired.statusCode).toBe(401)
    expect(expired.headers['www-authenticate']).toContain('invalid_token')

    clock.at = new Date('2026-12-22T12:00:00Z')
    await app.inject({
      method: 'POST',
      url: '/oauth/revoke',
      headers: form,
      payload: encoded({ token: tokens.refresh_token }),
    })
    expect((await search()).statusCode).toBe(401)
    expect((await app.inject({ url: '/api/recipes' })).statusCode).toBe(200)
  })

  it('gives both scopes when none is named, and never more than was asked for', async () => {
    const both = 'recipes:read recipes:write'
    expect((await (await setup()).connect()).tokens.scope).toBe(both)
    expect((await (await setup(both)).connect()).tokens.scope).toBe(both)
    expect((await (await setup('recipes:read offline_access')).connect()).tokens.scope).toBe('recipes:read')

    const { app, cookie, query } = await setup('everything')
    const refused = await app.inject({ url: `/oauth/authorize?${query}`, headers: { cookie } })
    expect(new URL(String(refused.headers.location)).searchParams.get('error')).toBe('invalid_scope')
  })

  it('refuses a wrong verifier, a denied request and a forged consent', async () => {
    const { approve, token, client_id, app, cookie } = await setup()

    const { back, sealed } = await approve()
    const wrong = await token({
      grant_type: 'authorization_code',
      code: back.searchParams.get('code') ?? '',
      client_id,
      code_verifier: 'w'.repeat(64),
    })
    expect(wrong.statusCode).toBe(400)

    const denied = await approve('deny')
    expect(denied.back.searchParams.get('error')).toBe('access_denied')
    expect(denied.back.searchParams.get('code')).toBeNull()

    const post = (headers: Record<string, string>, request: string) =>
      app.inject({
        method: 'POST',
        url: '/oauth/authorize',
        headers: { ...form, ...headers },
        payload: encoded({ request, decision: 'allow' }),
      })
    expect((await post({ cookie, origin: 'https://evil.example' }, sealed)).statusCode).toBe(403)
    expect((await post({ origin: ORIGIN }, sealed)).statusCode).toBe(400)
    expect((await post({ cookie, origin: ORIGIN }, `${sealed}x`)).statusCode).toBe(400)
  })

  it('shows an error instead of redirecting to an address the app did not register', async () => {
    const { app, cookie, client_id } = await setup()
    const query = encoded({
      response_type: 'code',
      client_id,
      redirect_uri: 'https://evil.example/steal',
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })
    const answered = await app.inject({ url: `/oauth/authorize?${query}`, headers: { cookie } })

    expect(answered.statusCode).toBe(400)
    expect(answered.headers.location).toBeUndefined()
  })

  it('accepts sensible redirect addresses only', () => {
    expect(redirectAllowed('https://claude.ai/api/mcp/auth_callback')).toBe(true)
    expect(redirectAllowed('http://127.0.0.1:33418/callback')).toBe(true)
    expect(redirectAllowed('cursor://anysphere.cursor-mcp/oauth/callback')).toBe(true)
    expect(redirectAllowed('http://example.org/callback')).toBe(false)
    expect(redirectAllowed('javascript:alert(1)')).toBe(false)
  })

  it('reads a client id metadata document', async () => {
    const id = 'https://assistant.example/oauth/client.json'
    const document = { client_id: id, client_name: 'Assistant', redirect_uris: ['http://localhost/callback'] }
    const deps = testDeps({ fetch: () => Promise.resolve(Response.json(document)) })
    const open = (raw: string) => Promise.resolve(new URL(raw))

    expect(await clientOf(deps, id, open)).toEqual({
      id,
      name: 'Assistant (assistant.example)',
      redirect_uris: ['http://localhost/callback'],
    })
    expect(await clientOf(deps, 'https://other.example/client.json', open)).toBeUndefined()
    expect(await clientOf(deps, 'http://assistant.example/client.json', open)).toBeUndefined()
  })
})
