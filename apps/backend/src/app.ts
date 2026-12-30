import type { FastifyServerOptions } from 'fastify'

import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { Deps } from './deps.ts'

import { fail, hasDeadAppToken, sameOrigin, viewerOf } from './http.ts'
import { registerMcp } from './mcp.ts'
import { registerAndroidRoutes } from './routes/android.ts'
import { registerApiRoutes } from './routes/api.ts'
import { registerAuthRoutes } from './routes/auth.ts'
import { registerGrottiRoutes } from './routes/grotti.ts'
import { registerOauthRoutes } from './routes/oauth.ts'
import { registerPublicRoutes } from './routes/public.ts'
import { registerUploadRoutes } from './routes/uploads.ts'

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const TOKEN_ONLY = new Set(['/mcp', '/mcp/public', '/oauth/token', '/oauth/register', '/oauth/revoke'])

export const buildApp = (deps: Deps, { logger = false }: Pick<FastifyServerOptions, 'logger'> = {}) => {
  const app = Fastify({ logger, trustProxy: true, bodyLimit: 2_000_000 })

  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string', bodyLimit: 100_000 },
    (_request, body, done) => {
      done(null, Object.fromEntries(new URLSearchParams(String(body))))
    },
  )

  void app.register(multipart, { limits: { fileSize: 30_000_000, files: 1 } })

  app.addHook('onRequest', (request, reply, done) => {
    void reply.header('x-content-type-options', 'nosniff').header('referrer-policy', 'same-origin')

    const cookieAuthed = request.headers.authorization === undefined
    if (
      UNSAFE.has(request.method) &&
      !TOKEN_ONLY.has(request.url.split('?')[0] ?? '') &&
      !request.url.startsWith('/upload/') &&
      cookieAuthed &&
      !sameOrigin(request, deps)
    ) {
      void fail(reply, 403, 'cross_origin')

      return
    }

    if (hasDeadAppToken(request, deps)) {
      void fail(reply.header('www-authenticate', 'Bearer error="invalid_token"'), 401, 'invalid_token')

      return
    }

    done()
  })

  app.addHook('onSend', (request, reply, payload, done) => {
    const viewer = request.url.startsWith('/api/') ? viewerOf(request, deps) : undefined
    if (viewer?.via === 'session') {
      const cookieHeader = request.headers.cookie ?? ''
      const token = /byggvir_session=([^;]+)/.exec(cookieHeader)?.[1]
      const slid =
        token === undefined || reply.hasHeader('set-cookie') ? undefined : deps.sessions.slid(token)
      if (slid !== undefined) {
        void reply.header(
          'set-cookie',
          `byggvir_session=${slid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${deps.config.session_ttl_seconds}${deps.config.secure_cookies ? '; Secure' : ''}`,
        )
      }
    }

    done(null, payload)
  })

  app.get('/api/health', () => ({ ok: true, build: deps.config.build }))

  registerAndroidRoutes(app, deps)
  registerAuthRoutes(app, deps)
  registerOauthRoutes(app, deps)
  registerApiRoutes(app, deps)
  registerGrottiRoutes(app, deps)
  registerMcp(app, deps)
  registerUploadRoutes(app, deps)
  registerPublicRoutes(app, deps)

  const dist = deps.config.web_dist
  const shell = path.join(dist, 'index.html')

  if (existsSync(path.join(dist, 'assets'))) {
    void app.register(fastifyStatic, {
      root: path.join(dist, 'assets'),
      prefix: '/assets/',
      maxAge: '1h',
      decorateReply: false,
    })
  }

  const spa = existsSync(shell) ? readFileSync(shell, 'utf8') : undefined

  app.get('/app', (_request, reply) => reply.redirect('/app/'))
  app.get('/app/*', (_request, reply) =>
    spa === undefined
      ? reply.code(503).type('text/plain').send('The editor has not been built. Run pnpm build.')
      : reply.type('text/html; charset=utf-8').header('cache-control', 'no-cache').send(spa),
  )

  return app
}
