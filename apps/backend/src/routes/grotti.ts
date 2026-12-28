import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { grottiAddSchema, grottiCompareSchema, grottiConnectSchema } from '@byggvir/shared/schemas'
import { z } from 'zod'

import type { Deps } from '../deps.ts'
import type { GrottiProblem } from '../services/grotti-client.ts'

import { bodyOf, fail, viewerOf } from '../http.ts'
import { problemOf } from '../services/grotti-client.ts'
import { disconnectGrotti, finishConnecting, getGrotti, startConnecting } from '../services/grotti.ts'
import { getRecipe } from '../services/recipes.ts'
import { addToList, compareRecipe, shoppingLists } from '../services/shopping.ts'

const statuses: Record<GrottiProblem, number> = {
  grotti_address: 400,
  grotti_address_closed: 400,
  grotti_needs_https: 400,
  grotti_not_connected: 409,
  grotti_sign_in_again: 409,
  grotti_not_allowed: 409,
  grotti_list_gone: 409,
  grotti_recipe_changed: 409,
  grotti_not_found: 502,
  grotti_no_answer: 502,
}

const text = z.string().max(2000).optional().catch(undefined)

const returnSchema = z.object({ state: text, code: text, iss: text, error: text })

export const registerGrottiRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db } = deps

  const person = (request: FastifyRequest, reply: FastifyReply): string | undefined => {
    const viewer = viewerOf(request, deps)
    if (viewer?.via === 'session') return viewer.account.id
    void (viewer === undefined ? fail(reply, 401, 'not_signed_in') : fail(reply, 403, 'session_only'))

    return undefined
  }

  const answering = async <Answer>(
    request: FastifyRequest,
    reply: FastifyReply,
    action: () => Promise<Answer>,
  ): Promise<Answer | FastifyReply> => {
    try {
      return await action()
    } catch (failure) {
      const code = problemOf(failure)
      if (code === undefined) throw failure
      request.log.info({ err: failure }, 'grotti could not be used')

      return fail(reply, statuses[code], code)
    }
  }

  app.get('/api/grotti', (request, reply) => {
    const account_id = person(request, reply)

    return account_id === undefined ? reply : getGrotti(db, account_id)
  })

  app.post('/api/grotti/connect', (request, reply) => {
    const account_id = person(request, reply)
    if (account_id === undefined) return reply

    const body = bodyOf(grottiConnectSchema, request)
    if (body === undefined) return fail(reply, 400, 'grotti_address')

    return answering(request, reply, () => startConnecting(deps, account_id, body))
  })

  app.get('/api/grotti/callback', async (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer?.via === 'token') return fail(reply, 403, 'session_only')

    const { outcome, back, failure } = await finishConnecting(
      deps,
      viewer?.account.id,
      returnSchema.parse(request.query),
    )
    if (failure !== undefined) request.log.info({ err: failure }, 'grotti was not connected')
    if (outcome === 'connected' && back !== null) return reply.redirect(`/r/${back}?grotti=connected`)

    const query = new URLSearchParams({ grotti: outcome, ...(back === null ? {} : { recipe: back }) })

    return reply.redirect(`/app/settings?${query.toString()}`)
  })

  app.delete('/api/grotti', (request, reply) => {
    const account_id = person(request, reply)
    if (account_id === undefined) return reply

    disconnectGrotti(deps, account_id)

    return { ok: true }
  })

  app.get('/api/grotti/lists', (request, reply) => {
    const account_id = person(request, reply)
    if (account_id === undefined) return reply

    return answering(request, reply, async () => ({ lists: await shoppingLists(deps, account_id) }))
  })

  app.post('/api/grotti/compare', (request, reply) => {
    const account_id = person(request, reply)
    if (account_id === undefined) return reply

    const body = bodyOf(grottiCompareSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const recipe = getRecipe(db, { id: body.recipe_id, editor: true })
    if (recipe === undefined) return fail(reply, 404, 'not_found')

    return answering(request, reply, () => compareRecipe(deps, account_id, recipe, body))
  })

  app.post('/api/grotti/add', (request, reply) => {
    const account_id = person(request, reply)
    if (account_id === undefined) return reply

    const body = bodyOf(grottiAddSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const recipe = getRecipe(db, { id: body.recipe_id, editor: true })
    if (recipe === undefined) return fail(reply, 404, 'not_found')

    return answering(request, reply, () => addToList(deps, account_id, recipe, body))
  })
}
