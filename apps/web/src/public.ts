import type { Lang } from '@byggvir/shared'

import { formatAmount, formatQuantity } from '@byggvir/shared'

const numberOrNull = (text: string | undefined): number | null =>
  text === undefined || text === '' ? null : Number(text)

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
          unit: quantity.dataset.unit === '' ? null : (quantity.dataset.unit ?? null),
        },
        factor,
        lang,
      )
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

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  void navigator.serviceWorker.register('/sw.js')
}
