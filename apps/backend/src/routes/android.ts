import type { FastifyInstance, FastifyRequest } from 'fastify'

import { pickLang } from '@byggvir/shared'
import { renderSVG } from 'uqr'

import type { Deps } from '../deps.ts'

import { cardPage, guarded } from '../public/card-page.ts'
import { html, raw } from '../public/html.ts'
import { getVersion } from '../services/android-app.ts'
import { getSettings } from '../services/site.ts'

export const APK_PATH = '/app/byggvir.apk'

const texts = {
  sv: {
    title: 'Byggvir för Android',
    about:
      'Alla recept i en riktig app. Timrarna ringer även när telefonen är låst, och recept du har öppnat går att läsa utan nät.',
    download: 'Ladda ner appen',
    steps: 'Så installerar du den',
    scan: 'Sitter du vid en dator? Rikta telefonens kamera mot koden, så öppnas den här sidan där.',
    code: 'QR-kod med adressen till den här sidan',
    first: 'Öppna den här sidan på telefonen och ladda ner appen.',
    second: 'Öppna filen. Android frågar första gången om webbläsaren får installera appar. Tillåt det.',
    third: 'Öppna Byggvir. Appen vet redan att den kommer härifrån.',
    later: 'Appen säger till när det finns en ny version och hämtar den härifrån.',
    open: 'Öppna appen',
    version: 'Version',
  },
  en: {
    title: 'Byggvir for Android',
    about:
      'All the recipes in a real app. Timers ring even when the phone is locked, and recipes you have opened can be read without a connection.',
    download: 'Download the app',
    steps: 'How to install it',
    scan: 'Are you at a computer? Point the camera of the phone at the code to open this page there.',
    code: 'QR code with the address of this page',
    first: 'Open this page on the phone and download the app.',
    second: 'Open the file. The first time, Android asks whether the browser may install apps. Allow it.',
    third: 'Open Byggvir. The app already knows that it comes from here.',
    later: 'The app tells you when there is a new version and fetches it from here.',
    open: 'Open the app',
    version: 'Version',
  },
}

const resumedFrom = ({ method, headers }: FastifyRequest, etag: string): number | undefined => {
  if (method !== 'GET' || (headers['if-range'] ?? etag) !== etag) return undefined
  const from = /^bytes=(\d+)-$/.exec(headers.range ?? '')?.[1]

  return from === undefined ? undefined : Number(from)
}

export const registerAndroidRoutes = (app: FastifyInstance, deps: Deps): void => {
  const { config, db, android_app } = deps

  app.get('/api/version', (_request, reply) =>
    reply.header('cache-control', 'no-store').send(getVersion(deps)),
  )

  if (android_app === null) return

  const { about, content } = android_app

  app.get(APK_PATH, (request, reply) => {
    const etag = `"${about.sha256}"`
    void reply
      .type('application/vnd.android.package-archive')
      .headers({ 'cache-control': 'no-cache', 'accept-ranges': 'bytes', etag })

    const from = resumedFrom(request, etag)
    if (from === undefined) return reply.send(content)
    if (from >= content.length) {
      return reply.code(416).header('content-range', `bytes */${content.length}`).send()
    }

    return reply
      .code(206)
      .header('content-range', `bytes ${from}-${content.length - 1}/${content.length}`)
      .send(content.subarray(from))
  })

  const code = renderSVG(`${config.public_url}/android`, { border: 2 })

  app.get('/android', (request, reply) => {
    const site = getSettings(db)
    const lang = pickLang(request.headers['accept-language'], site)
    const say = texts[lang]
    const megabytes = (about.size / 1_000_000).toFixed(1).replace('.', lang === 'sv' ? ',' : '.')
    const opened = `byggvir://open?${new URLSearchParams({ address: config.public_url }).toString()}`

    return guarded(reply).send(
      cardPage(
        lang,
        site.site_name,
        say.title,
        html`<h1>${say.title}</h1>
          <p>${say.about}</p>
          <p class="actions">
            <a class="allow" href="${APK_PATH}" download="byggvir.apk">${say.download}</a>
            <a href="${opened}">${say.open}</a>
          </p>
          <div class="scan">
            <div role="img" aria-label="${say.code}">${raw(code)}</div>
            <p>${say.scan}</p>
          </div>
          <p class="who">${say.version} ${config.version}, ${megabytes} MB</p>
          <h2>${say.steps}</h2>
          <ol>
            <li>${say.first}</li>
            <li>${say.second}</li>
            <li>${say.third}</li>
          </ol>
          <p>${say.later}</p>`,
      ),
    )
  })
}
