import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { account } from '../db/schema.ts'
import { carryApp } from '../services/android-app.ts'
import { OWN_APP } from '../services/oauth.ts'
import { testDeps } from '../testing/harness.ts'

const ORIGIN = 'http://localhost:3000'
const BACK = 'io.github.fiddur.byggvir:/signed-in'
const verifier = 'v'.repeat(64)
const challenge = createHash('sha256').update(verifier).digest('base64url')
const form = { 'content-type': 'application/x-www-form-urlencoded' }
const encoded = (values: Record<string, string>) => new URLSearchParams(values).toString()

const setup = () => {
  const clock = { at: new Date('2026-12-30T12:00:00Z') }
  const deps = testDeps({ now: () => clock.at })
  deps.db
    .insert(account)
    .values({ id: 'a1', name: 'Fredrik', email: null, role: 'admin', created_at: deps.now().toISOString() })
    .run()
  const app = buildApp(deps)
  const cookie = `byggvir_session=${deps.sessions.issue('a1')}`

  const ask = (redirect_uri = BACK, device_name = 'Pixel 9') =>
    app.inject({
      url: `/oauth/authorize?${encoded({
        response_type: 'code',
        client_id: OWN_APP,
        redirect_uri,
        state: 'xyz',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        device_name,
      })}`,
      headers: { cookie },
    })

  const token = async (values: Record<string, string>) => {
    const answered = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: form,
      payload: encoded({ client_id: OWN_APP, ...values }),
    })

    return { status: answered.statusCode, body: answered.json() }
  }

  const connect = async () => {
    const consent = await ask()
    const answered = await app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      headers: { ...form, cookie, origin: ORIGIN },
      payload: encoded({
        request: /name="request" value="([^"]+)"/.exec(consent.body)?.[1] ?? '',
        decision: 'allow',
      }),
    })
    const back = new URL(String(answered.headers.location))
    const given = await token({
      grant_type: 'authorization_code',
      code: back.searchParams.get('code') ?? '',
      code_verifier: verifier,
      redirect_uri: BACK,
    })

    return { consent, back, tokens: given.body }
  }

  const get = (url: string, bearer: string) =>
    app.inject({ url, headers: { authorization: `Bearer ${bearer}` } })

  return { app, clock, deps, cookie, ask, token, connect, get }
}

const apkFile = () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'byggvir-apk-')), 'byggvir.apk')
  writeFileSync(file, Buffer.from('not signed, so it is handed out as it is'))

  return file
}

describe('the Android app', () => {
  it('is not offered by a server that carries none', async () => {
    const { app } = setup()

    expect((await app.inject({ url: '/api/version' })).json()).toMatchObject({
      name: 'byggvir',
      android_app: null,
    })
    expect((await app.inject({ url: '/android' })).statusCode).toBe(404)
    expect((await app.inject({ url: '/' })).body).not.toContain('/android')
  })

  it('is told of and handed out, also from the middle', async () => {
    const deps = testDeps({ android_app: carryApp(apkFile(), ORIGIN) })
    const app = buildApp(deps)
    const { android_app } = (await app.inject({ url: '/api/version' })).json()
    const whole = await app.inject({ url: '/app/byggvir.apk' })
    const rest = await app.inject({ url: '/app/byggvir.apk', headers: { range: 'bytes=10-' } })

    expect(android_app).toEqual({
      size: whole.rawPayload.length,
      sha256: createHash('sha256').update(whole.rawPayload).digest('hex'),
    })
    expect(whole.headers['content-type']).toBe('application/vnd.android.package-archive')
    expect(rest.statusCode).toBe(206)
    expect(rest.rawPayload).toEqual(whole.rawPayload.subarray(10))
    expect(
      (await app.inject({ url: '/app/byggvir.apk', headers: { range: 'bytes=9999-' } })).statusCode,
    ).toBe(416)
    const offer = (await app.inject({ url: '/android' })).body
    expect(offer).toContain('href="/app/byggvir.apk"')
    expect(offer).toContain('<svg')
  })

  it('is offered on every page, and on computers on the front page to those who are signed in', async () => {
    const { deps, cookie } = setup()
    const app = buildApp({ ...deps, android_app: carryApp(apkFile(), ORIGIN) })
    const read = async (url: string, headers = {}) => (await app.inject({ url, headers })).body

    const front = await read('/')
    expect(front).toContain('href="/android"')
    expect(front).toContain('data-app="io.github.fiddur.byggvir"')
    expect(front).toContain('data-everywhere="no"')
    expect(await read('/', { cookie })).toContain('data-everywhere="yes"')
    expect(await read('/recipes', { cookie })).toContain('data-everywhere="no"')
  })

  it('signs in with every right the person has', async () => {
    const { connect, get, app } = setup()
    const { consent, back, tokens } = await connect()

    expect(consent.body).toContain('Byggvir (Pixel 9)')
    expect(back.protocol).toBe('io.github.fiddur.byggvir:')
    expect(back.searchParams.get('iss')).toBe(ORIGIN)
    expect((await get('/api/me', tokens.access_token)).json().account.name).toBe('Fredrik')
    expect((await get('/api/settings/google', tokens.access_token)).statusCode).toBe(200)
    expect((await get('/api/grotti', tokens.access_token)).statusCode).toBe(200)
    expect((await get('/api/credentials', tokens.access_token)).json().apps).toMatchObject([
      { name: 'Byggvir (Pixel 9)', read_only: false },
    ])
    const made = await app.inject({
      method: 'POST',
      url: '/api/auth/device-link',
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    expect(made.statusCode).toBe(201)
  })

  it('is only sent back to itself', async () => {
    const { ask } = setup()

    expect((await ask('https://other.example/')).statusCode).toBe(400)
    expect((await ask('io.github.fiddur.byggvir.develop:/signed-in')).statusCode).toBe(400)
  })

  it('hears that a token has ended instead of becoming a visitor', async () => {
    const { connect, get, clock, token } = setup()
    const { tokens } = await connect()
    clock.at = new Date('2026-12-30T14:00:00Z')

    expect((await get('/api/me', tokens.access_token)).statusCode).toBe(401)
    const renewed = await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })
    expect((await get('/api/me', renewed.body.access_token)).json().account.name).toBe('Fredrik')
  })

  it('may renew again when the answer never came, until the new tokens are used', async () => {
    const { connect, get, token } = setup()
    const { tokens } = await connect()
    const renew = () => token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })

    expect((await renew()).status).toBe(200)
    const second = await renew()
    expect(second.status).toBe(200)
    expect((await get('/api/me', second.body.access_token)).statusCode).toBe(200)
    expect((await renew()).status).toBe(400)
    expect(
      (await token({ grant_type: 'refresh_token', refresh_token: second.body.refresh_token })).status,
    ).toBe(200)
  })
})
