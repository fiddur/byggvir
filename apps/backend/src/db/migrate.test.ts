import { cpSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { createDb } from './client.ts'
import { migrationsFolder, runMigrations } from './migrate.ts'

describe('migrations', () => {
  it('gives old foods a key and a name in small letters, and merges those that only differ in the case of Ä', () => {
    const handle = createDb({
      url: path.join(mkdtempSync(path.join(tmpdir(), 'byggvir-migrate-')), 'db.sqlite'),
    })
    runMigrations(handle)

    const { client } = handle
    client.exec('drop index food_name_key_idx')
    client.exec("insert into food (id, name) values ('f1', 'Äggula'), ('f2', 'äggula'), ('f3', 'Mjöl')")
    client.exec(
      "insert into recipe (id, slug, title, created_at, updated_at) values ('r1', 'r', 'R', '2026', '2026')",
    )
    client.exec(
      "insert into ingredient (id, recipe_id, position, original_text, food_id) values ('i1', 'r1', 0, 'äggula', 'f2')",
    )
    client.exec('create unique index food_name_key_idx on food (name_key)')

    runMigrations(handle)

    expect(client.prepare('select id, name, name_key from food order by id').all()).toEqual([
      { id: 'f1', name: 'äggula', name_key: 'äggula' },
      { id: 'f3', name: 'mjöl', name_key: 'mjöl' },
    ])
    expect(client.prepare("select food_id from ingredient where id = 'i1'").get()).toEqual({ food_id: 'f1' })
    handle.close()
  })

  it('opens the latest editor invite for several people and leaves the others', () => {
    const before = mkdtempSync(path.join(tmpdir(), 'byggvir-migrations-'))
    for (const name of readdirSync(migrationsFolder).filter((folder) => folder < '20261222144338')) {
      cpSync(path.join(migrationsFolder, name), path.join(before, name), { recursive: true })
    }
    const handle = createDb({ url: ':memory:' })
    runMigrations(handle, before)

    const { client } = handle
    client.exec(`insert into invite (id, token_hash, role, created_at, expires_at, used_at) values
      ('i1', 'h1', 'editor', '2026-12-22T12:00', '2027', '2026-12-22T12:30'),
      ('i2', 'h2', 'editor', '2026-12-22T14:00', '2027', '2026-12-22T14:30'),
      ('i3', 'h3', 'admin', '2026-12-22T15:00', '2027', null)`)
    runMigrations(handle)

    expect(client.prepare('select id, multi_use, use_count from invite order by id').all()).toEqual([
      { id: 'i1', multi_use: 0, use_count: 1 },
      { id: 'i2', multi_use: 1, use_count: 1 },
      { id: 'i3', multi_use: 0, use_count: 0 },
    ])
    handle.close()
  })
})
