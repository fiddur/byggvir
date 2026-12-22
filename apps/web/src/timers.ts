import type { Lang, Timer } from '@byggvir/shared'

import {
  adjustTimer,
  formatClock,
  isDone,
  isForgotten,
  isRinging,
  pauseTimer,
  resumeTimer,
  startTimer,
  t,
  timerLeft,
  timerStep,
} from '@byggvir/shared'

const HELD = 'byggvir_timers'
const RING_EVERY = 2000
const ASK_AGAIN = 10_000
const AWAKE_LIMIT = 3 * 60 * 60 * 1000

const readHeld = (): Timer[] => {
  try {
    const held: Timer[] = JSON.parse(localStorage.getItem(HELD) ?? '[]')

    return held.filter((timer) => !isForgotten(timer, Date.now()))
  } catch {
    return []
  }
}

const hold = (timers: Timer[]): void => {
  try {
    localStorage.setItem(HELD, JSON.stringify(timers))
  } catch {}
}

const bell = () => {
  let audio: AudioContext | undefined
  let last = 0

  const unlock = (): void => {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {})
  }

  const tone = (context: AudioContext, frequency: number, at: number): void => {
    const sound = context.createOscillator()
    const volume = context.createGain()
    sound.type = 'triangle'
    sound.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.6, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35)
    sound.connect(volume).connect(context.destination)
    sound.start(at)
    sound.stop(at + 0.4)
  }

  const ring = (now: number): void => {
    if (now - last < RING_EVERY) return

    last = now
    if (navigator.userActivation?.hasBeenActive === true) navigator.vibrate?.([300, 150, 300])
    if (audio?.state !== 'running') return

    for (const [index, frequency] of [880, 1175, 880].entries()) {
      tone(audio, frequency, audio.currentTime + index * 0.25)
    }
  }

  return { unlock, ring }
}

const screenLight = () => {
  let held: WakeLockSentinel | undefined
  let asking = false
  let wanted = false

  const release = (): void => {
    void held?.release().catch(() => {})
    held = undefined
  }

  const keep = (on: boolean): void => {
    wanted = on
    if (!on) release()
    if (!on || asking || held?.released === false) return
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return

    asking = true
    navigator.wakeLock
      .request('screen')
      .then((lock) => {
        held = lock
        asking = false
        if (!wanted) release()
      })
      .catch(() => {
        setTimeout(() => {
          asking = false
        }, ASK_AGAIN)
      })
  }

  return { keep }
}

const onEveryHalfSecond = (run: () => void): (() => void) => {
  try {
    const source = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)']))
    const worker = new Worker(source)
    worker.addEventListener('message', run)

    return () => {
      worker.terminate()
      URL.revokeObjectURL(source)
    }
  } catch {
    const interval = setInterval(run, 500)

    return () => clearInterval(interval)
  }
}

const element = <Name extends keyof HTMLElementTagNameMap>(
  name: Name,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Name] => {
  const made = document.createElement(name)
  made.className = className
  made.append(...children)

  return made
}

interface Row {
  item: HTMLElement
  update: (timer: Timer, now: number) => void
}

type Change = (timer: Timer, now: number) => Timer

let started = false

