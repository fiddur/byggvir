import type { Lang, Named } from '@byggvir/shared'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { allergenClaim, allergenIds, MEASURES_COOKIE, pickLang, readMeasures, t } from '@byggvir/shared'
import { markdownText } from '@byggvir/shared/markdown'
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

import type { Deps } from '../deps.ts'
import type { PageContext } from '../public/pages.ts'

import { cookie, queryTexts, readAllergens, readCookie, viewerOf } from '../http.ts'
import { escape } from '../public/html.ts'
import {
  frontPage,
  isFiltered,
  isListed,
  legalPage,
  listPage,
  notFoundPage,
  recipePage,
} from '../public/pages.ts'
import { publishedRecipe } from '../public/recipe-json.ts'
import { googleClient } from '../services/google.ts'
import { iconPath, iconWithMargin, imagePath, logoPath } from '../services/images.ts'
import {
  getRecipe,
  listRecipes,
  listTags,
  recipeIdForLegacyRef,
  recipeIdForSlug,
  visibleSlugs,
} from '../services/recipes.ts'
import { isShareKey, shareKey, shareUrl } from '../services/share.ts'
import { getSettings, iconVersion, listCategories, logoUrl } from '../services/site.ts'

const staticDir = path.join(import.meta.dirname, '..', 'public', 'static')
const LANG_COOKIE = 'byggvir_lang'
const YEAR = 60 * 60 * 24 * 365
const FRONT_LIMIT = 12
const BUILT_IN_BACKGROUND = '#9a5b13'

interface FilterQuerystring {
  q?: unknown
  category?: unknown
  tag?: unknown
  free_from?: unknown
}

type IconShape = { size: number; mask?: 'circle' | 'rounded' }

const iconShapes = new Map<string, IconShape>([
  ['192', { size: 192 }],
  ['512', { size: 512 }],
  ['maskable-192', { size: 192, mask: 'circle' }],
  ['maskable-512', { size: 512, mask: 'circle' }],
  ['apple-180', { size: 180, mask: 'rounded' }],
])

