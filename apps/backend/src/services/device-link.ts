import type { Account, DeviceLink } from '@byggvir/shared'

import { and, eq, gt } from 'drizzle-orm'

import type { Deps } from '../deps.ts'

import { account, deviceLink } from '../db/schema.ts'
import { digestOf, mintToken } from '../tokens.ts'

const LINK_MINUTES = 10

const live = ({ now }: Pick<Deps, 'now'>, token: string) =>
  and(eq(deviceLink.token_hash, digestOf(token)), gt(deviceLink.expires_at, now().toISOString()))

export const createDeviceLink = (
  { db, now, config }: Pick<Deps, 'db' | 'now' | 'config'>,
  accountId: string,
): DeviceLink => {
  const { token, token_hash } = mintToken()
  const expires_at = new Date(now().getTime() + LINK_MINUTES * 60_000).toISOString()
  db.insert(deviceLink)
    .values({ account_id: accountId, token_hash, expires_at })
    .onConflictDoUpdate({ target: deviceLink.account_id, set: { token_hash, expires_at } })
    .run()

  return { url: `${config.public_url}/app/link#${token}`, expires_at }
}

export const accountForDeviceLink = (deps: Pick<Deps, 'db' | 'now'>, token: string): Account | undefined =>
  deps.db
    .select({
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      created_at: account.created_at,
    })
    .from(deviceLink)
    .innerJoin(account, eq(account.id, deviceLink.account_id))
    .where(live(deps, token))
    .get()

export const spendDeviceLink = (deps: Pick<Deps, 'db' | 'now'>, token: string): string | undefined =>
  deps.db.delete(deviceLink).where(live(deps, token)).returning({ account_id: deviceLink.account_id }).get()
    ?.account_id
