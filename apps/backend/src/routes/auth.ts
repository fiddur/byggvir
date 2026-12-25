import type { DeviceLinkInfo, Me } from '@byggvir/shared'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { deviceLinkSchema, joinSchema, tokenInputSchema } from '@byggvir/shared/schemas'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { isoBase64URL } from '@simplewebauthn/server/helpers'
import { and, eq, gt, lt } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'

import type { Deps } from '../deps.ts'
import type { Opening } from '../services/accounts.ts'

import { knownTransports, relyingParty } from '../auth/webauthn.ts'
import { challenge, identity, passkey } from '../db/schema.ts'
import { bodyOf, cookie, fail, readCookie, signIn, signOut, viewerOf } from '../http.ts'
import {
  accountCount,
  accountOf,
  createAccount,
  createApiToken,
  credentialsOf,
  deleteApiToken,
  deletePasskey,
  openingByHash,
  openingFor,
  unlinkGoogle,
} from '../services/accounts.ts'
import { getChangelog } from '../services/changelog.ts'
import { accountForDeviceLink, createDeviceLink, spendDeviceLink } from '../services/device-link.ts'
import { googleClient, googleRedirectUri } from '../services/google.ts'
import { appsOf, deleteApp } from '../services/oauth.ts'
import { getSettings } from '../services/site.ts'
import { digestOf, newId } from '../tokens.ts'

const CHALLENGE_SECONDS = 600
const NONCE_COOKIE = 'byggvir_oauth'
const GOOGLE_AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo'

type Purpose = 'login' | 'add' | 'join' | 'link'

interface Minted {
  purpose: Purpose
  account_id?: string
  opening?: Opening
  name?: string
  nonce?: string
}

const registrationSchema = z.object({
  response: z.custom<RegistrationResponseJSON>((value) => typeof value === 'object'),
})
const authenticationSchema = z.object({
  response: z.custom<AuthenticationResponseJSON>((value) => typeof value === 'object' && value !== null),
})

const challengeIn = (clientDataJSON: unknown): string | undefined => {
  if (typeof clientDataJSON !== 'string') return undefined

  try {
    const parsed: unknown = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8'))

    return typeof parsed === 'object' &&
      parsed !== null &&
      'challenge' in parsed &&
      typeof parsed.challenge === 'string'
      ? parsed.challenge
      : undefined
  } catch {
    return undefined
  }
}

const googleProfile = (
  body: unknown,
): { subject: string; email: string | null; name: string | null } | undefined => {
  if (typeof body !== 'object' || body === null || !('sub' in body) || typeof body.sub !== 'string') {
    return undefined
  }

  const verified = 'email_verified' in body && body.email_verified === true
  const email = verified && 'email' in body && typeof body.email === 'string' ? body.email : null
  const name = 'name' in body && typeof body.name === 'string' ? body.name : null

  return { subject: body.sub, email, name }
}

