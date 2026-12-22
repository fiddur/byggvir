import { useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'
import type { StepDraft } from './overview.tsx'

import { api } from '../api.ts'
import { shrunk } from '../image.ts'
import { blocksOf } from './overview.tsx'

interface Props {
  say: Shared['say']
  steps: string
  rows: StepDraft[]
  change: (index: number, edit: (image_ids: string[]) => string[]) => void
  fail: (failure: unknown) => void
}

export const StepPictures = ({ say, steps, rows, change, fail }: Props) => {
  const [uploading, setUploading] = useState<number>()
  const blocks = blocksOf(steps)
  if (blocks.length === 0) return null

  const add = async (index: number, files: File[]) => {
    setUploading(index)
    fail(undefined)
    try {
      for (const file of files) {
        const form = new FormData()
        form.append('file', await shrunk(file), 'image.jpg')
        const { image_id } = await api.post<{ image_id: string }>('/api/images', form)
        change(index, (held) => [...held, image_id])
      }
    } catch (caught) {
      fail(caught)
    } finally {
      setUploading(undefined)
    }
  }

  return (
    <div class="panel stack">
      <strong>{say('step_pictures')}</strong>
      <p class="help">{say('step_pictures_help')}</p>
      <ol class="step-pictures">
        {blocks.map((text, index) => (
          <li key={index}>
            <p class="help">
              {index + 1}. {text.length > 90 ? `${text.slice(0, 90)}…` : text}
            </p>
            <div class="bar">
              {(rows[index]?.image_ids ?? []).map((id) => (
                <span class="step-picture" key={id}>
                  <img src={`/img/${id}-thumb.jpg`} alt="" />
                  <button
                    type="button"
                    aria-label={say('remove_image')}
                    title={say('remove_image')}
                    onClick={() => change(index, (held) => held.filter((entry) => entry !== id))}
                  >
                    ×
                  </button>
                </span>
              ))}
              <label class="button">
                {uploading === index ? say('uploading') : say('add_picture')}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  disabled={uploading !== undefined}
                  onChange={(event) => {
                    const files = [...(event.currentTarget.files ?? [])]
                    event.currentTarget.value = ''
                    if (files.length > 0) void add(index, files)
                  }}
                />
              </label>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