export const registerPublicRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db, config } = deps
  const css = readFileSync(path.join(staticDir, 'site.css'), 'utf8')
  const icon = readFileSync(path.join(staticDir, 'icon.svg'))
  const worker = readFileSync(path.join(staticDir, 'sw.js'), 'utf8')
  const version = String(Date.now())
  const pngs = new Map<string, Promise<Buffer>>()

  const contextFor = (request: FastifyRequest): PageContext => {
    const site = getSettings(db)
    const chosen = readCookie(request.headers.cookie, LANG_COOKIE)
    const lang: Lang =
      site.langs.find((used) => used === chosen) ?? pickLang(request.headers['accept-language'], site)

    return {
      lang,
      measures: readMeasures(readCookie(request.headers.cookie, MEASURES_COOKIE)),
      site,
      logo_url: logoUrl(db),
      icon_version: iconVersion(db),
      base: config.public_url,
      source_url: config.source_url,
      signed_in: viewerOf(request, deps) !== undefined,
      assets_version: version,
      app_id: deps.android_app === null ? null : config.apk_id,
    }
  }

  const page = (reply: FastifyReply, body: string, status = 200): FastifyReply =>
    reply.code(status).header('cache-control', 'no-cache').type('text/html; charset=utf-8').send(body)

  app.addHook('onRequest', (request, reply, done) => {
    const query = request.query
    const wanted = typeof query === 'object' && query !== null && 'lang' in query ? query.lang : undefined

    if (
      request.method === 'GET' &&
      (wanted === 'sv' || wanted === 'en') &&
      !request.url.startsWith('/api/')
    ) {
      const [address = '/', search = ''] = request.url.split('?')
      const kept = new URLSearchParams(search)
      kept.delete('lang')

      void reply
        .header('set-cookie', cookie(LANG_COOKIE, wanted, YEAR, config.secure_cookies))
        .redirect(`${address.replace(/^\/+/, '/')}${kept.size === 0 ? '' : `?${kept}`}`)

      return
    }

    done()
  })

  app.get<{ Querystring: FilterQuerystring }>('/', (request, reply) => {
    const context = contextFor(request)
    const editor = context.signed_in
    const rows = listCategories(db)
      .filter((category) => category.show_on_front)
      .map((category) => ({
        category,
        recipes: listRecipes(db, { editor, category_slugs: [category.slug], limit: FRONT_LIMIT }),
      }))
      .filter((row) => row.recipes.length > 0)
    const categories = rows.map((row) => row.category)
    const tags = listTags(db, editor).filter((tag) => tag.count > 0 && allergenClaim(tag.name) === undefined)
    const all = listRecipes(db, { editor, limit: 500 })
    const free_from = allergenIds.filter(
      (id) =>
        all.some((entry) => entry.free_from.includes(id)) &&
        all.some((entry) => entry.allergens.includes(id)),
    )

    const chosen = (given: unknown, entries: Named[]): string[] => {
      const wanted = new Set(queryTexts(given))

      return entries.flatMap((entry) => (wanted.has(entry.slug) ? [entry.slug] : []))
    }
    const filter = {
      q: (queryTexts(request.query.q)[0] ?? '').trim().slice(0, 100),
      categories: chosen(request.query.category, categories),
      tags: chosen(request.query.tag, tags),
      free_from: readAllergens(request.query.free_from),
    }

    return page(
      reply,
      frontPage(context, {
        rows,
        latest: all.slice(0, FRONT_LIMIT),
        shows_all: all.length <= FRONT_LIMIT,
        categories,
        tags,
        free_from: allergenIds.filter((id) => free_from.includes(id) || filter.free_from.includes(id)),
        filter,
        found: isFiltered(filter)
          ? listRecipes(db, {
              editor,
              q: filter.q,
              category_slugs: filter.categories,
              tag_slugs: filter.tags,
              free_from: filter.free_from,
              limit: 500,
            })
          : null,
      }),
    )
  })

  app.get('/recipes', (request, reply) => {
    const context = contextFor(request)

    return page(
      reply,
      listPage(context, {
        title: t(context.lang, 'all_recipes'),
        path: '/recipes',
        recipes: listRecipes(db, { editor: context.signed_in }),
      }),
    )
  })

  for (const name of ['privacy', 'terms'] as const) {
    app.get(`/${name}`, (request, reply) =>
      page(reply, legalPage(contextFor(request), name, googleClient(deps) !== undefined)),
    )
  }

  app.get<{ Querystring: { q?: unknown } }>('/search', (request, reply) => {
    const [q = ''] = queryTexts(request.query.q)

    return reply.redirect(q.trim() === '' ? '/' : `/?${new URLSearchParams({ q })}`)
  })

  app.get<{ Params: { slug: string } }>('/c/:slug', (request, reply) => {
    const context = contextFor(request)
    const found = listCategories(db).find((category) => category.slug === request.params.slug)
    if (found === undefined) return page(reply, notFoundPage(context, request.url), 404)

    return page(
      reply,
      listPage(context, {
        title: found.name,
        description: found.description,
        path: `/c/${found.slug}`,
        recipes: listRecipes(db, { editor: context.signed_in, category_slugs: [found.slug] }),
      }),
    )
  })

  app.get<{ Params: { slug: string } }>('/t/:slug', (request, reply) => {
    const context = contextFor(request)
    const found = listTags(db, context.signed_in).find((tag) => tag.slug === request.params.slug)
    if (found === undefined) return page(reply, notFoundPage(context, request.url), 404)

    const claim = allergenClaim(found.name)

    return reply.redirect(
      `/?${new URLSearchParams(claim === undefined ? { tag: found.slug } : { free_from: claim })}`,
    )
  })

  app.get<{ Params: { slug: string }; Querystring: { key?: unknown } }>('/r/:slug', (request, reply) => {
    const context = contextFor(request)
    const json = request.params.slug.endsWith('.json')
    const slug = json ? request.params.slug.slice(0, -5) : request.params.slug
    const viewer = viewerOf(request, deps)
    const editor = viewer !== undefined
    const id = recipeIdForSlug(db, slug)
    const has_link = id !== undefined && isShareKey(deps, id, request.query.key)
    const found =
      id === undefined
        ? undefined
        : getRecipe(db, { id, editor, has_link, ...(editor ? { account_id: viewer.account.id } : {}) })

    if (found === undefined) {
      return json
        ? reply.code(404).send({ error: 'not_found' })
        : page(reply, notFoundPage(context, request.url), 404)
    }

    const hidden = !found.is_public || found.is_draft
    const query = hidden && has_link ? `?key=${shareKey(deps, found.id)}` : ''
    if (!isListed(found)) void reply.header('x-robots-tag', 'noindex')

    if (found.slug !== slug) {
      return reply.redirect(`/r/${found.slug}${json ? '.json' : ''}${query}`, 301)
    }

    if (json) {
      return reply.header('access-control-allow-origin', '*').send(publishedRecipe(found, config.public_url))
    }

    const subIds = found.ingredients.flatMap((row) => row.sub_recipe_id ?? row.made_with_recipe_id ?? [])

    return page(
      reply,
      recipePage(context, found, {
        sub_recipes: visibleSlugs(db, subIds, editor),
        query,
        share_url: editor ? shareUrl(deps, found) : null,
      }),
    )
  })

  app.get<{ Params: { ref: string } }>('/public/recipe/:ref', (request, reply) => {
    const legacy = /^(\d+)/.exec(request.params.ref)?.[1]
    const id = legacy === undefined ? undefined : recipeIdForLegacyRef(db, `tandoor:${legacy}`)
    const found = id === undefined ? undefined : getRecipe(db, { id, editor: false })

    return found === undefined
      ? page(reply, notFoundPage(contextFor(request), request.url), 404)
      : reply.redirect(`/r/${found.slug}`, 301)
  })

  app.get('/sitemap.xml', (_request, reply) => {
    const urls = [
      ...['/', '/privacy', '/terms'].map((address) => `<url><loc>${config.public_url}${address}</loc></url>`),
      ...listRecipes(db, { editor: false, copies: false, limit: 500 }).map(
        (entry) =>
          `<url><loc>${config.public_url}/r/${entry.slug}</loc><lastmod>${entry.updated_at.slice(0, 10)}</lastmod></url>`,
      ),
    ]

    return reply
      .type('application/xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
      )
  })

  app.get('/feed.xml', (_request, reply) => {
    const site = getSettings(db)
    const recipes = listRecipes(db, { editor: false, limit: 30 })
    const entries = recipes.map(
      (entry) =>
        `<entry><id>${config.public_url}/r/${entry.slug}</id><title>${escape(entry.title)}</title><link href="${config.public_url}/r/${entry.slug}"/><published>${entry.created_at}</published><updated>${entry.updated_at}</updated><summary>${escape(markdownText(entry.description))}</summary></entry>`,
    )

    return reply
      .type('application/atom+xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>${config.public_url}/</id><title>${escape(site.site_name)}</title><link href="${config.public_url}/"/><link rel="self" href="${config.public_url}/feed.xml"/><updated>${recipes[0]?.updated_at ?? new Date(0).toISOString()}</updated>${entries.join('')}</feed>`,
      )
  })

  app.get('/robots.txt', (_request, reply) =>
    reply
      .type('text/plain')
      .send(
        `User-agent: *\nDisallow: /app/\nDisallow: /api/auth/\nDisallow: /upload/\nSitemap: ${config.public_url}/sitemap.xml\n`,
      ),
  )

  app.get('/manifest.webmanifest', (_request, reply) => {
    const site = getSettings(db)
    const icons = iconVersion(db) ?? '0'

    return reply.type('application/manifest+json').send({
      name: site.site_name,
      short_name: site.site_name,
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#f7f3ea',
      theme_color: '#9a5b13',
      lang: site.default_lang,
      icons: [
        { src: `/icon-192.png?v=${icons}`, sizes: '192x192', type: 'image/png' },
        { src: `/icon-512.png?v=${icons}`, sizes: '512x512', type: 'image/png' },
        {
          src: `/icon-maskable-192.png?v=${icons}`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'maskable',
        },
        {
          src: `/icon-maskable-512.png?v=${icons}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
        { src: `/icon.svg?v=${icons}`, sizes: 'any', type: 'image/svg+xml' },
      ],
    })
  })

  app.get('/sw.js', (_request, reply) =>
    reply.type('text/javascript').header('cache-control', 'no-cache').send(worker),
  )

  app.get('/site.css', (_request, reply) =>
    reply.type('text/css; charset=utf-8').header('cache-control', 'public, max-age=3600').send(css),
  )

  const own = { version: '', made: new Map<string, Promise<Buffer>>() }
  const ownIcon = (name: string, { size, mask }: IconShape): Promise<Buffer> | undefined => {
    const current = iconVersion(db)
    const file = iconPath(config.data_dir)
    if (current === null || !existsSync(file)) return undefined
    if (own.version !== current) {
      own.version = current
      own.made.clear()
    }

    const made =
      own.made.get(name) ??
      (mask === undefined
        ? sharp(file).resize(size, size).png().toBuffer()
        : iconWithMargin(readFileSync(file), size, mask))
    own.made.set(name, made)

    return made
  }

  const builtInIcon = (name: string, { size, mask }: IconShape): Promise<Buffer> => {
    const drawn = sharp(icon).resize(size, size)
    const made =
      pngs.get(name) ??
      (mask === undefined ? drawn : drawn.flatten({ background: BUILT_IN_BACKGROUND })).png().toBuffer()
    pngs.set(name, made)

    return made
  }

  app.get('/icon.svg', async (_request, reply) => {
    const custom = await ownIcon('192', { size: 192 })
    const body =
      custom === undefined
        ? icon
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,${custom.toString('base64')}"/></svg>`

    return reply.type('image/svg+xml').header('cache-control', 'public, max-age=300').send(body)
  })

  app.get<{ Params: { name: string } }>('/icon-:name.png', async (request, reply) => {
    const { name } = request.params
    const shape = iconShapes.get(name)
    if (shape === undefined) return reply.code(404).send()

    return reply
      .type('image/png')
      .header('cache-control', 'public, max-age=300')
      .send(await (ownIcon(name, shape) ?? builtInIcon(name, shape)))
  })

  app.get('/logo.png', (_request, reply) => {
    const file = logoPath(config.data_dir)
    if (!existsSync(file)) return reply.code(404).send()

    return reply
      .type('image/png')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(createReadStream(file))
  })

  app.get<{ Params: { file: string } }>('/img/:file', (request, reply) => {
    const match = /^([a-z0-9]+)(-thumb)?\.jpg$/.exec(request.params.file)
    const file =
      match?.[1] === undefined ? undefined : imagePath(config.data_dir, match[1], match[2] ? 'thumb' : 'full')
    if (file === undefined || !existsSync(file)) return reply.code(404).send()

    return reply
      .type('image/jpeg')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(createReadStream(file))
  })
}
