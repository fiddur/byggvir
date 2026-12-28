import type { GrottiConnection, GrottiSettings } from '@byggvir/shared'

import { and, eq, lt } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'

import type { Database } from '../db/client.ts'
import type { Deps } from '../deps.ts'
import type { GrottiAsker, GrottiMe, GrottiTokens } from './grotti-client.ts'
import type { Asking, OutsideAnswer } from './outgoing.ts'

import { grottiAttempt, grottiConnection } from '../db/schema.ts'
import { newId } from '../tokens.ts'
import {
  askForApproval,
  askGrottiServer,
  errorIn,
  grottiAddress,
  problem,
  readMe,
  renewedTokens,
  revokeTokens,
  tokensForCode,
} from './grotti-client.ts'
import { getSettings } from './site.ts'

const ATTEMPT_MINUTES = 10
const RENEW_BEFORE = 60_000

type Row = typeof grottiConnection.$inferSelect

export type GrottiUser = Pick<Deps, 'db' | 'now' | 'ask_outside' | 'renewals'>

export type GrottiOutcome =
  | 'connected'
  | 'said_no'
  | 'too_late'
  | 'other_person'
  | 'other_server'
  | 'not_connected'

const rowOf = (db: Database, account_id: string): Row | undefined =>
  db.select().from(grottiConnection).where(eq(grottiConnection.account_id, account_id)).get()

const connectionOf = ({ address, name, rights, refresh_token, connected_at }: Row): GrottiConnection => {
  const held = rights.split(' ')

  return {
    address,
    name,
    state: refresh_token === null ? 'sign_in_again' : 'connected',
    can_add: held.includes('lists:add') || held.includes('lists:write'),
    can_compare: held.includes('pantry:read') || held.includes('pantry:write'),
    connected_at,
  }
}

export const getGrotti = (db: Database, account_id: string): GrottiSettings => {
  const row = rowOf(db, account_id)
  const { grotti_url } = getSettings(db)

  return {
    connection: row === undefined ? null : connectionOf(row),
    suggested_address: grotti_url === '' ? null : grotti_url,
  }
}

const redirectUri = ({ config }: Pick<Deps, 'config'>): string => `${config.public_url}/api/grotti/callback`

export const startConnecting = async (
  deps: GrottiAsker & Pick<Deps, 'config' | 'now'>,
  account_id: string,
  { address: given, back }: { address: string; back?: string | undefined },
): Promise<{ url: string }> => {
  const { db, now } = deps
  const address = grottiAddress(given)
  const state = randomBytes(32).toString('base64url')
  const code_verifier = randomBytes(32).toString('base64url')
  const { url, ...asked } = await askForApproval(deps, address, {
    redirect_uri: redirectUri(deps),
    state,
    code_verifier,
  })

  const at = now()
  db.delete(grottiAttempt).where(lt(grottiAttempt.expires_at, at.toISOString())).run()
  db.insert(grottiAttempt)
    .values({
      state,
      account_id,
      address,
      code_verifier,
      back: back ?? null,
      expires_at: new Date(at.getTime() + ATTEMPT_MINUTES * 60_000).toISOString(),
      ...asked,
    })
    .run()

  return { url }
}

const spendAttempt = ({ db, now }: Pick<Deps, 'db' | 'now'>, state: string) => {
  const found = db.select().from(grottiAttempt).where(eq(grottiAttempt.state, state)).get()
  if (found !== undefined) db.delete(grottiAttempt).where(eq(grottiAttempt.state, state)).run()

  return found === undefined || found.expires_at < now().toISOString() ? undefined : found
}

const endApproval = (deps: GrottiAsker, { address, client_id }: Row, token: string | null): void => {
  if (token !== null) void revokeTokens(deps, address, { token, client_id }).catch(() => undefined)
}

const heldTokens = (
  { now }: Pick<Deps, 'now'>,
  { access_token, refresh_token, expires_in }: GrottiTokens,
) => ({
  access_token,
  refresh_token,
  access_expires_at: new Date(now().getTime() + expires_in * 1000).toISOString(),
})

const bearer = (token: string) => ({ authorization: `Bearer ${token}` })

const heldMe = ({ name, rights }: GrottiMe) => ({ name, rights: rights.join(' ') })

const saveConnection = async (
  deps: GrottiUser,
  asked: Pick<Row, 'account_id' | 'address' | 'client_id'>,
  tokens: GrottiTokens,
): Promise<void> => {
  const { db, now } = deps
  const { address, account_id } = asked
  const made = {
    id: newId(),
    ...asked,
    ...heldTokens(deps, tokens),
    connected_at: now().toISOString(),
    name: '',
    rights: '',
  }

  try {
    const me = readMe(
      await askGrottiServer(deps, address, '/api/me', { headers: bearer(tokens.access_token) }),
    )
    const before = db.transaction((tx) => {
      const held = tx.select().from(grottiConnection).where(eq(grottiConnection.account_id, account_id)).get()
      tx.delete(grottiConnection).where(eq(grottiConnection.account_id, account_id)).run()
      tx.insert(grottiConnection)
        .values({ ...made, ...heldMe(me) })
        .run()

      return held
    })
    if (before !== undefined) endApproval(deps, before, before.refresh_token)
  } catch (failure) {
    endApproval(deps, made, tokens.refresh_token)
    throw failure
  }
}

