import type { Allergen } from '@byggvir/shared'

import { allergenIds, foldText } from '@byggvir/shared'

export interface Assessment {
  allergens: Allergen[]
  assessed: boolean
}

type Group = readonly [allergens: readonly Allergen[], names: string]

const HERBS =
  'basilika, basil, dill, persilja, parsley, mynta, mint, oregano, timjan, thyme, rosmarin, rosemary, salvia, sage, gräslök, chives, dragon, tarragon, mejram, marjoram, koriander, coriander, cilantro, lagerblad, bay leaf, bay leaves, citronmeliss'
const NUTS =
  'mandel, mandlar, sötmandel, almonds, almond, hasselnötter, hasselnöt, hazelnuts, cashewnötter, cashew, cashews, valnötter, valnöt, walnuts, pekannötter, pecans, pistagenötter, pistagemandlar, pistachios, paranötter, brazil nuts, macadamianötter, macadamia nuts, nötter, blandade nötter, nuts'
const PEANUTS = 'jordnötter, jordnöt, peanuts'

const roasted = (list: string): string =>
  list
    .split(', ')
    .flatMap((name) => [`rostad ${name}`, `rostade ${name}`, `roasted ${name}`])
    .join(', ')
const dried = (list: string): string =>
  list
    .split(', ')
    .flatMap((name) => [`torkad ${name}`, `torkade ${name}`, `dried ${name}`])
    .join(', ')

