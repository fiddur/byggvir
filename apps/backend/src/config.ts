import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import pkg from '../../../package.json' with { type: 'json' }

export interface GoogleClient {
  client_id: string
  client_secret: string
}

export interface Config {
  port: number
  data_dir: string
  public_url: string
  session_secret: string
  session_ttl_seconds: number
  google?: GoogleClient
  setup_token: string
  source_url: string
  livsmedelsverket_url: string
  web_dist: string
  secure_cookies: boolean
  version: string
  build: string
  apk_file: string
  apk_id: string
}

type Env = Record<string, string | undefined>

const stored = (dir: string, name: string): string => {
  const file = path.join(dir, name)
  if (existsSync(file)) return readFileSync(file, 'utf8').trim()

  const made = randomBytes(32).toString('base64url')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(file, `${made}\n`, { mode: 0o600 })

  return made
}

const root = path.join(import.meta.dirname, '..', '..', '..')

const appBuild = (env: Env): Pick<Config, 'version' | 'build' | 'apk_file' | 'apk_id'> => ({
  version: env.BYGGVIR_VERSION ?? pkg.version,
  build: env.BUILD_SHA ?? 'dev',
  apk_file: path.resolve(env.APK_FILE ?? path.join(root, 'apk', 'byggvir.apk')),
  apk_id: env.APK_ID ?? 'io.github.fiddur.byggvir',
})

export const readConfig = (env: Env): Config => {
  const data_dir = path.resolve(env.DATA_DIR ?? './data')
  const public_url = (env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
  const google =
    env.GOOGLE_CLIENT_ID !== undefined &&
    env.GOOGLE_CLIENT_ID !== '' &&
    env.GOOGLE_CLIENT_SECRET !== undefined
      ? { client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET }
      : undefined

  return {
    port: Number(env.PORT ?? 3000),
    data_dir,
    public_url,
    session_secret: env.SESSION_SECRET ?? stored(data_dir, 'session-secret'),
    session_ttl_seconds: 60 * 60 * 24 * 90,
    ...(google === undefined ? {} : { google }),
    setup_token: env.SETUP_TOKEN ?? stored(data_dir, 'setup-token'),
    source_url: env.SOURCE_URL ?? 'https://github.com/fiddur/byggvir',
    livsmedelsverket_url: (
      env.LIVSMEDELSVERKET_URL ?? 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1'
    ).replace(/\/+$/, ''),
    web_dist: path.resolve(env.WEB_DIST ?? path.join(import.meta.dirname, '..', '..', 'web', 'dist')),
    secure_cookies: public_url.startsWith('https://'),
    ...appBuild(env),
  }
}
