import type { AndroidApp, VersionInfo } from '@byggvir/shared'

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import type { Deps } from '../deps.ts'

import { withAddress } from './signing-block.ts'

export const OLDEST_APP = '0.1.0'

export interface CarriedApp {
  about: AndroidApp
  content: Buffer
}

export const carryApp = (file: string, address: string): CarriedApp | null => {
  if (!existsSync(file)) return null
  const content = withAddress(readFileSync(file), address)

  return {
    about: { size: content.length, sha256: createHash('sha256').update(content).digest('hex') },
    content,
  }
}

export const getVersion = ({ config, android_app }: Pick<Deps, 'config' | 'android_app'>): VersionInfo => ({
  name: 'byggvir',
  version: config.version,
  build: config.build,
  oldest_app: OLDEST_APP,
  android_app: android_app?.about ?? null,
})
