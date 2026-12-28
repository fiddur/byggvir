import type { Account, Credentials, InviteInfo } from '@byggvir/shared'
import type { Role } from '@byggvir/shared/schemas'

import { and, asc, desc, eq, gt, isNull, or, sql } from 'drizzle-orm'

import type { Database, Transaction } from '../db/client.ts'
import type { Deps } from '../deps.ts'

import { newestChangelogId } from '../changelog.ts'
import { account, apiToken, identity, invite, passkey } from '../db/schema.ts'
import { digestOf, mintToken, newId } from '../tokens.ts'
import { googleClient } from './google.ts'
import { disconnectGrotti } from './grotti.ts'

const INVITE_DAYS = 14

const stillOpen = or(eq(invite.multi_use, true), isNull(invite.used_at))

export const accountCount = (db: Database | Transaction): number =>
  db
    .select({ count: sql<number>`count(*)` })
    .from(account)
    .get()?.count ?? 0

const accountFields = {
  id: account.id,
  name: account.name,
  email: account.email,
  role: account.role,
  created_at: account.created_at,
}

export const accountOf = (db: Database, id: string): Account | undefined =>
  db.select(accountFields).from(account).where(eq(account.id, id)).get()

export const listAccounts = (db: Database): Account[] =>
  db.select(accountFields).from(account).orderBy(asc(account.created_at)).all()

export interface Opening {
  role: Role
  token_hash: string | null
}

export const openingByHash = (
  { db, now }: Pick<Deps, 'db' | 'now'>,
  tokenHash: string | null,
): Opening | undefined => {
  if (tokenHash === null) return accountCount(db) === 0 ? { role: 'admin', token_hash: null } : undefined

  return db
    .select({ role: invite.role, token_hash: invite.token_hash })
    .from(invite)
    .where(and(eq(invite.token_hash, tokenHash), stillOpen, gt(invite.expires_at, now().toISOString())))
    .get()
}

export const openingFor = (deps: Pick<Deps, 'db' | 'config' | 'now'>, token: string): Opening | undefined => {
  if (accountCount(deps.db) === 0) {
    return token === deps.config.setup_token ? { role: 'admin', token_hash: null } : undefined
  }

  return openingByHash(deps, digestOf(token))
}

export const createAccount = (
  tx: Database | Transaction,
  { name, email, opening, at }: { name: string; email: string | null; opening: Opening; at: string },
): string | undefined => {
  if (opening.token_hash === null && accountCount(tx) > 0) return undefined

  const id = newId()
  tx.insert(account)
    .values({ id, name, email, role: opening.role, created_at: at, changelog_seen_id: newestChangelogId })
    .run()

  if (opening.token_hash !== null) {
    const spent = tx
      .update(invite)
      .set({ used_at: at, used_by: id, use_count: sql`${invite.use_count} + 1` })
      .where(and(eq(invite.token_hash, opening.token_hash), stillOpen))
      .run()
    if (spent.changes === 0) throw new Error('Invite was used while the account was being created')
  }

  return id
}

export const createInvite = (
  { db, now }: Pick<Deps, 'db' | 'now'>,
  {
    role,
    note,
    multi_use = role === 'editor',
    created_by,
  }: { role: Role; note: string; multi_use?: boolean | undefined; created_by: string },
): { token: string; invite: InviteInfo } => {
  const { token, token_hash } = mintToken()
  const at = now()
  const row = {
    id: newId(),
    role,
    note,
    created_at: at.toISOString(),
    expires_at: new Date(at.getTime() + INVITE_DAYS * 86_400_000).toISOString(),
    used_at: null,
    multi_use,
    use_count: 0,
  }
  db.insert(invite)
    .values({ ...row, token_hash, created_by })
    .run()

  return { token, invite: row }
}

export const listInvites = (db: Database): InviteInfo[] =>
  db
    .select({
      id: invite.id,
      role: invite.role,
      note: invite.note,
      created_at: invite.created_at,
      expires_at: invite.expires_at,
      used_at: invite.used_at,
      multi_use: invite.multi_use,
      use_count: invite.use_count,
    })
    .from(invite)
    .orderBy(desc(invite.created_at))
    .all()

export const deleteInvite = (db: Database, id: string): boolean =>
  db.delete(invite).where(eq(invite.id, id)).run().changes > 0

export const deleteAccount = (deps: Pick<Deps, 'db' | 'ask_outside'>, id: string): boolean => {
  const { db } = deps
  const target = accountOf(db, id)
  if (target === undefined) return false

  const admins = db
    .select({ count: sql<number>`count(*)` })
    .from(account)
    .where(eq(account.role, 'admin'))
    .get()
  if (target.role === 'admin' && (admins?.count ?? 0) <= 1) return false

  disconnectGrotti(deps, id)

  return db.delete(account).where(eq(account.id, id)).run().changes > 0
}

export const credentialsOf = (db: Database, accountId: string): Omit<Credentials, 'apps'> => ({
  passkeys: db
    .select({ id: passkey.id, name: passkey.name, created_at: passkey.created_at })
    .from(passkey)
    .where(eq(passkey.account_id, accountId))
    .orderBy(asc(passkey.created_at))
    .all(),
  google_linked:
    db
      .select({ subject: identity.subject })
      .from(identity)
      .where(and(eq(identity.account_id, accountId), eq(identity.provider, 'google')))
      .get() !== undefined,
  tokens: db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      created_at: apiToken.created_at,
      last_used_at: apiToken.last_used_at,
    })
    .from(apiToken)
    .where(eq(apiToken.account_id, accountId))
    .orderBy(asc(apiToken.created_at))
    .all(),
})

export const deletePasskey = (deps: Pick<Deps, 'db' | 'config'>, accountId: string, id: string): boolean => {
  const { db } = deps
  const held = credentialsOf(db, accountId)
  const google_works = held.google_linked && googleClient(deps) !== undefined
  if (held.passkeys.length <= 1 && !google_works) return false

  return (
    db
      .delete(passkey)
      .where(and(eq(passkey.id, id), eq(passkey.account_id, accountId)))
      .run().changes > 0
  )
}

export const unlinkGoogle = (db: Database, accountId: string): boolean => {
  if (credentialsOf(db, accountId).passkeys.length === 0) return false

  return (
    db
      .delete(identity)
      .where(and(eq(identity.account_id, accountId), eq(identity.provider, 'google')))
      .run().changes > 0
  )
}

export const createApiToken = (
  { db, now }: Pick<Deps, 'db' | 'now'>,
  accountId: string,
  name: string,
): string => {
  const { token, token_hash } = mintToken()
  db.insert(apiToken)
    .values({ id: newId(), account_id: accountId, name, token_hash, created_at: now().toISOString() })
    .run()

  return `byg_${token}`
}

export const deleteApiToken = (db: Database, accountId: string, id: string): boolean =>
  db
    .delete(apiToken)
    .where(and(eq(apiToken.id, id), eq(apiToken.account_id, accountId)))
    .run().changes > 0

export const accountForApiToken = (
  { db, now }: Pick<Deps, 'db' | 'now'>,
  bearer: string,
): Account | undefined => {
  if (!bearer.startsWith('byg_')) return undefined

  const found = db
    .select({ id: apiToken.id, account_id: apiToken.account_id })
    .from(apiToken)
    .where(eq(apiToken.token_hash, digestOf(bearer.slice(4))))
    .get()
  if (found === undefined) return undefined

  db.update(apiToken).set({ last_used_at: now().toISOString() }).where(eq(apiToken.id, found.id)).run()

  return accountOf(db, found.account_id)
}
