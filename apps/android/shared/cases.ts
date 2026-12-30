import type { Lang, MeasureChoice, OverviewStep, Recipe, RecipeNutrition, ShoppingRow } from '@byggvir/shared'

import {
  adjustTimer,
  allergenClaim,
  atHomeText,
  carriedRows,
  editableServings,
  formatClock,
  formatMinutes,
  formatServings,
  guessOverview,
  isDone,
  isForgotten,
  isRinging,
  langs,
  measureConflict,
  measureModes,
  overviewOf,
  parseAmount,
  parseIngredientLine,
  parseServings,
  pauseTimer,
  quantityText,
  readMeasures,
  resumeTimer,
  scaleNote,
  showMeasures,
  splitTimes,
  startTimer,
  stepServings,
  summaryParts,
  timerLeft,
  timerStep,
  units,
} from '@byggvir/shared'

import { nutritionSection } from '../../backend/src/public/nutrition-label.ts'

type Random = () => number

const randomFrom = (seed: number): Random => {
  let state = seed

  return () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff

    return state / 0x80000000
  }
}

const pick = <Item>(random: Random, from: readonly Item[]): Item => {
  const item = from[Math.floor(random() * from.length)]
  if (item === undefined) throw new Error('Nothing to pick from')

  return item
}

const times = <Item>(count: number, make: (index: number) => Item): Item[] =>
  Array.from({ length: count }, (_, index) => make(index))

const lines = [
  '2 dl vetemjöl, siktat',
  '2½ dl mjölk',
  '1 1/2 dl socker',
  '1/2 tsk salt',
  '½ tsk salt',
  '1,5 kg potatis (mandelpotatis)',
  '1.5 kg potatis',
  'ca 200 g smör, rumsvarmt',
  'ca. 200g smör',
  '2-3 ägg',
  '2 – 3 msk olja, till stekning',
  '2 till 3 klyftor vitlök',
  '1 to 2 cups flour',
  '# Deg',
  '## Fyllning ',
  'Till servering:',
  'Dag 2:',
  'salt',
  'salt och peppar, efter smak',
  '3 ägg',
  '1 burk krossade tomater (400 g)',
  '2 fl oz rum',
  '1 fluid ounce lemon juice',
  '100 g smör (ca 1 dl), smält',
  '1 dl. grädde',
  '10 Msk SOCKER',
  '1/0 dl luft',
  '3 ⅓ dl vatten',
  '0 dl vatten',
  '5 dl',
  '  2   dl   mjöl  ',
  '2\u00a0dl\u00a0mjöl,\u00a0rågsikt',
  '1 sats rågsurdeg',
  ', rest',
  '1 st gul lök (stor)',
  '12 st',
  'about 2 cups milk (warm)',
  '7 oz butter',
  '1½–2 dl vatten',
  '½-1 dl vatten',
  'nypa salt',
  '1 nypa salt',
  '1 förp jäst, 50 g',
  '4 port ris',
]

const amounts = [
  'ca 2 dl',
  '180 g',
  '2-3 msk',
  '½ dl',
  '1 1/2 kg',
  'about 3 cups',
  'dl',
  '3',
  '3 ägg',
  '2 dl mjöl',
  '',
]

const notes: readonly (readonly [string, string | null])[] = [
  ['ca 2 dl', 'g'],
  ['siktat, 180 g', 'dl'],
  ['à 400 g', 'burk'],
  ['400 g', 'burk'],
  ['à 125 g', 'st'],
  ['per 100 g', 'st'],
  ['2-3 msk extra', null],
  ['2 – 3 msk extra och ½ dl till', null],
  ['100 g/st', 'st'],
  ['100 g per styck', 'st'],
  ['10-12 cm lång', 'st'],
  ['1 1/2 dl hackad', 'g'],
  ['1,5 dl', 'g'],
  ['200 ml-burk', null],
  ['Ca 1 LITER vatten', 'g'],
  ['50 g smält, 25 g rumsvarmt', 'g'],
  ['vardera 100 g', 'st'],
  ['100 g vardera', 'st'],
]