const certain: readonly Group[] = [
  [[], 'vatten, water, is, isbitar, ice, kaffe, coffee, te, tea, kolsyrat vatten, mineralvatten'],
  [
    [],
    'socker, strösocker, sugar, råsocker, rörsocker, florsocker, farinsocker, muscovado, muscovadosocker, kokossocker, pärlsocker, vaniljsocker, cane sugar, caster sugar, brown sugar, powdered sugar, icing sugar, vanilla sugar',
  ],
  [
    [],
    'honung, honey, sirap, melass, molasses, corn syrup, glykossirap, lönnsirap, maple syrup, agavesirap, agave syrup, dadelsirap',
  ],
  [
    [],
    'salt, fint salt, flingsalt, havssalt, table salt, sea salt, flaky salt, bikarbonat, baking soda, hjorthornssalt, askorbinsyra, citronsyra, gelatin, gelatinblad, agar, agar-agar, pektin, xantangummi, johannesbrödkärnmjöl, carobpulver, carob',
  ],
  [[], 'jäst, b-jäst, kronjäst, färskjäst, torrjäst, yeast, dry yeast, active dry yeast, instant yeast'],
  [
    [],
    'olja, oil, olivolja, olive oil, rapsolja, canola oil, solrosolja, sunflower oil, matolja, kokosolja, kokosfett, coconut oil, vegetable oil, rapeseed oil',
  ],
  [
    [],
    'kokos, kokosflingor, kokosflagor, riven kokos, kokosmjöl, kokosmjölk, kokosgrädde, coconut milk, coconut cream, coconut flour, desiccated coconut, shredded coconut',
  ],
  [
    [],
    'bovete, bovetemjöl, buckwheat flour, rismjöl, rice flour, teffmjöl, teff flour, majsmjöl, polenta, majsstärkelse, maizena, cornstarch, potatismjöl, potato starch, tapioka, tapiokamjöl, hirs, hirsflingor, millet, quinoa, amarant, kikärtsmjöl, chickpea flour, fiberhusk, psylliumfröskal, psylliumhusk, psyllium husk',
  ],
  [
    [],
    'ris, rundkornigt ris, rice, basmatiris, jasminris, råris, avorioris, risnudlar, rice noodles, linser, lentils, bönor, beans, kidneybönor, kikärter, kikärtor, chickpeas, ärtor, ärter, peas, majs, corn, popcorn',
  ],
  [
    [],
    'solroskärnor, solrosfrön, sunflower seeds, solrosskott, pumpakärnor, pumpafrön, pumpkin seeds, linfrön, linfrö, flaxseed, chiafrön, chia seeds, vallmofrön, poppy seeds, hampafrön',
  ],
  [[], 'kakao, kakaopulver, kakaosmör, kakaonibs, cocoa, cocoa powder'],
  [
    [],
    'kanel, kanelstång, kanelstänger, cinnamon, ingefära, ginger, kryddnejlika, nejlika, cloves, kardemumma, kardemummakapslar, kardemummakärnor, cardamom, kryddpeppar, allspice, muskot, muskotnöt, nutmeg, kummin, kumminfrö, kumminfrön, caraway, caraway seeds, spiskummin, cumin, fänkålsfrön, fennel seeds, anis, stjärnanis, aniseed, star anise, peppar, pepper, svartpeppar, vitpeppar, rosépeppar, grönpeppar, cayennepeppar, cayenne pepper, cayenne, paprikapulver, paprika powder, chilipulver, chili powder, chiliflakes, chiliflingor, chili flakes, gurkmeja, turmeric, vitlökspulver, garlic powder, lökpulver, onion powder, korianderpulver, korianderfrön, korianderrötter, saffran, saffron, vanilj, vaniljstång, vaniljpulver, vaniljextrakt, vanilla, vanilla extract, piri piri, pomerans, pomeransskal, enbär',
  ],
  [[], HERBS],
  [[], dried(HERBS)],
  [
    [],
    'lök, onion, onions, rödlök, salladslök, vårlök, schalottenlök, shallots, purjolök, purjo, leek, vitlök, vitlöksklyfta, vitlöksklyftor, garlic, garlic clove, garlic cloves, morot, morötter, carrot, carrots, potatis, potatisar, potatoes, sötpotatis, palsternacka, palsternackor, rödbeta, rödbetor, beetroot, kålrot, rova, rädisa, rädisor, jordärtskocka, jordärtskockor, pepparrot',
  ],
  [
    [],
    'tomat, tomater, tomato, tomatoes, körsbärstomater, krossade tomater, passerade tomater, tomatpuré, tomato paste, paprika, paprikor, bell pepper, chili, chilipeppar, gurka, cucumber, zucchini, squash, aubergine, eggplant, pumpa, butternutpumpa, avokado, avocado, broccoli, blomkål, cauliflower, vitkål, rödkål, grönkål, brysselkål, savojkål, spetskål, kale, cabbage, fänkål, fennel, spenat, babyspenat, bladspenat, spinach, mangold, sallad, romansallad, isbergssallad, ruccola, rucola, sparris, asparagus, haricots verts, sockerärtor, svamp, champinjoner, mushrooms, kantareller, karl johan, oliver, olives, kapris, capers, kronärtskocka, noriark, nori, aramealger',
  ],
  [
    [],
    'äpple, äpplen, apple, apples, päron, pear, banan, bananer, banana, bananas, apelsin, apelsiner, orange, citron, citroner, lemon, lime, clementin, mandarin, grapefrukt, nektarin, nektariner, persika, persikor, aprikos, aprikoser, plommon, körsbär, vindruvor, melon, vattenmelon, mango, ananas, kiwi, granatäpple, passionsfrukt, rabarber, fikon, hallon, raspberries, jordgubbar, strawberries, blåbär, blueberries, lingon, björnbär, vinbär, krusbär, tranbär, havtorn, gojibär, dadlar, dates, russin, raisins, torkade fikon',
  ],
  [
    [],
    'citronskal, apelsinskal, limeskal, citronzest, lemon zest, citronsaft, citronjuice, limesaft, limejuice, lemon juice, lime juice, apelsinjuice, orange juice, äppeljuice, äppelmust, juice',
  ],
  [
    [],
    'köttfärs, nötfärs, blandfärs, fläskfärs, lammfärs, kycklingfärs, viltfärs, minced meat, ground beef, nötkött, beef, högrev, entrecote, fläskkött, fläskfilé, fläskkarré, pork, lammkött, lammstek, lamb, viltkött, älgkött, älgstek, renskav, kyckling, kycklingfilé, kycklingfileer, kycklinglår, chicken, kalkon, turkey, ister',
  ],
  [[], 'rom, rum, vodka, brännvin, konjak, cognac, whisky, whiskey, gin, ättika, ättiksprit'],

  [
    ['gluten'],
    'vete, vetemjöl, vetemjöl special, vetekross, krossat vete, vetekli, vetegroddar, manitobamjöl, durumvete, durumvetemjöl, mannagryn, semolina, flour, all-purpose flour, plain flour, bread flour, wheat flour, whole wheat flour, grahamsmjöl, dinkel, dinkelmjöl, dinkelsikt, spelt flour, emmermjöl, enkornsmjöl, kamutmjöl, råg, rågmjöl, rågsikt, rågkross, krossad råg, rågflingor, rye flour, korn, kornmjöl, korngryn, barley, barley flour, bulgur, couscous, matvete, seitan, vetegluten, spaghetti, makaroner, vetestärkelse, malt',
  ],
  [[], 'maltextrakt, malt extract, malt syrup, brödsirap'],
  [
    [],
    'havre, havregryn, havremjöl, havrekli, havrekross, rolled oats, oats, oat flour, havredryck, havremjölk, oat milk, havregrädde, imat, havrefraiche',
  ],
  [['gluten'], 'öl, julöl, porter, stout, folköl, lättöl, mörkt öl, ljust öl, beer, svagdricka'],
  [
    ['milk'],
    'mjölk, milk, lättmjölk, mellanmjölk, standardmjölk, mjölkpulver, torrmjölk, milk powder, kondenserad mjölk, condensed milk, grädde, vispgrädde, matlagningsgrädde, cream, heavy cream, whipping cream, crème fraiche, creme fraiche, gräddfil, sour cream, filmjölk, fil, yoghurt, yogurt, kvarg, quark, kefir, kärnmjölk, buttermilk, vassle, vasslepulver, kasein',
  ],
  [['milk'], 'smör, butter, bregott, ghee, skirat smör, brynt smör, clarified butter'],
  [
    ['milk'],
    'ost, cheese, lagrad ost, parmesan, parmesanost, pecorino, grana padano, mozzarella, fetaost, feta, halloumi, mascarpone, ricotta, färskost, cream cheese, philadelphiaost, keso, cottage cheese, cheddar, cheddarost, prästost, herrgårdsost, västerbottensost, gruyère, brie, camembert, chèvre, getost, ädelost, grönmögelost, gorgonzola',
  ],
  [['egg'], 'ägg, egg, eggs, äggula, äggulor, egg yolk, egg yolks, äggvita, äggvitor, egg white, egg whites'],
  [['egg', 'mustard'], 'majonnäs, mayonnaise'],
  [['nuts'], NUTS],
  [['nuts'], roasted(NUTS)],
  [
    ['nuts'],
    'mandelmjöl, almond flour, hasselnötsmjöl, hazelnut flour, mandelspån, bittermandel, mandelmassa, marsipan, mandelsmör, almond butter, mandelmjölk, mandeldryck, almond milk',
  ],
  [['peanuts'], PEANUTS],
  [['peanuts'], roasted(PEANUTS)],
  [['peanuts'], 'jordnötssmör, peanut butter'],
  [['sesame'], 'sesamfrön, sesamfrö, sesame seeds, rostade sesamfrön, sesamolja, sesame oil, tahini'],
  [
    ['soy'],
    'tofu, silkestofu, tempeh, sojabönor, edamame, sojamjölk, sojadryck, soy milk, sojafraiche, sojagrädde, sojamjöl, sojaprotein',
  ],
  [['soy'], 'soja, sojasås, soy sauce, ketjap manis'],
  [
    ['fish'],
    'fisk, fish, lax, laxfilé, laxfiléer, salmon, torsk, torskfilé, torskrygg, cod, sej, sejfilé, kolja, hoki, spätta, rödspätta, gös, gösfilé, abborre, röding, forell, makrill, sardiner, tonfisk, tuna, ansjovis, sardeller, anchovies, strömming, fisksås, fish sauce',
  ],
  [
    ['crustaceans'],
    'räkor, räka, shrimp, prawns, krabba, krabbkött, crab, hummer, lobster, kräftor, havskräftor, scampi, langust',
  ],
  [
    ['molluscs'],
    'musslor, blåmusslor, mussels, ostron, oysters, pilgrimsmusslor, scallops, bläckfisk, squid, sniglar',
  ],
  [
    ['celery'],
    'selleri, celery, blekselleri, stjälkselleri, selleristjälk, rotselleri, celeriac, sellerisalt',
  ],
  [
    ['mustard'],
    'senap, mustard, senapsfrön, senapsfrö, senapskorn, senapspulver, mustard seeds, mustard powder',
  ],
  [['mustard', 'sulphites'], 'dijonsenap, dijon mustard'],
  [['lupin'], 'lupin, lupinmjöl, lupinbönor'],
  [
    ['sulphites'],
    'vin, wine, vitt vin, rött vin, vitvin, rödvin, mousserande vin, cider, portvin, madeira, sherry, vinäger, vinegar, vitvinsvinäger, rödvinsvinäger, äppelcidervinäger, balsamvinäger, balsamico, torkade aprikoser, dried apricots, torkad mango',
  ],
]

