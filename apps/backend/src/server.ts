import { buildApp } from './app.ts'
import { createSessions } from './auth/session.ts'
import { readConfig } from './config.ts'
import { createDb } from './db/client.ts'
import { runMigrations } from './db/migrate.ts'
import { accountCount } from './services/accounts.ts'
import { carryApp } from './services/android-app.ts'
import { askOutside } from './services/outgoing.ts'
import { createRenewals } from './services/renewals.ts'

const config = readConfig(process.env)
const handle = createDb({ url: `${config.data_dir}/byggvir.sqlite` })
runMigrations(handle)

const now = () => new Date()
const app = buildApp(
  {
    db: handle.db,
    config,
    now,
    sessions: createSessions({ secret: config.session_secret, now, ttlSeconds: config.session_ttl_seconds }),
    fetch,
    ask_outside: askOutside,
    renewals: createRenewals(),
    android_app: carryApp(config.apk_file, config.public_url),
  },
  { logger: true },
)

const stop = async () => {
  await app.close()
  handle.close()
  process.exit(0)
}

process.on('SIGTERM', () => void stop())
process.on('SIGINT', () => void stop())

await app.listen({ port: config.port, host: '0.0.0.0' })

if (accountCount(handle.db) === 0) {
  app.log.info(
    `No accounts yet. Create the first one at ${config.public_url}/app/join?token=${config.setup_token}`,
  )
}
