import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { importFromUrl, minutesOf, pageText, publicUrl, recipeFromNode, recipeNodeIn } from './import-url.ts'
import { mendIngredients } from './page-lists.ts'

const page = `<html><head><title>Kladdkaka</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Exempel"},
{"@type":["Recipe"],"name":"Kladdkaka","description":"Seg &amp; god.","recipeYield":"8 bitar","prepTime":"PT10M","cookTime":"PT1H5M",
"author":{"@type":"Person","name":"Anna"},"keywords":"choklad, fika","image":["https://example.org/k.jpg"],
"recipeIngredient":["100 g smör","2 dl socker"],
"recipeInstructions":[{"@type":"HowToStep","text":"Smält smöret."},{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Grädda."}]}]}]}</script>
<style>.x{}</style></head><body><nav>Meny</nav><h1>Kladdkaka</h1><p>Rör ihop allt.</p><script>var a=1</script></body></html>`

describe('recipe import from a web page', () => {
  it('finds the Recipe node inside a graph', () => {
    expect(recipeNodeIn(page)?.name).toBe('Kladdkaka')
    expect(recipeNodeIn('<html><body>nothing</body></html>')).toBeUndefined()
  })

  it('maps the node to a draft recipe', () => {
    const node = recipeNodeIn(page)
    if (node === undefined) throw new Error('no node')
    const { data, image_url } = recipeFromNode(node, 'https://www.example.org/kladdkaka', page)

    expect(data.title).toBe('Kladdkaka')
    expect(data.description).toBe('Seg & god.')
    expect(data.servings).toBe(8)
    expect(data.servings_text).toBe('bitar')
    expect(data.prep_minutes).toBe(10)
    expect(data.cook_minutes).toBe(65)
    expect(data.source_name).toBe('Anna')
    expect(data.source_url).toBe('https://www.example.org/kladdkaka')
    expect(data.is_draft).toBe(true)
    expect(data.is_public).toBe(false)
    expect(data.tags).toEqual(['choklad', 'fika'])
    expect(data.ingredients.map((row) => row.text)).toEqual(['100 g smör', '2 dl socker'])
    expect(data.steps.map((row) => row.text)).toEqual(['Smält smöret.', 'Grädda.'])
    expect(image_url).toBe('https://example.org/k.jpg')
  })

  const broken = `<html><head><title>Tofugryta | Exempel</title>
<script type="application/ld+json">{"@type":"Recipe","name":"Tofugryta | Exempel","totalTime":"30 minutes",
"recipeIngredient":["400 g tofu 0","5 dl citronjuice 1 dl jäst","2 lökar 1","5 msk garam masala"]}</script></head>
<body><div>Lunch</div><h3>Ingredienser</h3><div>4 portioner</div>
<div><h4>Tofun </h4><div><div>400 g tofu</div><div>0,5 dl citronjuice</div><div>1 dl jäst</div></div></div>
<div><h4>Grytan</h4><div><div>2 lökar </div><div>1,5 msk garam masala</div><div>3 chili, hela</div></div></div>
<ol><li>&nbsp;Blanda citronjuice och jäst till en marinad.</li><li>Finhacka löken och stek den i en gryta.</li></ol></body></html>`

  it('mends amounts that the page split at the decimal comma', () => {
    const node = recipeNodeIn(broken)
    if (node === undefined) throw new Error('no node')
    const { data } = recipeFromNode(node, 'https://example.org/t', broken)

    expect(data.title).toBe('Tofugryta')
    expect(data.cook_minutes).toBe(30)
    expect(data.ingredients.map((row) => (row.is_header ? `# ${row.text}` : row.text))).toEqual([
      '# Tofun',
      '400 g tofu',
      '0,5 dl citronjuice',
      '1 dl jäst',
      '# Grytan',
      '2 lökar',
      '1,5 msk garam masala',
      '3 chili, hela',
    ])
    expect(data.steps.map((row) => row.text)).toEqual([
      'Blanda citronjuice och jäst till en marinad.',
      'Finhacka löken och stek den i en gryta.',
    ])
  })

  it('joins split decimals when the list cannot be found, and leaves other lines alone', () => {
    const texts = (html: string, lines: string[]) => mendIngredients(html, lines).map((row) => row.text)

    expect(texts('<b>0,5 dl</b> juice', ['400 g tofu 0', '5 dl juice'])).toEqual([
      '400 g tofu',
      '0,5 dl juice',
    ])
    expect(texts('<li>Ägg 2</li><li>3 dl mjölk</li>', ['Ägg 2', '3 dl mjölk'])).toEqual([
      'Ägg 2',
      '3 dl mjölk',
    ])
  })

  it('reads ISO durations', () => {
    expect(minutesOf('PT45M')).toBe(45)
    expect(minutesOf('PT1H30M')).toBe(90)
    expect(minutesOf('P1D')).toBe(1440)
    expect(minutesOf('30 minutes')).toBe(30)
    expect(minutesOf('soon')).toBeNull()
  })

  it('gives readable page text without scripts and styles', () => {
    const text = pageText(page)

    expect(text).toContain('Rör ihop allt.')
    expect(text).not.toContain('var a=1')
    expect(text).not.toContain('.x{}')
  })

  it('refuses addresses that are not on the public internet', async () => {
    expect(await publicUrl('http://127.0.0.1/admin')).toBeUndefined()
    expect(await publicUrl('http://192.168.1.10/')).toBeUndefined()
    expect(await publicUrl('file:///etc/passwd')).toBeUndefined()
    expect(await publicUrl('not a url')).toBeUndefined()
  })

  const open = (raw: string) => Promise.resolve(raw.includes('internal') ? undefined : new URL(raw))

  it('saves a draft with the page text, following a redirect', async () => {
    const web: typeof fetch = (input) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.endsWith('/old')) {
        return Promise.resolve(new Response(null, { status: 301, headers: { location: '/kladdkaka' } }))
      }
      if (url.endsWith('/kladdkaka')) return Promise.resolve(new Response(page))

      return Promise.resolve(new Response('', { status: 404 }))
    }
    const deps = testDeps({ fetch: web })
    const got = await importFromUrl(deps, 'https://example.org/old', null, open)
    if ('error' in got) throw new Error(got.error)

    expect(got.structured).toBe(true)
    expect(got.recipe.is_draft).toBe(true)
    expect(got.recipe.ingredients.map((row) => [row.amount, row.unit, row.food])).toEqual([
      [100, 'g', 'smör'],
      [2, 'dl', 'socker'],
    ])
    expect(got.page_text).toContain('Rör ihop allt.')
  })

  it('does not follow a redirect to an address that is not public', async () => {
    const web: typeof fetch = () =>
      Promise.resolve(new Response(null, { status: 302, headers: { location: 'http://internal/secret' } }))

    expect(await importFromUrl(testDeps({ fetch: web }), 'https://example.org/x', null, open)).toEqual({
      error: 'unreachable',
    })
  })
})
