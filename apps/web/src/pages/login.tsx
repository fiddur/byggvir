import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

type Options<Start extends (input: never) => unknown> = Parameters<Start>[0] extends {
  optionsJSON: infer Json
}
  ? Json
  : never

const LegalLinks = ({ say }: Pick<Shared, 'say'>) => (
  <p class="help">
    <a href="/privacy">{say('privacy')}</a> · <a href="/terms">{say('terms')}</a>
  </p>
)

export const Login = ({ me, say, reload }: Shared) => {
  const [failure, setFailure] = useState<unknown>(
    new URLSearchParams(location.search).has('error')
      ? { error: new URLSearchParams(location.search).get('error') }
      : undefined,
  )

  const signIn = async () => {
    setFailure(undefined)
    try {
      const { options } = await api.post<{ options: Options<typeof startAuthentication> }>(
        '/api/auth/passkey/login/options',
      )
      const response = await startAuthentication({ optionsJSON: options })
      await api.post('/api/auth/passkey/login', { response })
      await reload()
    } catch (caught) {
      setFailure(caught instanceof Error ? { error: 'sign_in_failed' } : caught)
    }
  }

  return (
    <div class="stack">
      <a class="brand" href="/">
        <img src="/icon.svg" alt="" width="28" height="28" />
        {me.site_name}
      </a>
      <h1 class="small">{say('sign_in')}</h1>
      <button type="button" class="primary" onClick={() => void signIn()}>
        {say('sign_in_passkey')}
      </button>
      {me.google_enabled ? (
        <a class="button" href="/api/auth/google/start">
          {say('sign_in_google')}
        </a>
      ) : null}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <LegalLinks say={say} />
    </div>
  )
}

export const Join = ({ me, say, reload }: Shared) => {
  const token = new URLSearchParams(location.search).get('token') ?? ''
  const [valid, setValid] = useState<boolean>()
  const [name, setName] = useState('')
  const [nutrition, setNutrition] = useState(true)
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    api
      .post('/api/auth/join/check', { invite_token: token })
      .then(() => setValid(true))
      .catch(() => setValid(false))
  }, [token])

  const join = async () => {
    setFailure(undefined)
    try {
      const { options } = await api.post<{ options: Options<typeof startRegistration> }>(
        '/api/auth/passkey/join/options',
        {
          invite_token: token,
          name,
        },
      )
      const response = await startRegistration({ optionsJSON: options })
      await api.post('/api/auth/passkey/register', { response })
      if (me.needs_setup && nutrition) await api.post('/api/nutrition/import').catch(() => undefined)
      history.replaceState(null, '', '/app/')
      await reload()
    } catch (caught) {
      setFailure(caught instanceof Error ? { error: 'error' } : caught)
    }
  }

  if (valid === undefined) return null
  if (!valid) return <p class="error">{say('invite_invalid')}</p>

  const named = name.trim() !== ''

  return (
    <div class="stack">
      <a class="brand" href="/">
        <img src="/icon.svg" alt="" width="28" height="28" />
        {me.site_name}
      </a>
      <p>{me.needs_setup ? say('welcome_setup') : say('welcome_join')}</p>
      <label>
        {say('your_name')}
        <input
          type="text"
          value={name}
          onInput={(event) => setName(event.currentTarget.value)}
          autocomplete="name"
        />
      </label>
      {me.needs_setup ? (
        <label class="check">
          <input
            type="checkbox"
            checked={nutrition}
            onChange={(event) => setNutrition(event.currentTarget.checked)}
          />
          {say('nutrition_setup')}
        </label>
      ) : null}
      <button type="button" class="primary" disabled={!named} onClick={() => void join()}>
        {say('create_passkey')}
      </button>
      {me.google_enabled && named ? (
        <a
          class="button"
          href={`/api/auth/google/start?invite=${encodeURIComponent(token)}&name=${encodeURIComponent(name.trim())}`}
        >
          {say('sign_in_google')}
        </a>
      ) : null}
      {me.needs_setup ? null : <a href="/app/">{say('have_account')}</a>}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <LegalLinks say={say} />
    </div>
  )
}
