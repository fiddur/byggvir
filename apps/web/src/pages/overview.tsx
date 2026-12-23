import type { OverviewCell } from '@byggvir/shared'

import { carriedRows, guessOverview, overviewOf, parseIngredientLine, summaryParts } from '@byggvir/shared'

import type { Shared } from '../main.tsx'

export interface StepDraft {
  loaded?: number
  summary: string
  ingredients: number[]
  builds_on: number[]
  starts_during: number | null
  alongside: number | null
  image_ids: string[]
}

export const blankStep: StepDraft = {
  summary: '',
  ingredients: [],
  builds_on: [],
  starts_during: null,
  alongside: null,
  image_ids: [],
}

export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')

export const blocksOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block !== '')

const moved = (indexes: number[], origins: (number | undefined)[]): number[] =>
  origins.flatMap((origin, index) => (origin !== undefined && indexes.includes(origin) ? [index] : []))

export const followIngredients = (rows: StepDraft[], before: string, after: string): StepDraft[] => {
  const origins = carriedRows(linesOf(before), linesOf(after))

  return rows.map((row) => ({ ...row, ingredients: moved(row.ingredients, origins) }))
}

export const followSteps = (rows: StepDraft[], before: string, after: string): StepDraft[] => {
  const origins = carriedRows(blocksOf(before), blocksOf(after))

  return origins.map((origin, index) => {
    const row = origin === undefined ? undefined : rows[origin]

    return row === undefined
      ? blankStep
      : {
          ...row,
          builds_on: moved(row.builds_on, origins).filter((at) => at < index),
          starts_during:
            row.starts_during === null
              ? null
              : (moved([row.starts_during], origins).find((at) => at < index) ?? null),
          alongside:
            row.alongside === null
              ? null
              : (moved([row.alongside], origins).find((at) => at !== index) ?? null),
        }
  })
}

const toggled = (held: number[], index: number, on: boolean): number[] =>
  on ? [...held, index].toSorted((a, b) => a - b) : held.filter((entry) => entry !== index)

const Summary = ({ text }: { text: string }) => {
  const { main, detail } = summaryParts(text)

  return (
    <span class="summary">
      {main}
      {detail === '' ? null : (
        <>
          {' '}
          <small>{detail}</small>
        </>
      )}
    </span>
  )
}

