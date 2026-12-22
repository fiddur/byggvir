import type { FastifyInstance, FastifyReply } from 'fastify'

import { pickLang } from '@byggvir/shared'

import type { Deps } from '../deps.ts'
import type { Asked } from '../services/oauth.ts'

import { viewerOf } from '../http.ts'
import { html } from '../public/html.ts'
import {
  checkRequest,
  exchangeCode,
  issueCode,
  metadataOf,
  openRequest,
  redirectBack,
  refreshTokens,
  registerClient,
  revokeToken,
  sealRequest,
} from '../services/oauth.ts'
import { getSettings } from '../services/site.ts'

const texts = {
  sv: {
    title: 'Ge åtkomst',
    wants: 'vill ansluta till',
    as: 'Du är inloggad som',
    can: 'Appen kommer att kunna läsa, skapa och ändra recept åt dig. Du kan när som helst ta bort åtkomsten under Inställningar.',
    back: 'Efter godkännande skickas du till',
    allow: 'Tillåt',
    deny: 'Neka',
    failed: 'Det gick inte att ansluta',
    unknown_client: 'Appen som försöker ansluta är inte känd här.',
    redirect_uri_mismatch: 'Appens returadress stämmer inte med den som är registrerad.',
    expired: 'Förfrågan har gått ut. Börja om från appen.',
  },
  en: {
    title: 'Grant access',
    wants: 'wants to connect to',
    as: 'You are signed in as',
    can: 'The app will be able to read, create and change recipes for you. You can remove the access at any time under Settings.',
    back: 'After approval you are sent to',
    allow: 'Allow',
    deny: 'Deny',
    failed: 'Could not connect',
    unknown_client: 'The app that is trying to connect is not known here.',
    redirect_uri_mismatch: 'The return address of the app does not match the one it registered.',
    expired: 'The request has expired. Start again from the app.',
  },
}

type Lang = keyof typeof texts

const style = `
  main.consent { max-width: 30rem; margin: 3rem auto; padding: 0 1.25rem; }
  .consent .card { border: 1px solid var(--line); border-radius: 14px; padding: 1.5rem; background: var(--surface); }
  .consent h1 { font-size: 1.4rem; margin: 0 0 1rem; }
  .consent .who { color: var(--quiet); }
  .consent .actions { display: flex; gap: 0.75rem; margin-top: 1.5rem; }
  .consent button { font: inherit; padding: 0.6rem 1.4rem; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: inherit; cursor: pointer; }
  .consent button.allow { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .consent code { word-break: break-all; }
`

const page = (lang: Lang, siteName: string, title: string, body: ReturnType<typeof html>): string =>
  html`<!doctype html>
    <html lang="${lang}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <meta name="color-scheme" content="light dark" />
        <title>${title} · ${siteName}</title>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/site.css" />
        <style>
          ${style}
        </style>
      </head>
      <body>
        <header class="top">
          <a class="brand" href="/"><img src="/icon.svg" alt="" width="28" height="28" />${siteName}</a>
        </header>
        <main class="consent"><div class="card">${body}</div></main>
      </body>
    </html>`.html

const guarded = (reply: FastifyReply): FastifyReply =>
  reply
    .type('text/html; charset=utf-8')
    .header('cache-control', 'no-store')
    .header('x-frame-options', 'DENY')
    .header('content-security-policy', "frame-ancestors 'none'")

const open = (reply: FastifyReply): FastifyReply =>
  reply.header('access-control-allow-origin', '*').header('cache-control', 'no-store')

