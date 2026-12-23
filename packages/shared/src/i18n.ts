import type { Lang } from './units.ts'

const sv = {
  welcome: 'Vad är du sugen på?',
  recipes: 'Recept',
  categories: 'Kategorier',
  tags: 'Taggar',
  ingredients: 'Ingredienser',
  steps: 'Gör så här',
  step: 'Steg',
  timers: 'Timrar',
  timers_help: 'Låt sidan vara öppen och telefonen olåst, annars hörs inget larm.',
  timer_start: 'Starta timer',
  timer_stop: 'Ta bort timern',
  timer_pause: 'Pausa',
  timer_resume: 'Fortsätt',
  timer_paused: 'Pausad',
  timer_done: 'Klar',
  timer_until: 'Klar kl.',
  timer_less: 'Minska med',
  timer_more: 'Öka med',
  overview: 'Översikt',
  servings: 'Portioner',
  servings_amount: 'Antal',
  fewer: 'Färre',
  more: 'Fler',
  multiplier: 'Sats',
  measures: 'Mått',
  measures_both: 'Vikt och volym',
  measures_written: 'Som receptet är skrivet',
  measures_weight: 'Allt i vikt',
  measures_over: 'Vikt över en gräns',
  measures_spoons: 'dl, msk, tsk och krm',
  measures_ml: 'Milliliter',
  measures_limit: 'Gräns i gram',
  measures_edit: 'Ändra vikt per dl',
  measures_estimated: 'Omräknade mått är ungefärliga.',
  step_picture: 'Bild till steg',
  prep_time: 'Förberedelse',
  cook_time: 'Tillagning',
  minutes: 'min',
  hours: 'tim',
  copied_from: 'Kopierat från',
  adapted_from: 'Ursprungligen från',
  adapted_here: 'men ändrat här',
  variation_of: 'Variation av',
  variations: 'Variationer',
  latest: 'Senaste recepten',
  all_recipes: 'Alla recept',
  search: 'Sök',
  search_placeholder: 'Sök recept',
  no_results: 'Inga recept hittades.',
  sign_in: 'Logga in',
  edit: 'Redigera',
  manage: 'Hantera',
  not_public: 'Det här receptet är inte publikt. Bara inloggade och de som har fått en delad länk ser det.',
  shared_with_link: 'Det här receptet är inte publikt. Du ser det för att du har fått länken.',
  share: 'Dela',
  share_hidden: 'Dela (alla som får länken kan se receptet)',
  link_copied: 'Länken är kopierad',
  draft: 'Utkast',
  built_with: 'Byggd med',
  source_code: 'källkod',
  not_found: 'Sidan finns inte',
  not_found_text: 'Receptet kan ha flyttats eller tagits bort.',
  home: 'Start',
  rating: 'Betyg',
  ratings: 'betyg',
  show_all: 'Visa alla',
  empty_site: 'Här finns inga publika recept ännu.',
  offline: 'Du är offline. Recept du har öppnat tidigare går att läsa.',
} as const

export type TextKey = keyof typeof sv

const en: Record<TextKey, string> = {
  welcome: 'What are you hungry for?',
  recipes: 'Recipes',
  categories: 'Categories',
  tags: 'Tags',
  ingredients: 'Ingredients',
  steps: 'Method',
  step: 'Step',
  timers: 'Timers',
  timers_help: 'Keep this page open and the phone unlocked, or you will not hear the alarm.',
  timer_start: 'Start timer',
  timer_stop: 'Remove the timer',
  timer_pause: 'Pause',
  timer_resume: 'Resume',
  timer_paused: 'Paused',
  timer_done: 'Done',
  timer_until: 'Done at',
  timer_less: 'Take off',
  timer_more: 'Add',
  overview: 'Overview',
  servings: 'Servings',
  servings_amount: 'Amount',
  fewer: 'Fewer',
  more: 'More',
  multiplier: 'Batch',
  measures: 'Measures',
  measures_both: 'Weight and volume',
  measures_written: 'As written',
  measures_weight: 'All in weight',
  measures_over: 'Weight above a limit',
  measures_spoons: 'dl, tbsp and tsp',
  measures_ml: 'Millilitres',
  measures_limit: 'Limit in grams',
  measures_edit: 'Change weight per dl',
  measures_estimated: 'Converted measures are approximate.',
  step_picture: 'Picture for step',
  prep_time: 'Prep',
  cook_time: 'Cooking',
  minutes: 'min',
  hours: 'h',
  copied_from: 'Copied from',
  adapted_from: 'Originally from',
  adapted_here: 'but altered here',
  variation_of: 'Variation of',
  variations: 'Variations',
  latest: 'Latest recipes',
  all_recipes: 'All recipes',
  search: 'Search',
  search_placeholder: 'Search recipes',
  no_results: 'No recipes found.',
  sign_in: 'Sign in',
  edit: 'Edit',
  manage: 'Manage',
  not_public: 'This recipe is not public. Only signed-in editors and people given a share link can see it.',
  shared_with_link: 'This recipe is not public. You can see it because you were given the link.',
  share: 'Share',
  share_hidden: 'Share (anyone with the link can see the recipe)',
  link_copied: 'Link copied',
  draft: 'Draft',
  built_with: 'Built with',
  source_code: 'source code',
  not_found: 'Page not found',
  not_found_text: 'The recipe may have moved or been removed.',
  home: 'Home',
  rating: 'Rating',
  ratings: 'ratings',
  show_all: 'Show all',
  empty_site: 'There are no public recipes here yet.',
  offline: 'You are offline. Recipes you have opened before can still be read.',
}

const texts: Record<Lang, Record<TextKey, string>> = { sv, en }

export const t = (lang: Lang, key: TextKey): string => texts[lang][key]

export const langs: readonly Lang[] = ['sv', 'en']

export const pickLang = (accept: string | undefined, fallback: Lang): Lang => {
  if (accept === undefined) return fallback

  const wanted = accept
    .split(',')
    .map((part) => part.trim().slice(0, 2).toLowerCase())
    .find((code) => code === 'sv' || code === 'en')

  return wanted === 'sv' || wanted === 'en' ? wanted : fallback
}

export const formatMinutes = (total: number, lang: Lang): string => {
  const hours = Math.floor(total / 60)
  const rest = total % 60
  const parts = [
    hours > 0 ? `${hours} ${t(lang, 'hours')}` : '',
    rest > 0 ? `${rest} ${t(lang, 'minutes')}` : '',
  ]

  return parts.filter((part) => part !== '').join(' ')
}
