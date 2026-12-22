import type { Account, InviteInfo } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

export const People = ({ me, say }: Shared) => {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [invites, setInvites] = useState<InviteInfo[]>([])
  const [note, setNote] = useState('')
  const [role, setRole] = useState<'editor' | 'admin'>('editor')
  const [link, setLink] = useState<string>()
  const [failure, setFailure] = useState<unknown>()

  const load = async () => {
    setAccounts((await api.get<{ accounts: Account[] }>('/api/accounts')).accounts)
    setInvites((await api.get<{ invites: InviteInfo[] }>('/api/invites')).invites)
  }

  useEffect(() => {
    void load().catch(setFailure)
  }, [])

  const acting = (action: () => Promise<unknown>) => () => {
    setFailure(undefined)
    void action().then(load).catch(setFailure)
  }

  const roleName = (held: 'admin' | 'editor') => (held === 'admin' ? say('role_admin') : say('role_editor'))

  return (
    <div class="stack">
      <h1 class="small">{say('accounts')}</h1>
      <ul class="list">
        {accounts.map((account) => (
          <li key={account.id}>
            <span class="grow">
              {account.name}
              <div class="tagline">{account.email}</div>
            </span>
            <span class="pill">{roleName(account.role)}</span>
            {account.id === me.account?.id ? null : (
              <button
                type="button"
                class="danger"
                onClick={() => {
                  if (confirm(`${say('delete')}: ${account.name}?`)) {
                    acting(() => api.delete(`/api/accounts/${account.id}`))()
                  }
                }}
              >
                {say('delete')}
              </button>
            )}
          </li>
        ))}
      </ul>
      <h1 class="small">{say('invites')}</h1>
      <form
        class="bar"
        onSubmit={(event) => {
          event.preventDefault()
          acting(async () => {
            const made = await api.post<{ url: string }>('/api/invites', { note, role })
            setLink(made.url)
            setNote('')
          })()
        }}
      >
        <input
          type="text"
          style="width: 14rem"
          placeholder={say('invite_note')}
          aria-label={say('invite_note')}
          value={note}
          onInput={(event) => setNote(event.currentTarget.value)}
        />
        <select
          style="width: auto"
          value={role}
          onChange={(event) => setRole(event.currentTarget.value === 'admin' ? 'admin' : 'editor')}
        >
          <option value="editor">{say('role_editor')}</option>
          <option value="admin">{say('role_admin')}</option>
        </select>
        <button type="submit">{say('invite')}</button>
      </form>
      {link === undefined ? null : (
        <div class="panel stack">
          <p class="help">{say('invite_link')}</p>
          <code class="copy">{link}</code>
        </div>
      )}
      <ul class="list">
        {invites.map((invite) => (
          <li key={invite.id}>
            <span class="grow">
              {invite.note === '' ? '—' : invite.note}
              <div class="tagline">{invite.created_at.slice(0, 10)}</div>
            </span>
            <span class="pill">{roleName(invite.role)}</span>
            {invite.used_at === null ? null : <span class="pill">{say('used')}</span>}
            <button
              type="button"
              class="danger"
              onClick={acting(() => api.delete(`/api/invites/${invite.id}`))}
            >
              {say('delete')}
            </button>
          </li>
        ))}
      </ul>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}
