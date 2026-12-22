import type { Lang } from '@byggvir/shared'

import { formatAmount, formatQuantity, scaleNote } from '@byggvir/shared'

const numberOrNull = (text: string | undefined): number | null =>
  text === undefined || text === '' ? null : Number(text)

const textOrNull = (text: string | undefined): string | null =>
  text === undefined || text === '' ? null : text

const scale = (control: HTMLElement): void => {
  const base = Number(control.dataset.base ?? '1')
  const multiplier = control.dataset.multiplier === '1'
  const lang: Lang = control.dataset.lang === 'en' ? 'en' : 'sv'
  const output = control.querySelector('output')
  const stepSize = multiplier ? 0.5 : base >= 8 ? 2 : 1
  let current = base

  const show = (): void => {
    const factor = current / base
    if (output !== null) {
      output.textContent = multiplier
        ? `×${formatAmount(current, null, lang)}`
        : formatAmount(current, null, lang)
    }

    for (const quantity of document.querySelectorAll<HTMLElement>('.qty')) {
      quantity.textContent = formatQuantity(
        {
          amount: numberOrNull(quantity.dataset.amount),
          amount_max: numberOrNull(quantity.dataset.max),
          unit: textOrNull(quantity.dataset.unit),
        },
        factor,
        lang,
      )
    }

    for (const note of document.querySelectorAll<HTMLElement>('.note[data-note]')) {
      note.textContent = `, ${scaleNote(note.dataset.note ?? '', factor, textOrNull(note.dataset.unit), lang)}`
    }
  }

  for (const button of control.querySelectorAll<HTMLButtonElement>('button[data-step]')) {
    button.addEventListener('click', () => {
      const next = current + Number(button.dataset.step) * stepSize
      if (next < stepSize / 2 || next > base * 50) return

      current = next
      show()
    })
  }
}

for (const control of document.querySelectorAll<HTMLElement>('.servings')) scale(control)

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