export const runTimers = (lang: Lang): void => {
  if (started) return

  started = true
  const dock = element('section', 'timers')
  dock.setAttribute('aria-label', t(lang, 'timers'))
  const list = element('ul', '')
  const news = element('p', 'timers-news')
  news.setAttribute('role', 'alert')
  dock.append(list, element('p', 'timers-help', t(lang, 'timers_help')), news)

  const { unlock, ring } = bell()
  const { keep } = screenLight()
  const rows = new Map<string, Row>()
  const announced = new Set<string>()
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('button.timer')]
  const pageTitle = document.title
  let timers = readHeld()
  let stopTicking: (() => void) | undefined

  const save = (next: Timer[]): void => {
    timers = next
    hold(timers)
    show()
  }

  const change = (id: string, apply: Change): void => {
    unlock()
    const now = Date.now()
    save(timers.map((timer) => (timer.id === id ? apply(timer, now) : timer)))
  }

  const rowOf = ({ id, path, title, step, label }: Timer): Row => {
    const clock = element('span', 'timer-clock')
    const until = element('span', 'timer-until')
    const link = element('a', 'timer-name', `${t(lang, 'step')} ${step} · ${label} · ${title}`)
    link.href = `${path}#steg-${step}`
    const button = (className: string, press: () => void): HTMLButtonElement => {
      const made = element('button', className)
      made.type = 'button'
      made.addEventListener('click', press)

      return made
    }
    const less = button('timer-less', () =>
      change(id, (held, now) => adjustTimer(held, -timerStep(held), now)),
    )
    const more = button('timer-more', () =>
      change(id, (held, now) => adjustTimer(held, timerStep(held), now)),
    )
    const pause = button('timer-pause', () =>
      change(id, (held, now) => (held.ends_at === null ? resumeTimer(held, now) : pauseTimer(held, now))),
    )
    const stop = button('timer-stop', () => save(timers.filter((held) => held.id !== id)))
    const bar = element('progress', '')
    bar.max = 1
    bar.setAttribute('aria-hidden', 'true')
    stop.textContent = '✕'
    stop.setAttribute('aria-label', t(lang, 'timer_stop'))
    stop.title = t(lang, 'timer_stop')

    const item = element(
      'li',
      '',
      element('div', 'timer-text', link, element('div', 'timer-time', clock, until)),
      element('div', 'timer-buttons', less, more, pause, stop),
      bar,
    )

    const update = (timer: Timer, now: number): void => {
      const left = timerLeft(timer, now)
      const done = isDone(timer, now)
      const paused = timer.ends_at === null
      const minutes = timerStep(timer)
      const pauseText = t(lang, paused ? 'timer_resume' : 'timer_pause')

      item.classList.toggle('done', done)
      item.classList.toggle('ringing', isRinging(timer, now))
      clock.textContent = formatClock(left)
      until.textContent = done
        ? t(lang, 'timer_done')
        : paused
          ? t(lang, 'timer_paused')
          : `${t(lang, 'timer_until')} ${new Date(now + left).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}`
      less.textContent = `−${minutes}`
      less.setAttribute('aria-label', `${t(lang, 'timer_less')} ${minutes} min`)
      less.disabled = left <= minutes * 60_000
      more.textContent = `+${minutes}`
      more.setAttribute('aria-label', `${t(lang, 'timer_more')} ${minutes} min`)
      pause.textContent = paused ? '▶\uFE0E' : '⏸\uFE0E'
      pause.setAttribute('aria-label', pauseText)
      pause.title = pauseText
      pause.disabled = done
      bar.value = done ? 1 : 1 - left / timer.total_ms
    }

    return { item, update }
  }

  const showButtons = (now: number): void => {
    for (const button of buttons) {
      const timer = timers.find((held) => held.id === button.dataset.timer)
      const left = button.querySelector('.timer-left')
      button.classList.toggle('on', timer !== undefined)
      if (left !== null) left.textContent = timer === undefined ? '' : formatClock(timerLeft(timer, now))
    }
  }

  const announce = (timer: Timer, now: number): void => {
    if (!isDone(timer, now)) announced.delete(timer.id)
    else if (!announced.has(timer.id)) {
      announced.add(timer.id)
      news.textContent = `${t(lang, 'timer_done')}: ${timer.title}, ${t(lang, 'step').toLowerCase()} ${timer.step}`
    }
  }

  const showRows = (now: number): void => {
    for (const [id, row] of rows) {
      if (timers.some((timer) => timer.id === id)) continue

      row.item.remove()
      rows.delete(id)
      announced.delete(id)
    }

    for (const timer of timers) {
      const row = rows.get(timer.id) ?? rowOf(timer)
      if (!rows.has(timer.id)) {
        rows.set(timer.id, row)
        list.append(row.item)
      }
      row.update(timer, now)
      announce(timer, now)
    }
  }

  const alarm = (now: number): void => {
    const ringing = timers.some((timer) => isRinging(timer, now))
    const running = timers.some(
      (timer) => timer.ends_at !== null && !isDone(timer, now) && timerLeft(timer, now) <= AWAKE_LIMIT,
    )

    if (ringing) ring(now)
    keep(ringing || running)
    if (ringing) document.title = `⏰ ${pageTitle}`
    else if (document.title.startsWith('⏰')) document.title = pageTitle
  }

  const show = (): void => {
    const now = Date.now()
    showRows(now)
    showButtons(now)
    alarm(now)

    if (timers.length === 0) dock.remove()
    else if (!dock.isConnected) document.body.append(dock)
    document.body.style.paddingBottom = timers.length === 0 ? '' : `${dock.offsetHeight}px`

    if (timers.some((timer) => timer.ends_at !== null)) stopTicking ??= onEveryHalfSecond(show)
    else {
      stopTicking?.()
      stopTicking = undefined
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const { timer: id, seconds, step, label, title } = button.dataset
      if (id === undefined) return

      unlock()
      if (timers.some((timer) => timer.id === id)) {
        rows.get(id)?.item.querySelector<HTMLElement>('.timer-more')?.focus()

        return
      }

      const added = startTimer(
        {
          id,
          path: `${location.pathname}${location.search}`,
          title: title ?? '',
          step: Number(step),
          label: label ?? '',
          seconds: Number(seconds),
        },
        Date.now(),
      )
      save([...timers, added])
      rows.get(id)?.item.scrollIntoView({ block: 'nearest' })
    })
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== HELD && event.key !== null) return

    timers = readHeld()
    show()
  })
  document.addEventListener('visibilitychange', show)
  window.addEventListener('pageshow', show)
  document.addEventListener('pointerdown', () => {
    if (timers.length > 0) unlock()
  })

  show()
}
