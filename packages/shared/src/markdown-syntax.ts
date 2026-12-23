export interface Marking {
  value: string
  start: number
  end: number
}

export type MarkdownKind = 'bold' | 'italic' | 'heading' | 'link' | 'list'

export const LINK_START = 'https://'

const wrapped = ({ value, start, end }: Marking, mark: string): Marking => {
  const before = start - mark.length
  const held = before >= 0 && value.slice(before, start) === mark && value.startsWith(mark, end)

  return held
    ? {
        value: `${value.slice(0, before)}${value.slice(start, end)}${value.slice(end + mark.length)}`,
        start: before,
        end: end - mark.length,
      }
    : {
        value: `${value.slice(0, start)}${mark}${value.slice(start, end)}${mark}${value.slice(end)}`,
        start: start + mark.length,
        end: end + mark.length,
      }
}

const linked = ({ value, start, end }: Marking): Marking => {
  const at = end + 3

  return {
    value: `${value.slice(0, start)}[${value.slice(start, end)}](${LINK_START})${value.slice(end)}`,
    start: at,
    end: at + LINK_START.length,
  }
}

const prefixed = ({ value, start, end }: Marking, prefix: string): Marking => {
  const from = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1
  const next = value.indexOf('\n', end)
  const to = next === -1 ? value.length : next
  const lines = value.slice(from, to).split('\n')
  const held = lines.every((line) => line.startsWith(prefix))
  const made = lines
    .map((line) => (held ? line.slice(prefix.length) : line.startsWith(prefix) ? line : `${prefix}${line}`))
    .join('\n')
  const last = from + made.length

  return {
    value: `${value.slice(0, from)}${made}${value.slice(to)}`,
    start: start === end ? last : from,
    end: last,
  }
}

export const markMarkdown = (kind: MarkdownKind, marking: Marking): Marking => {
  if (kind === 'bold') return wrapped(marking, '**')
  if (kind === 'italic') return wrapped(marking, '_')
  if (kind === 'link') return linked(marking)

  return prefixed(marking, kind === 'heading' ? '# ' : '- ')
}

export const insertPictures = (value: string, at: number, urls: string[]): Marking => {
  const before = value.slice(0, at)
  const after = value.slice(at)
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const trail = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const caret = before.length + lead.length + 2

  const pictures = urls.map((url) => `![](${url})`).join('\n\n')

  return { value: `${before}${lead}${pictures}${trail}${after}`, start: caret, end: caret }
}
