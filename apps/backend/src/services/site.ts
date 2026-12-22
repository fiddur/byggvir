import type { Category } from '@byggvir/shared'
import type { CategoryInput, SiteSettings } from '@byggvir/shared/schemas'

import { slugify } from '@byggvir/shared'
import { and, asc, eq, ne } from 'drizzle-orm'

import type { Database } from '../db/client.ts'

import { category, setting } from '../db/schema.ts'
import { newId } from '../tokens.ts'

const defaults: SiteSettings = { site_name: 'Byggvir', intro: '', default_lang: 'sv' }

export const getSettings = (db: Database): SiteSettings => {
  const rows = new Map(
    db
      .select()
      .from(setting)
      .all()
      .map((row) => [row.key, row.value] as const),
  )
  const lang = rows.get('default_lang')

  return {
    site_name: rows.get('site_name') ?? defaults.site_name,
    intro: rows.get('intro') ?? defaults.intro,
    default_lang: lang === 'en' || lang === 'sv' ? lang : defaults.default_lang,
  }
}

export const logoUrl = (db: Database): string | null => {
  const version = db.select().from(setting).where(eq(setting.key, 'logo_version')).get()?.value

  return version === undefined || version === '' ? null : `/logo.png?v=${version}`
}

export const setLogoVersion = (db: Database, value: string): void => {
  db.insert(setting)
    .values({ key: 'logo_version', value })
    .onConflictDoUpdate({ target: setting.key, set: { value } })
    .run()
}

export const setSettings = (db: Database, values: Partial<SiteSettings>): SiteSettings => {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue
    db.insert(setting)
      .values({ key, value })
      .onConflictDoUpdate({ target: setting.key, set: { value } })
      .run()
  }

  return getSettings(db)
}

export const listCategories = (db: Database): Category[] =>
  db.select().from(category).orderBy(asc(category.position), asc(category.name)).all()

const freeSlug = (db: Database, name: string, ownId: string): string => {
  const wanted = slugify(name)
  const taken = (slug: string) =>
    db
      .select({ id: category.id })
      .from(category)
      .where(and(eq(category.slug, slug), ne(category.id, ownId)))
      .get() !== undefined

  for (let count = 1; count < 1000; count += 1) {
    const slug = count === 1 ? wanted : `${wanted}-${count}`
    if (!taken(slug)) return slug
  }

  return `${wanted}-${newId()}`
}

export const createCategory = (db: Database, input: Required<CategoryInput>): Category => {
  const id = newId()
  const row = { id, ...input, slug: freeSlug(db, input.name, id) }
  db.insert(category).values(row).run()

  return row
}

export const updateCategory = (
  db: Database,
  id: string,
  input: Partial<CategoryInput>,
): Category | undefined => {
  const current = db.select().from(category).where(eq(category.id, id)).get()
  if (current === undefined) return undefined

  const next = {
    ...current,
    ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
  }
  const slug = next.name === current.name ? current.slug : freeSlug(db, next.name, id)
  db.update(category)
    .set({ ...next, slug })
    .where(eq(category.id, id))
    .run()

  return { ...next, slug }
}

export const deleteCategory = (db: Database, id: string): boolean =>
  db.delete(category).where(eq(category.id, id)).run().changes > 0
