import { recipeInputSchema } from '@byggvir/shared/schemas'
import { describe, expect, it } from 'vitest'

import { buildApp } from './app.ts'
import { account } from './db/schema.ts'
import { createApiToken } from './services/accounts.ts'
import { listFoods, updateFood } from './services/foods.ts'
import { setGoogleSettings } from './services/google.ts'
import { createRecipe, updateRecipe } from './services/recipes.ts'
import { shareUrl } from './services/share.ts'
import { setSettings } from './services/site.ts'
import { testDeps } from './testing/harness.ts'

const seeded = () => {
  const deps = testDeps()
  createRecipe(
    deps,
    recipeInputSchema.parse({
      title: 'Kladdkaka',
      is_public: true,
      servings: 8,
      ingredients: [{ text: '100 g smör' }],
      steps: [{ text: 'Grädda.' }],
    }),
    null,
  )
  createRecipe(deps, recipeInputSchema.parse({ title: 'Hemlig', is_public: false }), null)

  return buildApp(deps)
}

const rpc = (method: string, params: Record<string, unknown>, url = '/mcp') => ({
  method: 'POST' as const,
  url,
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  payload: { jsonrpc: '2.0', id: 1, method, params },
})

describe('app', () => {
  it('serves a public recipe page with structured data', async () => {
    const app = seeded()
    const page = await app.inject({ url: '/r/kladdkaka', headers: { 'accept-language': 'sv' } })

    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('application/ld+json')
    expect(page.body).toContain('"@type":"Recipe"')
    expect(page.body).toContain('100 g')

    const json = await app.inject({ url: '/r/kladdkaka.json' })
    expect(json.json().ingredients[0].food).toBe('smör')
  })

  it('publishes detailed nutrition for other apps, with units and the weight of a portion', async () => {
    const deps = testDeps()
    const made = createRecipe(
      deps,
      recipeInputSchema.parse({
        title: 'Smörgröt',
        is_public: true,
        servings: 4,
        ingredients: [{ text: '100 g smör' }, { text: '300 g havregryn' }],
      }),
      null,
    )
    const give = (name: string, nutrition: Record<string, number>) => {
      const id = listFoods(deps.db).find((food) => food.name === name)?.id ?? ''
      updateFood(deps.db, id, { nutrition })
    }
    give('smör', { energy_kcal: 766, fat: 86.3, cholesterol: 220, vitamin_a: 896.2, vitamin_d: 0.4 })
    give('havregryn', { energy_kcal: 380, fat: 7, cholesterol: 0, vitamin_a: 0 })
    const app = buildApp(deps)
    const nutritionIn = async () => {
      const page = await app.inject({ url: '/r/smorgrot', headers: { 'accept-language': 'en' } })

      return JSON.parse(/ld\+json"\s*>(.*?)<\/script>/s.exec(page.body)?.[1] ?? '{}').nutrition
    }

    const json = (await app.inject({ url: '/r/smorgrot.json' })).json()
    expect(json).toMatchObject({
      format: 'byggvir-recipe',
      format_version: 1,
      url: 'http://localhost:3000/r/smorgrot',
      nutrition: {
        state: 'complete',
        weight_g: 400,
        portions: 4,
        portion_weight_g: 100,
        at_least: ['vitamin_d'],
        units: { energy_kcal: 'kcal', fat: 'g', cholesterol: 'mg', vitamin_a: 'µg', vitamin_d: 'µg' },
      },
    })
    expect(json).not.toHaveProperty('my_rating')
    expect(Object.keys(json.nutrition.units)).toEqual(Object.keys(json.nutrition.per_portion))

    expect(await nutritionIn()).toEqual({
      '@type': 'NutritionInformation',
      servingSize: '100 g',
      calories: '477 kcal',
      fatContent: '26.8 g',
      cholesterolContent: '55 mg',
      additionalProperty: [
        {
          '@type': 'PropertyValue',
          propertyID: 'vitamin_a',
          name: expect.any(String),
          value: 224,
          unitText: 'µg',
          unitCode: 'MC',
        },
        {
          '@type': 'PropertyValue',
          propertyID: 'vitamin_d',
          name: expect.any(String),
          minValue: 0.1,
          unitText: 'µg',
          unitCode: 'MC',
        },
      ],
    })

    updateRecipe(deps, made.id, { servings: null })
    expect(await nutritionIn()).toBeUndefined()
    expect((await app.inject({ url: '/r/smorgrot.json' })).json().nutrition).toMatchObject({
      portions: null,
      per_portion: null,
      portion_weight_g: null,
    })
  })

  it('puts "at least" before the amount in the nutrition table, per 100 g and per portion', async () => {
    const deps = testDeps()
    createRecipe(
      deps,
      recipeInputSchema.parse({
        title: 'Smörgröt',
        is_public: true,
        servings: 4,
        ingredients: [{ text: '100 g smör' }, { text: '300 g havregryn' }],
      }),
      null,
    )
    const give = (name: string, nutrition: Record<string, number>) => {
      const id = listFoods(deps.db).find((food) => food.name === name)?.id ?? ''
      updateFood(deps.db, id, { nutrition })
    }
    give('smör', { energy_kcal: 766, fat: 86.3, protein: 2 })
    give('havregryn', { energy_kcal: 380, fat: 7 })

    const page = await buildApp(deps).inject({ url: '/r/smorgrot', headers: { 'accept-language': 'en' } })

    expect(page.body).toContain('<td>at least 0.5\u00a0g</td><td>at least 0.5\u00a0g</td>')
    expect(page.body).toContain('<td>27\u00a0g</td><td>27\u00a0g</td>')
  })

  it('makes timers of the times in a step, or of its minutes when the text has none', async () => {
    const deps = testDeps()
    createRecipe(
      deps,
      recipeInputSchema.parse({
        title: 'Bröd "med" <råg>',
        is_public: true,
        steps: [
          { text: 'Vila 10 min <b>.\nGrädda 1 timme 25 minuter.', minutes: 100 },
          { text: 'Koka.', minutes: 90 },
          { text: 'Ät.' },
        ],
      }),
      null,
    )
    const { body } = await buildApp(deps).inject({ url: '/r/brod-med-rag' })

    expect([...body.matchAll(/data-seconds="(\d+)"/g)].map((match) => match[1])).toEqual([
      '600',
      '5100',
      '5400',
    ])
    expect(body).toContain('data-title="Bröd &quot;med&quot; &lt;råg&gt;"')
    expect(body).toContain('&lt;b&gt;.<br>')
  })

  it('shows the ingredients of a step with it, unless the step takes them all', async () => {
    const deps = testDeps()
    const ingredients = [{ text: '410 g honung' }, { text: '2 äggvita' }, { text: '1 dl socker' }]
    const make = (title: string, numbers: number[][]) =>
      createRecipe(
        deps,
        recipeInputSchema.parse({
          title,
          is_public: true,
          ingredients,
          steps: numbers.map((ingredient_numbers) => ({ text: 'Rör.', ingredient_numbers })),
        }),
        null,
      )
    make('Nougat', [[1, 3], [2, 3], []])
    make('Sallad', [[1, 2, 3], []])
    const app = buildApp(deps)
    const lines = async (slug: string) =>
      [
        ...(await app.inject({ url: `/r/${slug}` })).body.matchAll(/class="step-ingredients">(.*?)<\/p>/gs),
      ].map((match) =>
        (match[1] ?? '')
          .replaceAll(/<[^>]*>/g, '')
          .replaceAll(/\s+/g, ' ')
          .trim(),
      )

    const [first, second, ...rest] = await lines('nougat')
    expect(first).toMatch(/^410 g.* honung · socker$/)
    expect(second).toBe('2 äggvita · socker')
    expect(rest).toEqual([])
    expect(await lines('sallad')).toEqual([])
  })

  it('does not show private recipes to visitors', async () => {
    const app = seeded()

    expect((await app.inject({ url: '/r/hemlig' })).statusCode).toBe(404)
    expect((await app.inject({ url: '/' })).body).not.toContain('Hemlig')
    expect((await app.inject({ url: '/sitemap.xml' })).body).not.toContain('hemlig')
    expect((await app.inject({ url: '/api/recipes' })).body).not.toContain('Hemlig')
  })

  it('leads search engines past copies to their source, but lists adapted and own recipes', async () => {
    const deps = testDeps()
    const make = (title: string, more: Record<string, unknown> = {}) =>
      createRecipe(deps, recipeInputSchema.parse({ title, is_public: true, ...more }), null)
    const source = { source_url: 'https://example.org/kaka', source_name: 'Exempel' }
    make('Kopia', source)
    make('Bokkopia', { source_name: 'Stora <kakboken>' })
    make('Omgjord', { ...source, source_relation: 'adapted' })
    make('Egen')
    const app = buildApp(deps)
    const open = async (slug: string) => {
      const page = await app.inject({ url: `/r/${slug}`, headers: { 'accept-language': 'sv' } })
      const ld = JSON.parse(/ld\+json"\s*>(.*?)<\/script>/s.exec(page.body)?.[1] ?? '{}')

      return { page, ld, noindex: page.body.includes('<meta name="robots" content="noindex" />') }
    }

    const copy = await open('kopia')
    expect(copy.noindex).toBe(true)
    expect(copy.page.headers['x-robots-tag']).toBe('noindex')
    expect(copy.page.body).toContain(
      'Kopierat från <a href="https://example.org/kaka" rel="noopener">Exempel</a>',
    )
    expect(copy.page.body).toContain('rel="canonical" href="http://localhost:3000/r/kopia"')
    expect(copy.ld).toMatchObject({ sameAs: source.source_url, isBasedOn: [source.source_url] })
    expect((await app.inject({ url: '/r/kopia.json' })).headers['x-robots-tag']).toBe('noindex')

    const book = await open('bokkopia')
    expect(book.noindex).toBe(true)
    expect(book.ld.isBasedOn).toEqual([{ '@type': 'CreativeWork', name: 'Stora <kakboken>' }])
    expect(book.ld.sameAs).toBeUndefined()

    const adapted = await open('omgjord')
    expect(adapted.noindex).toBe(false)
    expect(adapted.page.headers['x-robots-tag']).toBeUndefined()
    expect(adapted.page.body).toContain('Ursprungligen från <a')
    expect(adapted.ld.isBasedOn).toEqual([source.source_url])
    expect(adapted.ld.sameAs).toBeUndefined()

    const own = await open('egen')
    expect(own.noindex).toBe(false)
    expect(own.page.body).not.toContain('class="source"')

    const { body: sitemap } = await app.inject({ url: '/sitemap.xml' })
    expect([...sitemap.matchAll(/\/r\/([a-z]+)/g)].map((match) => match[1]).toSorted()).toEqual([
      'egen',
      'omgjord',
    ])
    expect((await app.inject({ url: '/' })).body).toContain('Bokkopia')
  })

  it('opens a private recipe only for the holder of its own share link', async () => {
    const deps = testDeps()
    const make = (title: string, more: Record<string, unknown> = {}) =>
      createRecipe(deps, recipeInputSchema.parse({ title, ...more }), null)
    const secret = make('Hemlig sås')
    const other = make('Hemlig kaka')
    const variation = make('Hemlig variant', {
      variant_of: secret.id,
      ingredients: [{ text: '1 dl sås', sub_recipe_id: other.id }],
    })
    make('Hemlig avkomma', { variant_of: secret.id })
    const app = buildApp(deps)
    const pathOf = (recipe: typeof secret) => shareUrl(deps, recipe).replace(deps.config.public_url, '')
    const get = (url: string) => app.inject({ url, headers: { 'accept-language': 'sv' } })
    const key = pathOf(secret).split('?')[1] ?? ''

    const page = await get(pathOf(secret))
    expect(page.statusCode).toBe(200)
    expect(page.headers['x-robots-tag']).toBe('noindex')
    expect(page.body).toContain('du har fått länken')
    expect(page.body).toContain(`rel="canonical" href="http://localhost:3000/r/hemlig-sas?${key}"`)
    expect(page.body).not.toContain('class="share"')
    expect(page.body).not.toContain('Hemlig variant')
    expect(page.body).not.toContain('Hemlig avkomma')
    expect((await get(`/r/hemlig-sas.json?${key}`)).statusCode).toBe(200)

    const nested = await get(pathOf(variation))
    expect(nested.statusCode).toBe(200)
    expect(nested.body).not.toContain('hemlig-kaka')
    expect(nested.body).not.toContain('Hemlig sås')

    expect((await get('/r/hemlig-sas')).statusCode).toBe(404)
    expect((await get('/r/hemlig-sas?key=')).statusCode).toBe(404)
    expect((await get(`/r/hemlig-sas?${key}&${key}`)).statusCode).toBe(404)
    expect((await get(`/r/hemlig-kaka?${key}`)).statusCode).toBe(404)
    expect((await get(`/recipes?${key}`)).body).not.toContain('Hemlig')

    expect((await get(`${pathOf(secret)}&lang=en`)).headers.location).toBe(pathOf(secret))

    updateRecipe(deps, secret.id, { title: 'Ny sås' })
    expect((await get(pathOf(secret))).headers.location).toBe(`/r/ny-sas?${key}`)
    expect((await get('/r/hemlig-sas')).statusCode).toBe(404)

    updateRecipe(deps, secret.id, { is_public: true })
    expect(shareUrl(deps, { ...secret, slug: 'ny-sas', is_public: true })).not.toContain('key=')
    expect((await get(`/r/ny-sas?${key}`)).statusCode).toBe(200)
  })

  it('shows only the languages the site uses', async () => {
    const deps = testDeps()
    const app = buildApp(deps)
    const headers = { 'accept-language': 'en-GB,en;q=0.9', cookie: 'byggvir_lang=en' }
    const front = async () => (await app.inject({ url: '/', headers })).body

    expect(await front()).toContain('<html lang="en">')
    expect(await front()).toContain('lang=sv')

    setSettings(deps.db, { default_lang: 'sv' })
    expect(await front()).toContain('<html lang="sv">')
    expect(await front()).not.toContain('lang=en')
    expect((await app.inject('/api/me')).json()).toMatchObject({ langs: ['sv'], default_lang: 'sv' })

    setSettings(deps.db, { langs: ['sv', 'en'] })
    expect(await front()).toContain('<html lang="en">')
    expect((await app.inject({ url: '/', headers: { 'accept-language': 'de' } })).body).toContain(
      '<html lang="sv">',
    )

    setSettings(deps.db, { langs: ['en'] })
    expect((await app.inject({ url: '/', headers: { 'accept-language': 'sv' } })).body).toContain(
      '<html lang="en">',
    )
  })

  it('refuses a default language the site does not use', async () => {
    const deps = testDeps()
    deps.db.insert(account).values({ id: 'a', name: 'Ada', role: 'admin', created_at: '2026-12-22' }).run()
    const token = createApiToken(deps, 'a', 'test')
    const patch = (payload: Record<string, unknown>) =>
      buildApp(deps).inject({
        method: 'PATCH',
        url: '/api/settings',
        headers: { authorization: `Bearer ${token}` },
        payload,
      })

    expect((await patch({ langs: [] })).statusCode).toBe(400)
    expect((await patch({ langs: ['sv'], default_lang: 'en' })).statusCode).toBe(400)
    expect((await patch({ langs: ['en'], default_lang: 'en' })).json()).toMatchObject({ langs: ['en'] })
  })

  it('keeps the language redirect on this site', async () => {
    const moved = await seeded().inject({ url: '//example.org/?lang=en' })

    expect(moved.headers.location).toBe('/example.org/')
  })

  it('renders a description as markdown on its page and as words elsewhere', async () => {
    const deps = testDeps()
    const description = 'En **god** [kaka](/r/kaka) <b>x</b>\n\n![Bröd](/img/a.jpg)'
    createRecipe(deps, recipeInputSchema.parse({ title: 'Kaka', is_public: true, description }), null)
    const app = buildApp(deps)
    const { body } = await app.inject({ url: '/r/kaka' })

    expect(body).toContain('En <strong>god</strong> <a href="/r/kaka">kaka</a> &lt;b&gt;x&lt;/b&gt;')
    expect(body).toContain('<img src="/img/a.jpg" alt="Bröd" loading="lazy">')
    expect(body).toContain('name="description" content="En god kaka &lt;b&gt;x&lt;/b&gt;"')
    expect(body).not.toContain('"description":"En **')
    expect((await app.inject({ url: '/' })).body).toContain('class="card-text">En god kaka ')
    expect((await app.inject({ url: '/feed.xml' })).body).toContain('<summary>En god kaka ')
  })

  it('renders the introduction on the front page as markdown', async () => {
    const deps = testDeps()
    setSettings(deps.db, { intro: '# Hej\n\nEn **god** kaka <script>x</script>\n\n![Bröd](/img/a.jpg)' })
    const { body } = await buildApp(deps).inject({ url: '/' })

    expect(body).toContain('<h2>Hej</h2>')
    expect(body).toContain('<strong>god</strong>')
    expect(body).toContain('<img src="/img/a.jpg" alt="Bröd" loading="lazy">')
    expect(body).not.toContain('<script>x')
    expect(body).toContain('name="description" content="Hej En god kaka')
  })

  it('has privacy and terms pages that follow what the site uses', async () => {
    const deps = testDeps()
    const app = buildApp(deps)
    const read = async (url: string) => (await app.inject({ url, headers: { 'accept-language': 'en' } })).body

    const front = await read('/')
    expect(front).toContain('<a href="/privacy">Privacy</a>')
    expect(front).toContain('<a href="/terms">Terms</a>')
    expect((await app.inject({ url: '/privacy' })).body).toContain('<h1>Integritetspolicy</h1>')
    expect(await read('/terms')).toContain('<h1>Terms of service</h1>')

    const bare = await read('/privacy')
    expect(bare).toContain('Contact the person who invited you.')
    expect(bare).not.toContain('When you sign in with Google')
    expect(bare).not.toContain('<h2>Comments</h2>')

    setSettings(deps.db, {
      contact_name: 'Ada <b>',
      contact_email: 'ada@example.org',
      comments_url: 'https://comments.example.org',
      comments_site: 'recept',
    })
    setGoogleSettings(deps, { client_id: '1-a.apps.googleusercontent.com', client_secret: 'secret' })
    const full = await read('/privacy')
    expect(full).toContain('The site is run by Ada &lt;b&gt;.')
    const settings = await app.inject('/api/settings')
    for (const answer of [full, await read('/terms'), settings.body]) {
      expect(answer).not.toContain('ada@example.org')
      expect(answer).not.toContain('mailto:')
    }
    expect(full).toContain('show the email address')
    expect(full).toMatch(/<a href="[^"]+\/issues">GitHub<\/a>/)
    expect(settings.json()).not.toHaveProperty('contact_email')
    expect(full).toContain('When you sign in with Google')
    expect(full).toContain('comments.example.org')
  })

  it('puts the comment widget on public recipes once a comment server is set', async () => {
    const deps = testDeps()
    const made = createRecipe(deps, recipeInputSchema.parse({ title: 'Kladdkaka', is_public: true }), null)
    createRecipe(deps, recipeInputSchema.parse({ title: 'Utkast', is_public: true, is_draft: true }), null)
    const app = buildApp(deps)

    expect((await app.inject({ url: '/r/kladdkaka' })).body).not.toContain('id="oratorium"')

    setSettings(deps.db, { comments_url: 'https://comments.example.org/', comments_site: 'recept' })
    const { body } = await app.inject({ url: '/r/kladdkaka' })

    expect(body).toContain('src="https://comments.example.org/embed.js"')
    expect(body).toContain('data-site="recept"')
    expect(body).toContain(`data-page="${made.id}"`)

    setSettings(deps.db, { comments_site: '' })

    expect((await app.inject({ url: '/r/kladdkaka' })).body).not.toContain('id="oratorium"')
  })

  it('repeats recipes per category only when the front page cannot hold them all', async () => {
    const deps = testDeps()
    const add = (title: string) =>
      createRecipe(deps, recipeInputSchema.parse({ title, is_public: true, categories: ['Bröd'] }), null)
    const app = buildApp(deps)
    const front = async () => (await app.inject({ url: '/', headers: { 'accept-language': 'sv' } })).body
    const cards = (body: string) => body.split('class="card"').length - 1

    for (let count = 1; count <= 12; count += 1) add(`Limpa ${count}`)
    const small = await front()
    expect(cards(small)).toBe(12)
    expect(small).toMatch(/name="category"\s+value="brod"/)

    add('Limpa 13')
    const large = await front()
    expect(cards(large)).toBe(24)
    expect(large).toContain('href="/recipes"')
  })

  it('filters the front page on words, categories and tags together', async () => {
    const deps = testDeps()
    const add = (title: string, categories: string[], tags: string[], is_public = true) =>
      createRecipe(
        deps,
        recipeInputSchema.parse({ title, is_public, categories, tags, ingredients: [{ text: '2 dl Ägg' }] }),
        null,
      )
    add('Mandelbröd', ['Bakverk'], ['favorit'])
    add('Limpa', ['Bakverk'], ['eget'])
    add('Glögg', ['Drycker', 'Jul'], ['favorit', 'eget'])
    add('Hemligt bröd', ['Bakverk'], ['favorit', 'dolt'], false)
    const app = buildApp(deps)
    const front = async (search: string) =>
      (await app.inject({ url: `/${search}`, headers: { 'accept-language': 'sv' } })).body
    const titles = (body: string) =>
      [...body.matchAll(/class="card-title">([^<]*)/g)].map((match) => match[1]).toSorted()
    const box = (body: string, value: string) =>
      new RegExp(`value="${value}"([^>]*)/>`).exec(body)?.[1]?.trim()

    const tagged = await front('?tag=favorit')
    expect(titles(tagged)).toEqual(['Glögg', 'Mandelbröd'])
    expect(tagged).toContain('2 recept')
    expect(tagged).toContain('rel="canonical" href="http://localhost:3000/"')
    expect(box(tagged, 'favorit')).toBe('checked')
    expect(tagged).not.toContain('dolt')

    const both = await front('?tag=favorit&category=bakverk')
    expect(titles(both)).toEqual(['Mandelbröd'])
    expect(box(both, 'eget')).toBe('disabled')
    expect(titles(await front('?tag=favorit&tag=eget'))).toEqual(['Glögg'])

    expect(titles(await front('?q=%C3%84GG+limp'))).toEqual(['Limpa'])
    expect(titles(await front('?q=jul'))).toEqual(['Glögg'])
    expect(titles(await front('?q=finns+inte'))).toEqual([])
    expect(titles(await front('?tag=okand'))).toHaveLength(3)
  })

  it('filters on what a recipe is free from, never on tags or on unknown ingredients', async () => {
    const deps = testDeps()
    const add = (title: string, text: string, tags: string[] = []) =>
      createRecipe(
        deps,
        recipeInputSchema.parse({ title, is_public: true, tags, ingredients: [{ text }] }),
        null,
      )
    add('Bovetegröt', '2 dl bovete')
    add('Limpa', '5 dl vetemjöl', ['glutenfritt'])
    add('Buljong', '1 msk buljongpulver', ['glutenfritt'])
    const app = buildApp(deps)
    const front = async (search: string) =>
      (await app.inject({ url: `/${search}`, headers: { 'accept-language': 'sv' } })).body
    const titles = (body: string) =>
      [...body.matchAll(/class="card-title">([^<]*)/g)].map((match) => match[1]).toSorted()

    expect(titles(await front('?free_from=gluten'))).toEqual(['Bovetegröt'])
    expect(titles(await front('?q=glutenfritt'))).toEqual(['Bovetegröt'])
    expect(titles(await front('?q=glutenf'))).toEqual(['Bovetegröt'])
    expect(titles(await front('?q=sojaf'))).toEqual(['Bovetegröt', 'Limpa'])
    expect(titles(await front('?q=soja'))).toEqual([])
    const all = await front('')
    expect(all).toContain('name="free_from"')
    expect(all).not.toContain('name="tag"')

    const listed = await app.inject('/api/recipes?free_from=gluten&free_from=milk')
    expect(listed.json<{ recipes: { title: string }[] }>().recipes.map((entry) => entry.title)).toEqual([
      'Bovetegröt',
    ])
    expect((await app.inject('/api/recipes?free_from=nonsense')).statusCode).toBe(400)
    expect((await app.inject('/t/glutenfritt')).headers.location).toBe('/?free_from=gluten')

    const page = (await app.inject({ url: '/r/limpa', headers: { 'accept-language': 'sv' } })).body
    expect(page).toContain('<strong>gluten</strong> (vetemjöl)')
    expect(page).not.toContain('glutenfritt')
  })

  it('sends old search and tag addresses to the filters', async () => {
    const deps = testDeps()
    createRecipe(
      deps,
      recipeInputSchema.parse({ title: 'Limpa', is_public: true, tags: ['Råg & vete'] }),
      null,
    )
    const app = buildApp(deps)
    const target = async (url: string) => (await app.inject({ url })).headers.location

    expect(await target('/search?q=r%C3%A5g+%26+vete')).toBe('/?q=r%C3%A5g+%26+vete')
    expect(await target('/search')).toBe('/')
    expect(await target('/t/rag-vete')).toBe('/?tag=rag-vete')
    expect((await app.inject({ url: '/t/annat' })).statusCode).toBe(404)
  })

  it('takes several tags over the API', async () => {
    const deps = testDeps()
    const add = (title: string, tags: string[]) =>
      createRecipe(deps, recipeInputSchema.parse({ title, is_public: true, tags }), null)
    add('En', ['a'])
    add('Två', ['a', 'b'])
    const { recipes } = (await buildApp(deps).inject({ url: '/api/recipes?tag=a&tag=b' })).json()

    expect(recipes).toHaveLength(1)
    expect(recipes[0].title).toBe('Två')
  })

  it('refuses writes without a sign-in', async () => {
    const app = seeded()
    const made = await app.inject({
      method: 'POST',
      url: '/api/recipes',
      headers: { origin: 'http://localhost:3000' },
      payload: { title: 'Ny' },
    })

    expect(made.statusCode).toBe(401)
  })

  it('answers MCP reads for anyone and refuses MCP writes without a token', async () => {
    const app = seeded()

    const found = await app.inject(
      rpc('tools/call', { name: 'search_recipes', arguments: { q: 'kladd' } }, '/mcp/public'),
    )
    expect(found.statusCode).toBe(200)
    expect(found.body).toContain('Kladdkaka')
    expect(found.body).not.toContain('Hemlig')

    const refused = await app.inject(
      rpc('tools/call', { name: 'create_recipe', arguments: { title: 'Ny' } }, '/mcp/public'),
    )
    expect(refused.body).not.toContain('"slug"')

    const challenged = await app.inject(rpc('tools/list', {}))
    expect(challenged.statusCode).toBe(401)
    expect(challenged.headers['www-authenticate']).toContain(
      'resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource"',
    )
    expect((await app.inject({ url: '/api/recipes' })).json().recipes).toHaveLength(1)
  })

  it('lets a token holder create and change a recipe over MCP', async () => {
    const deps = testDeps()
    deps.db
      .insert(account)
      .values({
        id: 'a1',
        name: 'Agent owner',
        email: null,
        role: 'editor',
        created_at: deps.now().toISOString(),
      })
      .run()
    const token = createApiToken(deps, 'a1', 'assistant')
    const app = buildApp(deps)
    const call = (name: string, args: Record<string, unknown>) => {
      const request = rpc('tools/call', { name, arguments: args })

      return app.inject({ ...request, headers: { ...request.headers, authorization: `Bearer ${token}` } })
    }

    const made = await call('create_recipe', { title: 'Pannkakor', ingredients: [{ text: '3 ägg' }] })
    expect(made.body).toContain('pannkakor')

    const listed = await app.inject({ url: '/api/recipes', headers: { authorization: `Bearer ${token}` } })
    const [first] = listed.json().recipes
    expect(first.title).toBe('Pannkakor')

    const one = await app.inject({
      url: `/api/recipes/${first.id}`,
      headers: { authorization: `Bearer ${token}` },
    })
    expect(one.json().share_url).toBe(shareUrl(deps, first))
    expect((await call('get_recipe', { id: first.id })).body).toContain(shareUrl(deps, first))

    await call('update_recipe', { id: first.id, is_public: true, is_draft: false })
    const page = await app.inject({ url: '/r/pannkakor.json' })
    expect(page.statusCode).toBe(200)
    expect(page.json().ingredients[0]).toMatchObject({ amount: 3, food: 'ägg' })
  })

  it('lets editors read the nutrition copy and only admins fetch or remove it', async () => {
    const deps = testDeps({ fetch: () => new Promise(() => undefined) })
    for (const [id, role] of [
      ['e1', 'editor'],
      ['a2', 'admin'],
    ] as const) {
      deps.db
        .insert(account)
        .values({ id, name: role, email: null, role, created_at: deps.now().toISOString() })
        .run()
    }
    const editor = { authorization: `Bearer ${createApiToken(deps, 'e1', 'editor')}` }
    const admin = { authorization: `Bearer ${createApiToken(deps, 'a2', 'admin')}` }
    const app = buildApp(deps)
    const call = (name: string, headers: Record<string, string>) => {
      const request = rpc('tools/call', { name, arguments: {} })

      return app.inject({ ...request, headers: { ...request.headers, ...headers } })
    }

    expect((await app.inject({ url: '/api/nutrition/import' })).statusCode).toBe(401)
    expect((await app.inject({ url: '/api/nutrition/foods?q=sm%C3%B6r', headers: editor })).json()).toEqual({
      foods: [],
    })
    expect((await app.inject({ url: '/api/nutrition/foods/nope', headers: editor })).statusCode).toBe(404)
    expect((await app.inject({ url: '/api/nutrition/import', headers: editor })).json().state).toBe('never')

    const refused = await app.inject({ method: 'POST', url: '/api/nutrition/import', headers: editor })
    expect(refused.statusCode).toBe(403)
    expect((await call('start_nutrition_import', editor)).body).toContain('Only an admin')
    expect((await call('delete_nutrition_data', editor)).body).toContain('Only an admin')

    const started = await app.inject({ method: 'POST', url: '/api/nutrition/import', headers: admin })
    expect(started.statusCode).toBe(202)
    expect(started.json().state).toBe('running')
    expect((await call('get_nutrition_import', editor)).body).toContain('running')
    expect((await call('start_nutrition_import', admin)).body).toContain('running')

    const removed = await app.inject({ method: 'DELETE', url: '/api/nutrition/import', headers: admin })
    expect(removed.statusCode).toBe(409)
    expect((await call('delete_nutrition_data', admin)).body).toContain('A fetch is running')
  })
})
