import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import {
  allergenSchema,
  categoryInputSchema,
  changelogSeenSchema,
  foodInputSchema,
  foodPatchSchema,
  imageUploadInputSchema,
  ingredientCheckSchema,
  recipeInputSchema,
  recipePatchSchema,
} from '@byggvir/shared/schemas'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'

import type { Deps } from './deps.ts'
import type { Viewer } from './http.ts'
import type { FoodRefusal } from './services/foods.ts'

import { viewerOf } from './http.ts'
import { getChangelog, markChangelogSeen } from './services/changelog.ts'
import {
  addFood,
  checkIngredients,
  checkNutrition,
  getFood,
  listFoods,
  updateFood,
} from './services/foods.ts'
import { createImageUpload, getImageUpload } from './services/image-uploads.ts'
import { storeImage } from './services/images.ts'
import { importFromUrl, publicUrl } from './services/import-url.ts'
import {
  getNutritionFood,
  getNutritionImport,
  removeNutritionData,
  searchNutritionFoods,
  startNutritionImport,
} from './services/nutrition-data.ts'
import { SCOPES } from './services/oauth.ts'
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
} from './services/recipes.ts'
import { shareUrl } from './services/share.ts'
import { createCategory, listCategories } from './services/site.ts'

const reading = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const writing = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }

const answer = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
})
const refuse = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true })
const foodRefusals: Record<FoodRefusal, string> = {
  other_name: 'Only the case of the letters in a name can be changed.',
  unknown_source: 'No such food to take the values from.',
  loop: 'That food or recipe already builds on this one.',
  one_source:
    'A food has one source: give only one of nutrition_food_id, base_food_id, recipe_id and not_counted.',
}

const answerOr = (value: unknown, message: string) => (value === undefined ? refuse(message) : answer(value))

const ADMIN_ONLY = 'Only an admin can do this.'

const SIGN_IN =
  'This needs an editor. Connect to the /mcp address and sign in, or send an API token from Settings as "Authorization: Bearer <token>".'

