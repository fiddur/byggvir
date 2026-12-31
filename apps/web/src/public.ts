import type { Lang, MeasureChoice, MeasuredRow } from '@byggvir/shared'

import {
  editableServings,
  formatServings,
  MEASURES_COOKIE,
  measureText,
  parseServings,
  readMeasures,
  showMeasures,
  stepServings,
  writeMeasures,
} from '@byggvir/shared'

import { runAppNudge } from './app-nudge.ts'
import { runFilters } from './filters.ts'
import { runShopping } from './shopping.ts'
import { runTimers } from './timers.ts'

const YEAR = 60 * 60 * 24 * 365

const heldMeasures = (): MeasureChoice =>
  readMeasures(
    document.cookie
      .split('; ')
      .find((part) => part.startsWith(`${MEASURES_COOKIE}=`))
      ?.slice(MEASURES_COOKIE.length + 1),
  )

const setText = (within: HTMLElement, selector: string, text: string): void => {
  const found = within.querySelector(selector)
  if (found !== null) found.textContent = text
}

const recipeRows = (): { item: HTMLElement; row: MeasuredRow }[] =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')].map((item) => {
    const row: MeasuredRow = JSON.parse(item.dataset.row ?? '{}')

    return { item, row }
  })

const ingredients = (control: HTMLElement): void => {
  const base = Number(control.dataset.base ?? '1')
  const lang: Lang = control.dataset.lang === 'en' ? 'en' : 'sv'
  const output = control.querySelector('output')
  const amount = control.querySelector('input')
  const rows = recipeRows()
  const panel = document.querySelector<HTMLElement>('.measures')
  const select = panel?.querySelector('select')
  const limit = panel?.querySelector('input')
  const limitLabel = panel?.querySelector<HTMLElement>('.limit')
  const estimated = panel?.querySelector<HTMLElement>('.estimated')
  let current = base
  let measures = heldMeasures()

  const show = (): void => {
    control.dataset.current = String(current)
    if (amount !== null && amount !== document.activeElement) amount.value = formatServings(current, lang)

    const shown = rows.map(({ item, row }) => {
      const parts = showMeasures(row, current / base, measures, lang)
      setText(item, '.qty', parts.quantity)
      setText(item, '.also', measureText.also(parts.also))
      setText(item, '.note', measureText.note(parts.note))

      return parts
    })

    if (limitLabel) limitLabel.hidden = measures.mode !== 'over'
    if (estimated) estimated.hidden = !shown.some((parts) => parts.estimated)
  }

  const editAmount = (field: HTMLInputElement): void => {
    let before = current
    let opening = false

    field.addEventListener('focus', () => {
      before = current
      opening = true
      field.value = editableServings(current, lang)
      field.select()
    })
    field.addEventListener('click', () => {
      if (opening) field.select()
      opening = false
    })
    field.addEventListener('input', () => {
      opening = false
      current = parseServings(field.value) ?? before
      show()
    })
    field.addEventListener('blur', () => {
      field.value = formatServings(current, lang)
    })
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        current = before
        show()
      }
      if (event.key === 'Escape' || event.key === 'Enter') field.blur()
    })
  }

  const choose = (): void => {
    measures = readMeasures(`${select?.value ?? ''}-${limit?.value ?? ''}`)
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${MEASURES_COOKIE}=${writeMeasures(measures)}; Path=/; Max-Age=${YEAR}; SameSite=Lax${secure}`
    show()
  }

  for (const button of control.querySelectorAll<HTMLButtonElement>('button[data-step]')) {
    button.addEventListener('click', () => {
      amount?.blur()
      current = stepServings(current, base, button.dataset.step === '1' ? 1 : -1)
      show()
      if (output !== null) output.textContent = formatServings(current, lang)
    })
  }

  if (amount !== null) editAmount(amount)

  if (select) {
    select.value = measures.mode
    select.addEventListener('change', choose)
  }
  if (limit) {
    limit.value = String(measures.limit)
    limit.addEventListener('input', choose)
  }
  show()
}

for (const control of document.querySelectorAll<HTMLElement>('.servings')) ingredients(control)

runTimers(document.documentElement.lang === 'en' ? 'en' : 'sv')

const shopping = document.querySelector<HTMLButtonElement>('button.shopping-open')
if (shopping !== null) runShopping(shopping, document.documentElement.lang === 'en' ? 'en' : 'sv')

const nudge = document.querySelector<HTMLElement>('.app-nudge')
if (nudge !== null) runAppNudge(nudge)

const filters = document.querySelector<HTMLFormElement>('.filters')
if (filters !== null) runFilters(filters)

const share = (link: HTMLAnchorElement): void => {
  const status = link.parentElement?.querySelector<HTMLElement>('.share-status')
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(link.href)
    if (status === null || status === undefined) return

    status.textContent = link.dataset.copied ?? ''
    setTimeout(() => {
      status.textContent = ''
    }, 3000)
  }
  const send = async (): Promise<void> => {
    const touch = matchMedia('(pointer: coarse)').matches
    if (!touch || !('share' in navigator)) return copy()

    try {
      await navigator.share({ title: link.dataset.title ?? '', url: link.href })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy()
    }
  }

  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return

    event.preventDefault()
    send().catch(() => location.assign(link.href))
  })
}

for (const link of document.querySelectorAll<HTMLAnchorElement>('a.share')) share(link)

for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-contact]')) {
  button.addEventListener('click', () => {
    const address = atob(button.dataset.contact ?? '')
      .split('')
      .toReversed()
      .join('')
    const link = document.createElement('a')
    link.href = `mailto:${address}`
    link.textContent = address
    button.replaceWith(link)
    link.focus()
  })
}

const shrinkOnScroll = (header: HTMLElement): void => {
  const logo = header.querySelector<HTMLElement>('.logo')
  const search = document.querySelector<HTMLElement>('.masthead .search')
  let waiting = false

  const update = (): void => {
    waiting = false
    const range = logo === null ? 0 : logo.offsetHeight - header.offsetHeight / 2
    const progress = range <= 0 ? 1 : Math.min(1, Math.max(0, window.scrollY / range))
    header.style.setProperty('--shrink', progress.toFixed(3))
    header.classList.toggle('stuck', window.scrollY > 0)
    header.classList.toggle(
      'searchable',
      search !== null && search.getBoundingClientRect().bottom < header.offsetHeight,
    )
  }

  const schedule = (): void => {
    if (waiting) return

    waiting = true
    requestAnimationFrame(update)
  }

  header.classList.add('live')
  update()
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
}

const front = document.querySelector<HTMLElement>('.top.front')
if (front !== null && !matchMedia('(prefers-reduced-motion: reduce)').matches) shrinkOnScroll(front)

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  void navigator.serviceWorker.register('/sw.js')
}
