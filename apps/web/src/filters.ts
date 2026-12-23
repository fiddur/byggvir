const TYPING_PAUSE = 120

const addressOf = (form: HTMLFormElement): string => {
  const search = new URLSearchParams()
  for (const [name, value] of new FormData(form)) {
    const text = typeof value === 'string' ? value.trim() : ''
    if (text !== '') search.append(name, text)
  }

  return search.size === 0 ? '/' : `/?${search}`
}

const boxesOf = (within: ParentNode): HTMLInputElement[] => [
  ...within.querySelectorAll<HTMLInputElement>('.filters input[type=checkbox]'),
]

export const runFilters = (form: HTMLFormElement): void => {
  const field = form.querySelector<HTMLInputElement>('input[name=q]')
  const status = form.querySelector<HTMLElement>('.filter-status')
  let shown = addressOf(form)
  let asked = shown
  let pause: ReturnType<typeof setTimeout> | undefined
  let running: AbortController | undefined

  const reveal = (results: HTMLElement): void => {
    const height = window.visualViewport?.height ?? window.innerHeight
    if (results.getBoundingClientRect().top > height * 0.6) form.scrollIntoView({ block: 'start' })
  }

  const show = (address: string, next: Document): void => {
    const results = document.querySelector<HTMLElement>('#results')
    const fresh = next.querySelector<HTMLElement>('#results')
    if (results === null || fresh === null) throw new Error('No results in the answer')

    results.replaceWith(fresh)
    const foot = next.querySelector('.foot')
    if (foot !== null) document.querySelector('.foot')?.replaceWith(foot)

    const dead = new Set(
      boxesOf(next)
        .filter((box) => box.disabled)
        .map((box) => `${box.name} ${box.value}`),
    )
    for (const box of boxesOf(document)) box.disabled = dead.has(`${box.name} ${box.value}`)

    if (address === '/') document.querySelector('.masthead')?.classList.remove('filtered')
    else reveal(fresh)
    if (status !== null) {
      status.classList.remove('failed')
      status.textContent = fresh.querySelector('.count')?.textContent ?? ''
    }
    history.replaceState(history.state, '', address)
    shown = address
  }

  const load = async (address: string, { signal }: AbortController): Promise<void> => {
    try {
      const response = await fetch(address, { signal })
      if (!response.ok) throw new Error(`Status ${response.status}`)

      const text = await response.text()
      if (!signal.aborted) show(address, new DOMParser().parseFromString(text, 'text/html'))
    } catch {
      if (signal.aborted) return

      asked = shown
      if (status === null) return

      status.classList.add('failed')
      status.textContent = status.dataset.failed ?? ''
    }
  }

  const apply = (): void => {
    clearTimeout(pause)
    const address = addressOf(form)
    if (address === asked) return

    running?.abort()
    running = new AbortController()
    asked = address
    void load(address, running)
  }

  form.addEventListener('input', (event) => {
    clearTimeout(pause)
    if (event.target === field) pause = setTimeout(apply, TYPING_PAUSE)
    else apply()
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    apply()
    field?.blur()
  })

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || event.target.closest('#results .clear') === null) return
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return

    event.preventDefault()
    if (field !== null) field.value = ''
    for (const box of boxesOf(document)) box.checked = false
    apply()
    field?.focus({ preventScroll: true })
  })

  document.querySelector<HTMLInputElement>('.top.front .search input')?.addEventListener('focus', () => {
    window.scrollTo(0, 0)
    field?.focus({ preventScroll: true })
  })
}
