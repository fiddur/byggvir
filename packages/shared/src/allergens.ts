import type { Lang } from './units.ts'

import { foldText } from './slug.ts'

export const allergenIds = [
  'gluten',
  'milk',
  'egg',
  'nuts',
  'peanuts',
  'sesame',
  'soy',
  'fish',
  'crustaceans',
  'molluscs',
  'celery',
  'mustard',
  'lupin',
  'sulphites',
] as const

export type Allergen = (typeof allergenIds)[number]

type Names = Record<Allergen, readonly [name: string, free: string]>

const sv: Names = {
  gluten: ['gluten', 'Glutenfritt'],
  milk: ['mjölkprotein', 'Mjölkproteinfritt'],
  egg: ['ägg', 'Äggfritt'],
  nuts: ['nötter', 'Nötfritt'],
  peanuts: ['jordnötter', 'Jordnötsfritt'],
  sesame: ['sesam', 'Sesamfritt'],
  soy: ['soja', 'Sojafritt'],
  fish: ['fisk', 'Fiskfritt'],
  crustaceans: ['kräftdjur', 'Kräftdjursfritt'],
  molluscs: ['blötdjur', 'Blötdjursfritt'],
  celery: ['selleri', 'Sellerifritt'],
  mustard: ['senap', 'Senapsfritt'],
  lupin: ['lupin', 'Lupinfritt'],
  sulphites: ['sulfit', 'Sulfitfritt'],
}

const en: Names = {
  gluten: ['gluten', 'Gluten-free'],
  milk: ['milk protein', 'Milk protein-free'],
  egg: ['egg', 'Egg-free'],
  nuts: ['nuts', 'Nut-free'],
  peanuts: ['peanuts', 'Peanut-free'],
  sesame: ['sesame', 'Sesame-free'],
  soy: ['soy', 'Soy-free'],
  fish: ['fish', 'Fish-free'],
  crustaceans: ['crustaceans', 'Crustacean-free'],
  molluscs: ['molluscs', 'Mollusc-free'],
  celery: ['celery', 'Celery-free'],
  mustard: ['mustard', 'Mustard-free'],
  lupin: ['lupin', 'Lupin-free'],
  sulphites: ['sulphites', 'Sulphite-free'],
}

const names: Record<Lang, Names> = { sv, en }

export const allergenName = (id: Allergen, lang: Lang): string => names[lang][id][0]

export const freeFromName = (id: Allergen, lang: Lang): string => names[lang][id][1]

const claims = new Map(
  allergenIds.flatMap((id) =>
    [sv, en].flatMap((held) => {
      const claim = foldText(held[id][1])

      return [
        [claim, id] as const,
        [claim.replace('-', ' '), id] as const,
        [claim.replace(/fritt$/, 'fri'), id] as const,
        [claim.replace(/fritt$/, 'fria'), id] as const,
      ]
    }),
  ),
)

export const typedClaims = (typed: string): Allergen[] => {
  const word = foldText(typed)

  return allergenIds.filter(
    (id) =>
      claims.get(word) === id ||
      [sv, en].some((held) => {
        const claim = foldText(held[id][1])

        return claim.startsWith(word) && word.length > claim.replace(/(?:fritt|-free)$/, '').length
      }),
  )
}

export const allergenClaim = (tagName: string): Allergen | undefined => claims.get(foldText(tagName))
