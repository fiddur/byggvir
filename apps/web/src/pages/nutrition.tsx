import type { Food, NutritionImport } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

const POLL_MS = 2000

const heldText = (held: NutritionImport, say: Shared['say'], lang: Shared['lang']): string => {
  if (held.food_count === 0) return say('nutrition_never')

  const count = `${held.food_count.toLocaleString(lang)} ${say('nutrition_foods')}`
  const when =
    held.state === 'done' && held.finished_at !== null
      ? `, ${say('nutrition_fetched')} ${new Date(held.finished_at).toLocaleDateString(lang)}`
      : ''
  const skipped =
    held.state === 'done' && held.skipped > 0 ? ` ${held.skipped} ${say('nutrition_skipped')}` : ''

  return `${count}${when}.${skipped}`
}

const Status = ({ held, say, lang }: Pick<Shared, 'say' | 'lang'> & { held: NutritionImport }) => {
  if (held.state === 'running') {
    return (
      <p role="status">
        {say('nutrition_fetching')} {held.done + held.skipped} {say('nutrition_of')} {held.total}.{' '}
        {say('nutrition_few_minutes')}
      </p>
    )
  }

  return (
    <>
      <p role="status">{heldText(held, say, lang)}</p>
      {held.error === null ? null : (
        <p class="error">
          {say(held.error === 'interrupted' ? 'nutrition_interrupted' : 'nutrition_unreachable')}
        </p>
      )}
    </>
  )
}

const NutritionCard = ({ say, lang }: Pick<Shared, 'say' | 'lang'>) => {
  const [held, setHeld] = useState<NutritionImport>()
  const [unlinked, setUnlinked] = useState<number>()
  const [failure, setFailure] = useState<unknown>()

  const load = () => api.get<NutritionImport>('/api/nutrition/import').then(setHeld).catch(setFailure)

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (held?.state !== 'running') return undefined

    const timer = setTimeout(() => void load(), POLL_MS)

    return () => clearTimeout(timer)
  }, [held])

  const acting = (action: () => Promise<NutritionImport>) => () => {
    setFailure(undefined)
    action().then(setHeld).catch(setFailure)
  }

  useEffect(() => {
    if (held?.state === 'running') return
    void api
      .get<{ foods: Food[] }>('/api/foods?without_nutrition=true')
      .then((answer) => setUnlinked(answer.foods.length))
      .catch(() => setUnlinked(undefined))
  }, [held?.state, held?.food_count])

  const running = held?.state === 'running'
  const empty = held?.food_count === 0

  return (
    <div class="panel stack">
      <strong>{say('nutrition_title')}</strong>
      <p class="help">{say('nutrition_help')}</p>
      {held === undefined ? null : (
        <>
          <Status held={held} say={say} lang={lang} />
          <div class="bar">
            <button
              type="button"
              class={empty ? 'primary' : ''}
              disabled={running}
              onClick={acting(() => api.post<NutritionImport>('/api/nutrition/import'))}
            >
              {say(empty ? 'nutrition_fetch' : 'nutrition_refetch')}
            </button>
            {empty || running ? null : (
              <button
                type="button"
                class="danger"
                onClick={acting(() => api.delete<NutritionImport>('/api/nutrition/import'))}
              >
                {say('delete')}
              </button>
            )}
          </div>
        </>
      )}
      {unlinked === undefined || unlinked === 0 || empty ? null : (
        <p>
          {say('nutrition_unlinked')}: {unlinked}.{' '}
          <a href="/app/foods?view=no_nutrition">{say('nutrition_link_them')}</a>
        </p>
      )}
      <p class="help">
        {say('nutrition_credit')}{' '}
        <a href="https://www.livsmedelsverket.se/livsmedelsdatabasen" target="_blank" rel="noreferrer">
          Livsmedelsverkets livsmedelsdatabas
        </a>
        , CC BY 4.0.
      </p>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}

export const NutritionPanel = ({ me, say, lang }: Pick<Shared, 'me' | 'say' | 'lang'>) =>
  me.account?.role === 'admin' ? <NutritionCard say={say} lang={lang} /> : null