const instructions = [
  'Grädda i 20 minuter.',
  'Grädda 20-25 min i 200 grader.',
  'Låt jäsa 1 timme och 30 minuter.',
  'Låt jäsa i 1½ timme.',
  'Koka en kvart.',
  'Koka en kvart liter vatten.',
  'Vila en halvtimme, knåda 10 minuter och vila 30 minuter till.',
  'Koka i 1 h 20 min.',
  'Rör i 30 sekunder.',
  'Låt stå 24 timmar.',
  'Låt stå 25 timmar.',
  'Koka två till tre minuter',
  'Bake for 1 hour and 15 minutes.',
  'Boil half an hour, then rest one hour.',
  'Baka 10+5 min.',
  '5-minuterskokt ägg',
  'en och en halv timme',
  'Jäs 1 timme 10 minuter 30 sekunder',
  'Grädda 12 min 3 minuter',
  'Ingen tid alls',
  '',
  'Vänta 3 dagar eller 2 timmar',
  'Grädda 45 till 50 minuter? Kontrollera efter 40 min.',
  'Koka i åtta minuter\noch vila 5 min',
  'Kör 1000 W i 2 min, 90 s',
  'Stek 2–3 min per sida',
  'kl. 10:30 min',
  'Låt svalna i 1,5 tim',
]

const measureRows = (random: Random) => {
  const usual = units.map((def) => def.id)

  return times(160, () => {
    const amount = pick(random, [
      null,
      0,
      0.125,
      0.25,
      0.5,
      1,
      1.5,
      2,
      2.33,
      3,
      7,
      12,
      50,
      100,
      180,
      425,
      1250,
    ])

    return {
      amount,
      amount_max: amount !== null && random() < 0.2 ? amount * pick(random, [1.25, 1.5, 2]) : null,
      unit: pick(random, [null, ...usual, 'g', 'dl', 'msk', 'tsk', 'krm', 'g', 'dl']),
      note: pick(random, [
        null,
        null,
        'siktat',
        'ca 2 dl',
        '180 g',
        'ca 60 g, siktat',
        'rumsvarmt, 1½ dl',
        '2-3 msk',
        '100-120 g, kallt',
        '1 cup',
        '7 oz',
      ]),
      g_per_dl: pick(random, [null, 60, 85, 100, 21.5, 140]),
    }
  })
}

const measureCases = () => {
  const random = randomFrom(7)

  return measureRows(random).map((row) => {
    const factor = pick(random, [1, 1, 0.5, 2, 1.5, 0.25, 3, 10, 1 / 3])
    const choice: MeasureChoice = { mode: pick(random, measureModes), limit: pick(random, [0, 50, 200]) }
    const lang = pick(random, langs)

    return {
      row,
      factor,
      choice: `${choice.mode}-${choice.limit}`,
      lang,
      shown: showMeasures(row, factor, choice, lang),
      conflict: measureConflict(row, lang) ?? null,
    }
  })
}

const overviewSteps = (random: Random, rows: number, count: number): OverviewStep[] =>
  times(count, (step) => {
    const before = times(step, (index) => index)
    const during = random() < 0.2 && step > 0 ? pick(random, before) : null

    return {
      summary: random() < 0.1 ? null : `Steg ${step}`,
      ingredients: times(rows, (index) => index).filter(() => random() < 0.3),
      builds_on: before.filter(() => random() < 0.4),
      starts_during: during,
      alongside: random() < 0.2 ? Math.floor(random() * count) : null,
    }
  })

const overviewCases = () => {
  const random = randomFrom(11)

  return times(120, () => {
    const headers = times(2 + Math.floor(random() * 9), () => random() < 0.15)
    const steps = overviewSteps(random, headers.length, 1 + Math.floor(random() * 7))

    return {
      headers,
      steps,
      overview:
        overviewOf(
          headers.map((is_header) => ({ is_header })),
          steps,
        ) ?? null,
    }
  })
}

const foods = ['smör', 'socker', 'ägg', 'vetemjöl', 'mjölk', 'jäst', 'salt', null]

const guessTexts = [
  'Smält smör och socker i en kastrull.',
  'Vispa ägg. Tillsätt allt annat.',
  'Rör ner vetemjöl och salt, och arbeta degen smidig i en maskin i minst tio minuter tills den släpper',
  'Under tiden, värm mjölk',
  '* Punkt ett\n* Punkt två',
  'Grädda i ugnen, 200 grader i 20 minuter tills de är gyllenbruna och fina',
  'Låt jäsa.',
  'Lös upp jäst i mjölk',
  'Meanwhile, heat the oven',
  'Supercalifragilisticexpialidociouslyverylongword',
]

