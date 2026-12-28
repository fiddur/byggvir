import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

import type { Deps } from '../deps.ts'

import { buildApp } from '../app.ts'
import { account, grottiAttempt, grottiConnection } from '../db/schema.ts'
import { makeGrotti } from '../testing/grotti.ts'
import { testDeps } from '../testing/harness.ts'
import { createApiToken } from './accounts.ts'
import { problemOf } from './grotti-client.ts'
import { askGrotti } from './grotti.ts'
import { askOutside } from './outgoing.ts'
import { setSettings } from './site.ts'

const HOUR = 3_600_000

const open = (overrides: Partial<Deps> = {}, address?: string) => {
  const clock = { at: Date.parse('2026-12-28T12:00:00Z') }
  const now = () => new Date(clock.at)
  const grotti = makeGrotti(address, now)
  const base = testDeps({ now, ask_outside: grotti.ask_outside, ...overrides })
  const deps = { ...base, sessions: { ...base.sessions } }
  const created_at = now().toISOString()
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at },
      { id: 'a2', name: 'Sara', role: 'editor', created_at },
    ])
    .run()
  const app = buildApp(deps)
  const cookieOf = (id: string) => ({ cookie: `byggvir_session=${deps.sessions.issue(id)}` })
  const call = (
    id: string | null,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      headers: id === null ? {} : cookieOf(id),
      ...(payload === undefined ? {} : { payload }),
    })
  const start = async (id = 'a1', extra: object = {}): Promise<string> => {
    const answer = await call(id, 'POST', '/api/grotti/connect', { address: grotti.address, ...extra })
    expect(answer.statusCode).toBe(200)

    return answer.json().url
  }
  const comeBack = async (id: string | null, url: string) => (await call(id, 'GET', url)).headers.location
  const connect = async (id = 'a1') => comeBack(id, grotti.approve(await start(id)))
  const connection = async (id = 'a1') => (await call(id, 'GET', '/api/grotti')).json().connection
  const asked = (path: string) => grotti.seen.filter((one) => one.path === path)

  return { app, asked, call, clock, comeBack, connect, connection, cookieOf, deps, grotti, start }
}

