import type { Sessions } from './auth/session.ts'
import type { Config } from './config.ts'
import type { Database } from './db/client.ts'

export interface Deps {
  db: Database
  config: Config
  now: () => Date
  sessions: Sessions
  fetch: typeof fetch
}