const guessCases = () => {
  const random = randomFrom(3)

  return times(60, () => {
    const rows = times(2 + Math.floor(random() * 6), () => ({
      is_header: random() < 0.1,
      food: pick(random, foods),
    }))
    const linked = random() < 0.3
    const steps = times(1 + Math.floor(random() * 5), () => ({
      text: pick(random, guessTexts),
      ingredients: linked ? rows.flatMap((_, index) => (random() < 0.3 ? [index] : [])) : [],
    }))

    return { rows, steps, guessed: guessOverview(rows, steps) }
  })
}

const carriedCases = () => {
  const random = randomFrom(5)

  return times(60, () => {
    const before = times(Math.floor(random() * 6), () => pick(random, ['a', 'b', 'c', 'd']))
    const after = times(Math.floor(random() * 6), () => pick(random, ['a', 'b', 'c', 'x', 'y']))

    return { before, after, carried: carriedRows(before, after).map((at) => at ?? null) }
  })
}

const timerCases = () => {
  const random = randomFrom(13)
  const told = (timer: ReturnType<typeof startTimer>, now: number) => ({
    now,
    total_ms: timer.total_ms,
    left_ms: timer.left_ms,
    ends_at: timer.ends_at,
    left: timerLeft(timer, now),
    done: isDone(timer, now),
    ringing: isRinging(timer, now),
    forgotten: isForgotten(timer, now),
    step: timerStep(timer),
    clock: formatClock(timerLeft(timer, now)),
  })

  return times(40, () => {
    const seconds = pick(random, [30, 60, 600, 1800, 1801, 5400, 10_800, 14_400])
    let now = 1_000_000
    let timer = startTimer({ id: 'a', path: '/r/a', title: 'A', step: 1, label: 'x', seconds }, now)
    const history = times(6, () => {
      now += pick(random, [0, 999, 15_000, 60_000, 700_000, 4_000_000, 50_000_000])
      const action = pick(random, ['pause', 'resume', '1', '-1', '5', '-15'])
      timer =
        action === 'pause'
          ? pauseTimer(timer, now)
          : action === 'resume'
            ? resumeTimer(timer, now)
            : adjustTimer(timer, Number(action), now)

      return { action, ...told(timer, now) }
    })

    return { seconds, history }
  })
}

const shoppingRows: Pick<ShoppingRow, 'state' | 'at_home' | 'places' | 'to_add'>[] = [
  { state: null, at_home: [], places: [], to_add: null },
  { state: 'missing', at_home: [], places: [], to_add: { amount: 2, unit: 'dl' } },
  {
    state: 'short',
    at_home: [{ amount: 100, unit: 'g' }],
    places: ['Skafferiet'],
    to_add: { amount: 1.5, unit: 'dl' },
  },
  { state: 'short', at_home: [], places: [], to_add: null },
  { state: 'some', at_home: [], places: ['Kylen', 'Frysen'], to_add: null },
  {
    state: 'some',
    at_home: [
      { amount: 2, unit: 'st' },
      { amount: 0.5, unit: 'påse' },
    ],
    places: [],
    to_add: null,
  },
  { state: 'enough', at_home: [{ amount: 3, unit: null }], places: ['Kylen'], to_add: null },
  { state: 'always', at_home: [], places: [], to_add: null },
]

const servings = [0.25, 1 / 3, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6.5, 8, 9, 10, 12, 24, 1.23456789]

const nutrition: RecipeNutrition = {
  state: 'at_least',
  weight_g: 1234.4,
  weight_basis: 'ingredients',
  portions: 4,
  per_100_g: {
    energy_kj: 1046,
    energy_kcal: 250.5,
    fat: 12.34,
    saturated_fat: 0.456,
    carbohydrate: 9.95,
    protein: 1.05,
    salt: 0.005,
    vitamin_a: 80,
  },
  per_portion: {
    energy_kcal: 12_345.6,
    fat: 38.1,
    saturated_fat: 1.4,
    carbohydrate: 30.7,
    protein: 3.24,
    salt: 0.015,
    vitamin_a: 247,
    vitamin_d: 0.01,
    iron: 1.4,
  },
  at_least: ['fat', 'vitamin_a'],
  missing: [
    { name: 'dill', reason: 'no_values', share: 0.05 },
    { name: 'lagerblad', reason: 'no_weight', share: null },
  ],
}

