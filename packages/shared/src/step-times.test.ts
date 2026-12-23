import { describe, expect, it } from 'vitest'

import { splitTimes } from './step-times.ts'

const times = (text: string) =>
  splitTimes(text).flatMap((part) => (part.seconds === null ? [] : [[part.text, part.seconds]]))

describe('splitTimes', () => {
  it.each([
    ['låt vila minst 10 minuter.', '10 minuter', 600],
    ['grädda nere i ugnen 10 min.', '10 min', 600],
    ['Grädda 200° varmluft, 3½–5 minuter', '3½–5 minuter', 210],
    ['Låt jäsa 1/2 timme', '1/2 timme', 1800],
    ['i ugnen i 40–50 minuter, tills', '40–50 minuter', 2400],
    ['är **85°**, ca 1 timme 25 minuter.', '1 timme 25 minuter', 5100],
    ['ca 1 h 40 min', '1 h 40 min', 6000],
    ['Koka 1 tim och 15 min', '1 tim och 15 min', 4500],
    ['Grädda på 165° i 20? min', '20? min', 1200],
    ['Jäs 1,5 timme', '1,5 timme', 5400],
    ['Jäs 1 1/2 timme', '1 1/2 timme', 5400],
    ['Jäs i en halvtimme.', 'en halvtimme', 1800],
    ['Jäs i en halv timme.', 'en halv timme', 1800],
    ['Jäs i en och en halv timme.', 'en och en halv timme', 5400],
    ['Vila en kvart.', 'en kvart', 900],
    ['Sjud tre kvart', 'tre kvart', 2700],
    ['Jäs två till tre timmar', 'två till tre timmar', 7200],
    ['Vispa 30 sekunder', '30 sekunder', 30],
    ['En 10-minuters vila', '10-minuters', 600],
    ['Bake for 1 hour and 10 minutes', '1 hour and 10 minutes', 4200],
    ['Rest for half an hour', 'half an hour', 1800],
    ['Simmer 10 to 15 mins', '10 to 15 mins', 600],
  ])('finds the time in "%s"', (text, shown, seconds) => {
    expect(times(text)).toEqual([[shown, seconds]])
  })

  it.each([
    'Värm ugnen till 225 °C',
    'Låt vila 1 dygn',
    'Tillsätt 2 dl mjölk och 3 msk honung',
    'fortsätt att blanda någon minut',
    'Ta en kvart liter grädde',
    'Rör om var 10:e minut',
    'Fördela i 3 formar à 1200–1400 g',
    'Koka 48 timmar',
    '0 min',
    'Ha i 1 hel vitlök',
  ])('finds nothing in "%s"', (text) => {
    expect(times(text)).toEqual([])
  })

  it('finds several times and keeps all of the text', () => {
    const text = 'Grädda 20 min, vänd och grädda +5 minuter. Vila 10 minuter 2 timmar senare.'

    expect(times(text)).toEqual([
      ['20 min', 1200],
      ['5 minuter', 300],
      ['10 minuter', 600],
      ['2 timmar', 7200],
    ])
    expect(
      splitTimes(text)
        .map((part) => part.text)
        .join(''),
    ).toBe(text)
  })

  it('does not join two times of the same size', () => {
    expect(times('Stek 5 minuter och 10 minuter till')).toEqual([
      ['5 minuter', 300],
      ['10 minuter', 600],
    ])
  })
})