const partial: readonly Group[] = [
  [['gluten'], 'bröd, bread, ströbröd, breadcrumbs, pasta, nudlar, noodles, filodeg, smördeg, müsli'],
  [['milk'], 'glass, ice cream, mjölkchoklad, milk chocolate, vit choklad, white chocolate, pesto'],
  [['fish'], 'worcestershiresås, worcestershire sauce, kaviar, löjrom, stenbitsrom, sill, inlagd sill'],
  [['molluscs'], 'ostronsås, oyster sauce'],
  [['soy'], 'tamari, tamarisoja, teriyakisås, hoisinsås, miso, misopasta'],
  [['sesame'], 'hummus'],
  [['egg'], 'maräng, maränger, äggnudlar'],
  [['nuts'], 'nötsmör, nougat, nutella'],
]

const byName = new Map<string, Assessment>(
  [
    ...certain.map((group) => [group, true] as const),
    ...partial.map((group) => [group, false] as const),
  ].flatMap(([[allergens, names], assessed]) =>
    names.split(', ').map((name) => [name, { allergens: [...allergens], assessed }] as const),
  ),
)

const HARMLESS =
  /^(?:färsk[at]?|frysta?|riven|rivet|rivna|hackade?|hackat|finhackade?|grovhackade?|skivade?|strimlade?|skalade?|mald|malda|malen|malet|krossade?|stor|stort|stora|liten|litet|små|medelstora?|hel|helt|hela|röd|rött|röda|gul|gult|gula|grön|grönt|gröna|svart|svarta|vit|vitt|vita|brun|brunt|bruna|ljus|ljust|ljusa|mörk|mörkt|mörka|osaltat|osaltade?|saltat|saltade?|ekologiska?|ekologiskt|fin|fint|fina|grov|grovt|grova|söt|sött|söta|stark|starkt|starka|kall|kallt|kalla|varm|varmt|varma|ljummet|ljummen|kokt|kokta|kokande|mogen|moget|mogna|japansk|japanska|svensk|svenska|grekisk|turkisk|naturell|fast|extra|kruka|knippe|klyfta|klyftor|kvist|kvistar|siktat|laktosfri|laktosfritt|laktosfria|fresh|frozen|grated|chopped|sliced|ground|large|small|medium|whole|red|yellow|green|black|white|unsalted|salted|organic|cold|warm|hot|boiling|ripe|cooked)$/u
