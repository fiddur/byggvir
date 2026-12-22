import type { ChangelogView } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

export const Changelog = ({ say, lang, reload }: Shared) => {
  const [entries, setEntries] = useState<ChangelogView['entries']>([])
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    const load = async () => {
      const found = await api.get<ChangelogView>('/api/changelog')
      setEntries(found.entries)

      const newest = found.entries[0]
      if (newest === undefined || found.unread === 0) return
      await api.put('/api/changelog/seen', { id: newest.id })
      await reload()
    }

    void load().catch(setFailure)
  }, [])

  const dates = [...new Set(entries.map((entry) => entry.date))]
  const shownDate = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' })

  return (
    <div class="news">
      <h1 class="small">{say('changelog')}</h1>
      {dates.map((date) => (
        <section key={date}>
          <h2>
            <time dateTime={date}>{shownDate.format(new Date(date))}</time>
          </h2>
          {entries
            .filter((entry) => entry.date === date)
            .map((entry) => (
              <article key={entry.id} class={entry.is_new ? 'new' : ''}>
                <h3>
                  {entry.title[lang]}
                  {entry.is_new ? <span class="count">{say('changelog_new')}</span> : null}
                </h3>
                <p>{entry.text[lang]}</p>
              </article>
            ))}
        </section>
      ))}
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}
