import type { AppInfo } from '@byggvir/shared'

import { and, asc, count, eq, lt, or } from 'drizzle-orm'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import type { Deps } from '../deps.ts'
import type { Check } from './import-url.ts'

import { oauthClient, oauthCode, oauthGrant } from '../db/schema.ts'
import { digestOf, mintToken, newId } from '../tokens.ts'
import { accountOf } from './accounts.ts'
import { fetchPublic } from './import-url.ts'

const CODE_SECONDS = 120
const REQUEST_SECONDS = 900
const ACCESS_SECONDS = 3600
const REFRESH_SECONDS = 60 * 60 * 24 * 90
const MAX_CLIENTS = 2000
export const OWN_APP = 'byggvir-android'
const READ = 'recipes:read'
const WRITE = 'recipes:write'

export const SCOPES = [READ, WRITE]

const scopeOf = (readOnly: boolean): string => (readOnly ? READ : SCOPES.join(' '))

type Time = Pick<Deps, 'db' | 'now'>

const later = (now: () => Date, seconds: number): string =>
  new Date(now().getTime() + seconds * 1000).toISOString()

export const resourceOf = (config: Deps['config']): string => `${config.public_url}/mcp`

export const metadataOf = (config: Deps['config']) => ({
  resource: {
    resource: resourceOf(config),
    authorization_servers: [config.public_url],
    bearer_methods_supported: ['header'],
    scopes_supported: SCOPES,
    resource_name: 'Byggvir',
  },
  server: {
    issuer: config.public_url,
    authorization_endpoint: `${config.public_url}/oauth/authorize`,
    token_endpoint: `${config.public_url}/oauth/token`,
    registration_endpoint: `${config.public_url}/oauth/register`,
    revocation_endpoint: `${config.public_url}/oauth/revoke`,
    scopes_supported: SCOPES,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  },
})

const FORBIDDEN_SCHEMES = new Set(['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:'])
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

export const redirectAllowed = (raw: string): boolean => {
  if (!URL.canParse(raw)) return false
  const url = new URL(raw)
  if (url.hash !== '') return false
  if (url.protocol === 'https:') return true
  if (url.protocol === 'http:') return LOOPBACK.has(url.hostname)

  return !FORBIDDEN_SCHEMES.has(url.protocol)
}

const sameRedirect = (registered: string, asked: string): boolean => {
  if (registered === asked) return true
  if (!URL.canParse(registered) || !URL.canParse(asked)) return false
  const a = new URL(registered)
  const b = new URL(asked)
  const loopback = a.protocol === 'http:' && LOOPBACK.has(a.hostname) && b.protocol === 'http:'

  return loopback && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search
}

export interface Client {
  id: string
  name: string
  redirect_uris: string[]
}

const registrationSchema = z.object({
  client_name: z.string().trim().max(100).optional(),
  redirect_uris: z.array(z.string().max(2000)).min(1).max(20),
})

const hostLabel = (raw: string): string => (URL.canParse(raw) ? new URL(raw).host || raw : raw)

export const registerClient = ({ db, now }: Time, body: unknown): Client | undefined => {
  const parsed = registrationSchema.safeParse(body)
  if (!parsed.success || !parsed.data.redirect_uris.every(redirectAllowed)) return undefined

  const total = db.select({ total: count() }).from(oauthClient).get()?.total ?? 0
  if (total >= MAX_CLIENTS) {
    const oldest = db
      .select({ id: oauthClient.id })
      .from(oauthClient)
      .orderBy(asc(oauthClient.created_at))
      .limit(100)
      .all()
    for (const row of oldest) db.delete(oauthClient).where(eq(oauthClient.id, row.id)).run()
  }

  const first = parsed.data.redirect_uris[0] ?? ''
  const client = {
    id: `byc_${newId()}${newId()}`,
    name:
      parsed.data.client_name === undefined || parsed.data.client_name === ''
        ? hostLabel(first)
        : parsed.data.client_name,
    redirect_uris: parsed.data.redirect_uris,
  }
  db.insert(oauthClient)
    .values({
      ...client,
      redirect_uris: JSON.stringify(client.redirect_uris),
      created_at: now().toISOString(),
    })
    .run()

  return client
}

