import type { MarkdownKind, Marking } from '@byggvir/shared'

import { insertPictures, markMarkdown } from '@byggvir/shared'
import { markdownHtml } from '@byggvir/shared/markdown'
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks'

import type { Say } from './strings.ts'

import { api } from './api.ts'
import { shrunk } from './image.ts'
import { errorText } from './strings.ts'

const icon = (path: string) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
)

const tools = [
  { kind: 'bold', name: 'markdown_bold', face: <b>B</b> },
  { kind: 'italic', name: 'markdown_italic', face: <i>I</i> },
  { kind: 'heading', name: 'markdown_heading', face: 'H' },
  {
    kind: 'link',
    name: 'markdown_link',
    face: icon('M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1'),
  },
  { kind: 'list', name: 'markdown_list', face: icon('M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01') },
] as const

const shortcuts = new Map<string, MarkdownKind>([
  ['b', 'bold'],
  ['i', 'italic'],
])

const picturesIn = (files: FileList | null | undefined): File[] =>
  [...(files ?? [])].filter((file) => file.type.startsWith('image/'))

interface Props {
  label: string
  say: Say
  value: string
  short?: boolean
  change: (value: string) => void
}

export const MarkdownField = ({ label, say, value, short = false, change }: Props) => {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(value)
  const caret = useRef(value.length)
  const [selection, setSelection] = useState<Marking>()
  const [previewing, setPreviewing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  latest.current = value

  useLayoutEffect(() => {
    if (selection === undefined) return
    box.current?.focus()
    box.current?.setSelectionRange(selection.start, selection.end)
  }, [selection])

  const write = (marking: Marking) => {
    latest.current = marking.value
    caret.current = marking.end
    change(marking.value)
    setSelection(marking)
  }

  const mark = (kind: MarkdownKind) => {
    const { selectionStart: start, selectionEnd: end } = box.current ?? {
      selectionStart: value.length,
      selectionEnd: value.length,
    }
    write(markMarkdown(kind, { value, start, end }))
  }

  const add = async (files: File[]) => {
    const urls: string[] = []
    setFailure(undefined)
    setUploading(true)
    try {
      for (const file of files) {
        const form = new FormData()
        form.append('file', await shrunk(file), 'image.jpg')
        const { image_id } = await api.post<{ image_id: string }>('/api/images', form)
        urls.push(`/img/${image_id}.jpg`)
      }
    } catch (caught) {
      setFailure(caught instanceof Error ? { error: 'error' } : caught)
    } finally {
      setUploading(false)
    }
    if (urls.length > 0) {
      write(insertPictures(latest.current, box.current?.selectionEnd ?? caret.current, urls))
    }
  }

  return (
    <div class="markdown-field">
      <label for={id}>{label}</label>
      <div class="markdown-box">
        <div class="markdown-bar">
          <div role="tablist" aria-label={label}>
            {[false, true].map((preview) => (
              <button
                key={String(preview)}
                type="button"
                role="tab"
                aria-selected={previewing === preview}
                aria-controls={`${id}-panel`}
                onClick={() => {
                  if (preview) caret.current = box.current?.selectionEnd ?? caret.current
                  setPreviewing(preview)
                }}
              >
                {preview ? say('markdown_preview') : say('markdown_write')}
              </button>
            ))}
          </div>
          {previewing ? null : (
            <div class="markdown-tools">
              {tools.map(({ kind, name, face }) => (
                <button
                  key={kind}
                  type="button"
                  title={say(name)}
                  aria-label={say(name)}
                  onClick={() => mark(kind)}
                >
                  {face}
                </button>
              ))}
              <label class="button">
                {uploading ? say('uploading') : say('add_picture')}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  disabled={uploading}
                  onChange={(event) => {
                    const files = [...(event.currentTarget.files ?? [])]
                    event.currentTarget.value = ''
                    if (files.length > 0) void add(files)
                  }}
                />
              </label>
            </div>
          )}
        </div>
        <div id={`${id}-panel`} role="tabpanel">
          {previewing ? (
            <div class={short ? 'markdown-preview short' : 'markdown-preview'}>
              {value.trim() === '' ? (
                <p class="help">{say('markdown_empty')}</p>
              ) : (
                <div class="intro prose" dangerouslySetInnerHTML={{ __html: markdownHtml(value) }} />
              )}
            </div>
          ) : (
            <textarea
              id={id}
              class={short ? '' : 'tall'}
              ref={box}
              maxLength={20_000}
              value={value}
              onInput={(event) => change(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
                const kind = shortcuts.get(event.key.toLowerCase())
                if (kind === undefined) return
                event.preventDefault()
                mark(kind)
              }}
              onPaste={(event) => {
                const files = picturesIn(event.clipboardData?.files)
                if (files.length === 0 || event.clipboardData?.types.includes('text/plain')) return
                event.preventDefault()
                if (!uploading) void add(files)
              }}
              onDragOver={(event) => {
                if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
              }}
              onDrop={(event) => {
                const files = picturesIn(event.dataTransfer?.files)
                if (files.length === 0) return
                event.preventDefault()
                if (!uploading) void add(files)
              }}
            />
          )}
        </div>
      </div>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
      <p class="help">{say('markdown_help')}</p>
    </div>
  )
}