export const registerAuthRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db, config, now } = deps
  const party = relyingParty(config.public_url, undefined)
  if (party === undefined) throw new Error(`PUBLIC_URL is not a usable origin: ${config.public_url}`)

  const mint = (value: string, minted: Minted): void => {
    const at = now()
    db.delete(challenge).where(lt(challenge.expires_at, at.toISOString())).run()
    db.insert(challenge)
      .values({
        challenge: value,
        purpose: minted.purpose,
        nonce: minted.nonce ?? null,
        account_id: minted.account_id ?? null,
        invite_token_hash: minted.opening?.token_hash ?? null,
        name: minted.name ?? null,
        expires_at: new Date(at.getTime() + CHALLENGE_SECONDS * 1000).toISOString(),
      })
      .run()
  }

  const spend = (value: string) => {
    const found = db
      .select()
      .from(challenge)
      .where(and(eq(challenge.challenge, value), gt(challenge.expires_at, now().toISOString())))
      .get()
    if (found !== undefined) db.delete(challenge).where(eq(challenge.challenge, value)).run()

    return found
  }

  app.get('/api/me', (request): Me => {
    const settings = getSettings(db)
    const viewer = viewerOf(request, deps)

    return {
      account: viewer?.account ?? null,
      needs_setup: accountCount(db) === 0,
      google_enabled: googleClient(deps) !== undefined,
      site_name: settings.site_name,
      langs: settings.langs,
      default_lang: settings.default_lang,
      changelog_unread: viewer === undefined ? 0 : getChangelog(db, viewer.account.id).unread,
    }
  })

  app.post('/api/auth/logout', (_request, reply) => {
    signOut(reply, deps)

    return { ok: true }
  })

  app.post('/api/auth/join/check', (request, reply) => {
    const body = bodyOf(z.object({ invite_token: z.string() }), request)
    const opening = body === undefined ? undefined : openingFor(deps, body.invite_token)
    if (opening === undefined) return fail(reply, 404, 'invite_invalid')

    return { role: opening.role }
  })

  const registrationOptions = async (accountId: string, name: string, exclude: { id: string }[]) =>
    generateRegistrationOptions({
      rpName: getSettings(db).site_name,
      rpID: party.id,
      userName: name,
      userDisplayName: name,
      userID: new TextEncoder().encode(accountId),
      attestationType: 'none',
      supportedAlgorithmIDs: [-8, -7, -257],
      excludeCredentials: exclude,
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    })

  app.post('/api/auth/passkey/join/options', async (request, reply) => {
    const body = bodyOf(joinSchema, request)
    const opening = body === undefined ? undefined : openingFor(deps, body.invite_token)
    if (body === undefined || opening === undefined) return fail(reply, 404, 'invite_invalid')

    const options = await registrationOptions(newId(), body.name, [])
    mint(options.challenge, { purpose: 'join', opening, name: body.name })

    return { options }
  })

  app.post('/api/auth/passkey/add/options', async (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')

    const held = db
      .select({ id: passkey.credential_id })
      .from(passkey)
      .where(eq(passkey.account_id, viewer.account.id))
      .all()
    const options = await registrationOptions(viewer.account.id, viewer.account.name, held)
    mint(options.challenge, { purpose: 'add', account_id: viewer.account.id })

    return { options }
  })

  app.post('/api/auth/passkey/register', async (request, reply) => {
    const body = bodyOf(registrationSchema, request)
    const sent = challengeIn(body?.response.response?.clientDataJSON)
    const spent = sent === undefined ? undefined : spend(sent)
    if (body === undefined || sent === undefined || spent === undefined) {
      return fail(reply, 400, 'challenge_invalid')
    }
    if (spent.purpose !== 'join' && spent.purpose !== 'add') return fail(reply, 400, 'challenge_invalid')

    let verified
    try {
      verified = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: sent,
        expectedOrigin: party.origin,
        expectedRPID: party.id,
        requireUserVerification: false,
      })
    } catch (failure) {
      request.log.info({ err: failure }, 'passkey registration rejected')

      return fail(reply, 400, 'passkey_rejected')
    }
    if (!verified.verified) return fail(reply, 400, 'passkey_rejected')

    const { credential } = verified.registrationInfo
    const at = now().toISOString()
    const viewer = viewerOf(request, deps)

    const accountId = db.transaction((tx) => {
      const owner =
        spent.purpose === 'add'
          ? viewer?.account.id === spent.account_id
            ? spent.account_id
            : undefined
          : (() => {
              const opening = openingByHash({ db, now }, spent.invite_token_hash)

              return opening === undefined
                ? undefined
                : createAccount(tx, { name: spent.name ?? 'Editor', email: null, opening, at })
            })()
      if (owner === undefined || owner === null) return undefined

      tx.insert(passkey)
        .values({
          id: newId(),
          account_id: owner,
          credential_id: credential.id,
          public_key: isoBase64URL.fromBuffer(credential.publicKey),
          counter: credential.counter,
          transports: knownTransports(credential.transports)?.join(',') ?? null,
          name: `Passkey ${at.slice(0, 10)}`,
          created_at: at,
        })
        .run()

      return owner
    })

    if (accountId === undefined) return fail(reply, 400, 'invite_invalid')
    if (spent.purpose === 'join') signIn(reply, deps, accountId)

    return { ok: true }
  })

  app.post('/api/auth/passkey/login/options', async () => {
    const options = await generateAuthenticationOptions({ rpID: party.id, userVerification: 'preferred' })
    mint(options.challenge, { purpose: 'login' })

    return { options }
  })

  app.post('/api/auth/passkey/login', async (request, reply) => {
    const body = bodyOf(authenticationSchema, request)
    const sent = challengeIn(body?.response.response?.clientDataJSON)
    const spent = sent === undefined ? undefined : spend(sent)
    if (body === undefined || sent === undefined || spent?.purpose !== 'login') {
      return fail(reply, 401, 'sign_in_failed')
    }

    const found = db.select().from(passkey).where(eq(passkey.credential_id, body.response.id)).get()
    if (found === undefined) return fail(reply, 401, 'sign_in_failed')

    let verified
    try {
      verified = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: sent,
        expectedOrigin: party.origin,
        expectedRPID: party.id,
        requireUserVerification: false,
        credential: {
          id: found.credential_id,
          publicKey: isoBase64URL.toBuffer(found.public_key),
          counter: found.counter,
          ...(found.transports === null ? {} : { transports: knownTransports(found.transports.split(',')) }),
        },
      })
    } catch (failure) {
      request.log.info({ err: failure }, 'passkey sign-in rejected')

      return fail(reply, 401, 'sign_in_failed')
    }
    if (!verified.verified) return fail(reply, 401, 'sign_in_failed')

    db.update(passkey)
      .set({ counter: verified.authenticationInfo.newCounter })
      .where(eq(passkey.id, found.id))
      .run()
    signIn(reply, deps, found.account_id)

    return { ok: true }
  })

  app.post('/api/auth/device-link', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')

    return reply.code(201).send(createDeviceLink(deps, viewer.account.id))
  })

  app.post('/api/auth/device-link/check', (request, reply): DeviceLinkInfo | FastifyReply => {
    const body = bodyOf(deviceLinkSchema, request)
    const target = body === undefined ? undefined : accountForDeviceLink(deps, body.token)
    if (target === undefined) return fail(reply, 404, 'device_link_invalid')

    return { name: target.name, already_signed_in: viewerOf(request, deps)?.account.id === target.id }
  })

  app.post('/api/auth/device-link/use', (request, reply) => {
    const body = bodyOf(deviceLinkSchema, request)
    const accountId = body === undefined ? undefined : spendDeviceLink(deps, body.token)
    if (accountId === undefined) return fail(reply, 404, 'device_link_invalid')
    signIn(reply, deps, accountId)

    return { ok: true }
  })

  const redirectUri = googleRedirectUri(deps)

  const back = (reply: FastifyReply, error?: string): FastifyReply =>
    reply.redirect(error === undefined ? '/app/' : `/app/login?error=${error}`)

  const toGoogle = (reply: FastifyReply, minted: Minted): FastifyReply => {
    const client = googleClient(deps)
    if (client === undefined) return back(reply, 'google_off')

    const state = randomBytes(32).toString('base64url')
    const nonce = randomBytes(32).toString('base64url')
    mint(state, { ...minted, nonce: digestOf(nonce) })
    void reply.header('set-cookie', cookie(NONCE_COOKIE, nonce, CHALLENGE_SECONDS, config.secure_cookies))

    const query = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    })

    return reply.redirect(`${GOOGLE_AUTHORIZE}?${query.toString()}`)
  }

  app.get<{ Querystring: { invite?: string; name?: string } }>('/api/auth/google/start', (request, reply) => {
    const { invite: token, name } = request.query
    if (token === undefined) return toGoogle(reply, { purpose: 'login' })

    const opening = openingFor(deps, token)
    if (opening === undefined) return back(reply, 'invite_invalid')

    return toGoogle(reply, {
      purpose: 'join',
      opening,
      ...(name === undefined ? {} : { name: name.slice(0, 100) }),
    })
  })

  app.get('/api/auth/google/link', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return back(reply, 'not_signed_in')

    return toGoogle(reply, { purpose: 'link', account_id: viewer.account.id })
  })

  const identify = async (code: string) => {
    const client = googleClient(deps)
    if (client === undefined) return undefined

    try {
      const exchanged = await deps.fetch(GOOGLE_TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: client.client_id,
          client_secret: client.client_secret,
        }),
        signal: AbortSignal.timeout(10_000),
      })
      const tokens: unknown = await exchanged.json()
      if (!exchanged.ok || typeof tokens !== 'object' || tokens === null || !('access_token' in tokens)) {
        return undefined
      }
      if (typeof tokens.access_token !== 'string') return undefined

      const answered = await deps.fetch(GOOGLE_USERINFO, {
        headers: { authorization: `Bearer ${tokens.access_token}`, accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      })

      return answered.ok ? googleProfile(await answered.json()) : undefined
    } catch {
      return undefined
    }
  }

  const finish = (
    request: FastifyRequest,
    spent: NonNullable<ReturnType<typeof spend>>,
    profile: NonNullable<ReturnType<typeof googleProfile>>,
  ): { account_id: string } | { error: string } => {
    const linked = db
      .select({ account_id: identity.account_id })
      .from(identity)
      .where(and(eq(identity.provider, 'google'), eq(identity.subject, profile.subject)))
      .get()
    const at = now().toISOString()
    const link = (tx: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db, accountId: string) =>
      tx
        .insert(identity)
        .values({
          provider: 'google',
          subject: profile.subject,
          account_id: accountId,
          email: profile.email,
          created_at: at,
        })
        .run()

    if (spent.purpose === 'login') {
      return linked !== undefined && accountOf(db, linked.account_id) !== undefined
        ? { account_id: linked.account_id }
        : { error: 'google_not_linked' }
    }

    if (linked !== undefined) {
      return spent.purpose === 'join' ? { account_id: linked.account_id } : { error: 'google_taken' }
    }

    if (spent.purpose === 'link') {
      const viewer = viewerOf(request, deps)
      if (viewer === undefined || viewer.account.id !== spent.account_id) return { error: 'not_signed_in' }
      link(db, viewer.account.id)

      return { account_id: viewer.account.id }
    }

    const made = db.transaction((tx) => {
      const opening = openingByHash({ db, now }, spent.invite_token_hash)
      const name = spent.name === null || spent.name.trim() === '' ? (profile.name ?? 'Editor') : spent.name
      const id =
        opening === undefined ? undefined : createAccount(tx, { name, email: profile.email, opening, at })
      if (id !== undefined) link(tx, id)

      return id
    })

    return made === undefined ? { error: 'invite_invalid' } : { account_id: made }
  }

  app.get<{ Querystring: { code?: string; state?: string } }>(
    '/api/auth/google/callback',
    async (request, reply) => {
      const { code, state } = request.query
      const spent = typeof state === 'string' ? spend(state) : undefined
      const nonce = readCookie(request.headers.cookie, NONCE_COOKIE)
      void reply.header('set-cookie', cookie(NONCE_COOKIE, '', 0, config.secure_cookies))

      if (
        typeof code !== 'string' ||
        spent === undefined ||
        nonce === undefined ||
        digestOf(nonce) !== spent.nonce
      ) {
        return back(reply, 'google_failed')
      }

      const profile = await identify(code)
      if (profile === undefined) return back(reply, 'google_failed')

      const outcome = finish(request, spent, profile)
      if ('error' in outcome) return back(reply, outcome.error)

      signIn(reply, deps, outcome.account_id)

      return reply.redirect(spent.purpose === 'link' ? '/app/settings' : '/app/')
    },
  )

  app.get('/api/credentials', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined) return fail(reply, 401, 'not_signed_in')

    return { ...credentialsOf(db, viewer.account.id), apps: appsOf(db, viewer.account.id) }
  })

  app.delete<{ Params: { id: string } }>('/api/credentials/apps/:id', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')
    if (!deleteApp(db, viewer.account.id, request.params.id)) return fail(reply, 404, 'not_found')

    return { ok: true }
  })

  app.delete<{ Params: { id: string } }>('/api/credentials/passkeys/:id', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')
    if (!deletePasskey(deps, viewer.account.id, request.params.id)) return fail(reply, 409, 'last_way_in')

    return { ok: true }
  })

  app.delete('/api/credentials/google', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')
    if (!unlinkGoogle(db, viewer.account.id)) return fail(reply, 409, 'last_way_in')

    return { ok: true }
  })

  app.post('/api/credentials/tokens', (request, reply) => {
    const viewer = viewerOf(request, deps)
    const body = bodyOf(tokenInputSchema, request)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')
    if (body === undefined) return fail(reply, 400, 'invalid')

    return { token: createApiToken(deps, viewer.account.id, body.name) }
  })

  app.delete<{ Params: { id: string } }>('/api/credentials/tokens/:id', (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined || viewer.via !== 'session') return fail(reply, 401, 'not_signed_in')
    if (!deleteApiToken(db, viewer.account.id, request.params.id)) return fail(reply, 404, 'not_found')

    return { ok: true }
  })
}
