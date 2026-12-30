import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { AskOutside } from '../../backend/src/services/outgoing.ts'

import { buildApp } from '../../backend/src/app.ts'
import { createSessions } from '../../backend/src/auth/session.ts'
import { readConfig } from '../../backend/src/config.ts'
import { createDb } from '../../backend/src/db/client.ts'
import { runMigrations } from '../../backend/src/db/migrate.ts'
import { SESSION_COOKIE } from '../../backend/src/http.ts'
import { carryApp } from '../../backend/src/services/android-app.ts'
import { askOutside } from '../../backend/src/services/outgoing.ts'
import { createRenewals } from '../../backend/src/services/renewals.ts'
import { makeGrotti } from '../../backend/src/testing/grotti.ts'
import { seed } from './seed.ts'

const PORT = 3000
const CONTROL = 3100
const FOODS = 3200
const HOST = process.env.TRY_HOST ?? '10.0.2.2'

const foods = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1')
  const body = pathname.endsWith('/naringsvarden')
    ? [
        { euroFIRkod: 'ENERC', varde: 766, enhet: 'kcal' },
        { euroFIRkod: 'FAT', varde: 86.3, enhet: 'g' },
      ]
    : {
        _meta: { totalRecords: 2 },
        livsmedel: [
          { nummer: 29, namn: 'Smör fett 80%', version: '1' },
          { nummer: 1575, namn: 'Sötmandel', version: '1' },
        ],
      }
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(body))
}).listen(FOODS, '127.0.0.1')

const config = readConfig({
  ...process.env,
  DATA_DIR: process.env.DATA_DIR ?? mkdtempSync(path.join(tmpdir(), 'byggvir-android-')),
  PORT: String(PORT),
  PUBLIC_URL: `http://${HOST}:${PORT}`,
  LIVSMEDELSVERKET_URL: `http://127.0.0.1:${FOODS}`,
})
const handle = createDb({ url: `${config.data_dir}/byggvir.sqlite` })
runMigrations(handle)

const now = () => new Date()
const grotti = makeGrotti('https://grotti.example.org')
const asking: AskOutside = (url, options) =>
  url.host === 'grotti.example.org' ? grotti.ask_outside(url, options) : askOutside(url, options)
const sessions = createSessions({
  secret: config.session_secret,
  now,
  ttlSeconds: config.session_ttl_seconds,
})
const deps = {
  db: handle.db,
  config,
  now,
  sessions,
  fetch,
  ask_outside: asking,
  renewals: createRenewals(),
  android_app: carryApp(config.apk_file, config.public_url),
}
const app = buildApp(deps, { logger: { level: 'warn' } })
const { elin } = await seed(deps)
const cookie = `${SESSION_COOKIE}=${sessions.issue(elin)}`

const connectGrotti = async (): Promise<void> => {
  const here = `http://localhost:${PORT}`
  const local = buildApp({ ...deps, config: { ...config, public_url: here } }, { logger: false })
  const asked = await local.inject({
    method: 'POST',
    url: '/api/grotti/connect',
    headers: { cookie, origin: here },
    payload: { address: 'https://grotti.example.org' },
  })
  await local.inject({ url: grotti.approve(String(asked.json().url)), headers: { cookie } })
}

const control = createServer((request, response) => {
  void (async () => {
    if (request.url === '/grotti') await connectGrotti()
    response.end(cookie)
  })()
}).listen(CONTROL, '0.0.0.0')

await app.listen({ port: PORT, host: '0.0.0.0' })
console.info(`Ready at ${config.public_url}`)

process.on('SIGTERM', () => {
  foods.close()
  control.close()
  void app.close().then(() => process.exit(0))
})
