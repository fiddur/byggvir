import type { GrottiConnection, GrottiSettings } from '@byggvir/shared'

import { useEffect, useRef, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

const outcomes = {
  connected: 'grotti_was_connected',
  said_no: 'grotti_was_said_no',
  too_late: 'grotti_was_too_late',
  other_person: 'grotti_was_other_person',
  other_server: 'grotti_was_other_server',
  not_connected: 'grotti_was_not_connected',
} as const

type Outcome = keyof typeof outcomes

const isOutcome = (text: string | null): text is Outcome => text !== null && text in outcomes

const arrival = () => {
  const query = new URLSearchParams(location.search)
  const outcome = query.get('grotti')

  return { outcome: isOutcome(outcome) ? outcome : undefined, recipe: query.get('recipe') ?? undefined }
}

const Rights = ({ say, held }: Pick<Shared, 'say'> & { held: GrottiConnection }) => {
  if (held.state === 'sign_in_again') return <p class="error">{say('grotti_sign_in_again')}</p>

  return (
    <>
      {held.can_add ? null : <p class="error">{say('grotti_cannot_add')}</p>}
      {held.can_compare ? null : <p class="help">{say('grotti_cannot_compare')}</p>}
    </>
  )
}

const AddressField = ({
  say,
  written,
  onWrite,
}: Pick<Shared, 'say'> & { written: string; onWrite: (text: string) => void }) => (
  <>
    <p class="help">
      {say('grotti_help')} <a href="https://github.com/fiddur/grotti">{say('grotti_about')}</a>
    </p>
    <label>
      {say('grotti_address_label')}
      <input
        type="text"
        inputMode="url"
        autocomplete="url"
        autocapitalize="none"
        spellcheck={false}
        required
        maxLength={300}
        placeholder="https://grotti.example.org"
        value={written}
        onInput={(event) => onWrite(event.currentTarget.value)}
      />
    </label>
  </>
)

const Connected = ({ say, held }: Pick<Shared, 'say'> & { held: GrottiConnection }) => (
  <>
    <p>
      {say('grotti_connected_to')} <a href={held.address}>{new URL(held.address).host}</a> {say('grotti_as')}{' '}
      {held.name}
    </p>
    <Rights say={say} held={held} />
  </>
)

const lacksSomething = (held: GrottiConnection) =>
  held.state === 'sign_in_again' || !held.can_add || !held.can_compare

const Buttons = ({
  say,
  connection,
  leaving,
  recipe,
  onDisconnect,
}: Pick<Shared, 'say'> & {
  connection: GrottiConnection | null
  leaving: boolean
  recipe: string | undefined
  onDisconnect: () => void
}) => (
  <div class="bar">
    {connection === null || lacksSomething(connection) ? (
      <button type="submit" class="primary" disabled={leaving}>
        {leaving ? <span class="spinner" aria-hidden="true" /> : null}
        {say(connection === null ? 'grotti_connect' : 'grotti_connect_again')}
      </button>
    ) : null}
    {connection === null ? null : (
      <button type="button" class="danger" onClick={onDisconnect}>
        {say('grotti_disconnect')}
      </button>
    )}
    {recipe === undefined ? null : <a href={`/r/${encodeURIComponent(recipe)}`}>{say('grotti_to_recipe')}</a>}
  </div>
)

export const GrottiPanel = ({ say, saves }: Pick<Shared, 'say'> & { saves: number }) => {
  const [arrived, setArrived] = useState(arrival)
  const [held, setHeld] = useState<GrottiSettings>()
  const [address, setAddress] = useState<string>()
  const [leaving, setLeaving] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const panel = useRef<HTMLFormElement>(null)
  const { outcome, recipe } = arrived

  const load = () => api.get<GrottiSettings>('/api/grotti').then(setHeld).catch(setFailure)

  useEffect(() => {
    void load()
  }, [saves])

  const ready = held !== undefined

  useEffect(() => {
    if (!ready || (outcome === undefined && recipe === undefined)) return

    panel.current?.scrollIntoView({ block: 'center' })
    history.replaceState(null, '', location.pathname)
  }, [ready])

  const connect = async (to: string) => {
    setFailure(undefined)
    setLeaving(true)
    try {
      const { url } = await api.post<{ url: string }>('/api/grotti/connect', {
        address: to,
        ...(recipe === undefined ? {} : { back: recipe }),
      })
      location.assign(url)
    } catch (caught) {
      setLeaving(false)
      setFailure(caught)
    }
  }

  const disconnect = async () => {
    setFailure(undefined)
    setArrived({ outcome: undefined, recipe })
    try {
      await api.delete('/api/grotti')
      await load()
    } catch (caught) {
      setFailure(caught)
    }
  }

  const connection = held?.connection ?? null
  const written = address ?? held?.suggested_address ?? ''

  return (
    <form
      ref={panel}
      id="grotti"
      class="panel stack"
      onSubmit={(event) => {
        event.preventDefault()
        void connect(connection?.address ?? written)
      }}
    >
      <strong>Grotti</strong>
      {outcome === undefined ? null : (
        <p class={outcome === 'connected' ? 'ok' : 'error'} role="status">
          {say(outcomes[outcome])}
        </p>
      )}
      {ready ? (
        <>
          {connection === null ? (
            <AddressField
              say={say}
              written={written}
              onWrite={(text) => {
                setFailure(undefined)
                setAddress(text)
              }}
            />
          ) : (
            <Connected say={say} held={connection} />
          )}
          <Buttons
            say={say}
            connection={connection}
            leaving={leaving}
            recipe={recipe}
            onDisconnect={() => void disconnect()}
          />
        </>
      ) : null}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </form>
  )
}
