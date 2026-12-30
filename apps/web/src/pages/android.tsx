import type { VersionInfo } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'

export const AndroidPanel = ({ say }: Pick<Shared, 'say'>) => {
  const [offered, setOffered] = useState(false)

  useEffect(() => {
    void api.get<VersionInfo>('/api/version').then(
      ({ android_app }) => setOffered(android_app !== null),
      () => setOffered(false),
    )
  }, [])

  if (!offered) return null

  return (
    <div class="panel stack">
      <strong>{say('android')}</strong>
      <p class="help">{say('android_help')}</p>
      <div class="bar">
        <a class="button" href="/android">
          {say('android_get')}
        </a>
      </div>
    </div>
  )
}
