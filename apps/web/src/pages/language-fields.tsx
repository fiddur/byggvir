import type { SiteLangs } from '@byggvir/shared'
import type { SiteSettings } from '@byggvir/shared/schemas'

import { langNames, langs } from '@byggvir/shared'

import type { Say } from '../strings.ts'

interface Props {
  say: Say
  value: SiteLangs
  change: (chosen: Partial<Pick<SiteSettings, 'langs' | 'default_lang'>>) => void
}

export const LanguageFields = ({ say, value, change }: Props) => (
  <div class="stack">
    {say('langs')}
    <p class="help">{say('langs_help')}</p>
    <div class="bar">
      {langs.map((lang) => (
        <label key={lang} class="check">
          <input
            type="checkbox"
            checked={value.langs.includes(lang)}
            disabled={value.langs.length === 1 && value.langs.includes(lang)}
            onChange={(event) => {
              const { checked } = event.currentTarget
              const used = langs.filter((other) => (other === lang ? checked : value.langs.includes(other)))
              change({
                langs: used,
                default_lang: used.find((other) => other === value.default_lang) ?? used[0] ?? lang,
              })
            }}
          />
          {langNames[lang]}
        </label>
      ))}
    </div>
    {value.langs.length > 1 ? (
      <label>
        {say('default_lang')}
        <select
          value={value.default_lang}
          onChange={(event) => {
            const chosen = value.langs.find((lang) => lang === event.currentTarget.value)
            if (chosen === undefined) return
            change({ default_lang: chosen })
          }}
        >
          {value.langs.map((lang) => (
            <option key={lang} value={lang}>
              {langNames[lang]}
            </option>
          ))}
        </select>
      </label>
    ) : null}
  </div>
)
