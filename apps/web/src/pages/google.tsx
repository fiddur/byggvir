import type { GoogleSettings } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

interface Changed {
  changed: (on: boolean) => void
}

const GoogleForm = ({ say, changed }: Pick<Shared, 'say'> & Changed) => {
  const [held, setHeld] = useState<GoogleSettings>()
  const [clientId, setClientId] = useState('')
  const [secret, setSecret] = useState('')
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  const show = (settings: GoogleSettings) => {
    setHeld(settings)
    setClientId(settings.client_id ?? '')
    setSecret('')
  }

  useEffect(() => {
    api.get<GoogleSettings>('/api/settings/google').then(show).catch(setFailure)
  }, [])

  const acting = async (action: () => Promise<GoogleSettings>, done: boolean) => {
    setFailure(undefined)
    setSaved(false)
    try {
      const settings = await action()
      show(settings)
      setSaved(done)
      changed(settings.source !== null)
    } catch (caught) {
      setFailure(caught)
    }
  }

  const save = () =>
    acting(
      () =>
        api.put<GoogleSettings>('/api/settings/google', {
          client_id: clientId,
          ...(secret.trim() === '' ? {} : { client_secret: secret }),
        }),
      true,
    )

  const kept = held !== undefined && held.client_id !== null && held.client_id === clientId.trim()

  return (
    <form
      class="panel stack"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <strong>{say('google_settings')}</strong>
      {held === undefined ? null : (
        <>
          <p class="help">
            {say('google_settings_help')}{' '}
            <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noreferrer">
              Google Cloud Console
            </a>
          </p>
          <div>
            {say('google_redirect')}
            <code class="copy">{held.redirect_uri}</code>
          </div>
          {held.source === 'environment' ? <p class="help">{say('google_from_env')}</p> : null}
          <label>
            {say('google_client_id')}
            <input
              type="text"
              required
              autocomplete="off"
              spellcheck={false}
              placeholder="….apps.googleusercontent.com"
              value={clientId}
              onInput={(event) => {
                setSaved(false)
                setClientId(event.currentTarget.value)
              }}
            />
          </label>
          <label>
            {say('google_client_secret')}
            <input
              type="password"
              required={!kept}
              autocomplete="new-password"
              placeholder={kept ? say('google_secret_kept') : ''}
              value={secret}
              onInput={(event) => {
                setSaved(false)
                setSecret(event.currentTarget.value)
              }}
            />
          </label>
          <div class="bar">
            <button type="submit" class="primary">
              {say('save')}
            </button>
            {held.source === 'settings' ? (
              <button
                type="button"
                class="danger"
                onClick={() => void acting(() => api.delete<GoogleSettings>('/api/settings/google'), false)}
              >
                {say('delete')}
              </button>
            ) : null}
            {saved ? <span class="ok">{say('saved')}</span> : null}
          </div>
        </>
      )}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </form>
  )
}

export const GooglePanel = ({ me, say, changed }: Pick<Shared, 'me' | 'say'> & Changed) =>
  me.account?.role === 'admin' ? <GoogleForm say={say} changed={changed} /> : null