const Preview = ({ lines, rows }: { lines: { text: string; is_header: boolean }[]; rows: StepDraft[] }) => {
  const overview = overviewOf(lines, rows)
  if (overview === undefined) return null

  const cell = ({ step, column, colspan, rowspan, tone }: OverviewCell) =>
    step === null ? (
      <td class="wait" key={`wait-${column}`} colSpan={colspan} rowSpan={rowspan} />
    ) : (
      <td
        key={step}
        class={`tone-${tone}${column > 0 && rowspan > 3 ? ' tall' : ' level'}`}
        colSpan={colspan}
        rowSpan={rowspan}
        style={`--rows: ${rowspan}`}
      >
        <Summary text={rows[step]?.summary ?? ''} />
      </td>
    )

  return (
    <div class="overview">
      <div class="overview-scroll">
        <table>
          {overview.before.length === 0 ? null : (
            <thead>
              {overview.before.map((step) => (
                <tr key={step}>
                  <td colSpan={overview.columns + 1}>
                    <Summary text={rows[step]?.summary ?? ''} />
                  </td>
                </tr>
              ))}
            </thead>
          )}
          <tbody>
            {overview.rows.map((line) => (
              <tr key={line.ingredient} class={line.group_start ? 'group' : ''}>
                <th scope="row">{lines[line.ingredient]?.text}</th>
                {line.cells.map(cell)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

interface IngredientProps {
  say: Shared['say']
  lines: { text: string; is_header: boolean }[]
  rows: StepDraft[]
  index: number
  change: (ingredients: number[]) => void
}

const StepIngredients = ({ say, lines, rows, index, change }: IngredientProps) => {
  const held = rows[index]?.ingredients ?? []
  const elsewhere = (line: number): number[] =>
    rows.flatMap((row, at) => (at !== index && row.ingredients.includes(line) ? [at + 1] : []))
  const all = lines.flatMap((line, at) => (line.is_header ? [] : [at]))
  const near = all.filter((at) => held.includes(at) || elsewhere(at).length === 0)
  const far = all.filter((at) => !near.includes(at))

  const chip = (at: number) => {
    const others = elsewhere(at)

    return (
      <label class="check" key={at}>
        <input
          type="checkbox"
          checked={held.includes(at)}
          onChange={(event) => change(toggled(held, at, event.currentTarget.checked))}
        />
        <span>
          {lines[at]?.text}
          {others.length === 0 ? null : (
            <small>
              {' '}
              ({say('in_step')} {others.join(', ')})
            </small>
          )}
        </span>
      </label>
    )
  }

  return (
    <fieldset>
      <legend>{say('step_ingredients')}</legend>
      {near.map(chip)}
      {near.length === 0 ? <span class="help">{say('step_ingredients_none')}</span> : null}
      {far.length === 0 ? null : (
        <details>
          <summary>
            {say('step_ingredients_elsewhere')} ({far.length})
          </summary>
          <div class="chips">{far.map(chip)}</div>
        </details>
      )}
    </fieldset>
  )
}

const leadsTo = (rows: StepDraft[], from: number, to: number): boolean =>
  (rows[to]?.builds_on ?? []).some((at) => at === from || (at < to && leadsTo(rows, from, at)))

const related = (rows: StepDraft[], one: number, other: number): boolean =>
  leadsTo(rows, one, other) || leadsTo(rows, other, one)

interface PlaceProps {
  say: Shared['say']
  rows: StepDraft[]
  index: number
  shown: number[]
  edit: (part: Partial<StepDraft>) => void
  continueWith: (source: number, on: boolean) => void
}

const whenOf = ({ starts_during, alongside }: StepDraft): string => {
  if (alongside !== null) return `alongside ${alongside}`

  return starts_during === null ? '' : `during ${starts_during}`
}

const StepPlace = ({ say, rows, index, shown, edit, continueWith }: PlaceProps) => {
  const row = rows[index] ?? blankStep
  const nameOf = (at: number) => `${at + 1}. ${summaryParts(rows[at]?.summary ?? '').main}`
  const usedBy = (at: number) =>
    rows.findIndex((entry, other) => other !== index && entry.builds_on.includes(at))
  const earlier = shown.filter((at) => at < index)
  const beside = shown.filter((at) => at !== index && !related(rows, index, at))
  const running = earlier.filter((at) => !row.builds_on.includes(at))

  return (
    <>
      <label>
        {say('overview_summary')}
        <input
          type="text"
          maxLength={120}
          placeholder={say('overview_summary_example')}
          value={row.summary}
          onInput={(event) => edit({ summary: event.currentTarget.value })}
        />
      </label>
      {row.summary.trim() === '' || earlier.length === 0 ? null : (
        <fieldset>
          <legend>{say('overview_builds_on')}</legend>
          {earlier.map((at) => (
            <label class="check from-step" key={at}>
              <input
                type="checkbox"
                checked={row.builds_on.includes(at)}
                onChange={(event) => continueWith(at, event.currentTarget.checked)}
              />
              <span>
                {nameOf(at)}
                {usedBy(at) === -1 ? null : (
                  <small>
                    {' '}
                    ({say('in_step')} {usedBy(at) + 1})
                  </small>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {row.summary.trim() === '' || beside.length + running.length === 0 ? null : (
        <label>
          {say('overview_when')}
          <select
            value={whenOf(row)}
            onChange={(event) => {
              const [kind, at] = event.currentTarget.value.split(' ')
              edit({
                starts_during: kind === 'during' ? Number(at) : null,
                alongside: kind === 'alongside' ? Number(at) : null,
              })
            }}
          >
            <option value="">{say('overview_at_once')}</option>
            {beside.map((at) => (
              <option key={`alongside ${at}`} value={`alongside ${at}`}>
                {say('overview_alongside')} {nameOf(at)}
              </option>
            ))}
            {running.map((at) => (
              <option key={`during ${at}`} value={`during ${at}`}>
                {say('overview_during')} {nameOf(at)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  )
}

interface Props {
  say: Shared['say']
  ingredients: string
  steps: string
  rows: StepDraft[]
  change: (rows: StepDraft[]) => void
}

export const OverviewEditor = ({ say, ingredients, steps, rows, change }: Props) => {
  const lines = linesOf(ingredients).map((text) => {
    const { is_header, food } = parseIngredientLine(text)

    return { text, is_header, food }
  })
  const blocks = blocksOf(steps)
  const started = rows.some((row) => row.summary !== '')

  const start = () => {
    const guess = guessOverview(
      lines,
      blocks.map((text, index) => ({ text, ingredients: rows[index]?.ingredients ?? [] })),
    )
    change(
      guess.map((entry, index) => ({
        ...(rows[index] ?? blankStep),
        ...entry,
        summary: entry.summary ?? '',
      })),
    )
  }
  const edit = (index: number, part: Partial<StepDraft>) =>
    change(rows.map((row, at) => (at === index ? { ...row, ...part } : row)))

  const labelled = (index: number) => (rows[index]?.summary ?? '').trim() !== ''
  const continueWith = (index: number, source: number, on: boolean) =>
    change(
      rows.map((row, at) => {
        if (at === index) {
          return {
            ...row,
            builds_on: toggled(row.builds_on, source, on),
            starts_during: on && row.starts_during === source ? null : row.starts_during,
          }
        }

        return on ? { ...row, builds_on: toggled(row.builds_on, source, false) } : row
      }),
    )

  if (blocks.length === 0 || !lines.some((line) => !line.is_header)) return null

  return (
    <div class="panel stack">
      {blocks.length < 2 ? null : (
        <>
          <strong>{say('overview')}</strong>
          <p class="help">{started ? say('overview_split') : say('overview_help')}</p>
          {!started || overviewOf(lines, rows) !== undefined ? null : (
            <p class="help">{say('overview_empty')}</p>
          )}
          {started ? <Preview lines={lines} rows={rows} /> : null}
          <div>
            {started ? (
              <button type="button" onClick={() => change(rows.map((row) => ({ ...row, summary: '' })))}>
                {say('overview_remove')}
              </button>
            ) : (
              <button type="button" onClick={start}>
                {say('overview_start')}
              </button>
            )}
          </div>
        </>
      )}
      <strong>{say('step_parts')}</strong>
      <p class="help">{say('step_parts_help')}</p>
      <ol class="overview-steps">
        {blocks.map((text, index) => (
          <li key={index}>
            <p class="step-text">
              <b>{index + 1}.</b> {text.length > 120 ? `${text.slice(0, 120)}…` : text}
            </p>
            <StepIngredients
              say={say}
              lines={lines}
              rows={rows}
              index={index}
              change={(held) => edit(index, { ingredients: held })}
            />
            {started ? (
              <StepPlace
                say={say}
                rows={rows}
                index={index}
                shown={rows.flatMap((_, at) => (labelled(at) ? [at] : []))}
                edit={(part) => edit(index, part)}
                continueWith={(source, on) => continueWith(index, source, on)}
              />
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  )
}
