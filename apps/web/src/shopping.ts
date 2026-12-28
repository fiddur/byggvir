import type {
  GrottiConnection,
  GrottiSettings,
  Lang,
  ShoppingComparison,
  ShoppingList,
  ShoppingRow,
  TextKey,
} from '@byggvir/shared'

import { atHomeText, formatServings, quantityText, startsOnList, t } from '@byggvir/shared'

import { api, isApiError } from './api.ts'
import { element } from './element.ts'

const LAST_LIST = 'byggvir_shopping_list'

const lastList = (): string | null => {
  try {
    return localStorage.getItem(LAST_LIST)
  } catch {
    return null
  }
}

const holdLastList = (id: string): void => {
  try {
    localStorage.setItem(LAST_LIST, id)
  } catch {}
}

const problems: Record<string, TextKey> = {
  not_signed_in: 'shopping_signed_out',
  grotti_not_connected: 'shopping_connect_again',
  grotti_sign_in_again: 'shopping_connect_again',
  grotti_not_allowed: 'shopping_not_allowed',
  grotti_list_gone: 'shopping_list_gone',
  grotti_recipe_changed: 'shopping_recipe_changed',
  not_found: 'shopping_recipe_changed',
}

const reasons = {
  no_household: 'shopping_no_household',
  no_right: 'shopping_no_right',
  household_not_chosen: 'shopping_household_not_chosen',
} as const

const IN_SETTINGS = new Set([
  'not_signed_in',
  'grotti_not_connected',
  'grotti_sign_in_again',
  'grotti_not_allowed',
])

const codeOf = (failure: unknown): string => (isApiError(failure) ? failure.error : 'failed')

interface Opened {
  dialog: HTMLDialogElement
  connection: GrottiConnection
}

interface Shown {
  row: ShoppingRow
  box: HTMLInputElement
}