const recipeWith = (servings_text: string | null, held: RecipeNutrition): Recipe => ({
  id: 'a',
  slug: 'a',
  title: 'A',
  description: '',
  image_id: null,
  is_public: true,
  is_draft: false,
  variant_of: null,
  rating: null,
  rating_count: 0,
  categories: [],
  tags: [],
  allergens: [],
  free_from: [],
  created_at: '',
  updated_at: '',
  servings: 4,
  servings_text,
  finished_weight_g: null,
  nutrition: held,
  prep_minutes: null,
  cook_minutes: null,
  source_url: null,
  source_name: null,
  source_relation: null,
  ingredients: [],
  steps: [],
  base: null,
  variations: [],
  my_rating: null,
})

const wordsIn = (page: string): string[] =>
  [...page.matchAll(/<(?:summary|th|td)\b[^>]*>([^<]*)</g)].map((match) =>
    (match[1] ?? '').replaceAll(/[ \n]+/g, ' ').trim(),
  )

const labels = () =>
  [
    recipeWith(null, nutrition),
    recipeWith('st', { ...nutrition, state: 'complete', missing: [], at_least: [] }),
    recipeWith('bitar', {
      ...nutrition,
      per_portion: null,
      portions: null,
      state: 'nearly',
      weight_basis: 'finished',
    }),
  ].flatMap((recipe) =>
    langs.map((lang) => {
      const section = nutritionSection({ lang, signed_in: false }, recipe)

      return {
        lang,
        servings_text: recipe.servings_text,
        nutrition: recipe.nutrition,
        words: section === '' ? [] : wordsIn(section.html).filter((word) => word !== ''),
      }
    }),
  )

export const cases = (): Record<string, unknown[]> => ({
  lines: lines.map((line) => ({ line, parsed: parseIngredientLine(line) })),
  amounts: amounts.map((text) => ({ text, parsed: parseAmount(text) ?? null })),
  notes: notes.flatMap(([note, unit]) =>
    [0.5, 2, 1.5].map((factor) => ({ note, unit, factor, scaled: scaleNote(note, factor, unit, 'sv') })),
  ),
  measures: measureCases(),
  choices: ['both-50', 'weight', 'over-120', 'x', '', 'ml--3', 'spoons-12.5'].map((text) => ({
    text,
    choice: readMeasures(text),
  })),
  servings: servings.flatMap((value) =>
    [1, 4, 12].map((base) => ({
      value,
      base,
      up: stepServings(value, base, 1),
      down: stepServings(value, base, -1),
      shown: langs.map((lang) => formatServings(value, lang)),
      editable: langs.map((lang) => editableServings(value, lang)),
    })),
  ),
  typed_servings: ['4', '1,5', '½', '1 1/2', '0', '-1', 'fyra', '', '2.5'].map((text) => ({
    text,
    value: parseServings(text) ?? null,
  })),
  times: instructions.map((text) => ({ text, parts: splitTimes(text) })),
  timers: timerCases(),
  minutes: [5, 60, 75, 600].map((total) => ({
    total,
    shown: langs.map((lang) => formatMinutes(total, lang)),
  })),
  overviews: overviewCases(),
  guesses: guessCases(),
  carried: carriedCases(),
  summaries: ['Grädda 200°, 3½–5 min', 'Rör', 'A,b', 'A, b, c'].map((text) => ({
    text,
    parts: summaryParts(text),
  })),
  at_home: shoppingRows.map((row) => ({ row, shown: langs.map((lang: Lang) => atHomeText(row, lang)) })),
  quantities: [
    { amount: 2, unit: 'msk' },
    { amount: 0.5, unit: 'påsar' },
    { amount: 3, unit: null },
    { amount: 2, unit: 'tablespoons' },
  ].map((quantity) => ({ quantity, shown: langs.map((lang: Lang) => quantityText(quantity, lang)) })),
  labels: labels(),
  claims: [
    'Glutenfritt',
    'glutenfri',
    'Gluten free',
    'nötfria',
    'Vegetariskt',
    'ÄGGFRITT',
    'laktosfritt',
  ].map((tag) => ({
    tag,
    claim: allergenClaim(tag) ?? null,
  })),
})
