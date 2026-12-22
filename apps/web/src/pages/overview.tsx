import type { OverviewCell } from '@byggvir/shared'

import { carriedRows, guessOverview, overviewOf, parseIngredientLine, summaryParts } from '@byggvir/shared'

import type { Shared } from '../main.tsx'

export interface StepDraft {
  loaded?: number
  summary: string
  ingredients: number[]
  builds_on: number[]
  image_ids: string[]
}

export const blankStep: StepDraft = { summary: '', ingredients: [], builds_on: [], image_ids: [] }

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
      : { ...row, builds_on: moved(row.builds_on, origins).filter((at) => at < index) }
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
        class={`tone-${tone}${column === 0 ? ' first' : ''}${column > 0 && rowspan > 3 ? ' tall' : ''}`}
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
  const takenBefore = (kind: 'ingredients' | 'builds_on', value: number, index: number) =>
    rows.some((row, at) => at !== index && labelled(at) && row[kind].includes(value))

  if (blocks.length < 2 || lines.length === 0) return null

  return (
    <div class="panel stack">
      <strong>{say('overview')}</strong>
      <p class="help">
        {say('overview_help')} {started ? say('overview_split') : ''}
      </p>
      {started ? (
        <>
          {overviewOf(lines, rows) === undefined ? (
            <p class="help">{say('overview_empty')}</p>
          ) : (
            <Preview lines={lines} rows={rows} />
          )}
          <ol class="overview-steps">
            {blocks.map((text, index) => {
              const row = rows[index] ?? blankStep
              const sources = rows.flatMap((_, at) =>
                at < index &&
                labelled(at) &&
                (row.builds_on.includes(at) || !takenBefore('builds_on', at, index))
                  ? [at]
                  : [],
              )
              const own = lines.flatMap((line, at) =>
                !line.is_header && (row.ingredients.includes(at) || !takenBefore('ingredients', at, index))
                  ? [at]
                  : [],
              )

              return (
                <li key={index}>
                  <p class="help">
                    {index + 1}. {text.length > 90 ? `${text.slice(0, 90)}…` : text}
                  </p>
                  <label>
                    {say('overview_summary')}
                    <input
                      type="text"
                      maxLength={120}
                      placeholder={say('overview_summary_example')}
                      value={row.summary}
                      onInput={(event) => edit(index, { summary: event.currentTarget.value })}
                    />
                  </label>
                  {!labelled(index) || sources.length + own.length === 0 ? null : (
                    <fieldset>
                      <legend>{say('overview_inputs')}</legend>
                      {sources.map((at) => (
                        <label class="check from-step" key={`step-${at}`}>
                          <input
                            type="checkbox"
                            checked={row.builds_on.includes(at)}
                            onChange={(event) =>
                              edit(index, {
                                builds_on: toggled(row.builds_on, at, event.currentTarget.checked),
                              })
                            }
                          />
                          {at + 1}. {summaryParts(rows[at]?.summary ?? '').main}
                        </label>
                      ))}
                      {own.map((at) => (
                        <label class="check" key={`row-${at}`}>
                          <input
                            type="checkbox"
                            checked={row.ingredients.includes(at)}
                            onChange={(event) =>
                              edit(index, {
                                ingredients: toggled(row.ingredients, at, event.currentTarget.checked),
                              })
                            }
                          />
                          {lines[at]?.text}
                        </label>
                      ))}
                    </fieldset>
                  )}
                </li>
              )
            })}
          </ol>
          <div>
            <button type="button" onClick={() => change(rows.map((row) => ({ ...row, summary: '' })))}>
              {say('overview_remove')}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button type="button" onClick={start}>
            {say('overview_start')}
          </button>
        </div>
      )}
    </div>
  )
}