export interface GrottiReturn {
  state?: string | undefined
  code?: string | undefined
  iss?: string | undefined
  error?: string | undefined
}

export const finishConnecting = async (
  deps: GrottiUser & Pick<Deps, 'config'>,
  account_id: string | undefined,
  { state = '', code, iss, error }: GrottiReturn,
): Promise<{ outcome: GrottiOutcome; back: string | null; failure?: unknown }> => {
  const attempt = spendAttempt(deps, state)
  if (attempt === undefined) return { outcome: 'too_late', back: null }
  if (attempt.account_id !== account_id) return { outcome: 'other_person', back: null }

  const { address, client_id, code_verifier, issuer, back } = attempt
  if (iss !== issuer) return { outcome: 'other_server', back }
  if (error === 'access_denied') return { outcome: 'said_no', back }
  if (code === undefined) return { outcome: 'not_connected', back }

  try {
    const tokens = await tokensForCode(deps, address, {
      client_id,
      code,
      code_verifier,
      redirect_uri: redirectUri(deps),
    })
    await saveConnection(deps, { account_id, address, client_id }, tokens)

    return { outcome: 'connected', back }
  } catch (failure) {
    return { outcome: 'not_connected', back, failure }
  }
}

export const refreshGrotti = async (deps: GrottiUser, account_id: string): Promise<GrottiConnection> => {
  const me = readMe(await askGrotti(deps, account_id, '/api/me'))
  const { id } = connectedRow(deps.db, account_id)
  deps.db.update(grottiConnection).set(heldMe(me)).where(eq(grottiConnection.id, id)).run()

  return connectionOf(connectedRow(deps.db, account_id))
}

export const heldConnection = (db: Database, account_id: string): GrottiConnection =>
  connectionOf(connectedRow(db, account_id))

export const disconnectGrotti = (deps: GrottiAsker, account_id: string): void => {
  const row = rowOf(deps.db, account_id)
  if (row === undefined) return

  deps.db.delete(grottiConnection).where(eq(grottiConnection.id, row.id)).run()
  endApproval(deps, row, row.refresh_token)
}

const connectedRow = (db: Database, account_id: string): Row & { refresh_token: string } => {
  const row = rowOf(db, account_id)
  if (row === undefined) throw problem('grotti_not_connected')
  const { refresh_token } = row
  if (refresh_token === null) throw problem('grotti_sign_in_again')

  return { ...row, refresh_token }
}

const renew = async (deps: GrottiUser, before: Row & { refresh_token: string }): Promise<void> => {
  const { db } = deps
  const { id, address, client_id, refresh_token } = before
  const tokens = await renewedTokens(deps, address, { client_id, refresh_token })
  const { changes } = db
    .update(grottiConnection)
    .set(tokens === 'refused' ? { access_token: null, refresh_token: null } : heldTokens(deps, tokens))
    .where(and(eq(grottiConnection.id, id), eq(grottiConnection.refresh_token, refresh_token)))
    .run()
  if (changes === 0 && tokens !== 'refused') endApproval(deps, before, tokens.refresh_token)
}

const usableToken = ({ now }: Pick<Deps, 'now'>, { access_token, access_expires_at }: Row) =>
  Date.parse(access_expires_at) - RENEW_BEFORE > now().getTime() ? access_token : null

const tokenFor = async (deps: GrottiUser, account_id: string, tried?: string): Promise<string> => {
  const row = connectedRow(deps.db, account_id)
  const held = usableToken(deps, row)
  if (held !== null && held !== tried) return held

  await deps.renewals(row.id, () => renew(deps, row))
  const renewed = connectedRow(deps.db, account_id).access_token
  if (renewed === null) throw problem('grotti_sign_in_again')

  return renewed
}

export const askGrotti = async (
  deps: GrottiUser,
  account_id: string,
  path: string,
  asking: Partial<Asking> = {},
): Promise<OutsideAnswer> => {
  const ask = (address: string, token: string) =>
    askGrottiServer(deps, address, path, { ...asking, headers: { ...asking.headers, ...bearer(token) } })
  const { address } = connectedRow(deps.db, account_id)
  const token = await tokenFor(deps, account_id)
  const answer = await ask(address, token)
  if (answer.status !== 401 || errorIn(answer) !== 'not_signed_in') return answer

  return ask(address, await tokenFor(deps, account_id, token))
}
