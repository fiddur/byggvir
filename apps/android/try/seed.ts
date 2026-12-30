import type { RecipeInput } from '@byggvir/shared/schemas'

import { recipeInputSchema } from '@byggvir/shared/schemas'
import sharp from 'sharp'

import type { Deps } from '../../backend/src/deps.ts'

import { createAccount } from '../../backend/src/services/accounts.ts'
import { storeImage } from '../../backend/src/services/images.ts'
import { createRecipe, setRecipeImage } from '../../backend/src/services/recipes.ts'
import { setSettings } from '../../backend/src/services/site.ts'

type Hue = [string, string]

const picture = ([from, to]: Hue): Promise<Buffer> =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><defs><radialGradient id="a"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></radialGradient></defs><rect width="1200" height="900" fill="#e9dfcb"/><circle cx="600" cy="470" r="370" fill="#fffaf0"/><circle cx="600" cy="470" r="300" fill="url(#a)"/></svg>`,
    ),
  )
    .jpeg()
    .toBuffer()

const brownies: RecipeInput = {
  title: 'Mandelbrownies',
  description:
    'Sega brownies utan mjöl. Bakas i **liten form** och blir bäst dagen efter.\n\n- Går att frysa\n- Passar till [vaniljsås](https://example.org/sauce)',
  servings: 16,
  servings_text: 'bitar',
  prep_minutes: 20,
  cook_minutes: 25,
  source_name: 'Mormors kokbok',
  source_url: 'https://example.org/brownies',
  source_relation: 'adapted',
  categories: ['Kakor', 'Efterrätt'],
  tags: ['choklad', 'fika'],
  ingredients: [
    { text: '# Smet' },
    { text: '150 g smör' },
    { text: '200 g mörk choklad, 70 %' },
    { text: '3 ägg' },
    { text: '2 dl strösocker' },
    { text: '2 dl mandelmjöl' },
    { text: '1 krm salt' },
    { text: '# Topp' },
    { text: '1 dl hackade mandlar' },
  ],
  steps: [
    { text: 'Sätt ugnen på 175 grader. Smörj en form, 20 x 20 cm.', summary: 'Ugn 175°, smörj form' },
    {
      text: 'Smält smör och choklad på låg värme i 5 minuter. Rör om då och då.',
      summary: 'Smält, låg värme',
      ingredient_numbers: [2, 3],
    },
    {
      text: 'Vispa ägg och socker poröst i 10 sekunder med elvisp.',
      summary: 'Vispa poröst',
      ingredient_numbers: [4, 5],
    },
    {
      text: 'Vänd ihop allt med mandelmjöl och salt.\n\nStrö över mandeln.',
      summary: 'Vänd ihop',
      ingredient_numbers: [6, 7, 9],
      builds_on: [2, 3],
    },
    {
      text: 'Grädda mitt i ugnen i 20-25 minuter. Låt svalna i minst 1 timme och 30 minuter.',
      summary: 'Grädda 175°, 20-25 min',
      builds_on: [4],
    },
  ],
}

const bread: RecipeInput = {
  title: 'Surdegsrågbröd med linfrö och solroskärnor',
  description: 'Ett saftigt bröd som håller i en vecka.',
  servings: 2,
  servings_text: 'bröd',
  categories: ['Bröd'],
  tags: ['surdeg'],
  ingredients: [
    { text: '3 dl rågsurdeg' },
    { text: '5 dl vatten' },
    { text: '9 dl rågmjöl' },
    { text: '1 msk salt' },
    { text: '1 dl linfrö' },
    { text: '1 dl solroskärnor' },
  ],
  steps: [
    { text: 'Blanda allt utom saltet och låt stå i 30 minuter.' },
    { text: 'Tillsätt saltet, häll i formar och jäs i 3 timmar.' },
    { text: 'Grädda i 175 grader.', minutes: 60 },
  ],
}

const simple = (title: string, category: string, tags: string[] = []): RecipeInput => ({
  title,
  description: `${title} som vi brukar göra den.`,
  servings: 4,
  categories: [category],
  tags,
  ingredients: [{ text: '4 dl mjölk' }, { text: '2 dl vetemjöl' }, { text: '1 tsk salt' }],
  steps: [{ text: 'Blanda och låt vila i 15 minuter.' }, { text: 'Koka eller stek.' }],
})

const others: [RecipeInput, Hue][] = [
  [simple('Pannkakor', 'Vardagsmat', ['barn']), ['#f4d58d', '#d49a3a']],
  [simple('Ärtsoppa', 'Vardagsmat'), ['#c7cf6d', '#8a9a3b']],
  [simple('Köttfärssås', 'Vardagsmat', ['barn']), ['#d1603d', '#8f2f1b']],
  [simple('Lasagne', 'Vardagsmat'), ['#e8a15c', '#b1462a']],
  [simple('Kanelbullar', 'Bröd', ['fika']), ['#e3b778', '#8e5a2b']],
  [simple('Tekakor', 'Bröd'), ['#f2dfb8', '#c89b5b']],
  [simple('Äppelpaj', 'Efterrätt', ['fika']), ['#f0c274', '#b9742d']],
  [simple('Chokladmousse', 'Efterrätt', ['choklad']), ['#7b4a34', '#3d2218']],
  [simple('Vaniljsås', 'Efterrätt'), ['#fbeebc', '#eccf74']],
  [simple('Hallongrottor', 'Kakor', ['fika']), ['#e9c79a', '#b03a52']],
  [simple('Drömmar', 'Kakor', ['fika']), ['#f5e6c8', '#d7b98b']],
  [simple('Tomatsallad', 'Tillbehör', ['sommar']), ['#e2553d', '#a3271c']],
  [simple('Pressgurka', 'Tillbehör'), ['#cfe3a3', '#7fa650']],
]

export const seed = async (deps: Deps): Promise<{ elin: string; brownies: string }> => {
  const at = deps.now().toISOString()
  const elin = createAccount(deps.db, {
    name: 'Elin',
    email: 'elin@example.org',
    opening: { role: 'admin', token_hash: null },
    at,
  })
  if (elin === undefined) throw new Error('There is an account already')

  setSettings(deps.db, {
    site_name: 'Ekbackens recept',
    intro: 'Det vi lagar hemma, **testat många gånger**.',
  })
  const write = async (input: RecipeInput, hue?: Hue): Promise<string> => {
    const made = createRecipe(deps, recipeInputSchema.parse({ is_public: true, ...input }), elin)
    const image = hue === undefined ? undefined : await storeImage(deps, await picture(hue), elin)
    if (image !== undefined) setRecipeImage(deps, made.id, image)

    return made.id
  }
  for (const [input, hue] of others) await write(input, hue)
  await write({ ...simple('Hemligt julgodis', 'Kakor'), is_public: false })
  await write({ ...simple('Halvfärdig gryta', 'Vardagsmat'), is_draft: true })
  await write(bread, ['#8a5a34', '#4b2c17'])

  return { elin, brownies: await write(brownies, ['#6b3d2a', '#2f1710']) }
}