const GLUTEN_FREE = /^(?:glutenfri(?:a|tt)?|gluten-free)$/u
const REPLACED =
  /^(?:vegansk[at]?|vegan|vego|vegetabilisk[at]?|växtbaserade?|växtbaserat|plant-based|dairy-free|(?:mjölk|mjölkprotein|ägg|nöt|soja|jordnöts)fri(?:a|tt)?|egg-free|nut-free|soy-free)$/u
const HEDGED =
  /(?<!\p{L})(?:gärna|helst|eller|kan|om|ej|inte|utan|som|preferably|or|if|not|without|like)(?!\p{L})/iu
const COMPARED =
  /(?<!\p{L})(?:utan|inte|ej|som|(?:mjölk|ägg|nöt|soja)fri(?:a|tt)?|without|not|like)(?!\p{L})/iu

const inOrder = (allergens: readonly Allergen[]): Allergen[] =>
  allergenIds.filter((id) => allergens.includes(id))

const withoutGluten = ({ allergens, assessed }: Assessment): Assessment => ({
  allergens: allergens.filter((id) => id !== 'gluten'),
  assessed,
})

export const combined = (parts: readonly Assessment[]): Assessment => ({
  allergens: inOrder(parts.flatMap((part) => part.allergens)),
  assessed: parts.every((part) => part.assessed),
})

const assessPart = (text: string): Assessment => {
  const all = text.split(/\s+/)
  const words = all.filter((word) => !GLUTEN_FREE.test(word))
  if (words.some((word) => REPLACED.test(word))) return { allergens: [], assessed: false }

  const core = words.filter((word) => !HARMLESS.test(word))
  const found = byName.get(words.join(' ')) ??
    words
      .map((_, index) => words.slice(index))
      .filter((_, index) => words.slice(0, index).every((word) => HARMLESS.test(word)))
      .map((tail) => byName.get(tail.join(' ')))
      .find((held) => held !== undefined) ??
    byName.get(core.join(' ')) ?? {
      allergens:
        words.map((_, index) => byName.get(words.slice(index).join(' '))).find((held) => held !== undefined)
          ?.allergens ?? [],
      assessed: false,
    }

  return words.length < all.length ? withoutGluten(found) : found
}

export const builtInAllergens = (name: string): Assessment => {
  const parts = foldText(name)
    .split(/\s+(?:och|eller|samt|med|i|and|or|with|in)\s+|[/,+&()]/u)
    .map((part) => part.trim())
    .filter((part) => part !== '')

  return parts.length === 0 ? { allergens: [], assessed: false } : combined(parts.map(assessPart))
}

const inNote = (note: string): Allergen[] => {
  if (COMPARED.test(note)) return []

  const words = foldText(note)
    .split(/[^\p{L}-]+/u)
    .filter((word) => word !== '')

  return words.flatMap((word, index) => [
    ...(byName.get(word)?.allergens ?? []),
    ...(byName.get(`${word} ${words[index + 1] ?? ''}`)?.allergens ?? []),
  ])
}

export const assessRow = (name: string, own: Allergen[] | null, note: string | null): Assessment => {
  const food = own === null ? builtInAllergens(name) : { allergens: inOrder(own), assessed: true }
  if (note === null) return food

  const glutenFree =
    !HEDGED.test(note) &&
    foldText(note)
      .split(/[\s,()]+/)
      .some((word) => GLUTEN_FREE.test(word))
  const whole = combined([food, { allergens: inNote(note), assessed: true }])

  return glutenFree ? withoutGluten(whole) : whole
}
