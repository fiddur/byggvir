import { createHash, randomUUID } from 'node:crypto'

import type { AskOutside, OutsideAnswer } from '../services/outgoing.ts'

import { mintToken, newId } from '../tokens.ts'

interface Approval {
  client_id: string
  code_challenge: string
}

interface MadeList {
  id: string
  name: string
  household_id: string | null
}

const json = (body: unknown, status = 200): OutsideAnswer => ({ status, body: JSON.stringify(body) })

const refused = (status: number, error: string): OutsideAnswer => json({ error }, status)

export const makeGrotti = (address = 'https://grotti.example.org', now = () => new Date()) => {
  const held = {
    is_down: false,
    loses_answer: false,
    rights: ['lists:add', 'pantry:read'],
    issuer: address,
    wait: () => Promise.resolve(),
    answer: undefined as ((path: string) => OutsideAnswer | undefined) | undefined,
  }
  const codes = new Map<string, Approval>()
  const access = new Map<string, number>()
  const refresh = new Set<string>()
  const households = [{ id: 'ekbacken', name: 'Ekbacken' }]
  const lists: MadeList[] = [{ id: 'vecka', name: 'Veckohandling', household_id: 'ekbacken' }]
  const seen: { method: string; path: string; body: string; is_trusted: boolean; token: string }[] = []

  const giveTokens = (): OutsideAnswer => {
    const access_token = `grotti_access_${mintToken().token}`
    const refresh_token = `grotti_refresh_${mintToken().token}`
    access.clear()
    access.set(access_token, now().getTime() + 3_600_000)
    refresh.add(refresh_token)

    return json({
      access_token,
      refresh_token,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: held.rights.join(' '),
    })
  }

  const exchange = (form: URLSearchParams): OutsideAnswer => {
    if (form.get('grant_type') === 'refresh_token') {
      return refresh.delete(form.get('refresh_token') ?? '') ? giveTokens() : refused(400, 'invalid_grant')
    }
    const code = codes.get(form.get('code') ?? '')
    codes.delete(form.get('code') ?? '')
    const proof = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url')

    return code?.client_id === form.get('client_id') && code.code_challenge === proof
      ? giveTokens()
      : refused(400, 'invalid_grant')
  }

  const register = (body: string): OutsideAnswer => {
    const asked: { redirect_uris: string[] } = JSON.parse(body)
    const isFine = asked.redirect_uris.every((one) =>
      /^(https:|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(one),
    )

    return isFine ? json({ client_id: `app_${newId()}` }, 201) : refused(400, 'invalid_redirect_uri')
  }

  const answers = (path: string, body: string, token: string): OutsideAnswer => {
    switch (path) {
      case '/.well-known/oauth-authorization-server':
        return json({
          issuer: held.issuer,
          authorization_endpoint: `${address}/oauth/authorize`,
          token_endpoint: `${address}/oauth/token`,
          registration_endpoint: `${address}/oauth/register`,
          revocation_endpoint: `${address}/oauth/revoke`,
        })
      case '/oauth/register':
        return register(body)
      case '/oauth/token':
        return exchange(new URLSearchParams(body))
      case '/oauth/revoke':
        if (refresh.delete(new URLSearchParams(body).get('token') ?? '')) access.clear()

        return json({})
    }
    if ((access.get(token) ?? 0) <= now().getTime()) return refused(401, 'not_signed_in')
    if (path === '/api/me') return json({ id: 'elin', name: 'Elin Ek', rights: held.rights })

    return refused(404, 'not_found')
  }

  const ask_outside: AskOutside = async (
    url,
    { method = 'GET', headers = {}, body = '', is_trusted = false },
  ) => {
    const token = (headers.authorization ?? '').replace('Bearer ', '')
    seen.push({ method, path: url.pathname, body, is_trusted, token })
    await held.wait()
    if (held.is_down || url.origin !== address) throw new Error(`${url.host} does not answer`)
    const answer = held.answer?.(url.pathname) ?? answers(url.pathname, body, token)
    if (held.loses_answer) throw new Error(`${url.host} stopped answering`)

    return answer
  }

  const approve = (asked: string, changes: Record<string, string> = {}): string => {
    const { searchParams } = new URL(asked)
    const code = randomUUID()
    codes.set(code, {
      client_id: searchParams.get('client_id') ?? '',
      code_challenge: searchParams.get('code_challenge') ?? '',
    })
    const answer = { code, state: searchParams.get('state') ?? '', iss: address, ...changes }

    return `/api/grotti/callback?${new URLSearchParams(answer).toString()}`
  }

  const forget = (): void => {
    access.clear()
    refresh.clear()
  }

  return { address, held, access, refresh, households, lists, seen, ask_outside, approve, forget }
}

export type MadeGrotti = ReturnType<typeof makeGrotti>
