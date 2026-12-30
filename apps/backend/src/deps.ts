import type { Sessions } from './auth/session.ts'
import type { Config } from './config.ts'
import type { Database } from './db/client.ts'
import type { CarriedApp } from './services/android-app.ts'
import type { AskOutside } from './services/outgoing.ts'
import type { Renewals } from './services/renewals.ts'

export interface Deps {
  db: Database
  config: Config
  now: () => Date
  sessions: Sessions
  fetch: typeof fetch
  ask_outside: AskOutside
  renewals: Renewals
  android_app: CarriedApp | null
}
