import { createHash } from 'node:crypto'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import type { Deps } from '../deps.ts'
import type { Asking, OutsideAnswer } from './outgoing.ts'

import { isNotPublic } from './outgoing.ts'
import { getSettings } from './site.ts'

export type GrottiAsker = Pick<Deps, 'db' | 'ask_outside'>

const problemSchema = z.enum([
  'grotti_address',
  'grotti_address_closed',
  'grotti_needs_https',
  'grotti_not_found',
  'grotti_no_answer',
  'grotti_not_connected',
  'grotti_sign_in_again',
  'grotti_not_allowed',
  'grotti_list_gone',
  'grotti_recipe_changed',
])

export type GrottiProblem = z.output<typeof problemSchema>

export const problem = (code: GrottiProblem, detail: string = code) =>
  Object.assign(new Error(detail), { grotti_problem: code })

export const problemOf = (failure: unknown): GrottiProblem | undefined =>
  failure instanceof Error && 'grotti_problem' in failure
    ? problemSchema.safeParse(failure.grotti_problem).data
    : undefined

const PATIENCE = 10_000
const LIMIT = 1_000_000
const SCOPE = 'lists:add pantry:read'

export const grottiAddress = (given: string): string => {
  const written = /^[a-z][a-z\d+.-]*:\/\//i.test(given) ? given : `https://${given}`
  if (!URL.canParse(written)) throw problem('grotti_address')

  const { origin, protocol, username, password } = new URL(written)
  if (!['http:', 'https:'].includes(protocol) || username !== '' || password !== '') {
    throw problem('grotti_address')
  }

  return origin
}

const isTrusted = (db: Database, address: string): boolean => {
  const { grotti_url } = getSettings(db)

  return grotti_url !== '' && new URL(grotti_url).origin === address
}

export const askGrottiServer = async (
  { db, ask_outside }: GrottiAsker,
  address: string,
  path: string,
  asking: Partial<Asking> = {},
): Promise<OutsideAnswer> => {
  const is_trusted = isTrusted(db, address)
  if (!is_trusted && !address.startsWith('https:')) throw problem('grotti_address_closed')

  return ask_outside(new URL(path, address), {
    limit: LIMIT,
    patience: PATIENCE,
    ...asking,
    is_trusted,
  }).catch((failure: unknown) => {
    throw problem(
      isNotPublic(failure) ? 'grotti_address_closed' : 'grotti_no_answer',
      failure instanceof Error ? failure.message : 'No answer',
    )
  })
}

const jsonIn = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export const readAnswer = <Schema extends z.ZodType>(
  schema: Schema,
  { status, body }: OutsideAnswer,
  about: string,
): z.output<Schema> => {
  const read = status === 200 || status === 201 ? schema.safeParse(jsonIn(body)) : undefined
  if (read?.success !== true) {
    throw problem('grotti_no_answer', `Grotti answered ${status} with something unexpected about ${about}`)
  }

  return read.data
}

export const errorIn = ({ body }: OutsideAnswer): string | undefined =>
  z.object({ error: z.string() }).safeParse(jsonIn(body)).data?.error

const serverSchema = z.object({
  issuer: z.url(),
  authorization_endpoint: z.url(),
  token_endpoint: z.url(),
  registration_endpoint: z.url(),
  revocation_endpoint: z.url(),
})

type GrottiServer = z.output<typeof serverSchema>

const serverAt = async (deps: GrottiAsker, address: string): Promise<GrottiServer> => {
  const found = readAnswer(
    serverSchema,
    await askGrottiServer(deps, address, '/.well-known/oauth-authorization-server'),
    'itself',
  )
  if (!Object.values(found).every((one) => new URL(one).origin === address)) {
    throw problem('grotti_no_answer', `${address} points to another server`)
  }

  return found
}

const findServer = (deps: GrottiAsker, address: string): Promise<GrottiServer> =>
  serverAt(deps, address).catch((failure: unknown) => {
    throw problemOf(failure) === 'grotti_no_answer'
      ? problem('grotti_not_found', failure instanceof Error ? failure.message : undefined)
      : failure
  })

export const askForApproval = async (
  deps: GrottiAsker,
  address: string,
  { redirect_uri, state, code_verifier }: { redirect_uri: string; state: string; code_verifier: string },
): Promise<{ client_id: string; issuer: string; url: string }> => {
  const { issuer, authorization_endpoint, registration_endpoint } = await findServer(deps, address)
  const registered = await askGrottiServer(deps, address, registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Byggvir', redirect_uris: [redirect_uri] }),
  })
  if (errorIn(registered) === 'invalid_redirect_uri') throw problem('grotti_needs_https')
  const { client_id } = readAnswer(
    z.object({ client_id: z.string().min(1).max(500) }),
    registered,
    'registering',
  )

  const url = new URL(authorization_endpoint)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id,
    redirect_uri,
    scope: SCOPE,
    state,
    code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()

  return { client_id, issuer, url: url.href }
}

const tokensSchema = z.object({
  access_token: z.string().min(1).max(2000),
  refresh_token: z.string().min(1).max(2000),
  expires_in: z.number().positive().max(100_000_000),
})

export type GrottiTokens = z.output<typeof tokensSchema>

const sendForm = (deps: GrottiAsker, address: string, endpoint: string, form: Record<string, string>) =>
  askGrottiServer(deps, address, endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  })

export const tokensForCode = async (
  deps: GrottiAsker,
  address: string,
  form: { client_id: string; code: string; code_verifier: string; redirect_uri: string },
): Promise<GrottiTokens> => {
  const { token_endpoint } = await serverAt(deps, address)
  const answer = await sendForm(deps, address, token_endpoint, { grant_type: 'authorization_code', ...form })

  return readAnswer(tokensSchema, answer, 'the approval')
}

const ENDS_CONNECTION = ['invalid_grant', 'invalid_client']

export const renewedTokens = async (
  deps: GrottiAsker,
  address: string,
  form: { client_id: string; refresh_token: string },
): Promise<GrottiTokens | 'refused'> => {
  const { token_endpoint } = await serverAt(deps, address)
  const answer = await sendForm(deps, address, token_endpoint, { grant_type: 'refresh_token', ...form })
  const is_refused =
    (answer.status === 400 || answer.status === 401) && ENDS_CONNECTION.includes(errorIn(answer) ?? '')

  return is_refused ? 'refused' : readAnswer(tokensSchema, answer, 'renewing')
}

export const revokeTokens = async (
  deps: GrottiAsker,
  address: string,
  form: { client_id: string; token: string },
): Promise<void> => {
  const { revocation_endpoint } = await serverAt(deps, address)
  await sendForm(deps, address, revocation_endpoint, form)
}

const meSchema = z.object({ name: z.string(), rights: z.array(z.string()) })

export type GrottiMe = z.output<typeof meSchema>

export const readMe = (answer: OutsideAnswer): GrottiMe => readAnswer(meSchema, answer, 'the person')
