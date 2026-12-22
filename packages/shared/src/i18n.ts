import type { Lang } from './units.ts'

const sv = {
  welcome: 'Vad är du sugen på?',
  recipes: 'Recept',
  categories: 'Kategorier',
  tags: 'Taggar',
  ingredients: 'Ingredienser',
  steps: 'Gör så här',
  servings: 'Portioner',
  fewer: 'Färre',
  more: 'Fler',
  multiplier: 'Sats',
  prep_time: 'Förberedelse',
  cook_time: 'Tillagning',
  minutes: 'min',
  hours: 'tim',
  source: 'Källa',
  variation_of: 'Variation av',
  variations: 'Variationer',
  latest: 'Senaste recepten',
  all_recipes: 'Alla recept',
  search: 'Sök',
  search_placeholder: 'Sök recept',
  no_results: 'Inga recept hittades.',
  sign_in: 'Logga in',
  edit: 'Redigera',
  not_public: 'Det här receptet är inte publikt. Bara inloggade ser det.',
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
  servings: 'Servings',
  fewer: 'Fewer',
  more: 'More',
  multiplier: 'Batch',
  prep_time: 'Prep',
  cook_time: 'Cooking',
  minutes: 'min',
  hours: 'h',
  source: 'Source',
  variation_of: 'Variation of',
  variations: 'Variations',
  latest: 'Latest recipes',
  all_recipes: 'All recipes',
  search: 'Search',
  search_placeholder: 'Search recipes',
  no_results: 'No recipes found.',
  sign_in: 'Sign in',
  edit: 'Edit',
  not_public: 'This recipe is not public. Only signed-in editors can see it.',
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
