import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import {
  allergenSchema,
  categoryInputSchema,
  categoryPatchSchema,
  changelogSeenSchema,
  foodInputSchema,
  foodPatchSchema,
  googleSettingsSchema,
  imageUploadInputSchema,
  importUrlSchema,
  ingredientCheckSchema,
  inviteInputSchema,
  ratingInputSchema,
  recipeInputSchema,
  recipePatchSchema,
  siteSettingsSchema,
} from '@byggvir/shared/schemas'
import { z } from 'zod'

import type { Deps } from '../deps.ts'
import type { Viewer } from '../http.ts'

import { bodyOf, fail, queryTexts, viewerOf } from '../http.ts'
import { createInvite, deleteAccount, deleteInvite, listAccounts, listInvites } from '../services/accounts.ts'
import { getChangelog, markChangelogSeen } from '../services/changelog.ts'
import {
  addFood,
  checkIngredients,
  checkNutrition,
  getFood,
  listFoods,
  updateFood,
} from '../services/foods.ts'
import { getGoogleSettings, removeGoogleSettings, setGoogleSettings } from '../services/google.ts'
import { createImageUpload, getImageUpload } from '../services/image-uploads.ts'
import { removeIcon, removeLogo, storeIcon, storeImage, storeLogo } from '../services/images.ts'
import { importFromUrl } from '../services/import-url.ts'
import {
  getNutritionFood,
  getNutritionImport,
  removeNutritionData,
  searchNutritionFoods,
  startNutritionImport,
} from '../services/nutrition-data.ts'
import {
  createRecipe,
  createVariation,
  deleteRecipe,
  getRecipe,
  listRecipes,
  listTags,
  rateRecipe,
  setRecipeImage,
  updateRecipe,
} from '../services/recipes.ts'
import { shareUrl } from '../services/share.ts'
import {
  createCategory,
  deleteCategory,
  getSettings,
  iconVersion,
  listCategories,
  logoUrl,
  setIconVersion,
  setLogoVersion,
  setSettings,
  updateCategory,
} from '../services/site.ts'

interface ListQuerystring {
  q?: unknown
  category?: unknown
  tag?: unknown
  free_from?: unknown
  limit?: string
  offset?: string
}

type Id = { Params: { id: string } }