const formOf = (body: unknown): Record<string, string | undefined> => {
  if (typeof body !== 'object' || body === null) return {}

  return Object.fromEntries(
    Object.entries(body).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

export const registerOauthRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db, config } = deps
  const metadata = metadataOf(config)
  const langOf = (accept: string | undefined): Lang => pickLang(accept, getSettings(db).default_lang)

  app.get('/.well-known/oauth-protected-resource', (_request, reply) => open(reply).send(metadata.resource))
  app.get('/.well-known/oauth-protected-resource/mcp', (_request, reply) =>
    open(reply).send(metadata.resource),
  )
  app.get('/.well-known/oauth-authorization-server', (_request, reply) => open(reply).send(metadata.server))
  app.get('/.well-known/oauth-authorization-server/mcp', (_request, reply) =>
    open(reply).send(metadata.server),
  )

  app.options('/oauth/register', (_request, reply) =>
    open(reply).header('access-control-allow-headers', 'content-type').code(204).send(),
  )
  app.options('/oauth/token', (_request, reply) =>
    open(reply).header('access-control-allow-headers', 'content-type').code(204).send(),
  )

  app.post('/oauth/register', (request, reply) => {
    const client = registerClient(deps, request.body)
    if (client === undefined) {
      return open(reply).code(400).send({ error: 'invalid_client_metadata' })
    }

    return open(reply)
      .code(201)
      .send({
        client_id: client.id,
        client_name: client.name,
        redirect_uris: client.redirect_uris,
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      })
  })

  app.get<{ Querystring: Record<string, string | undefined> }>('/oauth/authorize', async (request, reply) => {
    const lang = langOf(request.headers['accept-language'])
    const say = texts[lang]
    const site = getSettings(db)
    const checked = await checkRequest(deps, request.query)

    if (!checked.ok) {
      if (checked.redirect !== undefined) {
        return reply.redirect(
          redirectBack(config, checked.redirect.uri, { error: checked.error, state: checked.redirect.state }),
        )
      }
      const reason = checked.error === 'unknown_client' ? say.unknown_client : say.redirect_uri_mismatch

      return guarded(reply)
        .code(400)
        .send(
          page(
            lang,
            site.site_name,
            say.failed,
            html`<h1>${say.failed}</h1>
              <p>${reason}</p>`,
          ),
        )
    }

    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') {
      return reply.redirect(`/app/login?next=${encodeURIComponent(request.url)}`)
    }

    const { asked } = checked
    const body = html`<h1>${say.title}</h1>
      <p><strong>${asked.client_name}</strong> ${say.wants} <strong>${site.site_name}</strong>.</p>
      <p>${say.can}</p>
      <p class="who">
        ${say.as} ${viewer.account.name}. ${say.back} <code>${new URL(asked.redirect_uri).origin}</code>.
      </p>
      <form method="post" action="/oauth/authorize" class="actions">
        <input type="hidden" name="request" value="${sealRequest(config, asked, viewer.account.id)}" />
        <button type="submit" name="decision" value="allow" class="allow">${say.allow}</button>
        <button type="submit" name="decision" value="deny">${say.deny}</button>
      </form>`

    return guarded(reply).send(page(lang, site.site_name, say.title, body))
  })

  app.post('/oauth/authorize', (request, reply) => {
    const lang = langOf(request.headers['accept-language'])
    const say = texts[lang]
    const form = formOf(request.body)
    const viewer = viewerOf(request, deps)
    const asked: Asked | undefined =
      viewer?.via === 'session' && form.request !== undefined && request.headers.origin !== undefined
        ? openRequest(deps, form.request, viewer.account.id)
        : undefined

    if (viewer === undefined || asked === undefined) {
      return guarded(reply)
        .code(400)
        .send(
          page(
            lang,
            getSettings(db).site_name,
            say.failed,
            html`<h1>${say.failed}</h1>
              <p>${say.expired}</p>`,
          ),
        )
    }

    const values: Record<string, string | null> =
      form.decision === 'allow'
        ? { code: issueCode(deps, asked, viewer.account.id), state: asked.state }
        : { error: 'access_denied', state: asked.state }

    return reply.redirect(redirectBack(config, asked.redirect_uri, values), 303)
  })

  app.post('/oauth/token', (request, reply) => {
    const form = formOf(request.body)
    const tokens =
      form.grant_type === 'authorization_code'
        ? exchangeCode(deps, form)
        : form.grant_type === 'refresh_token'
          ? refreshTokens(deps, form)
          : undefined

    if (tokens === undefined) {
      const error =
        form.grant_type === 'authorization_code' || form.grant_type === 'refresh_token'
          ? 'invalid_grant'
          : 'unsupported_grant_type'

      return open(reply).code(400).send({ error })
    }

    return open(reply).header('pragma', 'no-cache').send(tokens)
  })

  app.post('/oauth/revoke', (request, reply) => {
    const { token } = formOf(request.body)
    if (token !== undefined) revokeToken(db, token)

    return open(reply).send({})
  })
}
