import { Marked } from 'marked'

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

const letters = new Map(Object.entries(escapes).map(([letter, entity]) => [entity, letter]))

const escapeHtml = (text: string): string =>
  text.replaceAll(/[&<>"']/g, (letter) => escapes[letter] ?? letter)

const unescapeHtml = (text: string): string =>
  text.replaceAll(/&(?:amp|lt|gt|quot|#39);/g, (entity) => letters.get(entity) ?? entity)

const cleanUrl = (href: string): string => href.trim().replaceAll(/\p{Cc}/gu, '')

const isLinkable = (href: string): boolean => /^(?:https?:\/\/|mailto:|#|\/(?![/\\]))/i.test(href)

const isPicture = (href: string): boolean => /^(?:https:\/\/|\/(?![/\\]))/i.test(href)

const titleOf = (title: string | null | undefined): string =>
  title === null || title === undefined ? '' : ` title="${escapeHtml(title)}"`

const marked = new Marked({
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),

    heading({ tokens, depth }) {
      const level = Math.min(depth + 1, 6)

      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`
    },

    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      const url = cleanUrl(href)

      return isLinkable(url) ? `<a href="${escapeHtml(url)}"${titleOf(title)}>${text}</a>` : text
    },

    image({ href, title, text }) {
      const url = cleanUrl(href)

      return isPicture(url)
        ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(text)}"${titleOf(title)} loading="lazy">`
        : escapeHtml(text)
    },
  },
})

export const markdownHtml = (source: string): string => marked.parse(source, { async: false })

export const markdownText = (source: string): string =>
  unescapeHtml(
    markdownHtml(source)
      .replaceAll('<br>', ' ')
      .replaceAll(/<[^>]*>/g, ''),
  )
    .replaceAll(/\s+/g, ' ')
    .trim()
