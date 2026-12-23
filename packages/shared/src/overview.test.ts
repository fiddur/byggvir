import { describe, expect, it } from 'vitest'

import { carriedRows, guessOverview, overviewOf, summaryParts } from './overview.ts'

const rows = (count: number) => Array.from({ length: count }, () => ({ is_header: false }))
const step = (
  summary: string | null,
  ingredients: number[],
  builds_on: number[] = [],
  starts_during: number | null = null,
  alongside: number | null = null,
) => ({ summary, ingredients, builds_on, starts_during, alongside })

describe('overviewOf', () => {
  it('puts parallel mixes in one column and spans what combines them', () => {
    const found = overviewOf(rows(4), [
      step('Rör', [0, 1]),
      step('Vispa', [2]),
      step('Blanda', [3]),
      step('Rör ihop', [], [0, 1, 2]),
      step('Grädda', [], [3]),
      step(null, []),
    ])

    expect(found?.columns).toBe(3)
    expect(found?.rows[0]?.cells).toEqual([
      { step: 0, column: 0, colspan: 1, rowspan: 2, tone: 1 },
      { step: 3, column: 1, colspan: 1, rowspan: 4, tone: 2 },
      { step: 4, column: 2, colspan: 1, rowspan: 4, tone: 4 },
    ])
    expect(found?.rows.map((row) => row.cells.length)).toEqual([3, 0, 1, 1])
  })

  it('leaves room for ingredients that join later, and lists steps without any first', () => {
    const found = overviewOf(rows(4), [
      step('Ugn 225°', []),
      step('Stek', [0]),
      step('Svälla', [1]),
      step('Blanda allt', [2, 3], [1, 2]),
    ])

    expect(found?.before).toEqual([0])
    expect(found?.rows.map((row) => row.ingredient)).toEqual([0, 1, 2, 3])
    expect(found?.rows[2]?.cells).toEqual([{ step: null, column: 0, colspan: 1, rowspan: 2, tone: 1 }])
  })

  it('fills every row to the same width and never loses an ingredient', () => {
    const found = overviewOf(
      [{ is_header: true }, ...rows(6)],
      [step('A', [1]), step('B', [2, 1], [0]), step('C', [3], [1]), step('D', [4]), step('E', [5])],
    )
    const width = (index: number) =>
      (found?.rows ?? [])
        .slice(0, index + 1)
        .reduce(
          (sum, row, at) =>
            sum +
            row.cells
              .filter((cell) => at + cell.rowspan > index)
              .reduce((total, cell) => total + cell.colspan, 0),
          0,
        )

    expect(found?.rows.map((row) => row.ingredient)).toEqual([1, 2, 3, 4, 5, 6])
    expect(found?.rows.map((_, index) => width(index))).toEqual([3, 3, 3, 3, 3, 3])
  })

  it('starts a step to the right of a longer one that is still going', () => {
    const found = overviewOf(rows(6), [
      step('Värm och rör', [0, 1]),
      step('Vispa', [2, 3], [], 0),
      step('Rör ner', [], [0, 1]),
      step('Nötter', [4, 5], [2]),
    ])

    expect(found?.columns).toBe(4)
    expect(found?.rows.map((row) => row.cells.map((cell) => [cell.step, cell.column, cell.colspan]))).toEqual(
      [
        [
          [0, 0, 2],
          [2, 2, 1],
          [3, 3, 1],
        ],
        [],
        [
          [null, 0, 1],
          [1, 1, 1],
        ],
        [],
        [[null, 0, 3]],
        [],
      ],
    )
  })

  it('puts a step in the same column as one that comes later in the text', () => {
    const found = overviewOf(rows(6), [
      step('Värm och rör', [0]),
      step('Vispa', [1]),
      step('Värm nötterna', [2, 3], [], null, 3),
      step('Rör ner äggvitan', [], [0, 1]),
      step('Rör ner nötter', [4], [2, 3]),
    ])

    expect(found?.columns).toBe(3)
    expect(
      found?.rows.map((row) => [row.ingredient, ...row.cells.map((cell) => [cell.step, cell.column])]),
    ).toEqual([
      [0, [0, 0], [3, 1], [4, 2]],
      [1, [1, 0]],
      [2, [null, 0], [2, 1]],
      [3],
      [4, [null, 0]],
      [5, [null, 0]],
    ])
  })

  it('moves the earlier of two parallel steps when the other one has to wait', () => {
    const found = overviewOf(rows(3), [
      step('Koka', [0]),
      step('Sila', [], [0]),
      step('Rosta', [1], [], null, 1),
      step('Hacka', [2], [], null, 2),
    ])

    expect(
      found?.rows.flatMap((row) => row.cells.filter((cell) => cell.step !== null).map((cell) => cell.column)),
    ).toEqual([0, 1, 1, 1])
  })

  it('ignores a parallel step that builds on this one', () => {
    const plainly = overviewOf(rows(2), [step('Vispa', [0]), step('Vänd', [1], [0]), step('Baka', [], [1])])
    const tangled = overviewOf(rows(2), [
      step('Vispa', [0], [], null, 2),
      step('Vänd', [1], [0], null, 0),
      step('Baka', [], [1], null, 0),
    ])

    expect(tangled).toEqual(plainly)
  })

  it('needs two labelled steps with something in them', () => {
    expect(overviewOf(rows(2), [step('Rör', [0, 1]), step(null, [], [0])])).toBeUndefined()
    expect(overviewOf(rows(2), [step('Ugn', []), step('Rör', [0, 1])])).toBeUndefined()
  })
})

