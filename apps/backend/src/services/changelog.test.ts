import { describe, expect, it } from 'vitest'

import { buildApp } from '../app.ts'
import { changelog, newestChangelogId } from '../changelog.ts'
import { account } from '../db/schema.ts'
import { testDeps } from '../testing/harness.ts'
import { createAccount, createApiToken } from './accounts.ts'
import { getChangelog, markChangelogSeen } from './changelog.ts'

const started = () => {
  const deps = testDeps()
  const created_at = deps.now().toISOString()
  deps.db
    .insert(account)
    .values([
      { id: 'a1', name: 'Fredrik', role: 'admin', created_at },
      { id: 'a2', name: 'Sara', role: 'editor', created_at },
    ])
    .run()
  const headers = { cookie: `byggvir_session=${deps.sessions.issue('a1')}` }

  return { app: buildApp(deps), deps, headers }
}

describe('changelog', () => {
  it('lists unique ids newest first, with dates that never go forward', () => {
    const ids = changelog.map((entry) => entry.id)
    const dates = changelog.map((entry) => entry.date)

    expect(ids).toEqual([...new Set(ids)].toSorted((a, b) => b - a))
    expect(dates).toEqual(dates.toSorted().toReversed())
  })

  it('counts what an account has not seen, for that account only', async () => {
    const { app, deps, headers } = started()
    const unread = async () => (await app.inject({ url: '/api/me', headers })).json().changelog_unread
    expect(await unread()).toBe(changelog.length)

    const see = (id: number) =>
      app.inject({ method: 'PUT', url: '/api/changelog/seen', headers, payload: { id } })
    expect((await see(newestChangelogId - 1)).json()).toEqual({ unread: 1 })
    const listed = (await app.inject({ url: '/api/changelog', headers })).json()
    expect(listed.entries.map((entry: { is_new: boolean }) => entry.is_new)).toEqual(
      changelog.map((_, index) => index === 0),
    )

    await see(newestChangelogId)
    expect(await unread()).toBe(0)
    expect(getChangelog(deps.db, 'a2').unread).toBe(changelog.length)
  })

  it('never goes back, and never counts future news as seen', () => {
    const { deps } = started()
    markChangelogSeen(deps.db, 'a1', newestChangelogId + 100)
    markChangelogSeen(deps.db, 'a1', 1)

    const [stored] = deps.db.select().from(account).all()
    expect(stored?.changelog_seen_id).toBe(newestChangelogId)
  })

  it('has nothing new for an account that was just created', () => {
    const { db } = testDeps()
    const at = '2026-12-22T12:00:00Z'
    const id = createAccount(db, {
      name: 'Ny',
      email: null,
      opening: { role: 'admin', token_hash: null },
      at,
    })

    expect(getChangelog(db, id ?? '').unread).toBe(0)
  })

  it('is for people who are signed in, and works over MCP', async () => {
    const { app, deps } = started()
    expect((await app.inject({ url: '/api/changelog' })).statusCode).toBe(401)
    expect((await app.inject({ method: 'PUT', url: '/api/changelog/seen' })).statusCode).toBe(401)
    expect((await app.inject({ url: '/api/me' })).json().changelog_unread).toBe(0)

    const called = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${createApiToken(deps, 'a1', 'assistant')}`,
      },
      payload: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'mark_changelog_seen', arguments: { id: newestChangelogId } },
      },
    })
    expect(called.statusCode).toBe(200)
    expect(getChangelog(deps.db, 'a1').unread).toBe(0)
  })
})