describe('connecting a Grotti', () => {
  it('sends the person to approve only what is needed, and tells who they are there', async () => {
    const { asked, comeBack, connection, grotti, start } = open()
    const url = new URL(await start('a1'))

    expect(url.origin + url.pathname).toBe('https://grotti.example.org/oauth/authorize')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: 'code',
      scope: 'lists:add pantry:read',
      redirect_uri: 'http://localhost:3000/api/grotti/callback',
      code_challenge_method: 'S256',
    })
    expect(await connection()).toBeNull()
    expect(await comeBack('a1', grotti.approve(url.href))).toBe('/app/settings?grotti=connected')
    expect(await connection()).toEqual({
      address: 'https://grotti.example.org',
      name: 'Elin Ek',
      state: 'connected',
      can_add: true,
      can_compare: true,
      connected_at: '2026-12-28T12:00:00.000Z',
    })
    expect(asked('/oauth/register').map(({ body }) => JSON.parse(body))).toEqual([
      { client_name: 'Byggvir', redirect_uris: ['http://localhost:3000/api/grotti/callback'] },
    ])
  })

  it('goes back to the recipe it was started from, and only to a recipe', async () => {
    const { call, comeBack, grotti, start } = open()

    expect(await comeBack('a1', grotti.approve(await start('a1', { back: 'ris-a-la-malta' })))).toBe(
      '/r/ris-a-la-malta?grotti=connected',
    )
    expect(
      await comeBack(
        'a1',
        grotti.approve(await start('a1', { back: 'gröt'.replace('ö', 'o') }), { error: 'access_denied' }),
      ),
    ).toBe('/app/settings?grotti=said_no&recipe=grot')
    for (const back of ['//evil.example', '../app', 'https://evil.example', 'a?b']) {
      const answer = await call('a1', 'POST', '/api/grotti/connect', { address: grotti.address, back })
      expect(answer.statusCode).toBe(400)
    }
  })

  it('notices what the person left out', async () => {
    const { connect, connection, grotti } = open()
    grotti.held.rights = ['lists:add']
    await connect()
    expect(await connection()).toMatchObject({ can_add: true, can_compare: false })

    grotti.held.rights = ['pantry:read']
    await connect()
    expect(await connection()).toMatchObject({ can_add: false, can_compare: true })
  })

  it('connects nothing when the answer is not right, and says why', async () => {
    const { clock, comeBack, connection, grotti, start } = open()
    const settings = (outcome: string) => `/app/settings?grotti=${outcome}`

    expect(await comeBack('a1', grotti.approve(await start(), { error: 'access_denied' }))).toBe(
      settings('said_no'),
    )
    expect(await comeBack('a1', grotti.approve(await start(), { iss: 'https://evil.example' }))).toBe(
      settings('other_server'),
    )
    expect(await comeBack('a1', grotti.approve(await start(), { state: 'made-up' }))).toBe(
      settings('too_late'),
    )
    expect(await comeBack('a2', grotti.approve(await start()))).toBe(settings('other_person'))
    expect(await comeBack(null, grotti.approve(await start()))).toBe(settings('other_person'))
    expect(await comeBack('a1', grotti.approve(await start(), { code: 'wrong' }))).toBe(
      settings('not_connected'),
    )

    const late = grotti.approve(await start())
    clock.at += 10 * 60_000 + 1
    expect(await comeBack('a1', late)).toBe(settings('too_late'))
    for (const id of ['a1', 'a2']) expect(await connection(id)).toBeNull()

    const used = grotti.approve(await start())
    expect(await comeBack('a1', used)).toBe(settings('connected'))
    expect(await comeBack('a1', used)).toBe(settings('too_late'))
  })

  it('takes the approval back when it cannot tell who connected', async () => {
    const { connect, connection, grotti } = open()
    grotti.held.answer = (path) => (path === '/api/me' ? { status: 500, body: '' } : undefined)

    expect(await connect()).toBe('/app/settings?grotti=not_connected')
    expect(await connection()).toBeNull()
    await vi.waitFor(() => expect(grotti.refresh.size).toBe(0))
  })

  it('replaces the old connection once the new one works', async () => {
    const { connect, connection, deps, grotti } = open()
    await connect()
    const [first] = grotti.refresh

    grotti.held.answer = (path) => (path === '/oauth/token' ? { status: 500, body: '' } : undefined)
    expect(await connect()).toBe('/app/settings?grotti=not_connected')
    expect(await connection()).toMatchObject({ state: 'connected' })
    expect([...grotti.refresh]).toEqual([first])

    grotti.held.answer = undefined
    await connect()
    await vi.waitFor(() => expect(grotti.refresh.size).toBe(1))
    expect(grotti.refresh.has(first ?? '')).toBe(false)
    expect(deps.db.select().from(grottiConnection).all()).toHaveLength(1)
  })

  it('ends in Grotti too, whether it is disconnected or the account goes', async () => {
    const { call, connect, connection, grotti } = open()
    await connect('a1')
    await connect('a2')
    expect(grotti.refresh.size).toBe(2)

    expect((await call('a1', 'DELETE', '/api/grotti')).statusCode).toBe(200)
    expect(await connection('a1')).toBeNull()
    await vi.waitFor(() => expect(grotti.refresh.size).toBe(1))

    expect((await call('a1', 'DELETE', '/api/accounts/a2')).statusCode).toBe(200)
    await vi.waitFor(() => expect(grotti.refresh.size).toBe(0))
  })

  it('is removed here also when Grotti does not answer', async () => {
    const { call, connect, connection, grotti } = open()
    await connect()
    grotti.held.is_down = true

    expect((await call('a1', 'DELETE', '/api/grotti')).statusCode).toBe(200)
    expect(await connection()).toBeNull()
  })
})

