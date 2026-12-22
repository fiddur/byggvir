import { describe, expect, it } from 'vitest'

import {
  adjustTimer,
  formatClock,
  isDone,
  isForgotten,
  isRinging,
  pauseTimer,
  resumeTimer,
  startTimer,
  timerLeft,
  timerStep,
} from './timers.ts'

const minute = 60_000
const start = (minutes: number) =>
  startTimer(
    { id: 'a', path: '/r/a', title: 'A', step: 1, label: `${minutes} min`, seconds: minutes * 60 },
    0,
  )

describe('a timer', () => {
  it('counts down from its start, also when nobody looked', () => {
    expect(timerLeft(start(10), 4 * minute)).toBe(6 * minute)
  })

  it('stands still while paused', () => {
    const paused = pauseTimer(start(10), 4 * minute)
    expect(timerLeft(paused, 60 * minute)).toBe(6 * minute)
    expect(timerLeft(resumeTimer(paused, 60 * minute), 61 * minute)).toBe(5 * minute)
  })

  it('can be made longer and shorter, running or paused', () => {
    expect(timerLeft(adjustTimer(start(10), 1, 4 * minute), 4 * minute)).toBe(7 * minute)
    expect(timerLeft(adjustTimer(pauseTimer(start(10), 4 * minute), -1, 9 * minute), 9 * minute)).toBe(
      5 * minute,
    )
  })

  it('is not taken below zero', () => {
    const timer = start(1)
    expect(adjustTimer(timer, -1, 1000)).toEqual(timer)
  })

  it('gets the added time from now when it has already rung', () => {
    const longer = adjustTimer(start(10), 1, 12 * minute)
    expect(timerLeft(longer, 12 * minute)).toBe(minute)
    expect(longer.total_ms).toBe(minute)
  })

  it('rings for a while and is forgotten much later', () => {
    const timer = start(10)
    expect([9, 10, 14, 16].map((at) => isRinging(timer, at * minute))).toEqual([false, true, true, false])
    expect(isDone(timer, 16 * minute)).toBe(true)
    expect([60, 13 * 60].map((at) => isForgotten(timer, at * minute))).toEqual([false, true])
  })

  it('is adjusted in larger steps when it is long', () => {
    expect([10, 85, 600].map((minutes) => timerStep(start(minutes)))).toEqual([1, 5, 15])
  })
})

describe('formatClock', () => {
  it.each([
    [90_000, '1:30'],
    [59_200, '1:00'],
    [5_100_000, '1:25:00'],
    [0, '+0:00'],
    [-65_000, '+1:05'],
  ])('shows %s ms as %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text)
  })
})
