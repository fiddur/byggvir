import type { Category } from '@byggvir/shared'
import type { CategoryInput, SiteSettings } from '@byggvir/shared/schemas'

import { langs, slugify } from '@byggvir/shared'
import { and, asc, eq, ne } from 'drizzle-orm'

import type { Database } from '../db/client.ts'

import { category, setting } from '../db/schema.ts'
import { newId } from '../tokens.ts'

const defaults: SiteSettings = {
  site_name: 'Byggvir',
  intro: '',
  langs: [...langs],
  default_lang: 'sv',
  comments_url: '',
  comments_site: '',
  grotti_url: '',
  contact_name: '',
  contact_email: '',
}

export const getSettings = (db: Database): SiteSettings => {
  const rows = new Map(
    db
      .select()
      .from(setting)
      .all()
      .map((row) => [row.key, row.value] as const),
  )
  const wanted = langs.find((lang) => lang === rows.get('default_lang'))
  const listed = rows.get('langs')?.split(',')
  const chosen = langs.filter((lang) =>
    listed === undefined ? wanted === undefined || lang === wanted : listed.includes(lang),
  )
  const used = chosen.length === 0 ? defaults.langs : chosen
  const default_lang = wanted ?? defaults.default_lang

  return {
    site_name: rows.get('site_name') ?? defaults.site_name,
    intro: rows.get('intro') ?? defaults.intro,
    langs: used,
    default_lang: used.includes(default_lang) ? default_lang : (used[0] ?? defaults.default_lang),
    comments_url: rows.get('comments_url') ?? defaults.comments_url,
    comments_site: rows.get('comments_site') ?? defaults.comments_site,
    grotti_url: rows.get('grotti_url') ?? defaults.grotti_url,
    contact_name: rows.get('contact_name') ?? defaults.contact_name,
    contact_email: rows.get('contact_email') ?? defaults.contact_email,
  }
}

const versionOf = (db: Database, key: string): string | null => {
  const version = db.select().from(setting).where(eq(setting.key, key)).get()?.value

  return version === undefined || version === '' ? null : version
}

const setVersion = (db: Database, key: string, value: string): void => {
  db.insert(setting).values({ key, value }).onConflictDoUpdate({ target: setting.key, set: { value } }).run()
}

export const logoUrl = (db: Database): string | null => {
  const version = versionOf(db, 'logo_version')

  return version === null ? null : `/logo.png?v=${version}`
}

export const setLogoVersion = (db: Database, value: string): void => setVersion(db, 'logo_version', value)

export const iconVersion = (db: Database): string | null => versionOf(db, 'icon_version')

export const setIconVersion = (db: Database, value: string): void => setVersion(db, 'icon_version', value)

export const setSettings = (db: Database, values: Partial<SiteSettings>): SiteSettings => {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue
    const text = Array.isArray(value) ? value.join(',') : value
    const stored = key === 'comments_url' || key === 'grotti_url' ? text.replace(/\/+$/, '') : text
    db.insert(setting)
      .values({ key, value: stored })
      .onConflictDoUpdate({ target: setting.key, set: { value: stored } })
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
