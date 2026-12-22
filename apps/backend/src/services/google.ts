import type { GoogleSettings } from '@byggvir/shared'
import type { GoogleSettingsInput } from '@byggvir/shared/schemas'

import { and, eq, inArray, isNull } from 'drizzle-orm'

import type { GoogleClient } from '../config.ts'
import type { Deps } from '../deps.ts'

import { identity, passkey, setting } from '../db/schema.ts'

type Needs = Pick<Deps, 'db' | 'config'>

const ID_KEY = 'google_client_id'
const SECRET_KEY = 'google_client_secret'

const savedClient = ({ db }: Pick<Deps, 'db'>): GoogleClient | undefined => {
  const valueOf = (key: string) => db.select().from(setting).where(eq(setting.key, key)).get()?.value
  const client_id = valueOf(ID_KEY)
  const client_secret = valueOf(SECRET_KEY)

  return client_id === undefined || client_secret === undefined ? undefined : { client_id, client_secret }
}

export const googleClient = (deps: Needs): GoogleClient | undefined => savedClient(deps) ?? deps.config.google

export const googleRedirectUri = ({ config }: Pick<Deps, 'config'>): string =>
  `${config.public_url}/api/auth/google/callback`

export const getGoogleSettings = (deps: Needs): GoogleSettings => ({
  client_id: googleClient(deps)?.client_id ?? null,
  source:
    savedClient(deps) !== undefined ? 'settings' : deps.config.google !== undefined ? 'environment' : null,
  redirect_uri: googleRedirectUri(deps),
})

export const setGoogleSettings = (
  deps: Needs,
  { client_id, client_secret }: GoogleSettingsInput,
): GoogleSettings | undefined => {
  const current = googleClient(deps)
  const secret = client_secret ?? (current?.client_id === client_id ? current.client_secret : undefined)
  if (secret === undefined) return undefined

  deps.db.transaction((tx) => {
    for (const [key, value] of [
      [ID_KEY, client_id],
      [SECRET_KEY, secret],
    ] as const) {
      tx.insert(setting)
        .values({ key, value })
        .onConflictDoUpdate({ target: setting.key, set: { value } })
        .run()
    }
  })

  return getGoogleSettings(deps)
}

const someoneNeedsGoogle = ({ db }: Pick<Deps, 'db'>): boolean =>
  db
    .select({ account_id: identity.account_id })
    .from(identity)
    .leftJoin(passkey, eq(passkey.account_id, identity.account_id))
    .where(and(eq(identity.provider, 'google'), isNull(passkey.id)))
    .get() !== undefined

export const removeGoogleSettings = (deps: Needs): boolean => {
  if (deps.config.google === undefined && someoneNeedsGoogle(deps)) return false

  deps.db
    .delete(setting)
    .where(inArray(setting.key, [ID_KEY, SECRET_KEY]))
    .run()

  return true
}