const documentSchema = z.object({
  client_id: z.string(),
  client_name: z.string().trim().max(100).optional(),
  redirect_uris: z.array(z.string().max(2000)).min(1).max(20),
})

const documentUrl = (clientId: string): boolean => {
  if (!URL.canParse(clientId)) return false
  const url = new URL(clientId)

  return url.protocol === 'https:' && url.pathname !== '/' && url.hash === '' && url.username === ''
}

const storedUris = z.array(z.string())

export const clientOf = async (
  deps: Pick<Deps, 'db' | 'fetch' | 'config'>,
  clientId: string,
  check?: Check,
): Promise<Client | undefined> => {
  if (clientId === OWN_APP) {
    return { id: OWN_APP, name: 'Byggvir', redirect_uris: [`${deps.config.apk_id}:/signed-in`] }
  }
  if (clientId.startsWith('byc_')) {
    const row = deps.db.select().from(oauthClient).where(eq(oauthClient.id, clientId)).get()
    const uris = row === undefined ? undefined : storedUris.safeParse(JSON.parse(row.redirect_uris))

    return row === undefined || uris?.success !== true
      ? undefined
      : { id: row.id, name: row.name, redirect_uris: uris.data }
  }
  if (!documentUrl(clientId)) return undefined

  const fetched = await fetchPublic(deps, clientId, 20_000, check)
  if (fetched === undefined) return undefined

  try {
    const parsed = documentSchema.safeParse(JSON.parse(fetched.toString('utf8')))
    if (!parsed.success || parsed.data.client_id !== clientId) return undefined
    if (!parsed.data.redirect_uris.every(redirectAllowed)) return undefined

    return {
      id: clientId,
      name: `${parsed.data.client_name ?? ''} (${new URL(clientId).host})`.trim(),
      redirect_uris: parsed.data.redirect_uris,
    }
  } catch {
    return undefined
  }
}

export interface Asked {
  client_id: string
  client_name: string
  redirect_uri: string
  state: string | null
  code_challenge: string
  read_only: boolean
  expires_at: string
}

export type Checked =
  | { ok: true; asked: Asked }
  | { ok: false; error: string; redirect?: { uri: string; state: string | null } }

const scopesIn = (raw: string | undefined): string[] => {
  const asked = (raw ?? '').split(' ').filter((entry) => entry !== '')

  return asked.length === 0 ? SCOPES : asked.filter((entry) => SCOPES.includes(entry))
}

const flawIn = (config: Deps['config'], query: Record<string, string | undefined>): string | undefined => {
  if (query.response_type !== 'code') return 'unsupported_response_type'
  if (query.code_challenge === undefined || query.code_challenge.length < 43) return 'invalid_request'
  if (query.code_challenge_method !== 'S256') return 'invalid_request'
  if (scopesIn(query.scope).length === 0) return 'invalid_scope'

  const resource = query.resource?.replace(/\/+$/, '').toLowerCase()
  const own = [resourceOf(config), config.public_url].map((entry) => entry.toLowerCase())

  return resource !== undefined && !own.includes(resource) ? 'invalid_target' : undefined
}

const nameOnPhone = (device: string | undefined): string => {
  const name = (device ?? '')
    .replaceAll(/\p{Cc}/gu, '')
    .trim()
    .slice(0, 60)

  return name === '' ? 'Byggvir' : `Byggvir (${name})`
}