export const buildMcpServer = (deps: Deps, viewer: Viewer | undefined): McpServer => {
  const { db, config } = deps
  const editor = viewer !== undefined
  const server = new McpServer({ name: 'byggvir', version: '0.1.0' })
  const registerTool: McpServer['registerTool'] = (name, about, handler) => {
    const tool = server.registerTool(name, about, handler)
    if (viewer?.read_only === true && about.annotations?.readOnlyHint !== true) tool.remove()

    return tool
  }
  const linked = <Value extends { slug: string }>(recipe: Value) => ({
    ...recipe,
    url: `${config.public_url}/r/${recipe.slug}`,
  })
  const storeFromUrl = async (
    url: string,
    accountId: string,
  ): Promise<{ image_id: string } | { refusal: string }> => {
    const checked = await publicUrl(url)
    if (checked === undefined) return { refusal: 'That address cannot be fetched.' }

    try {
      const response = await deps.fetch(checked, { signal: AbortSignal.timeout(20_000) })
      const image_id = response.ok
        ? await storeImage(deps, Buffer.from(await response.arrayBuffer()), accountId)
        : undefined

      return image_id === undefined ? { refusal: 'The picture could not be read.' } : { image_id }
    } catch {
      return { refusal: 'The picture could not be fetched.' }
    }
  }

  registerTool(
    'search_recipes',
    {
      description:
        'List recipes, newest first, optionally filtered by free text, category slugs and tag slugs. A recipe must match every word and every slug given. Without a token only public recipes are returned. The same as GET /api/recipes.',
      inputSchema: {
        q: z
          .string()
          .max(100)
          .optional()
          .describe('Words to look for in title, description, ingredients, tags and categories'),
        category: z
          .union([z.string(), z.array(z.string()).max(20)])
          .optional()
          .describe('Category slug, or several'),
        tag: z
          .union([z.string(), z.array(z.string()).max(20)])
          .optional()
          .describe('Tag slug, or several'),
        free_from: z
          .array(allergenSchema)
          .optional()
          .describe(
            'Only recipes where every ingredient has been assessed and none contains these allergens. Use this for allergies, not tags. Gluten-free here is relaxed and not for celiac disease: ordinary oats, soy sauce and malt extract are not counted as gluten. Say so whenever you call a recipe gluten-free.',
          ),
        limit: z.number().int().min(1).max(500).optional(),
      },
      annotations: reading,
    },
    ({ q, category, tag, free_from, limit }) =>
      answer(
        listRecipes(db, {
          editor,
          ...(q === undefined ? {} : { q }),
          category_slugs: [category ?? []].flat(),
          tag_slugs: [tag ?? []].flat(),
          free_from: free_from ?? [],
          ...(limit === undefined ? {} : { limit }),
        }).map(linked),
      ),
  )

  registerTool(
    'get_recipe',
    {
      description:
        'One whole recipe by id or slug: ingredients as structured rows, steps, categories, tags, base recipe and variations. g_per_dl is what 1 dl of the food usually weighs, when known. allergens is what the recipe contains, worked out from its ingredients. free_from is what it is free from, and is empty as long as any ingredient has allergens_assessed false; never call a recipe free from anything else. Traces are not covered. Gluten-free here is relaxed and not for celiac disease: ordinary oats, soy sauce and malt extract are not counted as gluten. Say so whenever you call a recipe gluten-free. nutrition is worked out from the ingredients, per 100 g and per portion, or null when nothing can be counted: state is complete, nearly (under 2 % of the weight lacks values), at_least (up to 10 %, so the numbers are a minimum) or incomplete (not shown to visitors), missing names the ingredients without values or without a weight, and at_least lists the nutrients that some ingredient lacks. finished_weight_g, when set, is the weight used for per 100 g. For editors share_url is the link to give someone: for a private recipe or a draft it carries a key that lets anyone with the link read it. The same as GET /api/recipes/:id.',
      inputSchema: { id: z.string().optional(), slug: z.string().optional() },
      annotations: reading,
    },
    ({ id, slug }) => {
      const found = getRecipe(db, {
        ...(id === undefined ? {} : { id }),
        ...(slug === undefined ? {} : { slug }),
        editor,
        ...(viewer === undefined ? {} : { account_id: viewer.account.id }),
      })

      if (found === undefined) return refuse('No such recipe.')

      return answer({
        ...linked(found),
        ...(editor && !viewer.read_only ? { share_url: shareUrl(deps, found) } : {}),
      })
    },
  )

  registerTool(
    'list_categories',
    {
      description: 'All categories with their slugs. The same as GET /api/categories.',
      annotations: reading,
    },
    () => answer(listCategories(db)),
  )

  registerTool(
    'list_tags',
    {
      description: 'All tags with how many recipes carry each. The same as GET /api/tags.',
      annotations: reading,
    },
    () => answer(listTags(db, editor)),
  )

  registerTool(
    'list_foods',
    {
      description:
        'All foods used as ingredients. g_per_dl and g_per_piece are the weights used to turn volumes and pieces into grams, allergens what the food contains, each with where it comes from: own (set here), base (from the food it builds on), built_in, or null when unknown; with allergens_source null the list may be incomplete. nutrition_source says where the nutrition values come from: nutrition_food (a linked food in the local nutrition copy), base_food, own (typed values only), built_in (matched by name), not_counted, or null when the food has none. With null, nutrition_suggestions holds the closest foods in the nutrition copy, which may well be wrong. without_nutrition lists only those foods. The same as GET /api/foods.',
      inputSchema: { without_nutrition: z.boolean().optional() },
      annotations: reading,
    },
    (filter) => (viewer === undefined ? refuse(SIGN_IN) : answer(listFoods(db, filter))),
  )

  registerTool(
    'get_food',
    {
      description:
        'One food with the fields of list_foods and its nutrition values per 100 g: nutrition is what is used, after following the source, any food it builds on and the recipe it is made with (recipe), and nutrition_own the values typed for this food, which win. Keyed by nutrient id; energy in kJ and kcal, the rest in g, mg or µg as in get_nutrition_food. The same as GET /api/foods/:id.',
      inputSchema: { id: z.string().min(1).max(40) },
      annotations: reading,
    },
    ({ id }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return answerOr(getFood(db, id), 'No such food.')
    },
  )

  registerTool(
    'update_food',
    {
      description:
        'Change a food for every recipe that uses it: what 1 dl or one piece weighs, which allergens it contains, whether its name has capital letters, and where its nutrition values come from. A food has one source: nutrition_food_id (a food from search_nutrition_foods), base_food_id (another food here that it builds on), recipe_id (a recipe here that it is made with, such as surdeg with the recipe Rågsurdeg; then "1 sats" of it weighs the whole recipe and "2 portioner" two of its portions), own values only, or not_counted. Values in nutrition are per 100 g and win over the source. Link a food only when it is clearly the same thing, and leave doubtful ones for a person. What is left out is kept. A recipe row that states both measures keeps its own weight. Set allergens only from what the person or the label says, and never guess: recipes are shown as free from an allergen based on it. The same as PATCH /api/foods/:id.',
      inputSchema: { id: z.string(), ...foodPatchSchema.shape },
      annotations: { ...writing, idempotentHint: true },
    },
    ({ id, ...patch }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const changed = updateFood(db, id, patch)
      if (typeof changed === 'string') return refuse(foodRefusals[changed])

      return changed === undefined ? refuse('No such food.') : answer(changed)
    },
  )

  registerTool(
    'add_food',
    {
      description:
        'Confirm that a food name is spelled as intended, so that editors are no longer asked about it, and optionally set what 1 dl of it weighs. Adds the food when it is missing. The same as POST /api/foods.',
      inputSchema: foodInputSchema.shape,
      annotations: { ...writing, idempotentHint: true },
    },
    (input) => (viewer === undefined ? refuse(SIGN_IN) : answer(addFood(db, input))),
  )

  registerTool(
    'check_ingredients',
    {
      description:
        'Check ingredient lines before saving them. An unknown name becomes a new food, so this gives a hint for each line that looks misspelled (suggestion, and corrected with the whole line put right), has a food not seen before (is_new) or is measured by volume without a known weight (needs_weight). Lines with nothing to say are left out; row is the index in the list, from 0. nutrition tells what the recipe page would show for these lines (see get_recipe; give servings and finished_weight_g for the per portion values), and gaps names each food without nutrition values, with the closest food in the nutrition copy as a suggestion that may be wrong, or without a weight per piece; recipe is a recipe with the same name that the food could be made with (update_food recipe_id), and inside the foods without values in the recipe it is already made with. available is false when no nutrition data has been fetched. Changes nothing. The same as POST /api/foods/check.',
      inputSchema: ingredientCheckSchema.shape,
      annotations: reading,
    },
    (input) =>
      viewer === undefined
        ? refuse(SIGN_IN)
        : answer({ hints: checkIngredients(db, input), nutrition: checkNutrition(db, input) }),
  )

  registerTool(
    'create_recipe',
    {
      description:
        'Create a recipe. Ingredients are lines of text such as "2 dl vetemjöl, siktat"; amount, unit and food are parsed from the line unless given. A line starting with # is a section heading. When the source gives both weight and volume, write both, as in "420 g sirap, 3 dl": that pair then decides how the row is converted. Categories and tags are given by name and created when missing. The same as POST /api/recipes.',
      inputSchema: recipeInputSchema.shape,
      annotations: writing,
    },
    (input) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return answer(linked(createRecipe(deps, recipeInputSchema.parse(input), viewer.account.id)))
    },
  )

  registerTool(
    'update_recipe',
    {
      description:
        'Change a recipe. Only the fields given are changed. When ingredients or steps are given they replace the whole list: send every row, with its id to keep an existing row. The same as PATCH /api/recipes/:id.',
      inputSchema: { id: z.string(), ...recipePatchSchema.shape },
      annotations: { ...writing, idempotentHint: true },
    },
    ({ id, ...patch }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const changed = updateRecipe(deps, id, recipePatchSchema.parse(patch), viewer.account.id)

      return changed === undefined ? refuse('No such recipe.') : answer(linked(changed))
    },
  )

  registerTool(
    'delete_recipe',
    {
      description:
        'Remove a recipe from the collection. It is kept in the database and can be restored. The same as DELETE /api/recipes/:id.',
      inputSchema: { id: z.string() },
      annotations: { ...writing, destructiveHint: true, idempotentHint: true },
    },
    ({ id }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return deleteRecipe(deps, id) ? answer({ ok: true }) : refuse('No such recipe.')
    },
  )

  registerTool(
    'create_variation',
    {
      description:
        'Start a variation of a recipe: a draft copy that points at its base, with every ingredient and step linked to the row it came from. Change it with update_recipe. The same as POST /api/recipes/:id/variations.',
      inputSchema: { base_id: z.string(), title: z.string().min(1).max(200) },
      annotations: writing,
    },
    ({ base_id, title }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const made = createVariation(deps, base_id, title, viewer.account.id)

      return made === undefined ? refuse('No such recipe.') : answer(linked(made))
    },
  )

  registerTool(
    'rate_recipe',
    {
      description:
        'Set your rating of a recipe from 1 to 5, or null to remove it. The same as PUT /api/recipes/:id/rating.',
      inputSchema: { id: z.string(), score: z.number().int().min(1).max(5).nullable() },
      annotations: { ...writing, idempotentHint: true },
    },
    ({ id, score }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return rateRecipe(deps, id, viewer.account.id, score) ? answer({ ok: true }) : refuse('No such recipe.')
    },
  )

  registerTool(
    'import_recipe_from_url',
    {
      description:
        'Fetch a recipe page from the Byggvir server and save it as a draft with a full copy of the page and its picture. Use this first for any recipe URL, also for sites that refuse AI agents. When the page carries schema.org Recipe data (structured: true) the draft is already filled in. Either way the answer includes page_text, the readable text of the page: compare it with the draft and repair it with update_recipe (ingredient sections, step breaks, servings, a translated or tidied title). The source is credited from source_url. The same as POST /api/import/url.',
      inputSchema: { url: z.url() },
      annotations: { ...writing, openWorldHint: true },
    },
    async ({ url }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const imported = await importFromUrl(deps, url, viewer.account.id)

      return 'error' in imported
        ? refuse('The page could not be fetched from the server.')
        : answer({ ...imported, recipe: linked(imported.recipe) })
    },
  )

  registerTool(
    'set_recipe_image_from_url',
    {
      description:
        'Fetch a picture from a URL, store a JPEG copy without location data, and make it the picture of a recipe. For a picture that is not on the web, use create_image_upload.',
      inputSchema: { id: z.string(), url: z.url() },
      annotations: { ...writing, idempotentHint: true, openWorldHint: true },
    },
    async ({ id, url }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const stored = await storeFromUrl(url, viewer.account.id)
      if ('refusal' in stored) return refuse(stored.refusal)

      return setRecipeImage(deps, id, stored.image_id) ? answer(stored) : refuse('No such recipe.')
    },
  )

  registerTool(
    'store_image_from_url',
    {
      description:
        'Fetch a picture from a URL and store a JPEG copy without location data, without showing it anywhere yet. Give the image_id that comes back in image_ids of a step in create_recipe or update_recipe to show it with that step. For a picture that is not on the web, use create_image_upload. The same as POST /api/images, which takes a file.',
      inputSchema: { url: z.url() },
      annotations: { ...writing, openWorldHint: true },
    },
    async ({ url }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const stored = await storeFromUrl(url, viewer.account.id)

      return 'refusal' in stored ? refuse(stored.refusal) : answer(stored)
    },
  )

  registerTool(
    'create_image_upload',
    {
      description:
        'Make a link for uploading one picture that is not on the web, such as a photo on a phone or a file you have. It works once, within an hour, and needs no sign-in. If you have the file and can reach the network, send it yourself: curl -T photo.jpg "<url>" answers with the image_id. Otherwise give the link to the person: it opens a page where they choose the picture; when they say it is done, get_image_upload gives the image_id. With recipe_id the picture becomes the main picture of that recipe at once. Without it, give the image_id in image_ids of a step in create_recipe or update_recipe. Make one link per picture. Never send the picture as text through a tool. The same as POST /api/image-uploads.',
      inputSchema: imageUploadInputSchema.shape,
      annotations: writing,
    },
    (input) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const made = createImageUpload(deps, input, viewer.account.id)

      return made === undefined ? refuse('No such recipe.') : answer(made)
    },
  )

  registerTool(
    'get_image_upload',
    {
      description:
        'Whether a picture has arrived through a link from create_image_upload: status is waiting, done or expired, and image_id is set when done. Only your own links. The same as GET /api/image-uploads/:id.',
      inputSchema: { upload_id: z.string() },
      annotations: reading,
    },
    ({ upload_id }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      const found = getImageUpload(deps, upload_id, viewer.account.id)

      return found === undefined ? refuse('No such upload link.') : answer(found)
    },
  )

  registerTool(
    'create_category',
    {
      description: 'Create a category. The same as POST /api/categories.',
      inputSchema: categoryInputSchema.shape,
      annotations: writing,
    },
    (input) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return answer(createCategory(db, categoryInputSchema.parse(input)))
    },
  )

  registerTool(
    'search_nutrition_foods',
    {
      description:
        "Search the local copy of Livsmedelsverket's food database by Swedish or English name. Every word must be in the name. Best matches first, with energy, fat, carbohydrate and protein per 100 g. Empty until an admin has fetched the copy. The same as GET /api/nutrition/foods.",
      inputSchema: {
        q: z.string().min(1).max(100).describe('Words in the food name, such as "smör" or "wheat flour"'),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: reading,
    },
    ({ q, limit }) =>
      viewer === undefined ? refuse(SIGN_IN) : answer(searchNutritionFoods(db, q, limit ?? 20)),
  )

  registerTool(
    'get_nutrition_food',
    {
      description:
        'One food from the local nutrition copy with every value per 100 g of the edible part, keyed by nutrient id (energy_kcal, fat, vitamin_c and so on). Energy is in kJ and kcal, the rest in g, mg or µg. waste_percent is the share that is peel, bone and the like. The same as GET /api/nutrition/foods/:id.',
      inputSchema: { id: z.string().min(1).max(40) },
      annotations: reading,
    },
    ({ id }) => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return answerOr(getNutritionFood(db, id), 'No such food.')
    },
  )

  registerTool(
    'get_nutrition_import',
    {
      description:
        "Whether the local copy of Livsmedelsverket's food database has been fetched, how far a running fetch has come and how many foods the copy holds. The same as GET /api/nutrition/import.",
      annotations: reading,
    },
    () => (viewer === undefined ? refuse(SIGN_IN) : answer(getNutritionImport(deps))),
  )

  registerTool(
    'start_nutrition_import',
    {
      description:
        "Admin only. Fetch or refresh the local copy of Livsmedelsverket's food database, about 2 600 foods. It runs in the background for a few minutes; follow it with get_nutrition_import. Starting again while it runs changes nothing. The same as POST /api/nutrition/import.",
      annotations: { ...writing, idempotentHint: true, openWorldHint: true },
    },
    () => {
      if (viewer === undefined) return refuse(SIGN_IN)

      return viewer.account.role === 'admin' ? answer(startNutritionImport(deps)) : refuse(ADMIN_ONLY)
    },
  )

  registerTool(
    'delete_nutrition_data',
    {
      description:
        "Admin only. Remove the local copy of Livsmedelsverket's food database. It can be fetched again. Refused while a fetch is running. The same as DELETE /api/nutrition/import.",
      annotations: { ...writing, destructiveHint: true, idempotentHint: true },
    },
    () => {
      if (viewer === undefined) return refuse(SIGN_IN)
      if (viewer.account.role !== 'admin') return refuse(ADMIN_ONLY)

      return answerOr(removeNutritionData(deps), 'A fetch is running. Try again when it has finished.')
    },
  )

  registerTool(
    'get_changelog',
    {
      description:
        'What has changed in Byggvir, newest first, in Swedish and English. is_new marks what you have not read yet. Reading this does not mark anything as read. The same as GET /api/changelog.',
      annotations: reading,
    },
    () => (viewer === undefined ? refuse(SIGN_IN) : answer(getChangelog(db, viewer.account.id))),
  )

  registerTool(
    'mark_changelog_seen',
    {
      description:
        'Mark the changelog as read up to and including an entry, which clears the counter in the app. Only when the user has been told the news or asks for it. The same as PUT /api/changelog/seen.',
      inputSchema: changelogSeenSchema.shape,
      annotations: { ...writing, idempotentHint: true },
    },
    ({ id }) =>
      viewer === undefined ? refuse(SIGN_IN) : answer(markChangelogSeen(db, viewer.account.id, id)),
  )

  return server
}

