const HIDDEN = 'byggvir_app_nudge'
const OLDEST_ANDROID = 8

const isHidden = (): boolean => {
  try {
    return localStorage.getItem(HIDDEN) !== null
  } catch {
    return false
  }
}

const hide = (nudge: HTMLElement): void => {
  nudge.hidden = true
  try {
    localStorage.setItem(HIDDEN, 'hidden')
  } catch {}
}

const isApple = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

const androidVersion = (): number | undefined => {
  const found = /Android (\d+)/.exec(navigator.userAgent)?.[1]

  return found === undefined ? undefined : Number(found)
}

const openOrGet = (app: string, address: string): string => {
  const asked = new URLSearchParams({ address, path: `${location.pathname}${location.search}` })
  const otherwise = encodeURIComponent(`${location.origin}/android`)

  return `intent://open?${asked}#Intent;scheme=byggvir;package=${app};S.browser_fallback_url=${otherwise};end`
}

export const runAppNudge = (nudge: HTMLElement): void => {
  const { app = '', address = '', everywhere, open = '' } = nudge.dataset
  if (isHidden()) return
  if (document.referrer.startsWith(`android-app://${app}`)) return hide(nudge)

  const android = androidVersion()
  if (android === undefined ? everywhere !== 'yes' || isApple() : android < OLDEST_ANDROID) return

  const link = nudge.querySelector('a')
  if (link !== null && android !== undefined) {
    link.href = openOrGet(app, address)
    link.textContent = open
  }
  nudge.querySelector('button')?.addEventListener('click', () => hide(nudge))
  nudge.hidden = false
}