export const checkRequest = async (
  deps: Pick<Deps, 'db' | 'fetch' | 'now' | 'config'>,
  query: Record<string, string | undefined>,
): Promise<Checked> => {
  const client = query.client_id === undefined ? undefined : await clientOf(deps, query.client_id)
  if (client === undefined) return { ok: false, error: 'unknown_client' }

  const redirect_uri =
    query.redirect_uri ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : undefined)
  if (redirect_uri === undefined || !client.redirect_uris.some((uri) => sameRedirect(uri, redirect_uri))) {
    return { ok: false, error: 'redirect_uri_mismatch' }
  }

  const state = query.state ?? null
  const error = flawIn(deps.config, query)
  if (error !== undefined) return { ok: false, error, redirect: { uri: redirect_uri, state } }

  const code_challenge = query.code_challenge ?? ''

  return {
    ok: true,
    asked: {
      client_id: client.id,
      client_name: client.id === OWN_APP ? nameOnPhone(query.device_name) : client.name,
      redirect_uri,
      state,
      code_challenge,
      read_only: !scopesIn(query.scope).includes(WRITE),
      expires_at: later(deps.now, REQUEST_SECONDS),
    },
  }
}

const askedSchema = z.object({
  client_id: z.string(),
  client_name: z.string(),
  redirect_uri: z.string(),
  state: z.string().nullable(),
  code_challenge: z.string(),
  read_only: z.boolean(),
  expires_at: z.string(),
})

const signatureOf = (secret: string, payload: string, accountId: string): Buffer =>
  createHmac('sha256', secret).update(`oauth-consent\n${accountId}\n${payload}`).digest()

export const sealRequest = (config: Deps['config'], asked: Asked, accountId: string): string => {
  const payload = Buffer.from(JSON.stringify(asked)).toString('base64url')

  return `${payload}.${signatureOf(config.session_secret, payload, accountId).toString('base64url')}`
}

export const openRequest = (
  { config, now }: Pick<Deps, 'config' | 'now'>,
  sealed: string,
  accountId: string,
): Asked | undefined => {
  const [payload, signature] = sealed.split('.')
  if (payload === undefined || signature === undefined) return undefined

  const given = Buffer.from(signature, 'base64url')
  const wanted = signatureOf(config.session_secret, payload, accountId)
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return undefined

  const parsed = askedSchema.safeParse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')))

  return parsed.success && parsed.data.expires_at > now().toISOString() ? parsed.data : undefined
}

export const redirectBack = (
  config: Deps['config'],
  uri: string,
  values: Record<string, string | null>,
): string => {
  const url = new URL(uri)
  for (const [key, value] of Object.entries(values)) {
    if (value !== null) url.searchParams.set(key, value)
  }
  url.searchParams.set('iss', config.public_url)

  return url.toString()
}

export const issueCode = ({ db, now }: Time, asked: Asked, accountId: string): string => {
  const { token, token_hash } = mintToken()
  db.delete(oauthCode).where(lt(oauthCode.expires_at, now().toISOString())).run()
  db.insert(oauthCode)
    .values({
      code_hash: token_hash,
      client_id: asked.client_id,
      client_name: asked.client_name,
      account_id: accountId,
      redirect_uri: asked.redirect_uri,
      code_challenge: asked.code_challenge,
      read_only: asked.read_only,
      expires_at: later(now, CODE_SECONDS),
    })
    .run()

  return token
}

export interface Tokens {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
  scope: string
}

const fresh = (now: () => Date, readOnly: boolean) => {
  const access = mintToken()
  const refresh = mintToken()

  return {
    tokens: {
      access_token: `bya_${access.token}`,
      token_type: 'Bearer' as const,
      expires_in: ACCESS_SECONDS,
      refresh_token: `byr_${refresh.token}`,
      scope: scopeOf(readOnly),
    },
    row: {
      access_hash: access.token_hash,
      access_expires_at: later(now, ACCESS_SECONDS),
      refresh_hash: refresh.token_hash,
      refresh_expires_at: later(now, REFRESH_SECONDS),
    },
  }
}

export interface CodeExchange {
  code?: string
  code_verifier?: string
  client_id?: string
  redirect_uri?: string
}

