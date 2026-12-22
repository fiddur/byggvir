export interface PageRow {
  text: string
  is_header: boolean
}

interface Group {
  start: number
  end: number
  rows: string[]
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export const plain = (value: unknown): string =>
  typeof value !== 'string'
    ? ''
    : value
        .replaceAll(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
        .replaceAll(/<[^>]+>/g, '')
        .replaceAll(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
        .replaceAll(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
        .replaceAll(/&([a-z]+);/gi, (whole, name: string) => entities[name.toLowerCase()] ?? whole)
        .replaceAll(/[ \t]+/g, ' ')
        .replaceAll(/\n\s*\n+/g, '\n\n')
        .trim()

const row = (text: string): PageRow => ({ text, is_header: false })

const compact = (text: string): string => text.replaceAll(/[\s,]/g, '')

const splitAmount = (html: string, line: string, next: string | undefined): boolean => {
  const whole = /(?:^|\s)(\d+)$/.exec(line)?.[1]
  const decimals = /^\d+/.exec(next ?? '')?.[0]

  return whole !== undefined && decimals !== undefined && html.includes(`${whole},${decimals}`)
}

const cutAmount = (line: string, next: string): string[] => {
  const at = line.search(/\d+$/)

  return [line.slice(0, at).trim(), `${line.slice(at)},${next}`].filter((text) => text !== '')
}

const siblingGroups = (html: string): Group[] => {
  const groups: Group[] = []
  for (const match of html.matchAll(/<(li|div|p|span|td)\b[^<>]*>([^<]*)<\/\1>/gi)) {
    const text = plain(match[2]).replaceAll('\n', ' ')
    const end = match.index + match[0].length
    const last = groups.at(-1)
    if (last !== undefined && html.slice(last.end, match.index).trim() === '') {
      last.rows.push(text)
      last.end = end
    } else {
      groups.push({ start: match.index, end, rows: [text] })
    }
  }

  return groups.map((group) => ({ ...group, rows: group.rows.filter((text) => text !== '') }))
}

const headingBefore = (html: string, from: number, to: number): PageRow[] => {
  const headings = [...html.slice(from, to).matchAll(/<h([2-6])\b[^<>]*>([^<]*)<\/h\1>/gi)]
  const text = plain(headings.at(-1)?.[2])

  return text === '' ? [] : [{ text, is_header: true }]
}

const listedOnPage = (html: string, lines: string[]): PageRow[] | undefined => {
  const wanted = compact(lines.join(''))
  const groups = siblingGroups(html)

  for (const [first, { rows }] of groups.entries()) {
    const opening = compact(rows.join(''))
    if (opening === '' || !(wanted.startsWith(opening) || opening.startsWith(wanted))) continue

    const used: Group[] = []
    let joined = ''
    for (const group of groups.slice(first)) {
      joined += compact(group.rows.join(''))
      if (joined === '' || !(wanted.startsWith(joined) || joined.startsWith(wanted))) break

      used.push(group)
      if (joined.length >= wanted.length) {
        return used.flatMap((held, index) => [
          ...(used.length > 1 ? headingBefore(html, used[index - 1]?.end ?? 0, held.start) : []),
          ...held.rows.map(row),
        ])
      }
    }
  }

  return undefined
}

export const mendIngredients = (html: string, lines: string[]): PageRow[] => {
  if (!lines.some((line, index) => splitAmount(html, line, lines[index + 1]))) return lines.map(row)

  const glued = lines.reduce<string[]>((done, line) => {
    const last = done.at(-1)

    return last !== undefined && splitAmount(html, last, line)
      ? [...done.slice(0, -1), ...cutAmount(last, line)]
      : [...done, line]
  }, [])

  return listedOnPage(html, lines) ?? glued.map(row)
}

export const numberedSteps = (html: string): string[] => {
  const lists = [...html.matchAll(/<ol\b[^<>]*>([\s\S]*?)<\/ol>/gi)].map((list) =>
    [...(list[1] ?? '').matchAll(/<li\b[^<>]*>([\s\S]*?)<\/li>/gi)]
      .map((item) => plain(item[1]))
      .filter((text) => text !== ''),
  )
  const likely = lists.filter((steps) => steps.length > 1 && steps.join('').length / steps.length > 30)

  return likely.length === 1 ? (likely[0] ?? []) : []
}
