import type { ChangelogView } from '@byggvir/shared'

import { and, eq, lt } from 'drizzle-orm'

import type { Database } from '../db/client.ts'

import { changelog, newestChangelogId } from '../changelog.ts'
import { account } from '../db/schema.ts'

export const getChangelog = (db: Database, accountId: string): ChangelogView => {
  const seen =
    db.select({ id: account.changelog_seen_id }).from(account).where(eq(account.id, accountId)).get()?.id ?? 0
  const entries = changelog.map((entry) => ({ ...entry, is_new: entry.id > seen }))

  return { entries, unread: entries.filter((entry) => entry.is_new).length }
}

export const markChangelogSeen = (db: Database, accountId: string, id: number): { unread: number } => {
  const seen = Math.min(id, newestChangelogId)
  db.update(account)
    .set({ changelog_seen_id: seen })
    .where(and(eq(account.id, accountId), lt(account.changelog_seen_id, seen)))
    .run()

  return { unread: getChangelog(db, accountId).unread }
}
