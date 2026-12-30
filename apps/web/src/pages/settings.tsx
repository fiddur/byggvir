import type { Credentials } from '@byggvir/shared'
import type { SiteSettings } from '@byggvir/shared/schemas'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { MarkdownField } from '../markdown-field.tsx'
import { addPasskey } from '../passkey.ts'
import { errorText } from '../strings.ts'
import { AndroidPanel } from './android.tsx'
import { GooglePanel } from './google.tsx'
import { GrottiPanel } from './grotti.tsx'
import { LanguageFields } from './language-fields.tsx'
import { DeviceLinkPanel } from './link.tsx'
import { NutritionPanel } from './nutrition.tsx'

export const Settings = ({ me, say, lang, reload }: Shared) => {
  const [site, setSite] = useState<SiteSettings & { logo_url: string | null; icon_url: string | null }>()
  const [googleOn, setGoogleOn] = useState(me.google_enabled)
  const [held, setHeld] = useState<Credentials>()
  const [tokenName, setTokenName] = useState('')
  const [token, setToken] = useState<string>()
  const [saved, setSaved] = useState(false)
  const [saves, setSaves] = useState(0)
  const [failure, setFailure] = useState<unknown>()
  const admin = me.account?.role === 'admin'

  const load = async () => {
    const { logo_url, icon_url, ...stored } = await api.get<
      SiteSettings & { logo_url: string | null; icon_url: string | null }
    >('/api/settings')
    setSite((edited) => ({ ...stored, ...edited, logo_url, icon_url }))
    setHeld(await api.get<Credentials>('/api/credentials'))
  }

  useEffect(() => {
    void load()
  }, [])

  const acting = (action: () => Promise<unknown>) => () => {
    setFailure(undefined)
    void action()
      .then(load)
      .catch((caught: unknown) => setFailure(caught instanceof Error ? { error: 'error' } : caught))
  }

  if (site === undefined || held === undefined) return null

  return (
    <div class="stack">
      {admin ? (
        <form
          class="panel stack"
          onSubmit={(event) => {
            event.preventDefault()
            acting(async () => {
              await api.patch('/api/settings', site)
              await reload()
              setSaved(true)
              setSaves((count) => count + 1)
            })()
          }}
        >
          <strong>{say('site')}</strong>
          <label>
            {say('site_name')}
            <input
              type="text"
              value={site.site_name}
              onInput={(event) => {
                setSaved(false)
                setSite({ ...site, site_name: event.currentTarget.value })
              }}
            />
          </label>
          <MarkdownField
            label={say('intro')}
            say={say}
            value={site.intro}
            change={(intro) => {
              setSaved(false)
              setSite((edited) => (edited === undefined ? edited : { ...edited, intro }))
            }}
          />
          <LanguageFields
            say={say}
            value={site}
            change={(chosen) => {
              setSaved(false)
              setSite({ ...site, ...chosen })
            }}
          />
          <div class="stack">
            {say('comments')}
            <p class="help">{say('comments_help')}</p>
            <label>
              {say('comments_url')}
              <input
                type="url"
                placeholder="https://oratorium.example.org"
                value={site.comments_url}
                onInput={(event) => {
                  setSaved(false)
                  setSite({ ...site, comments_url: event.currentTarget.value })
                }}
              />
            </label>
            <label>
              {say('comments_site')}
              <input
                type="text"
                value={site.comments_site}
                onInput={(event) => {
                  setSaved(false)
                  setSite({ ...site, comments_site: event.currentTarget.value })
                }}
              />
            </label>
          </div>
          <div class="stack">
            Grotti
            <p class="help">{say('grotti_site_help')}</p>
            <label>
              {say('grotti_site_address')}
              <input
                type="url"
                placeholder="https://grotti.example.org"
                value={site.grotti_url}
                onInput={(event) => {
                  setSaved(false)
                  setSite({ ...site, grotti_url: event.currentTarget.value })
                }}
              />
            </label>
          </div>
          <div class="stack">
            {say('contact')}
            <p class="help">
              {say('contact_help')} <a href="/privacy">{say('privacy')}</a> ·{' '}
              <a href="/terms">{say('terms')}</a>
            </p>
            <label>
              {say('contact_name')}
              <input
                type="text"
                maxLength={100}
                value={site.contact_name}
                onInput={(event) => {
                  setSaved(false)
                  setSite({ ...site, contact_name: event.currentTarget.value })
                }}
              />
            </label>
            <label>
              {say('contact_email')}
              <input
                type="email"
                maxLength={200}
                value={site.contact_email}
                onInput={(event) => {
                  setSaved(false)
                  setSite({ ...site, contact_email: event.currentTarget.value.trim() })
                }}
              />
            </label>
          </div>
          <div>
            {say('logo')}
            <p class="help">{say('logo_help')}</p>
            {site.logo_url === null ? null : (
              <img
                src={site.logo_url}
                alt=""
                style="display:block; width: 10rem; height: auto; margin: 0.5rem 0"
              />
            )}
            <div class="bar">
              <label class="button">
                {say('choose_logo')}
                <input
                  type="file"
                  accept="image/png,image/webp,image/svg+xml,image/jpeg"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    if (file === undefined) return
                    const form = new FormData()
                    form.append('file', file, file.name)
                    acting(() => api.put('/api/settings/logo', form))()
                  }}
                />
              </label>
              {site.logo_url === null ? null : (
                <button type="button" onClick={acting(() => api.delete('/api/settings/logo'))}>
                  {say('remove_logo')}
                </button>
              )}
            </div>
          </div>
          <div>
            {say('icon')}
            <p class="help">{say('icon_help')}</p>
            {site.icon_url === null ? null : (
              <img
                src={site.icon_url}
                alt=""
                style="display:block; width: 4rem; height: auto; margin: 0.5rem 0"
              />
            )}
            <div class="bar">
              <label class="button">
                {say('choose_icon')}
                <input
                  type="file"
                  accept="image/png,image/webp,image/svg+xml,image/jpeg"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    if (file === undefined) return
                    const form = new FormData()
                    form.append('file', file, file.name)
                    acting(() => api.put('/api/settings/icon', form))()
                  }}
                />
              </label>
              {site.icon_url === null ? null : (
                <button type="button" onClick={acting(() => api.delete('/api/settings/icon'))}>
                  {say('remove_icon')}
                </button>
              )}
            </div>
          </div>
          <div class="bar">
            <button type="submit" class="primary">
              {say('save')}
            </button>
            {saved ? <span class="ok">{say('saved')}</span> : null}
          </div>
        </form>
      ) : null}
      <GooglePanel
        me={me}
        say={say}
        changed={(on) => {
          setGoogleOn(on)
          void reload()
        }}
      />
      <NutritionPanel me={me} say={say} lang={lang} />
      <div class="panel stack">
        <strong>{say('sign_in_ways')}</strong>
        <ul class="list">
          {held.passkeys.map((passkey) => (
            <li key={passkey.id}>
              <span class="grow">{passkey.name}</span>
              <button
                type="button"
                class="danger"
                onClick={acting(() => api.delete(`/api/credentials/passkeys/${passkey.id}`))}
              >
                {say('delete')}
              </button>
            </li>
          ))}
          {held.google_linked ? (
            <li>
              <span class="grow">{say('google_linked')}</span>
              <button
                type="button"
                class="danger"
                onClick={acting(() => api.delete('/api/credentials/google'))}
              >
                {say('google_unlink')}
              </button>
            </li>
          ) : null}
        </ul>
        <div class="bar">
          <button type="button" onClick={acting(addPasskey)}>
            {say('add_passkey')}
          </button>
          {googleOn && !held.google_linked ? (
            <a class="button" href="/api/auth/google/link">
              {say('google_link')}
            </a>
          ) : null}
        </div>
      </div>
      <DeviceLinkPanel say={say} />
      <AndroidPanel say={say} />
      <GrottiPanel say={say} saves={saves} />
      <div class="panel stack">
        <strong>{say('apps')}</strong>
        <p class="help">
          {say('apps_help')} <code>{`${location.origin}/mcp`}</code>
        </p>
        <ul class="list">
          {held.apps.map((entry) => (
            <li key={entry.id}>
              <span class="grow">
                {entry.name}
                <div class="tagline">
                  {say(entry.read_only ? 'app_reads' : 'app_writes')} ·{' '}
                  {entry.last_used_at?.slice(0, 10) ?? entry.created_at.slice(0, 10)}
                </div>
              </span>
              <button
                type="button"
                class="danger"
                onClick={acting(() => api.delete(`/api/credentials/apps/${entry.id}`))}
              >
                {say('delete')}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div class="panel stack">
        <strong>{say('tokens')}</strong>
        <p class="help">{say('tokens_help')}</p>
        <ul class="list">
          {held.tokens.map((entry) => (
            <li key={entry.id}>
              <span class="grow">
                {entry.name}
                <div class="tagline">{entry.last_used_at?.slice(0, 10) ?? entry.created_at.slice(0, 10)}</div>
              </span>
              <button
                type="button"
                class="danger"
                onClick={acting(() => api.delete(`/api/credentials/tokens/${entry.id}`))}
              >
                {say('delete')}
              </button>
            </li>
          ))}
        </ul>
        <form
          class="bar"
          onSubmit={(event) => {
            event.preventDefault()
            acting(async () => {
              const made = await api.post<{ token: string }>('/api/credentials/tokens', { name: tokenName })
              setToken(made.token)
              setTokenName('')
            })()
          }}
        >
          <input
            type="text"
            style="width: 14rem"
            placeholder={say('token_name')}
            aria-label={say('token_name')}
            value={tokenName}
            onInput={(event) => setTokenName(event.currentTarget.value)}
          />
          <button type="submit" disabled={tokenName.trim() === ''}>
            {say('create')}
          </button>
        </form>
        {token === undefined ? null : (
          <div class="stack">
            <p class="help">{say('token_once')}</p>
            <code class="copy">{token}</code>
          </div>
        )}
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}
