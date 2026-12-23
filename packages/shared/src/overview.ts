import { foldText } from './slug.ts'

export interface OverviewStep {
  summary: string | null
  ingredients: number[]
  builds_on: number[]
  starts_during: number | null
  alongside: number | null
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
  sources: Node[]
  own: number[]
  waits_for: number[]
  overlaps: number[]
}

const columnsOf = (
  nodes: Map<number, Node>,
  steps: OverviewStep[],
): { columnAt: (step: number) => number } => {
  const groups = new Map([...nodes.keys()].map((step) => [step, [step]]))
  const waitsOf = (step: number): number[] =>
    (groups.get(step) ?? []).flatMap((member) => nodes.get(member)?.waits_for ?? [])
  const comesAfter = (step: number, other: number, seen = new Set<number>()): boolean => {
    if (seen.has(step)) return false
    seen.add(step)

    return waitsOf(step).some(
      (earlier) => groups.get(earlier)?.includes(other) === true || comesAfter(earlier, other, seen),
    )
  }

  for (const step of nodes.keys()) {
    const other = steps[step]?.alongside ?? null
    const [group, joined] = [groups.get(step), other === null ? undefined : groups.get(other)]
    if (other === null || group === undefined || joined === undefined || group.includes(other)) continue
    if (comesAfter(step, other) || comesAfter(other, step)) continue

    const together = [...group, ...joined]
    for (const member of together) groups.set(member, together)
  }

  const found = new Map<number, number>()
  const columnAt = (step: number): number => {
    const known = found.get(step)
    if (known !== undefined) return known

    const column = Math.max(0, ...waitsOf(step).map((earlier) => columnAt(earlier) + 1))
    found.set(step, column)

    return column
  }

  return { columnAt }
}

export const overviewOf = (
  ingredients: { is_header: boolean }[],
  steps: OverviewStep[],
): Overview | undefined => {
  const usedIngredients = new Set<number>()
  const placed = new Map<number, Node>()
  const loose = new Map<number, Node>()
  const consumers = new Map<number, number>()
  const before: number[] = []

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
    if (running !== undefined && loose.has(running.step)) running.overlaps.push(step)
    const waits_for = [
      ...sources.flatMap((source) => [source.step, ...source.overlaps]),
      ...(running === undefined ? [] : [running.step]),
    ]
    const node = { step, sources, own, waits_for, overlaps: [] }
    for (const source of sources) consumers.set(source.step, step)
    placed.set(step, node)
    loose.set(step, node)
  })

  if (placed.size < 2) return undefined

  const { columnAt } = columnsOf(placed, steps)
  const endOf = ({ step, overlaps }: Node): number => {
    const consumer = consumers.get(step)
    if (overlaps.length === 0) return columnAt(step)

    return consumer === undefined
      ? Math.max(columnAt(step), ...overlaps.map(columnAt))
      : columnAt(consumer) - 1
  }
  const startOf = (node: Node): number => Math.min(columnAt(node.step), ...node.sources.map(startOf))
  const inOrder = (nodes: Node[]): Node[] => nodes.toSorted((a, b) => startOf(a) - startOf(b))
  const roots = inOrder([...loose.values()])
  const columns = Math.max(...roots.map(endOf)) + 1
  const toneOf = (node: Node): OverviewCell['tone'] => {
    if (columnAt(node.step) === 0) return 1
    if (endOf(node) === columns - 1) return 4

    return columnAt(node.step) === 1 ? 2 : 3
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

  const rowsOf = (node: Node): OverviewRow[] => {
    const column = columnAt(node.step)

    return withCell(
      [
        ...inOrder(node.sources).flatMap((source) => upTo(rowsOf(source), endOf(source) + 1, column)),
        ...upTo(plain(node.own), 0, column),
      ],
      { step: node.step, column, colspan: endOf(node) - column + 1, tone: toneOf(node) },
    )
  }

  const unused = ingredients.flatMap((row, index) =>
    row.is_header || usedIngredients.has(index) ? [] : [index],
  )

  return {
    before,
    columns,
    rows: [
      ...roots.flatMap((node) => upTo(rowsOf(node), endOf(node) + 1, columns)),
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
      return {
        summary: null,
        ingredients: entry.ingredients,
        builds_on: [],
        starts_during: null,
        alongside: null,
      }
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
      alongside: null,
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
