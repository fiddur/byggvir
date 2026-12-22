import type { Recipe } from '@byggvir/shared'
import type { RecipeData } from '@byggvir/shared/schemas'

import { recipeInputSchema } from '@byggvir/shared/schemas'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

import type { Deps } from '../deps.ts'

import { sourceSnapshot } from '../db/schema.ts'
import { storeImage } from './images.ts'
import { createRecipe } from './recipes.ts'

const MAX_HTML = 4_000_000
const MAX_IMAGE = 25_000_000

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export const plain = (value: unknown): string =>
  typeof value !== 'string'
    ? ''
    : value
        .replaceAll(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
        .replaceAll(/<[^>]+>/g, '')
        .replaceAll(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
        .replaceAll(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
        .replaceAll(/&([a-z]+);/gi, (whole, name: string) => entities[name.toLowerCase()] ?? whole)
        .replaceAll(/[ \t]+/g, ' ')
        .replaceAll(/\n\s*\n+/g, '\n\n')
        .trim()

const typed = (node: Json, type: string): boolean => {
  const held = node['@type']

  return held === type || (Array.isArray(held) && held.includes(type))
}

const findRecipe = (node: unknown, depth = 0): Json | undefined => {
  if (depth > 6) return undefined
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = findRecipe(entry, depth + 1)
      if (found !== undefined) return found
    }

    return undefined
  }
  if (!isRecord(node)) return undefined
  if (typed(node, 'Recipe')) return node

  return findRecipe(node['@graph'], depth + 1) ?? findRecipe(node.mainEntity, depth + 1)
}

export const recipeNodeIn = (html: string): Json | undefined => {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)

  for (const [, body] of blocks) {
    try {
      const found = findRecipe(JSON.parse(body ?? ''))
      if (found !== undefined) return found
    } catch {
      continue
    }
  }

  return undefined
}

export const minutesOf = (duration: unknown): number | null => {
  if (typeof duration !== 'string') return null

  const match = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(
    duration.trim(),
  )
  if (match === null) return null

  const total = Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)

  return total > 0 ? Math.round(total) : null
}

const yieldOf = (held: unknown): { servings: number | null; servings_text: string | null } => {
  const first = Array.isArray(held) ? (held.find((entry) => /\d/.test(String(entry))) ?? held[0]) : held
  if (typeof first === 'number') return { servings: first, servings_text: null }

  const match = /(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(plain(first))
  if (match?.[1] === undefined) return { servings: null, servings_text: null }

  const word = (match[2] ?? '').trim().toLowerCase()
  const generic = ['', 'servings', 'serving', 'portioner', 'portion', 'port', 'personer', 'people', 'persons']

  return {
    servings: Number(match[1].replace(',', '.')),
    servings_text: generic.includes(word) ? null : word.slice(0, 100),
  }
}

const stepsOf = (held: unknown): string[] => {
  if (typeof held === 'string') {
    return plain(held)
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line !== '')
  }
  if (Array.isArray(held)) return held.flatMap(stepsOf)
  if (!isRecord(held)) return []
  if (typed(held, 'HowToSection')) return stepsOf(held.itemListElement)

  const text = plain(held.text ?? held.name)

  return text === '' ? [] : [text]
}

const names = (held: unknown): string[] =>
  (Array.isArray(held) ? held : typeof held === 'string' ? held.split(',') : [])
    .map((entry) => plain(entry))
    .filter((entry) => entry !== '' && entry.length <= 60)

const imageUrlOf = (held: unknown): string | undefined => {
  if (typeof held === 'string') return held
  if (Array.isArray(held)) return imageUrlOf(held[0])
  if (isRecord(held)) return imageUrlOf(held.url)

  return undefined
}

const nameOf = (held: unknown): string | null => {
  const node = Array.isArray(held) ? held[0] : held
  const name = isRecord(node) ? plain(node.name) : plain(node)

  return name === '' ? null : name.slice(0, 200)
}

export const recipeFromNode = (
  node: Json,
  url: string,
): { data: RecipeData; image_url: string | undefined } => {
  const ingredients = Array.isArray(node.recipeIngredient) ? node.recipeIngredient : []
  const host = new URL(url).hostname.replace(/^www\./, '')

  const data = recipeInputSchema.parse({
    title: plain(node.name).slice(0, 200) || host,
    description: plain(node.description).slice(0, 5000),
    ...yieldOf(node.recipeYield),
    prep_minutes: minutesOf(node.prepTime),
    cook_minutes:
      minutesOf(node.cookTime) ?? (node.prepTime === undefined ? minutesOf(node.totalTime) : null),
    source_url: url,
    source_name: nameOf(node.publisher) ?? nameOf(node.author) ?? host,
    is_public: false,
    is_draft: true,
    tags: [...new Set(names(node.keywords))].slice(0, 15),
    ingredients: ingredients
      .map((line) => plain(line).replaceAll('\n', ' ').slice(0, 500))
      .filter((line) => line !== '')
      .map((text) => ({ text })),
    steps: stepsOf(node.recipeInstructions).map((text) => ({ text })),
  })

  return { data, image_url: imageUrlOf(node.image) }
}

