import { foldText } from './slug.ts'

export interface OverviewStep {
  summary: string | null
  ingredients: number[]
  builds_on: number[]
  starts_during: number | null
}

export interface OverviewCell {
  step: number | null
  column: number
  colspan: number
  rowspan: number
  tone: 1 | 2 | 3 | 4
}

export interface OverviewRow {
  ingredient: number
  group_start: boolean
  cells: OverviewCell[]
}

export interface Overview {
  before: number[]
  columns: number
  rows: OverviewRow[]
}

export const summaryParts = (summary: string): { main: string; detail: string } => {
  const at = summary.search(/,\s/)

  return at === -1
    ? { main: summary, detail: '' }
    : { main: summary.slice(0, at).trim(), detail: summary.slice(at + 1).trim() }
}

interface Node {
  step: number
  column: number
  end: number
  overlapped: boolean
  sources: Node[]
  own: number[]
}

export const overviewOf = (
  ingredients: { is_header: boolean }[],
  steps: OverviewStep[],
): Overview | undefined => {
  const usedIngredients = new Set<number>()
  const placed = new Map<number, Node>()
  const loose = new Map<number, Node>()
  const before: number[] = []
  let count = 0

  steps.forEach((entry, step) => {
    if (entry.summary === null || entry.summary.trim() === '') return

    const own = [...new Set(entry.ingredients)]
      .filter((index) => ingredients[index]?.is_header === false && !usedIngredients.has(index))
      .toSorted((a, b) => a - b)
    const sources = [...loose.values()].filter((node) => entry.builds_on.includes(node.step))
    if (own.length === 0 && sources.length === 0) {
      before.push(step)

      return
    }

    for (const index of own) usedIngredients.add(index)
    for (const node of sources) loose.delete(node.step)
    const running =
      entry.starts_during === null || entry.builds_on.includes(entry.starts_during)
        ? undefined
        : placed.get(entry.starts_during)
    const column = Math.max(
      ...sources.map((node) => node.end + 1),
      running === undefined ? 0 : running.column + 1,
    )
    if (running !== undefined && loose.has(running.step)) {
      running.overlapped = true
      running.end = Math.max(running.end, column)
    }
    for (const node of sources) if (node.overlapped) node.end = column - 1
    const node = { step, column, end: column, overlapped: false, sources, own }
    placed.set(step, node)
    loose.set(step, node)
    count += 1
  })

  if (count < 2) return undefined

  const roots = [...loose.values()]
  const columns = Math.max(...roots.map((node) => node.end)) + 1
  const toneOf = (node: Node): OverviewCell['tone'] => {
    if (node.column === 0) return 1
    if (node.end === columns - 1) return 4

    return node.column === 1 ? 2 : 3
  }

  const withCell = (rows: OverviewRow[], cell: Omit<OverviewCell, 'rowspan'>): OverviewRow[] =>
    cell.colspan === 0
      ? rows
      : rows.map((row, index) =>
          index === 0 ? { ...row, cells: [...row.cells, { ...cell, rowspan: rows.length }] } : row,
        )
  const upTo = (rows: OverviewRow[], from: number, to: number): OverviewRow[] =>
    withCell(rows, { step: null, column: from, colspan: to - from, tone: 1 })
  const plain = (indexes: number[]): OverviewRow[] =>
    indexes.map((ingredient, at) => ({ ingredient, group_start: at === 0, cells: [] }))

  const rowsOf = (node: Node): OverviewRow[] =>
    withCell(
      [
        ...node.sources.flatMap((source) => upTo(rowsOf(source), source.end + 1, node.column)),
        ...upTo(plain(node.own), 0, node.column),
      ],
      {
        step: node.step,
        column: node.column,
        colspan: node.end - node.column + 1,
        tone: toneOf(node),
      },
    )

  const unused = ingredients.flatMap((row, index) =>
    row.is_header || usedIngredients.has(index) ? [] : [index],
  )

  return {
    before,
    columns,
    rows: [
      ...roots.flatMap((node) => upTo(rowsOf(node), node.end + 1, columns)),
      ...upTo(plain(unused), 0, columns),
    ],
  }
}

const joins =
  /(^|[^\p{L}])(allt|alla|ovanstående|tillsätt|häll i|rör i|rör ner|vänd ner|vänd i|smeten|degen|all|everything|add|stir in|fold in|dough|batter)(?!\p{L})/iu

const shortened = (text: string): string => {
  const [sentence = ''] = text.trim().split(/[.!?](?:\s|$)|\n/)
  if (sentence.length <= 40) return sentence.trim()

  const cut = sentence.slice(0, 41)
  const comma = cut.indexOf(', ')

  return cut.slice(0, comma > 8 ? comma : cut.lastIndexOf(' ')).trim()
}

const mentions = (text: string, food: string | null): boolean => {
  const name = foldText(food ?? '').trim()

  return name.length > 2 && foldText(text).includes(name)
}

export const guessOverview = (
  ingredients: { is_header: boolean; food: string | null }[],
  steps: { text: string; ingredients: number[] }[],
): OverviewStep[] => {
  const linked = steps.some((entry) => entry.ingredients.length > 0)
  const taken = new Set<number>()
  let loose: number[] = []

  return steps.map((entry, step) => {
    if (/^\s*[*•-]\s/m.test(entry.text)) {
      return { summary: null, ingredients: entry.ingredients, builds_on: [], starts_during: null }
    }

    const own = linked
      ? entry.ingredients
      : ingredients.flatMap((row, index) =>
          !row.is_header && !taken.has(index) && mentions(entry.text, row.food) ? [index] : [],
        )
    for (const index of own) taken.add(index)

    const builds_on = own.length === 0 || joins.test(entry.text) ? loose : []
    if (own.length > 0 || builds_on.length > 0) {
      loose = [...loose.filter((index) => !builds_on.includes(index)), step]
    }

    const meanwhile = step > 0 && builds_on.length === 0 && /under tiden|meanwhile/i.test(entry.text)

    return {
      summary: shortened(entry.text),
      ingredients: own,
      builds_on,
      starts_during: meanwhile ? step - 1 : null,
    }
  })
}

export const carriedRows = (before: string[], after: string[]): (number | undefined)[] => {
  const free = new Set(before.keys())
  const found = after.map((text) => {
    const at = [...free].find((index) => before[index] === text)
    if (at !== undefined) free.delete(at)

    return at
  })

  return found.map((at, index) => {
    if (at !== undefined) return at

    const previous = found.slice(0, index).findLast((entry) => entry !== undefined) ?? -1
    const next = found.slice(index).find((entry) => entry !== undefined) ?? before.length
    const [near] = [...free].filter((entry) => entry > previous && entry < next)
    if (near !== undefined) free.delete(near)

    return near
  })
}
