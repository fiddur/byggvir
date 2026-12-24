import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { pickLang } from '@byggvir/shared'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Deps } from '../deps.ts'
import type { Html } from '../public/html.ts'

import { fail } from '../http.ts'
import { cardPage, guarded } from '../public/card-page.ts'
import { html } from '../public/html.ts'
import { openImageUpload, receiveImageUpload } from '../services/image-uploads.ts'
import { getRecipe } from '../services/recipes.ts'
import { getSettings } from '../services/site.ts'

const UPLOAD_LIMIT = 30_000_000

const texts = {
  sv: {
    title: 'Ladda upp en bild',
    for_recipe: 'Bilden blir huvudbild för',
    loose: 'Bilden sparas så att din assistent kan använda den i ett recept.',
    pick: 'Välj bild',
    send: 'Ladda upp',
    busy: 'Laddar upp …',
    done: 'Bilden är uppladdad',
    done_text: 'Du kan stänga sidan och gå tillbaka till din assistent.',
    show: 'Visa receptet',
    failed: 'Det gick inte att ladda upp',
    link_expired: 'Länken har redan använts eller gått ut. Be din assistent om en ny.',
    image_unreadable: 'Bilden gick inte att läsa. Prova med en annan bild.',
    too_large: 'Bilden är för stor. Prova med en mindre bild.',
    invalid: 'Ingen bild kom med. Välj en bild och försök igen.',
    again: 'Försök igen',
  },
  en: {
    title: 'Upload a picture',
    for_recipe: 'The picture becomes the main picture of',
    loose: 'The picture is stored so that your assistant can use it in a recipe.',
    pick: 'Choose a picture',
    send: 'Upload',
    busy: 'Uploading …',
    done: 'The picture is uploaded',
    done_text: 'You can close this page and go back to your assistant.',
    show: 'Show the recipe',
    failed: 'Could not upload',
    link_expired: 'The link has already been used or has expired. Ask your assistant for a new one.',
    image_unreadable: 'The picture could not be read. Try another one.',
    too_large: 'The picture is too large. Try a smaller one.',
    invalid: 'No picture came along. Choose one and try again.',
    again: 'Try again',
  },
}

const statuses = { link_expired: 410, image_unreadable: 415, too_large: 413, invalid: 400 }

type Problem = keyof typeof statuses
type Upload = { Params: { token: string } }

const wantsPage = (request: FastifyRequest): boolean => (request.headers.accept ?? '').includes('text/html')

const sentBytes = async (request: FastifyRequest): Promise<Buffer | Problem> => {
  if (!request.isMultipart()) {
    return Buffer.isBuffer(request.body) && request.body.length > 0 ? request.body : 'invalid'
  }

  const file = await request.file()
  if (file === undefined) return 'invalid'

  const bytes = await file.toBuffer().catch(() => undefined)
  if (bytes === undefined) return 'too_large'

  return bytes.length > 0 ? bytes : 'invalid'
}

export const registerUploadRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { db, config } = deps
  const script = readFileSync(path.join(import.meta.dirname, '..', 'public', 'static', 'upload.js'), 'utf8')

  const show = (
    request: FastifyRequest,
    reply: FastifyReply,
    status: number,
    build: (say: (typeof texts)['sv']) => { title: string; body: Html },
  ): FastifyReply => {
    const site = getSettings(db)
    const lang = pickLang(request.headers['accept-language'], site.default_lang)
    const { title, body } = build(texts[lang])

    return guarded(reply)
      .code(status)
      .send(
        cardPage(
          lang,
          site.site_name,
          title,
          html`<h1>${title}</h1>
            ${body}`,
        ),
      )
  }

  const refuse = (request: FastifyRequest, reply: FastifyReply, problem: Problem): FastifyReply =>
    wantsPage(request)
      ? show(request, reply, statuses[problem], (say) => ({
          title: say.failed,
          body: html`<p>${say[problem]}</p>
            ${problem !== 'link_expired' && html`<p><a href="">${say.again}</a></p>`}`,
        }))
      : fail(reply, statuses[problem], problem)

  app.get('/upload.js', (_request, reply) =>
    reply.type('text/javascript; charset=utf-8').header('cache-control', 'no-cache').send(script),
  )

  void app.register((scope, _options, ready) => {
    scope.removeContentTypeParser('application/x-www-form-urlencoded')
    scope.addContentTypeParser(
      '*',
      { parseAs: 'buffer', bodyLimit: UPLOAD_LIMIT },
      (_request, body, done) => {
        done(null, body)
      },
    )

    scope.get<Upload>('/upload/:token', (request, reply) => {
      const upload = openImageUpload(deps, request.params.token)
      if (upload === undefined) return refuse(request, reply, 'link_expired')

      const recipe =
        upload.recipe_id === null ? undefined : getRecipe(db, { id: upload.recipe_id, editor: true })

      return show(request, reply, 200, (say) => ({
        title: say.title,
        body: html`<p>
            ${recipe === undefined ? say.loose : html`${say.for_recipe} <strong>${recipe.title}</strong>.`}
          </p>
          <form method="post" enctype="multipart/form-data">
            <input type="file" name="file" accept="image/*" aria-label="${say.pick}" required />
            <div class="actions">
              <button type="submit" class="allow" data-busy="${say.busy}">${say.send}</button>
            </div>
          </form>
          <script src="/upload.js" defer></script>`,
      }))
    })

    scope.route<Upload>({
      method: ['POST', 'PUT'],
      url: '/upload/:token',
      onRequest: (request, reply, done) => {
        if (openImageUpload(deps, request.params.token) === undefined) {
          void refuse(request, reply, 'link_expired')

          return
        }

        done()
      },
      handler: async (request, reply) => {
        const bytes = await sentBytes(request)
        if (typeof bytes === 'string') return refuse(request, reply, bytes)

        const stored = await receiveImageUpload(deps, request.params.token, bytes)
        if ('error' in stored) return refuse(request, reply, stored.error)

        const { image_id, recipe_id } = stored
        const recipe = recipe_id === null ? undefined : getRecipe(db, { id: recipe_id, editor: true })

        return wantsPage(request)
          ? show(request, reply, 201, (say) => ({
              title: say.done,
              body: html`<p>${say.done_text}</p>
                <img src="/img/${image_id}.jpg" alt="" />
                ${recipe !== undefined && html`<p><a href="/r/${recipe.slug}">${say.show}</a></p>`}`,
            }))
          : reply
              .code(201)
              .send({ image_id, recipe_id, image_url: `${config.public_url}/img/${image_id}.jpg` })
      },
    })

    ready()
  })
}
