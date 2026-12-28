import type { AtHomeState, Quantity } from '@byggvir/shared'

import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'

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

interface AtHome {
  thing_id: string
  amount: number | null
  unit: string | null
  place?: string
  is_always?: boolean
}

interface OnList {
  name: string
  amount: number | null
  unit: string | null
  thing_id: string | null
  recipe_name: string
  recipe_url: string
  recipe_private: boolean
}

const compareSchema = z.strictObject({
  ingredients: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(200),
        amount: z.number().min(0).max(1_000_000).optional(),
        amount_max: z.number().min(0).max(1_000_000).optional(),
        unit: z.string().trim().min(1).max(40).optional(),
        note: z.string().max(2000).optional(),
        grams_per_dl: z.number().positive().max(3000).optional(),
      }),
    )
    .min(1)
    .max(300),
})

const itemsSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(200),
        amount: z.number().min(0).max(1_000_000).optional(),
        unit: z.string().trim().min(1).max(40).optional(),
        thing_id: z.string().min(1).max(60).optional(),
        recipe_name: z.string().min(1).max(200),
        recipe_url: z.url(),
        recipe_private: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
  change: z.strictObject({ id: z.string().regex(/^[\w-]{16,60}$/), made_at: z.iso.datetime() }),
})

const isJson = (text: string): boolean => {
  try {
    JSON.parse(text)

    return true
  } catch {
    return false
  }
}

const json = (body: unknown, status = 200): OutsideAnswer => ({ status, body: JSON.stringify(body) })

const refused = (status: number, error: string): OutsideAnswer => json({ error }, status)

const homeOf = (home: AtHome | undefined): Quantity[] =>
  home === undefined || home.amount === null ? [] : [{ amount: home.amount, unit: home.unit }]

const outcomeOf = (
  home: AtHome | undefined,
  needed: Quantity | null,
): { state: AtHomeState; to_buy: Quantity | null } => {
  if (home === undefined) return { state: 'missing', to_buy: needed }
  if (home.is_always === true) return { state: 'always', to_buy: null }
  if (needed === null || home.amount === null || home.unit !== needed.unit) {
    return { state: 'some', to_buy: null }
  }
  const amount = needed.amount - home.amount

  return amount > 0
    ? { state: 'short', to_buy: { amount, unit: needed.unit } }
    : { state: 'enough', to_buy: null }
}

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

  const pantry = new Map<string, AtHome>()
  const on_lists = new Map<string, OnList[]>()
  const done = new Map<string, OutsideAnswer>()

  const compare = (body: string): OutsideAnswer => {
    const asked = isJson(body) ? compareSchema.safeParse(JSON.parse(body)).data : undefined
    if (asked === undefined) return refused(400, 'invalid')

    return json({
      household_id: 'ekbacken',
      ingredients: asked.ingredients.map(({ name, amount, amount_max = amount, unit = null }, index) => {
        const home = pantry.get(name)
        const needed = amount_max === undefined ? null : { amount: amount_max, unit }

        return {
          id: String(index + 1),
          name,
          thing_id: home?.thing_id ?? null,
          needed,
          at_home: homeOf(home),
          places: home?.place === undefined ? [] : [home.place],
          ...outcomeOf(home, needed),
        }
      }),
    })
  }

  const put = (list_id: string, body: string): OutsideAnswer => {
    const asked = isJson(body) ? itemsSchema.safeParse(JSON.parse(body)).data : undefined
    if (asked === undefined) return refused(400, 'invalid')
    const before = done.get(asked.change.id)
    if (before !== undefined) return before

    const added = asked.items.map(({ amount, unit, thing_id, ...item }) => ({
      ...item,
      amount: amount ?? null,
      unit: unit ?? null,
      thing_id: thing_id ?? null,
    }))
    on_lists.set(list_id, [...(on_lists.get(list_id) ?? []), ...added])
    const answer = json({ changes: added.map(() => ({ kind: 'item', id: newId() })), seen: 7 }, 201)
    done.set(asked.change.id, answer)

    return answer
  }

  const inHouseholds = (body: string, id: string, action: string): OutsideAnswer => {
    if (!held.rights.includes('pantry:read')) return refused(403, 'not_allowed')
    if (action === '') return json({ households })

    return households.some((one) => one.id === id) ? compare(body) : refused(404, 'not_found')
  }

  const inLists = (body: string, id: string, action: string): OutsideAnswer => {
    if (action === '') return json({ lists })
    if (!held.rights.includes('lists:add')) return refused(403, 'not_allowed')

    return lists.some((one) => one.id === id) ? put(id, body) : refused(404, 'not_found')
  }

  const withLists = (path: string, body: string): OutsideAnswer => {
    const [, kind, id = '', action = ''] =
      /^\/api\/(lists|households)(?:\/([^/]+)\/(items|compare))?$/.exec(path) ?? []
    if (kind === undefined) return refused(404, 'not_found')

    return kind === 'lists' ? inLists(body, id, action) : inHouseholds(body, id, action)
  }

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

    return withLists(path, body)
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

  return {
    address,
    held,
    access,
    refresh,
    households,
    lists,
    pantry,
    on_lists,
    seen,
    ask_outside,
    approve,
    forget,
  }
}

export type MadeGrotti = ReturnType<typeof makeGrotti>