export const runShopping = (opener: HTMLButtonElement, lang: Lang): void => {
  const { recipe: recipe_id = '', slug = '' } = opener.dataset
  const settings = `/app/settings?recipe=${encodeURIComponent(slug)}#grotti`

  const servings = (): { count: number; text: string } => {
    const control = document.querySelector<HTMLElement>('.servings')
    const count = Number(control?.dataset.current ?? control?.dataset.base ?? '1')
    const label = control?.querySelector('.servings-label')?.textContent ?? ''

    return { count, text: `${label}: ${formatServings(count, lang)}` }
  }

  const problemText = (failure: unknown): (Node | string)[] => {
    const code = codeOf(failure)
    const link = element('a', '', t(lang, 'shopping_to_settings'))
    link.href = settings

    return [t(lang, problems[code] ?? 'shopping_no_answer'), ...(IN_SETTINGS.has(code) ? [' ', link] : [])]
  }

  const show = ({ dialog, connection }: Opened): void => {
    const { count, text } = servings()
    const title = element('h2', '', t(lang, 'shopping_title'))
    title.id = 'shopping-title'
    const close = element('button', 'shopping-close', '✕')
    close.type = 'button'
    close.setAttribute('aria-label', t(lang, 'shopping_close'))
    const select = element('select', '')
    const choice = element('label', 'shopping-list', t(lang, 'shopping_list'), select)
    const why = element('p', 'shopping-why')
    const rows = element('ul', '')
    const news = element('p', 'shopping-news')
    news.setAttribute('role', 'status')
    const send = element('button', 'shopping-send')
    send.type = 'submit'
    const again = element('button', 'shopping-again', t(lang, 'shopping_again'))
    again.type = 'button'
    const host = element('a', '', new URL(connection.address).host)
    host.href = connection.address
    const who = element(
      'p',
      'shopping-who',
      `${t(lang, 'shopping_connected_to')} `,
      host,
      ` ${t(lang, 'shopping_as')} ${connection.name}`,
    )
    const form = element(
      'form',
      '',
      element('header', '', title, close),
      choice,
      element('p', 'shopping-for', text),
      why,
      rows,
      element('footer', '', news, element('div', 'shopping-buttons', again, send), who),
    )
    dialog.replaceChildren(form)
    dialog.setAttribute('aria-labelledby', title.id)

    let lists: ShoppingList[] = []
    let shown: Shown[] = []
    let household: string | null | undefined
    let asking = 0
    let is_busy = false
    let attempt = { id: crypto.randomUUID(), sent: '' }

    const chosen = (): ShoppingList | undefined => lists.find(({ id }) => id === select.value)
    const ticked = (): ShoppingRow[] => shown.filter(({ box }) => box.checked).map(({ row }) => row)

    const count_text = (number: number): string =>
      `${number} ${t(lang, number === 1 ? 'shopping_thing' : 'shopping_things')}`

    const update = (): void => {
      const number = ticked().length
      send.textContent = `${t(lang, 'shopping_put')} ${count_text(number)} ${t(lang, 'shopping_on_list')}`
      send.disabled = is_busy || number === 0 || chosen() === undefined
      select.disabled = is_busy
      again.disabled = is_busy
      for (const { box } of shown) box.disabled = is_busy
      choice.hidden = lists.length === 0
      send.hidden = lists.length === 0
      dialog.setAttribute('aria-busy', String(is_busy))
    }

    const say = (...words: (Node | string)[]): void => {
      news.replaceChildren(...words)
      news.classList.remove('wrong')
    }

    const complain = (failure: unknown, retry?: () => void): void => {
      say(...problemText(failure))
      news.classList.add('wrong')
      again.hidden = retry === undefined
      again.onclick = retry ?? null
    }

    const calm = (words: string): void => {
      say(words)
      again.hidden = true
    }

    const rowItem = (row: ShoppingRow): { item: HTMLLIElement; shown: Shown } => {
      const box = element('input', '')
      box.type = 'checkbox'
      box.checked = startsOnList(row)
      box.addEventListener('change', update)
      const state = atHomeText(row, lang)
      const item = element(
        'li',
        '',
        element(
          'label',
          '',
          box,
          element(
            'span',
            'shopping-name',
            row.name,
            ...(state === '' ? [] : [' ', element('small', '', state)]),
          ),
          element('span', 'shopping-amount', row.to_add === null ? '' : quantityText(row.to_add, lang)),
        ),
      )

      return { item, shown: { row, box } }
    }

    const showRows = (comparison: ShoppingComparison): void => {
      const made = comparison.rows.map(rowItem)
      shown = made.map((one) => one.shown)
      rows.replaceChildren(...made.map(({ item }) => item))
      why.textContent = comparison.why === null ? '' : t(lang, reasons[comparison.why])
    }

    const compare = async (): Promise<void> => {
      const list = chosen()
      if (list === undefined || list.household_id === household) {
        update()

        return
      }

      asking += 1
      const mine = asking
      household = undefined
      shown = []
      rows.replaceChildren()
      why.textContent = ''
      calm(t(lang, 'shopping_looking'))
      update()
      try {
        const comparison = await api.post<ShoppingComparison>('/api/grotti/compare', {
          recipe_id,
          servings: count,
          household_id: list.household_id,
        })
        if (mine !== asking) return

        household = list.household_id
        showRows(comparison)
        calm('')
      } catch (failure) {
        if (mine === asking) complain(failure, () => void compare())
      }
      update()
    }

    const listOption = ({ id, name, household_name }: ShoppingList): HTMLOptionElement => {
      const option = element('option', '', household_name === null ? name : `${name} (${household_name})`)
      option.value = id

      return option
    }

    const readLists = async (): Promise<void> => {
      const before = select.value === '' ? lastList() : select.value
      const answer = await api.get<{ lists: ShoppingList[] }>('/api/grotti/lists')
      lists = answer.lists
      select.replaceChildren(...lists.map(listOption))
      if (lists.some(({ id }) => id === before)) select.value = before ?? ''
    }

    const sayNoLists = (): void => {
      const link = element('a', '', t(lang, 'shopping_to_settings'))
      link.href = settings
      say(`${t(lang, 'shopping_no_lists')} `, link)
      why.textContent = ''
      shown = []
      rows.replaceChildren()
      again.hidden = true
      update()
    }

    const load = async (): Promise<void> => {
      calm(t(lang, 'shopping_looking'))
      update()
      try {
        await readLists()
      } catch (failure) {
        if (dialog.open && ['grotti_sign_in_again', 'grotti_not_connected'].includes(codeOf(failure))) {
          location.assign(settings)

          return
        }
        complain(failure, () => void load())
        update()

        return
      }
      if (lists.length > 0) return compare()

      sayNoLists()
    }

    const finish = (list: ShoppingList, added: number): void => {
      const link = element('a', '', t(lang, 'shopping_open_list'))
      link.href = `${connection.address}/lists/${encodeURIComponent(list.id)}`
      const done = element(
        'p',
        'shopping-done',
        `${t(lang, 'shopping_done')} ${count_text(added)} ${t(lang, added === 1 ? 'shopping_is_on' : 'shopping_are_on')} ${list.name}. `,
        link,
      )
      done.setAttribute('role', 'status')
      done.tabIndex = -1
      form.replaceChildren(element('header', '', title, close), done, who)
      done.focus()
    }

    const pickAnother = async (failure: unknown): Promise<void> => {
      try {
        await readLists()
        if (lists.length === 0) return sayNoLists()

        await compare()
        if (household !== undefined) complain(failure)
      } catch (other) {
        complain(other, () => void load())
      }
    }

    const add = async (): Promise<void> => {
      const list = chosen()
      const items = ticked().map(({ ingredient_id, to_add, thing_id }) => ({
        ingredient_id,
        amount: to_add?.amount ?? null,
        unit: to_add?.unit ?? null,
        thing_id,
      }))
      if (is_busy || list === undefined || items.length === 0) return

      const sent = JSON.stringify([list.id, items])
      if (attempt.sent !== '' && attempt.sent !== sent) attempt = { id: crypto.randomUUID(), sent }
      attempt.sent = sent
      is_busy = true
      calm(t(lang, 'shopping_sending'))
      update()
      try {
        const { added } = await api.post<{ added: number }>('/api/grotti/add', {
          recipe_id,
          list_id: list.id,
          change_id: attempt.id,
          items,
        })
        holdLastList(list.id)
        finish(list, added)
      } catch (failure) {
        if (codeOf(failure) === 'grotti_list_gone') await pickAnother(failure)
        else complain(failure)
        is_busy = false
        update()
      }
    }

    close.addEventListener('click', () => dialog.close())
    select.addEventListener('change', () => void compare())
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      void add()
    })
    again.hidden = true
    dialog.showModal()
    void load()
  }

  const fail = (failure: unknown): void => {
    const note = opener.parentElement?.querySelector<HTMLElement>('.shopping-news')
    note?.replaceChildren(...problemText(failure))
  }

  const open = async (): Promise<void> => {
    opener.disabled = true
    try {
      const { connection } = await api.get<GrottiSettings>('/api/grotti')
      if (connection === null || connection.state === 'sign_in_again') {
        location.assign(settings)

        return
      }

      const dialog = element('dialog', 'shopping')
      dialog.addEventListener('close', () => {
        dialog.remove()
        opener.focus()
      })
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close()
      })
      document.body.append(dialog)
      opener.parentElement?.querySelector('.shopping-news')?.replaceChildren()
      show({ dialog, connection })
    } catch (failure) {
      if (codeOf(failure) === 'not_signed_in') location.assign(settings)
      else fail(failure)
    } finally {
      opener.disabled = false
    }
  }

  opener.addEventListener('click', () => void open())

  const here = new URL(location.href)
  if (here.searchParams.get('grotti') === 'connected') {
    here.searchParams.delete('grotti')
    history.replaceState(null, '', here)
    void open()
  }
}
