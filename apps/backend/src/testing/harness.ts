import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { Deps } from '../deps.ts'

import { createSessions } from '../auth/session.ts'
import { readConfig } from '../config.ts'
import { createDb } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { createRenewals } from '../services/renewals.ts'

export const testDeps = (overrides: Partial<Deps> = {}): Deps => {
  const handle = createDb({ url: ':memory:' })
  runMigrations(handle)

  const config = readConfig({
    DATA_DIR: mkdtempSync(path.join(tmpdir(), 'byggvir-test-')),
    PUBLIC_URL: 'http://localhost:3000',
    SESSION_SECRET: 'test-secret-test-secret-test-secret',
    SETUP_TOKEN: 'setup',
  })
  const now = () => new Date('2026-12-22T12:00:00Z')

  return {
    db: handle.db,
    config,
    now,
    sessions: createSessions({ secret: config.session_secret, now, ttlSeconds: config.session_ttl_seconds }),
    fetch: () => Promise.reject(new Error('no network in tests')),
    ask_outside: () => Promise.reject(new Error('no network in tests')),
    renewals: createRenewals(),
    android_app: null,
    ...overrides,
  }
}