describe('the address of a Grotti', () => {
  const connectTo = async (address: string, overrides: Partial<Deps> = {}, grotti_url = '') => {
    const { call, deps } = open(overrides)
    setSettings(deps.db, { grotti_url })
    const answer = await call('a1', 'POST', '/api/grotti/connect', { address })

    return answer.json().error ?? answer.statusCode
  }

  it('is tidied, and needs neither https:// nor a path', async () => {
    expect(await connectTo('grotti.example.org')).toBe(200)
    expect(await connectTo(' https://grotti.example.org/lists/a?b=c ')).toBe(200)
    expect(await connectTo('https://elin:hemligt@grotti.example.org')).toBe('grotti_address')
    expect(await connectTo('ftp://grotti.example.org')).toBe('grotti_address')
    expect(await connectTo('min grotti')).toBe('grotti_address')
    expect(await connectTo('https://other.example.org')).toBe('grotti_not_found')
  })

  it('has to be open to the internet with https', async () => {
    const real = { ask_outside: askOutside }
    for (const address of [
      'http://grotti.example.org',
      'https://127.0.0.1:3900',
      'https://10.0.0.2',
      'https://100.64.0.1',
      'https://[::1]',
      'https://localhost',
    ]) {
      expect(await connectTo(address, real)).toBe('grotti_address_closed')
    }
  })

  it('may be anywhere when the administrator has set it, but only that one', async () => {
    const { asked, call, deps, grotti } = open({}, 'http://grotti.local:3900')
    const connect = (address: string) => call('a2', 'POST', '/api/grotti/connect', { address })
    expect((await connect(grotti.address)).json().error).toBe('grotti_address_closed')

    const saved = await call('a1', 'PATCH', '/api/settings', { grotti_url: 'http://grotti.local:3900/' })
    expect(saved.json().grotti_url).toBe('http://grotti.local:3900')
    expect((await call('a2', 'GET', '/api/grotti')).json().suggested_address).toBe(grotti.address)
    expect((await connect(grotti.address)).statusCode).toBe(200)
    expect(asked('/oauth/register')).toMatchObject([{ is_trusted: true }])
    expect((await connect('http://grotti.local:3901')).json().error).toBe('grotti_address_closed')

    for (const id of [null, 'a2']) {
      expect((await call(id, 'GET', '/api/settings')).json()).not.toHaveProperty('grotti_url')
    }
    expect((await call('a1', 'GET', '/api/settings')).json().grotti_url).toBe(grotti.address)
    expect(deps.db.select().from(grottiAttempt).all()).toHaveLength(1)
  })

  it('is refused when it redirects or sends people somewhere else', async () => {
    const answering = (status: number, body: string): Partial<Deps> => ({
      ask_outside: () => Promise.resolve({ status, body }),
    })
    const there = 'https://evil.example/x'
    const elsewhere = JSON.stringify({
      issuer: 'https://grotti.example.org',
      authorization_endpoint: there,
      token_endpoint: there,
      registration_endpoint: there,
      revocation_endpoint: there,
    })

    expect(await connectTo('grotti.example.org', answering(302, ''))).toBe('grotti_not_found')
    expect(await connectTo('grotti.example.org', answering(200, '<html>'))).toBe('grotti_not_found')
    expect(await connectTo('grotti.example.org', answering(200, elsewhere))).toBe('grotti_not_found')
  })

  it('says when this site has to have https first', async () => {
    const { config } = testDeps()
    const insecure = { config: { ...config, public_url: 'http://byggvir.example.org' } }

    expect(await connectTo('grotti.example.org', insecure)).toBe('grotti_needs_https')
  })
})

