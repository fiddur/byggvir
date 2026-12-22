import type { DeviceLink, DeviceLinkInfo } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'
import { encode } from 'uqr'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { addPasskey } from '../passkey.ts'
import { errorText } from '../strings.ts'

const QrCode = ({ text, label }: { text: string; label: string }) => {
  const { data, size } = encode(text, { border: 4 })
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('')

  return (
    <svg class="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}

export const DeviceLinkPanel = ({ say }: Pick<Shared, 'say'>) => {
  const [link, setLink] = useState<DeviceLink>()
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    if (link === undefined) return undefined
    const timer = setTimeout(() => setLink(undefined), new Date(link.expires_at).getTime() - Date.now())

    return () => clearTimeout(timer)
  }, [link])

  const create = async () => {
    setFailure(undefined)
    try {
      setLink(await api.post<DeviceLink>('/api/auth/device-link'))
    } catch (caught) {
      setFailure(caught)
    }
  }

  return (
    <div class="panel stack">
      <strong>{say('device_link')}</strong>
      <p class="help">{say('device_link_help')}</p>
      {link === undefined ? null : (
        <>
          <QrCode text={link.url} label={say('device_link_qr')} />
          <code class="copy">{link.url}</code>
        </>
      )}
      <div class="bar">
        <button type="button" onClick={() => void create()}>
          {link === undefined ? say('device_link_create') : say('device_link_renew')}
        </button>
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}

const leave = () => location.replace('/app/')

const Offer = ({ say }: Pick<Shared, 'say'>) => {
  const [failure, setFailure] = useState<unknown>()

  const add = async () => {
    setFailure(undefined)
    try {
      await addPasskey()
      leave()
    } catch (caught) {
      setFailure(
        caught instanceof Error
          ? { error: caught.name === 'InvalidStateError' ? 'passkey_exists' : 'passkey_not_made' }
          : caught,
      )
    }
  }

  return (
    <>
      <h1 class="small">{say('device_signed_in')}</h1>
      <p>{say('device_passkey_offer')}</p>
      <button type="button" class="primary" onClick={() => void add()}>
        {say('create_passkey')}
      </button>
      <button type="button" onClick={leave}>
        {say('continue_without')}
      </button>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </>
  )
}

const Confirm = ({ say, token, done }: Pick<Shared, 'say'> & { token: string; done: () => void }) => {
  const [info, setInfo] = useState<DeviceLinkInfo>()
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    api.post<DeviceLinkInfo>('/api/auth/device-link/check', { token }).then(setInfo).catch(setFailure)
  }, [token])

  const use = async () => {
    setFailure(undefined)
    try {
      await api.post('/api/auth/device-link/use', { token })
      history.replaceState(null, '', '/app/link')
      done()
    } catch (caught) {
      setFailure(caught)
    }
  }

  return (
    <>
      {info === undefined ? null : info.already_signed_in ? (
        <p>{say('device_link_same')}</p>
      ) : (
        <>
          <h1 class="small">{`${say('sign_in_as')} ${info.name}?`}</h1>
          <button type="button" class="primary" onClick={() => void use()}>
            {say('sign_in')}
          </button>
        </>
      )}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      {failure === undefined && info?.already_signed_in !== true ? null : (
        <a class="button" href="/app/">
          {say('to_app')}
        </a>
      )}
    </>
  )
}

export const Link = ({ me, say }: Shared) => {
  const [token, setToken] = useState(location.hash.slice(1))
  const [done, setDone] = useState(false)

  useEffect(() => {
    const changed = () => {
      setDone(false)
      setToken(location.hash.slice(1))
    }
    addEventListener('hashchange', changed)

    return () => removeEventListener('hashchange', changed)
  }, [])

  return (
    <div class="stack">
      <a class="brand" href="/">
        <img src="/icon.svg" alt="" width="28" height="28" />
        {me.site_name}
      </a>
      {done ? (
        <Offer say={say} />
      ) : (
        <Confirm key={token} say={say} token={token} done={() => setDone(true)} />
      )}
    </div>
  )
}