export const registerApiRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db } = deps

  const editor = (request: FastifyRequest, reply: FastifyReply): Viewer | undefined => {
    const viewer = viewerOf(request, deps)
    if (viewer === undefined) void fail(reply, 401, 'not_signed_in')

    return viewer
  }

  const admin = (request: FastifyRequest, reply: FastifyReply): Viewer | undefined => {
    const viewer = editor(request, reply)
    if (viewer !== undefined && viewer.account.role !== 'admin') {
      void fail(reply, 403, 'admin_only')

      return undefined
    }

    return viewer
  }

  app.get<{ Querystring: ListQuerystring }>('/api/recipes', (request, reply) => {
    const { q, category, tag, limit, offset } = request.query
    const free_from = z.array(allergenSchema).safeParse(queryTexts(request.query.free_from))
    if (!free_from.success) return fail(reply, 400, 'invalid')

    return {
      recipes: listRecipes(db, {
        editor: viewerOf(request, deps) !== undefined,
        q: queryTexts(q).join(' '),
        category_slugs: queryTexts(category),
        tag_slugs: queryTexts(tag),
        free_from: free_from.data,
        ...(limit === undefined ? {} : { limit: Number(limit) || 200 }),
        ...(offset === undefined ? {} : { offset: Number(offset) || 0 }),
      }),
    }
  })

  app.get<Id>('/api/recipes/:id', (request, reply) => {
    const viewer = viewerOf(request, deps)
    const found = getRecipe(db, {
      id: request.params.id,
      editor: viewer !== undefined,
      ...(viewer === undefined ? {} : { account_id: viewer.account.id }),
    })

    if (found === undefined) return fail(reply, 404, 'not_found')

    return viewer === undefined || viewer.read_only ? found : { ...found, share_url: shareUrl(deps, found) }
  })

  app.post('/api/recipes', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(recipeInputSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    return reply.code(201).send(createRecipe(deps, body, viewer.account.id))
  })

  app.patch<Id>('/api/recipes/:id', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(recipePatchSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    return updateRecipe(deps, request.params.id, body, viewer.account.id) ?? fail(reply, 404, 'not_found')
  })

  app.delete<Id>('/api/recipes/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return deleteRecipe(deps, request.params.id) ? { ok: true } : fail(reply, 404, 'not_found')
  })

  app.post<Id>('/api/recipes/:id/variations', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(z.object({ title: z.string().trim().min(1).max(200) }), request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const made = createVariation(deps, request.params.id, body.title, viewer.account.id)

    return made === undefined ? fail(reply, 404, 'not_found') : reply.code(201).send(made)
  })

  app.put<Id>('/api/recipes/:id/rating', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(ratingInputSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    return rateRecipe(deps, request.params.id, viewer.account.id, body.score)
      ? { ok: true }
      : fail(reply, 404, 'not_found')
  })

  app.put<Id>('/api/recipes/:id/image', async (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const file = await request.file()
    if (file === undefined) return fail(reply, 400, 'invalid')

    const image_id = await storeImage(deps, await file.toBuffer(), viewer.account.id)
    if (image_id === undefined) return fail(reply, 415, 'image_unreadable')

    return setRecipeImage(deps, request.params.id, image_id) ? { image_id } : fail(reply, 404, 'not_found')
  })

  app.delete<Id>('/api/recipes/:id/image', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return setRecipeImage(deps, request.params.id, null) ? { ok: true } : fail(reply, 404, 'not_found')
  })

  app.post('/api/images', async (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const file = await request.file()
    if (file === undefined) return fail(reply, 400, 'invalid')

    const image_id = await storeImage(deps, await file.toBuffer(), viewer.account.id)

    return image_id === undefined ? fail(reply, 415, 'image_unreadable') : reply.code(201).send({ image_id })
  })

  app.post('/api/image-uploads', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(imageUploadInputSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const made = createImageUpload(deps, body, viewer.account.id)

    return made === undefined ? fail(reply, 404, 'not_found') : reply.code(201).send(made)
  })

  app.get<Id>('/api/image-uploads/:id', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    return getImageUpload(deps, request.params.id, viewer.account.id) ?? fail(reply, 404, 'not_found')
  })

  app.post('/api/import/url', async (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(importUrlSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const imported = await importFromUrl(deps, body.url, viewer.account.id)

    return 'error' in imported
      ? fail(reply, 422, imported.error)
      : reply.code(201).send({ recipe: imported.recipe, structured: imported.structured })
  })

  app.get<{ Querystring: { q?: unknown; limit?: string } }>('/api/nutrition/foods', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const limit = Math.min(Math.max(Number(request.query.limit) || 20, 1), 100)

    return { foods: searchNutritionFoods(db, queryTexts(request.query.q).join(' '), limit) }
  })

  app.get<Id>('/api/nutrition/foods/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return getNutritionFood(db, request.params.id) ?? fail(reply, 404, 'not_found')
  })

  app.get('/api/nutrition/import', (request, reply) =>
    editor(request, reply) === undefined ? reply : getNutritionImport(deps),
  )

  app.post('/api/nutrition/import', (request, reply) =>
    admin(request, reply) === undefined ? reply : reply.code(202).send(startNutritionImport(deps)),
  )

  app.delete('/api/nutrition/import', (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    return removeNutritionData(deps) ?? fail(reply, 409, 'import_running')
  })

  app.get<{ Querystring: { without_nutrition?: string } }>('/api/foods', (request, reply) =>
    editor(request, reply) === undefined
      ? reply
      : { foods: listFoods(db, { without_nutrition: request.query.without_nutrition === 'true' }) },
  )

  app.get<Id>('/api/foods/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return getFood(db, request.params.id) ?? fail(reply, 404, 'not_found')
  })

  app.post('/api/foods', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const body = bodyOf(foodInputSchema, request)

    return body === undefined ? fail(reply, 400, 'invalid') : addFood(db, body)
  })

  app.post('/api/foods/check', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const body = bodyOf(ingredientCheckSchema, request)

    return body === undefined
      ? fail(reply, 400, 'invalid')
      : { hints: checkIngredients(db, body), nutrition: checkNutrition(db, body) }
  })

  app.patch<Id>('/api/foods/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const body = bodyOf(foodPatchSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const changed = updateFood(db, request.params.id, body)
    if (changed === 'other_name') return fail(reply, 400, 'invalid')
    if (typeof changed === 'string') return fail(reply, 400, changed)

    return changed ?? fail(reply, 404, 'not_found')
  })

  app.get('/api/categories', () => ({ categories: listCategories(db) }))

  app.post('/api/categories', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const body = bodyOf(categoryInputSchema, request)

    return body === undefined ? fail(reply, 400, 'invalid') : reply.code(201).send(createCategory(db, body))
  })

  app.patch<Id>('/api/categories/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    const body = bodyOf(categoryPatchSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    return updateCategory(db, request.params.id, body) ?? fail(reply, 404, 'not_found')
  })

  app.delete<Id>('/api/categories/:id', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return deleteCategory(db, request.params.id) ? { ok: true } : fail(reply, 404, 'not_found')
  })

  app.get('/api/tags', (request) => ({ tags: listTags(db, viewerOf(request, deps) !== undefined) }))

  app.get('/api/settings', (request) => {
    const { contact_email, grotti_url, ...site } = getSettings(db)

    return {
      ...site,
      ...(viewerOf(request, deps)?.account.role === 'admin' ? { contact_email, grotti_url } : {}),
      logo_url: logoUrl(db),
      icon_url: iconVersion(db) === null ? null : `/icon-192.png?v=${iconVersion(db)}`,
    }
  })

  const adminSession = (request: FastifyRequest, reply: FastifyReply): Viewer | undefined => {
    const viewer = admin(request, reply)
    if (viewer !== undefined && viewer.via !== 'session') {
      void fail(reply, 403, 'session_only')

      return undefined
    }

    return viewer
  }

  app.get('/api/settings/google', (request, reply) =>
    adminSession(request, reply) === undefined ? reply : getGoogleSettings(deps),
  )

  app.put('/api/settings/google', (request, reply) => {
    if (adminSession(request, reply) === undefined) return reply

    const body = bodyOf(googleSettingsSchema, request)
    if (body === undefined) return fail(reply, 400, 'google_client_invalid')

    return setGoogleSettings(deps, body) ?? fail(reply, 400, 'google_secret_missing')
  })

  app.delete('/api/settings/google', (request, reply) => {
    if (adminSession(request, reply) === undefined) return reply
    if (!removeGoogleSettings(deps)) return fail(reply, 409, 'google_in_use')

    return getGoogleSettings(deps)
  })

  app.put('/api/settings/icon', async (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    const file = await request.file()
    if (file === undefined) return fail(reply, 400, 'invalid')
    if (!(await storeIcon(deps, await file.toBuffer()))) return fail(reply, 415, 'image_unreadable')

    setIconVersion(db, String(deps.now().getTime()))

    return { ok: true }
  })

  app.delete('/api/settings/icon', async (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    await removeIcon(deps)
    setIconVersion(db, '')

    return { ok: true }
  })

  app.put('/api/settings/logo', async (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    const file = await request.file()
    if (file === undefined) return fail(reply, 400, 'invalid')
    if (!(await storeLogo(deps, await file.toBuffer()))) return fail(reply, 415, 'image_unreadable')

    setLogoVersion(db, String(deps.now().getTime()))

    return { logo_url: logoUrl(db) }
  })

  app.delete('/api/settings/logo', async (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    await removeLogo(deps)
    setLogoVersion(db, '')

    return { ok: true }
  })

  app.patch('/api/settings', (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    const body = bodyOf(siteSettingsSchema.partial(), request)

    if (body === undefined) return fail(reply, 400, 'invalid')

    const used = body.langs ?? getSettings(db).langs
    if (body.default_lang !== undefined && !used.includes(body.default_lang)) {
      return fail(reply, 400, 'invalid')
    }

    return setSettings(db, body)
  })

  app.get('/api/changelog', (request, reply) => {
    const viewer = editor(request, reply)

    return viewer === undefined ? reply : getChangelog(db, viewer.account.id)
  })

  app.put('/api/changelog/seen', (request, reply) => {
    const viewer = editor(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(changelogSeenSchema, request)

    return body === undefined
      ? fail(reply, 400, 'invalid')
      : markChangelogSeen(db, viewer.account.id, body.id)
  })

  app.get('/api/accounts', (request, reply) => {
    if (editor(request, reply) === undefined) return reply

    return { accounts: listAccounts(db) }
  })

  app.delete<Id>('/api/accounts/:id', (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    return deleteAccount(deps, request.params.id) ? { ok: true } : fail(reply, 409, 'cannot_delete')
  })

  app.get('/api/invites', (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    return { invites: listInvites(db) }
  })

  app.post('/api/invites', (request, reply) => {
    const viewer = admin(request, reply)
    if (viewer === undefined) return reply

    const body = bodyOf(inviteInputSchema, request)
    if (body === undefined) return fail(reply, 400, 'invalid')

    const made = createInvite(deps, { ...body, created_by: viewer.account.id })

    return reply
      .code(201)
      .send({ ...made.invite, url: `${deps.config.public_url}/app/join?token=${made.token}` })
  })

  app.delete<Id>('/api/invites/:id', (request, reply) => {
    if (admin(request, reply) === undefined) return reply

    return deleteInvite(db, request.params.id) ? { ok: true } : fail(reply, 404, 'not_found')
  })
}
