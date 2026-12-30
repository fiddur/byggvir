import type { Account, Allergen } from '@byggvir/shared'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { z } from 'zod'

import { allergenIds } from '@byggvir/shared'

import type { Deps } from './deps.ts'

import { accountForApiToken, accountOf } from './services/accounts.ts'
import { accessFor } from './services/oauth.ts'

export const SESSION_COOKIE = 'byggvir_session'

export const readCookie = (header: string | undefined, name: string): string | undefined =>
  header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1)

export const cookie = (name: string, value: string, maxAge: number, secure: boolean): string =>
  [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ')

export const signIn = (reply: FastifyReply, deps: Deps, accountId: string): void => {
  void reply.header(
    'set-cookie',
    cookie(
      SESSION_COOKIE,
      deps.sessions.issue(accountId),
      deps.config.session_ttl_seconds,
      deps.config.secure_cookies,
    ),
  )
}

export const signOut = (reply: FastifyReply, deps: Deps): void => {
  void reply.header('set-cookie', cookie(SESSION_COOKIE, '', 0, deps.config.secure_cookies))
}

export interface Viewer {
  account: Account
  via: 'session' | 'token'
  read_only: boolean
}

const resolved = new WeakMap<FastifyRequest, Viewer | undefined>()

const APP_READS = /^\/(api\/(recipes(\/[^/]+)?|categories|tags)|r\/[^/]+\.json)$/

const bearerOf = (request: FastifyRequest): string | undefined =>
  /^Bearer\s+(.+)$/i.exec(request.headers.authorization ?? '')?.[1]

const isAppRead = (request: FastifyRequest): boolean =>
  (request.method === 'GET' || request.method === 'HEAD') && APP_READS.test(request.url.split('?')[0] ?? '')

const read = (request: FastifyRequest, deps: Deps): Viewer | undefined => {
  const bearer = bearerOf(request)
  if (bearer !== undefined) {
    const forMcp = request.url.split('?')[0] === '/mcp'
    const owner = accountForApiToken(deps, bearer)
    if (owner !== undefined) return { account: owner, via: 'token', read_only: false }

    const access = accessFor(deps, bearer)
    if (access === undefined) return undefined

    const { account: person, read_only, is_own_app } = access
    if (is_own_app) return { account: person, via: 'session', read_only }

    return forMcp || isAppRead(request) ? { account: person, via: 'token', read_only } : undefined
  }

  const token = readCookie(request.headers.cookie, SESSION_COOKIE)
  const payload = token === undefined ? undefined : deps.sessions.read(token)
  const account = payload === undefined ? undefined : accountOf(deps.db, payload.account_id)

  return account === undefined ? undefined : { account, via: 'session', read_only: false }
}

export const viewerOf = (request: FastifyRequest, deps: Deps): Viewer | undefined => {
  if (!resolved.has(request)) resolved.set(request, read(request, deps))

  return resolved.get(request)
}

const isDeadBearer = (bearer: string | undefined, deps: Deps): boolean =>
  bearer?.startsWith('bya_') === true && accessFor(deps, bearer) === undefined

export const hasDeadAppToken = (request: FastifyRequest, deps: Deps): boolean =>
  isDeadBearer(bearerOf(request), deps) && (isAppRead(request) || request.url.startsWith('/api/'))

export const sameOrigin = (request: FastifyRequest, deps: Deps): boolean => {
  const origin = request.headers.origin

  return origin === undefined || origin === new URL(deps.config.public_url).origin
}

export const fail = (reply: FastifyReply, status: number, error: string): FastifyReply =>
  reply.code(status).send({ error })

export const bodyOf = <Schema extends z.ZodType>(
  schema: Schema,
  request: FastifyRequest,
): z.output<Schema> | undefined => {
  const parsed = schema.safeParse(request.body)

  return parsed.success ? parsed.data : undefined
}

export const queryTexts = (value: unknown): string[] =>
  [value].flat().flatMap((entry: unknown) => (typeof entry === 'string' && entry !== '' ? [entry] : []))

export const readAllergens = (value: unknown): Allergen[] => {
  const wanted = new Set(queryTexts(value))

  return allergenIds.filter((id) => wanted.has(id))
}
