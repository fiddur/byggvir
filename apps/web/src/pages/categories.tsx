import type { Category } from '@byggvir/shared'

import { useEffect, useState } from 'preact/hooks'

import type { Shared } from '../main.tsx'

import { api } from '../api.ts'
import { errorText } from '../strings.ts'

export const Categories = ({ say }: Shared) => {
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState('')
  const [failure, setFailure] = useState<unknown>()

  const load = async () =>
    setCategories((await api.get<{ categories: Category[] }>('/api/categories')).categories)

  useEffect(() => {
    void load()
  }, [])

  const acting = (action: () => Promise<unknown>) => () => {
    setFailure(undefined)
    void action().then(load).catch(setFailure)
  }

  const change = (id: string, patch: Partial<Category>) =>
    acting(() => api.patch(`/api/categories/${id}`, patch))()

  return (
    <div class="stack">
      <h1 class="small">{say('categories')}</h1>
      <ul class="list">
        {categories.map((category, index) => (
          <li key={category.id}>
            <input
              class="grow"
              type="text"
              aria-label={say('name')}
              value={category.name}
              onChange={(event) => change(category.id, { name: event.currentTarget.value })}
            />
            <label class="check">
              <input
                type="checkbox"
                checked={category.show_on_front}
                onChange={(event) => change(category.id, { show_on_front: event.currentTarget.checked })}
              />
              {say('show_on_front')}
            </label>
            <button
              type="button"
              aria-label="↑"
              disabled={index === 0}
              onClick={acting(async () => {
                const order = categories.map((entry) => entry.id)
                order.splice(index - 1, 2, category.id, order[index - 1] ?? category.id)
                await Promise.all(
                  order.map((id, position) => api.patch(`/api/categories/${id}`, { position })),
                )
              })}
            >
              ↑
            </button>
            <a class="quiet" href={`/c/${category.slug}`}>
              {say('view')}
            </a>
            <button
              type="button"
              class="danger"
              onClick={() => {
                if (confirm(`${say('delete')}: ${category.name}?`)) {
                  acting(() => api.delete(`/api/categories/${category.id}`))()
                }
              }}
            >
              {say('delete')}
            </button>
          </li>
        ))}
      </ul>
      <form
        class="bar"
        onSubmit={(event) => {
          event.preventDefault()
          acting(async () => {
            await api.post('/api/categories', { name, position: categories.length })
            setName('')
          })()
        }}
      >
        <input
          type="text"
          style="width: 16rem"
          placeholder={say('new_category')}
          aria-label={say('new_category')}
          value={name}
          onInput={(event) => setName(event.currentTarget.value)}
        />
        <button type="submit" disabled={name.trim() === ''}>
          {say('add')}
        </button>
      </form>
      {failure === undefined ? null : <p class="error">{errorText(say, failure)}</p>}
    </div>
  )
}
