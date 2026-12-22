import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { createDb } from './client.ts'
import { runMigrations } from './migrate.ts'

describe('migrations', () => {
  it('gives old foods a key and merges those that only differ in the case of Ä', () => {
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

    expect(client.prepare('select id, name_key from food order by id').all()).toEqual([
      { id: 'f1', name_key: 'äggula' },
      { id: 'f3', name_key: 'mjöl' },
    ])
    expect(client.prepare("select food_id from ingredient where id = 'i1'").get()).toEqual({ food_id: 'f1' })
    handle.close()
  })
})