describe('guessOverview', () => {
  const foods = ['lök', 'havregryn', 'köttfärs'].map((food) => ({ is_header: false, food }))

  it('tells a new bowl from a step that joins what came before', () => {
    const found = guessOverview(foods, [
      { text: 'Finhacka löken.', ingredients: [0] },
      { text: 'Blanda och låt svälla.', ingredients: [1] },
      { text: 'Blanda allt.\n\nVila.', ingredients: [2] },
      { text: 'Grädda i 10 min.', ingredients: [] },
      { text: 'Historik\n* 2018: mer', ingredients: [] },
    ])

    expect(found.map((entry) => entry.builds_on)).toEqual([[], [], [0, 1], [2], []])
    expect(found.map((entry) => entry.summary)).toEqual([
      'Finhacka löken',
      'Blanda och låt svälla',
      'Blanda allt',
      'Grädda i 10 min',
      null,
    ])
  })

  it('lets a step that says meanwhile start during the one before', () => {
    const found = guessOverview(foods, [
      { text: 'Rör löken i 40 minuter.', ingredients: [0] },
      { text: 'Rosta under tiden.', ingredients: [1] },
    ])

    expect(found.map((entry) => entry.starts_during)).toEqual([null, 0])
  })

  it('shortens a long sentence at its first comma', () => {
    const text = 'Finhacka löken, stek i ghee, tillsätt sojasås när löken är lätt brynd.'

    expect(guessOverview(foods, [{ text, ingredients: [0] }])[0]?.summary).toBe('Finhacka löken')
  })

  it('finds ingredients by name when no step has any', () => {
    const found = guessOverview(foods, [
      { text: 'Stek löken', ingredients: [] },
      { text: 'Tillsätt köttfärsen', ingredients: [] },
    ])

    expect(found.map((entry) => entry.ingredients)).toEqual([[0], [2]])
    expect(found[1]?.builds_on).toEqual([0])
  })
})

describe('carriedRows', () => {
  it('follows rows that are edited, split, moved and removed', () => {
    expect(carriedRows(['a', 'b', 'c'], ['a', 'b!', 'c'])).toEqual([0, 1, 2])
    expect(carriedRows(['a', 'b c', 'd'], ['a', 'b', 'c', 'd'])).toEqual([0, 1, undefined, 2])
    expect(carriedRows(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual([2, 0, 1])
    expect(carriedRows(['a', 'b', 'c'], ['a', 'c'])).toEqual([0, 2])
  })
})

describe('summaryParts', () => {
  it('splits at the first comma that is not a decimal comma', () => {
    expect(summaryParts('Rör i 1,5 dl, sakta')).toEqual({ main: 'Rör i 1,5 dl', detail: 'sakta' })
    expect(summaryParts('Vispa')).toEqual({ main: 'Vispa', detail: '' })
  })
})