const privateAddress = (address: string): boolean =>
  /^(?:10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|::1$|::ffff:|f[cd]|fe80)/i.test(
    address,
  )

export const publicUrl = async (raw: string): Promise<URL | undefined> => {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined

    const addresses = isIP(url.hostname)
      ? [{ address: url.hostname }]
      : await lookup(url.hostname, { all: true })

    return addresses.some(({ address }) => privateAddress(address)) ? undefined : url
  } catch {
    return undefined
  }
}

const capped = async (response: Response, limit: number): Promise<Buffer | undefined> => {
  if (Number(response.headers.get('content-length') ?? 0) > limit || response.body === null) return undefined

  const chunks: Uint8Array[] = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.byteLength
    if (total > limit) return undefined
    chunks.push(chunk)
  }

  return Buffer.concat(chunks)
}

export type Check = (raw: string) => Promise<URL | undefined>

const download = async (
  deps: Pick<Deps, 'fetch'>,
  url: URL,
  limit: number,
  check: Check,
  hops = 5,
): Promise<Buffer | undefined> => {
  try {
    const response = await deps.fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Byggvir recipe importer)', accept: '*/*' },
      signal: AbortSignal.timeout(20_000),
      redirect: 'manual',
    })

    const moved = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
    if (moved !== null) {
      const next = hops > 0 ? await check(new URL(moved, url).toString()) : undefined

      return next === undefined ? undefined : await download(deps, next, limit, check, hops - 1)
    }
    if (!response.ok) return undefined

    return await capped(response, limit)
  } catch {
    return undefined
  }
}

export const fetchPublic = async (
  deps: Pick<Deps, 'fetch'>,
  raw: string,
  limit: number,
  check: Check = publicUrl,
): Promise<Buffer | undefined> => {
  const url = await check(raw)

  return url === undefined ? undefined : download(deps, url, limit, check)
}

export const pageText = (html: string): string =>
  plain(
    html
      .replaceAll(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
      .replaceAll(/<\/(?:div|h[1-6]|tr|section|article|ul|ol)>/gi, '\n'),
  ).slice(0, 30_000)

const titleIn = (html: string): string =>
  plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]).slice(0, 200)

const ogImageIn = (html: string): string | undefined =>
  /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1] ??
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html)?.[1]

export type Imported = { recipe: Recipe; structured: boolean; page_text: string } | { error: 'unreachable' }

export const importFromUrl = async (
  deps: Pick<Deps, 'db' | 'config' | 'now' | 'fetch'>,
  raw: string,
  accountId: string | null,
  check: Check = publicUrl,
): Promise<Imported> => {
  const url = await check(raw)
  const page = url === undefined ? undefined : await download(deps, url, MAX_HTML, check)
  if (url === undefined || page === undefined) return { error: 'unreachable' }

  const html = page.toString('utf8')
  const node = recipeNodeIn(html)
  const host = url.hostname.replace(/^www\./, '')
  const { data, image_url } =
    node === undefined
      ? {
          data: recipeInputSchema.parse({
            title: titleIn(html) || host,
            source_url: url.toString(),
            source_name: host,
            is_draft: true,
          }),
          image_url: ogImageIn(html),
        }
      : recipeFromNode(node, url.toString())

  const imageAt = image_url === undefined ? undefined : await check(new URL(plain(image_url), url).toString())
  const picture = imageAt === undefined ? undefined : await download(deps, imageAt, MAX_IMAGE, check)
  const image_id = picture === undefined ? undefined : await storeImage(deps, picture, accountId)

  const recipe = createRecipe(deps, data, accountId, image_id === undefined ? {} : { image_id })
  deps.db
    .insert(sourceSnapshot)
    .values({
      recipe_id: recipe.id,
      url: url.toString(),
      fetched_at: deps.now().toISOString(),
      html,
      extracted: JSON.stringify(node ?? null),
    })
    .run()

  return { recipe, structured: node !== undefined, page_text: pageText(html) }
}
