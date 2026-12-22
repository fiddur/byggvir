export interface Timer {
  id: string
  path: string
  title: string
  step: number
  label: string
  total_ms: number
  left_ms: number
  ends_at: number | null
}

export type TimerStart = Pick<Timer, 'id' | 'path' | 'title' | 'step' | 'label'> & { seconds: number }

const MINUTE = 60_000
const RING_FOR = 5 * MINUTE
const FORGET_AFTER = 12 * 60 * MINUTE

export const startTimer = ({ seconds, ...rest }: TimerStart, now: number): Timer => ({
  ...rest,
  total_ms: seconds * 1000,
  left_ms: seconds * 1000,
  ends_at: now + seconds * 1000,
})

export const timerLeft = (timer: Timer, now: number): number =>
  timer.ends_at === null ? timer.left_ms : timer.ends_at - now

export const isDone = (timer: Timer, now: number): boolean => timerLeft(timer, now) <= 0

export const isRinging = (timer: Timer, now: number): boolean =>
  isDone(timer, now) && timerLeft(timer, now) > -RING_FOR

export const isForgotten = (timer: Timer, now: number): boolean => timerLeft(timer, now) < -FORGET_AFTER

export const pauseTimer = (timer: Timer, now: number): Timer =>
  timer.ends_at === null || isDone(timer, now)
    ? timer
    : { ...timer, left_ms: timerLeft(timer, now), ends_at: null }

export const resumeTimer = (timer: Timer, now: number): Timer =>
  timer.ends_at === null ? { ...timer, ends_at: now + timer.left_ms } : timer

export const timerStep = (timer: Timer): number =>
  timer.total_ms <= 30 * MINUTE ? 1 : timer.total_ms <= 180 * MINUTE ? 5 : 15

export const adjustTimer = (timer: Timer, minutes: number, now: number): Timer => {
  const before = timerLeft(timer, now)
  const left = Math.max(0, before) + minutes * MINUTE
  if (left <= 0) return timer

  return {
    ...timer,
    total_ms: before <= 0 ? left : Math.max(left, timer.total_ms + minutes * MINUTE),
    left_ms: left,
    ends_at: timer.ends_at === null ? null : now + left,
  }
}

export const formatClock = (ms: number): string => {
  const seconds = ms > 0 ? Math.ceil(ms / 1000) : Math.floor(-ms / 1000)
  const two = (value: number): string => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const clock =
    hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`

  return ms > 0 ? clock : `+${clock}`
}