export const registerMcp = (app: FastifyInstance, deps: Deps): void => {
  const challenge = `Bearer resource_metadata="${deps.config.public_url}/.well-known/oauth-protected-resource", scope="${SCOPES.join(' ')}"`

  const serve = async (request: FastifyRequest, reply: FastifyReply, viewer: Viewer | undefined) => {
    const server = buildMcpServer(deps, viewer)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })

    reply.hijack()
    reply.raw.setHeader('access-control-allow-origin', '*')
    reply.raw.on('close', () => {
      void transport.close()
      void server.close()
    })

    await server.connect(transport)
    await transport.handleRequest(request.raw, reply.raw, request.body)
  }

  app.post('/mcp', async (request, reply) => {
    const viewer = viewerOf(request, deps)
    if (viewer?.via !== 'token') {
      const header =
        request.headers.authorization === undefined ? challenge : `${challenge}, error="invalid_token"`

      return reply
        .code(401)
        .header('www-authenticate', header)
        .header('access-control-allow-origin', '*')
        .header('access-control-expose-headers', 'www-authenticate')
        .send({ error: 'sign_in_required' })
    }

    return serve(request, reply, viewer)
  })

  app.post('/mcp/public', (request, reply) => serve(request, reply, undefined))

  const preflight = (_request: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(204)
      .header('access-control-allow-origin', '*')
      .header(
        'access-control-allow-headers',
        'authorization, content-type, accept, mcp-protocol-version, mcp-method, mcp-session-id',
      )
      .header('access-control-allow-methods', 'POST, OPTIONS')
      .send()
  const unsupported = { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null }

  for (const path of ['/mcp', '/mcp/public']) {
    app.options(path, preflight)
    app.get(path, (_request, reply) => reply.code(405).header('allow', 'POST').send(unsupported))
    app.delete(path, (_request, reply) => reply.code(405).header('allow', 'POST').send(unsupported))
  }
}
