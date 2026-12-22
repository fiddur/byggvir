import { describe, expect, it } from 'vitest'

import { testDeps } from '../testing/harness.ts'
import { importFromUrl, minutesOf, pageText, publicUrl, recipeFromNode, recipeNodeIn } from './import-url.ts'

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
    const { data, image_url } = recipeFromNode(node, 'https://www.example.org/kladdkaka')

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

  it('reads ISO durations', () => {
    expect(minutesOf('PT45M')).toBe(45)
    expect(minutesOf('PT1H30M')).toBe(90)
    expect(minutesOf('P1D')).toBe(1440)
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