export const exchangeCode = ({ db, now }: Time, given: CodeExchange): Tokens | undefined => {
  if (given.code === undefined || given.code_verifier === undefined) return undefined

  const hash = digestOf(given.code)
  const row = db.delete(oauthCode).where(eq(oauthCode.code_hash, hash)).returning().get()
  if (row === undefined || row.expires_at <= now().toISOString()) return undefined
  if (given.client_id !== row.client_id) return undefined
  if (given.redirect_uri !== undefined && given.redirect_uri !== row.redirect_uri) return undefined

  const challenge = createHash('sha256').update(given.code_verifier).digest('base64url')
  if (challenge !== row.code_challenge) return undefined

  const made = fresh(now, row.read_only)
  db.insert(oauthGrant)
    .values({
      id: newId(),
      account_id: row.account_id,
      client_id: row.client_id,
      client_name: row.client_name,
      read_only: row.read_only,
      created_at: now().toISOString(),
      ...made.row,
    })
    .run()

  return made.tokens
}

export const refreshTokens = (
  { db, now }: Time,
  given: { refresh_token?: string; client_id?: string },
): Tokens | undefined => {
  if (given.refresh_token?.startsWith('byr_') !== true) return undefined

  const hash = digestOf(given.refresh_token.slice(4))
  const row = db
    .select()
    .from(oauthGrant)
    .where(or(eq(oauthGrant.refresh_hash, hash), eq(oauthGrant.previous_refresh_hash, hash)))
    .get()
  if (row === undefined || row.refresh_expires_at <= now().toISOString()) return undefined
  if (given.client_id !== undefined && given.client_id !== row.client_id) return undefined

  const made = fresh(now, row.read_only)
  db.update(oauthGrant)
    .set({ ...made.row, previous_refresh_hash: hash })
    .where(eq(oauthGrant.id, row.id))
    .run()

  return made.tokens
}

export const revokeToken = (db: Database, token: string): void => {
  const hash = digestOf(token.slice(4))
  if (token.startsWith('bya_')) db.delete(oauthGrant).where(eq(oauthGrant.access_hash, hash)).run()
  if (token.startsWith('byr_')) db.delete(oauthGrant).where(eq(oauthGrant.refresh_hash, hash)).run()
}

export const accessFor = ({ db, now }: Time, bearer: string) => {
  if (!bearer.startsWith('bya_')) return undefined

  const row = db
    .select({
      id: oauthGrant.id,
      account_id: oauthGrant.account_id,
      client_id: oauthGrant.client_id,
      read_only: oauthGrant.read_only,
      access_expires_at: oauthGrant.access_expires_at,
    })
    .from(oauthGrant)
    .where(eq(oauthGrant.access_hash, digestOf(bearer.slice(4))))
    .get()
  if (row === undefined || row.access_expires_at <= now().toISOString()) return undefined

  db.update(oauthGrant)
    .set({ last_used_at: now().toISOString(), previous_refresh_hash: null })
    .where(eq(oauthGrant.id, row.id))
    .run()

  const account = accountOf(db, row.account_id)

  return account === undefined
    ? undefined
    : { account, read_only: row.read_only, is_own_app: row.client_id === OWN_APP }
}

export const appsOf = (db: Database, accountId: string): AppInfo[] =>
  db
    .select({
      id: oauthGrant.id,
      name: oauthGrant.client_name,
      read_only: oauthGrant.read_only,
      created_at: oauthGrant.created_at,
      last_used_at: oauthGrant.last_used_at,
    })
    .from(oauthGrant)
    .where(eq(oauthGrant.account_id, accountId))
    .orderBy(asc(oauthGrant.created_at))
    .all()

export const deleteApp = (db: Database, accountId: string, id: string): boolean =>
  db
    .delete(oauthGrant)
    .where(and(eq(oauthGrant.id, id), eq(oauthGrant.account_id, accountId)))
    .run().changes > 0
