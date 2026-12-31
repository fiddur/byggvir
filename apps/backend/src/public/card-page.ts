import type { Lang } from '@byggvir/shared'
import type { FastifyReply } from 'fastify'

import { html } from './html.ts'

const style = `
  main.consent { max-width: 30rem; margin: 3rem auto; padding: 0 1.25rem; }
  .consent .card { border: 1px solid var(--line); border-radius: 14px; padding: 1.5rem; background: var(--surface); }
  .consent h1 { font-size: 1.4rem; margin: 0 0 1rem; }
  .consent .who { color: var(--quiet); }
  .consent .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
  .consent h2 { font-size: 1.1rem; margin: 1.5rem 0 0.5rem; }
  .consent button, .consent .actions a { font: inherit; padding: 0.6rem 1.4rem; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: inherit; cursor: pointer; text-decoration: none; white-space: nowrap; }
  .consent button.allow, .consent .actions a.allow { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .consent img { max-width: 100%; border-radius: 10px; }
  .consent input[type='file'] { font: inherit; max-width: 100%; }
  .consent code { word-break: break-all; }
  .consent .scan { display: none; }
  @media (hover: hover) and (pointer: fine) {
    .consent .scan { display: flex; align-items: center; gap: 1.25rem; margin-top: 1.5rem; }
    .consent .scan svg { display: block; width: 9rem; border-radius: 10px; }
    .consent .scan p { margin: 0; }
  }
`

export const cardPage = (
  lang: Lang,
  siteName: string,
  title: string,
  body: ReturnType<typeof html>,
): string =>
  html`<!doctype html>
    <html lang="${lang}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <meta name="color-scheme" content="light dark" />
        <title>${title} · ${siteName}</title>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/site.css" />
        <style>
          ${style}
        </style>
      </head>
      <body>
        <header class="top">
          <a class="brand" href="/"><img src="/icon.svg" alt="" width="28" height="28" />${siteName}</a>
        </header>
        <main class="consent"><div class="card">${body}</div></main>
      </body>
    </html>`.html

export const guarded = (reply: FastifyReply): FastifyReply =>
  reply
    .type('text/html; charset=utf-8')
    .header('cache-control', 'no-store')
    .header('x-frame-options', 'DENY')
    .header('content-security-policy', "frame-ancestors 'none'")
