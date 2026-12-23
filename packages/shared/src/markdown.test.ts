import { describe, expect, it } from 'vitest'

import { markdownHtml, markdownText } from './markdown.ts'

describe('markdownHtml', () => {
  it('renders headings one level down, emphasis, lists, links and pictures', () => {
    const html = markdownHtml('# Hej\n\nEn **god** [kaka](/r/kaka)\n\n- ett\n- två\n\n![Bröd](/img/abc.jpg)')

    expect(html).toContain('<h2>Hej</h2>')
    expect(html).toContain('<strong>god</strong>')
    expect(html).toContain('<a href="/r/kaka">kaka</a>')
    expect(html).toContain('<li>ett</li>')
    expect(html).toContain('<img src="/img/abc.jpg" alt="Bröd" loading="lazy">')
  })

  it('keeps the line breaks of plain text', () => {
    expect(markdownHtml('ett\ntvå\n\ntre')).toBe('<p>ett<br>två</p>\n<p>tre</p>\n')
  })

  it('shows raw HTML as text', () => {
    for (const source of ['<script>alert(1)</script>', 'a <img src=x onerror="alert(1)"> b']) {
      expect(markdownHtml(source)).not.toMatch(/<(?:script|img)/)
    }
  })

  it('drops addresses that could run code or leave the site unseen', () => {
    for (const href of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java&#10;script:alert(1)',
      'data:text/html;base64,PHN2Zz4=',
      '//evil.example',
      String.raw`/\\evil.example`,
      '</\t/evil.example>',
    ]) {
      expect(markdownHtml(`[x](${href})`), href).not.toContain('href=')
      expect(markdownHtml(`![x](${href})`), href).not.toContain('src=')
    }
  })

  it('cannot be broken out of an attribute', () => {
    expect(markdownHtml(`![a" onerror="x](/img/a.jpg 'b" onload="y')`)).toBe(
      '<p><img src="/img/a.jpg" alt="a&quot; onerror=&quot;x" title="b&quot; onload=&quot;y" loading="lazy"></p>\n',
    )
  })
})

describe('markdownText', () => {
  it('gives the words without the marks', () => {
    expect(markdownText('# Hej & "hå"\n\nEn **god**\n[kaka](/r/kaka)\n\n![Bröd](/img/a.jpg)')).toBe(
      'Hej & "hå" En god kaka',
    )
  })

  it('is empty for an empty text', () => {
    expect(markdownText('')).toBe('')
  })
})