describe('a connection to Grotti', () => {
  const problemIn = (asked: Promise<unknown>) =>
    asked.then(
      () => undefined,
      (failure: unknown) => problemOf(failure),
    )

  it('is renewed once for everyone who asks at the same time', async () => {
    const { asked, clock, connect, deps } = open()
    await connect()
    clock.at += HOUR

    const answers = await Promise.all([1, 2, 3].map(() => askGrotti(deps, 'a1', '/api/me')))
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200])
    expect(asked('/oauth/token')).toHaveLength(2)
  })

  it('is renewed once when Grotti says early that the token has run out', async () => {
    const { asked, connect, deps, grotti } = open()
    await connect()
    grotti.access.clear()

    const answers = await Promise.all([1, 2].map(() => askGrotti(deps, 'a1', '/api/me')))
    expect(answers.map(({ status }) => status)).toEqual([200, 200])
    expect(asked('/oauth/token')).toHaveLength(2)
  })

  it('is kept while Grotti is down, and works again afterwards', async () => {
    const { clock, connect, connection, deps, grotti } = open()
    await connect()
    clock.at += HOUR
    grotti.held.is_down = true
    expect(await problemIn(askGrotti(deps, 'a1', '/api/me'))).toBe('grotti_no_answer')
    grotti.held.is_down = false
    grotti.held.answer = (path) => (path === '/oauth/token' ? { status: 503, body: '' } : undefined)
    expect(await problemIn(askGrotti(deps, 'a1', '/api/me'))).toBe('grotti_no_answer')
    expect(await connection()).toMatchObject({ state: 'connected' })

    grotti.held.answer = undefined
    expect((await askGrotti(deps, 'a1', '/api/me')).status).toBe(200)
  })

  it('has to be made again when it was removed in Grotti', async () => {
    const { connect, connection, deps, grotti } = open()
    await connect()
    grotti.forget()

    expect(await problemIn(askGrotti(deps, 'a1', '/api/me'))).toBe('grotti_sign_in_again')
    expect(await connection()).toMatchObject({ address: grotti.address, state: 'sign_in_again' })
    expect(await problemIn(askGrotti(deps, 'a1', '/api/me'))).toBe('grotti_sign_in_again')

    await connect()
    expect(await connection()).toMatchObject({ state: 'connected' })
  })

  it('takes back tokens that came after it was disconnected', async () => {
    const { call, clock, connect, deps, grotti } = open()
    await connect()
    clock.at += HOUR
    const gate = Promise.withResolvers<void>()
    grotti.held.wait = () => gate.promise
    const asked = problemIn(askGrotti(deps, 'a1', '/api/me'))
    await call('a1', 'DELETE', '/api/grotti')
    gate.resolve()

    expect(await asked).toBe('grotti_not_connected')
    await vi.waitFor(() => expect(grotti.refresh.size).toBe(0))
  })

  it('is one’s own', async () => {
    const { connect, connection, deps } = open()
    await connect('a1')

    expect(await connection('a2')).toBeNull()
    expect(await problemIn(askGrotti(deps, 'a2', '/api/me'))).toBe('grotti_not_connected')
  })

  it('is out of reach for visitors, API tokens and connected apps', async () => {
    const { app, connect, deps, grotti } = open()
    await connect()
    const token = createApiToken(deps, 'a1', 'script')
    const routes = [
      ['GET', '/api/grotti'],
      ['POST', '/api/grotti/connect'],
      ['DELETE', '/api/grotti'],
    ] as const

    for (const [method, url] of routes) {
      const payload = method === 'POST' ? { payload: { address: grotti.address } } : {}
      const status = async (headers: Record<string, string>) =>
        (await app.inject({ method, url, headers, ...payload })).statusCode
      expect(await status({})).toBe(401)
      expect(await status({ authorization: 'Bearer bya_x' })).toBe(401)
      expect(await status({ authorization: `Bearer ${token}` })).toBe(403)
    }
    const back = await app.inject({
      url: '/api/grotti/callback?state=a',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(back.statusCode).toBe(403)
    expect(deps.db.select().from(grottiConnection).all()).toHaveLength(1)
  })

  it('never shows a token or the verifier, in answers or in the log', async () => {
    const lines: string[] = []
    const { call, clock, connect, deps, grotti, start } = open()
    const logged = buildApp(deps, { logger: { stream: { write: (line: string) => void lines.push(line) } } })
    await start()
    const secrets = deps.db
      .select()
      .from(grottiAttempt)
      .all()
      .map((one) => one.code_verifier)
    await connect()
    secrets.push(...grotti.access.keys(), ...grotti.refresh)
    clock.at += HOUR
    grotti.held.answer = (path) =>
      path === '/oauth/token' ? { status: 200, body: `{"access_token":"${secrets[1]}"` } : undefined
    const headers = { cookie: `byggvir_session=${deps.sessions.issue('a1')}` }
    const attempt = await logged.inject({
      method: 'POST',
      url: '/api/grotti/connect',
      headers,
      payload: { address: grotti.address },
    })
    const failed = await logged.inject({
      url: grotti.approve(attempt.json().url, { code: 'wrong' }),
      headers,
    })
    const problem = await askGrotti(deps, 'a1', '/api/me').catch((failure: unknown) => String(failure))

    expect(failed.headers.location).toContain('not_connected')
    expect(lines.join('')).toContain('grotti was not connected')
    const shown = [...lines, problem, (await call('a1', 'GET', '/api/grotti')).body, attempt.body].join('\n')
    for (const secret of secrets) expect(shown).not.toContain(secret)
    expect(
      deps.db.select().from(grottiConnection).where(eq(grottiConnection.account_id, 'a1')).all(),
    ).toHaveLength(1)
  })
})
