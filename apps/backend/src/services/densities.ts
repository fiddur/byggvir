import { foldText } from '@byggvir/shared'

const plain: readonly (readonly [number, string])[] = [
  [100, 'vatten, water, kaffe, coffee, te, tea, buljong, stock, broth, vin, wine, öl, beer, julöl, porter'],
  [100, 'mjölk, milk, havredryck, oat milk, sojadryck, sojamjölk, soy milk, mandelmjölk, almond milk'],
  [103, 'grädde, vispgrädde, matlagningsgrädde, cream, heavy cream, whipping cream, havregrädde, imat'],
  [100, 'kokosmjölk, kokosgrädde, coconut milk, coconut cream'],
  [96, 'crème fraiche, creme fraiche, gräddfil, sour cream'],
  [100, 'sojafraiche, havrefraiche'],
  [110, 'filmjölk, fil, yoghurt, yogurt, kvarg, quark, kefir, buttermilk'],
  [57, 'ice cream'],
  [129, 'kondenserad mjölk, condensed milk'],
  [50, 'mjölkpulver, torrmjölk, milk powder'],
  [92, 'olja, oil, olivolja, rapsolja, solrosolja, matolja, sesamolja, kokosolja, kokosfett'],
  [96, 'smör, butter, margarin, margarine'],
  [87, 'ghee, skirat smör, brynt smör, clarified butter'],
  [85, 'socker, strösocker, sugar, råsocker, rörsocker, cane sugar, caster sugar'],
  [80, 'farinsocker, muscovado, muscovadosocker'],
  [90, 'brown sugar'],
  [55, 'florsocker, powdered sugar, icing sugar, confectioners sugar'],
  [60, 'vaniljsocker, vanilla sugar'],
  [
    142,
    'honung, honey, sirap, brödsirap, maltextrakt, malt syrup, melass, molasses, corn syrup, glykossirap',
  ],
  [134, 'lönnsirap, maple syrup'],
  [140, 'agavesirap, agave syrup'],
  [58, 'vetemjöl, vetemjöl special, flour, all-purpose flour, plain flour, bread flour, wheat flour'],
  [60, 'grahamsmjöl, dinkelmjöl, dinkelsikt, spelt flour, rågsikt, whole wheat flour'],
  [55, 'rågmjöl, rye flour, bovetemjöl, buckwheat flour, havremjöl, kornmjöl, barley flour'],
  [42, 'oat flour, almond flour'],
  [45, 'mandelmjöl'],
  [38, 'hasselnötsmjöl, hazelnut flour'],
  [54, 'kokosmjöl, coconut flour'],
  [62, 'teffmjöl, teff flour'],
  [67, 'rismjöl, rice flour'],
  [70, 'durumvete, mannagryn, semolina, rågkross, vetekross, krossad råg, krossat vete'],
  [72, 'potatismjöl, potato starch'],
  [55, 'majsstärkelse, maizena, cornstarch, majsmjöl'],
  [48, 'ströbröd, breadcrumbs, bread crumbs'],
  [37, 'havregryn, rolled oats, oats'],
  [40, 'fiberhusk, psylliumfröskal, psylliumhusk, psyllium husk'],
  [82, 'ris, rice, linser, röda linser, lentils, bulgur, couscous, matvete'],
  [72, 'quinoa'],
  [40, 'kakao, kakaopulver, cocoa, cocoa powder'],
  [62, 'mandel, mandlar, almonds, sötmandel'],
  [58, 'hasselnötter, hazelnuts, cashewnötter, cashews, pinjenötter, pine nuts'],
  [50, 'valnötter, walnuts'],
  [45, 'pekannötter, pecans'],
  [52, 'pistagenötter, pistagemandlar, pistachios'],
  [35, 'kokosflingor, kokos, riven kokos, desiccated coconut, shredded coconut'],
  [62, 'sesamfrön, sesamfrö, sesame seeds'],
  [62, 'solroskärnor, solrosfrön, sunflower seeds'],
  [60, 'pumpakärnor, pumpafrön, pumpkin seeds'],
  [70, 'linfrön, linfrö, flaxseed, chiafrön, chia seeds'],
  [58, 'vallmofrön, poppy seeds'],
  [61, 'russin, raisins'],
  [55, 'torkade aprikoser, dried apricots'],
  [122, 'salt, fint salt, table salt'],
  [80, 'flingsalt, flaky salt, flaky sea salt'],
  [75, 'bakpulver, baking powder'],
  [90, 'bikarbonat, baking soda'],
  [81, 'torrjäst, dry yeast, active dry yeast, instant yeast'],
  [102, 'vinäger, vinegar, vitvinsvinäger, rödvinsvinäger, äppelcidervinäger, ättika'],
  [103, 'citronjuice, citronsaft, limejuice, limesaft, lemon juice, lime juice, apelsinjuice, orange juice'],
  [115, 'soja, sojasås, tamari, soy sauce'],
  [87, 'vaniljextrakt, vanilla extract'],
  [103, 'senap, mustard'],
  [94, 'majonnäs, mayonnaise'],
  [110, 'tomatpuré, tomato paste'],
  [120, 'ketchup, tomatketchup'],
  [100, 'tahini'],
  [108, 'jordnötssmör, peanut butter, mandelsmör, almond butter, nötsmör'],
]

const ground: readonly (readonly [number, string])[] = [
  [53, 'kanel, cinnamon'],
  [37, 'ingefära, ginger'],
  [43, 'kryddnejlika, nejlika, cloves'],
  [40, 'kardemumma, cardamom'],
  [40, 'kryddpeppar, allspice'],
  [46, 'muskot, muskotnöt, nutmeg'],
  [44, 'kummin, kumminfrö, kumminfrön, caraway seeds, caraway'],
  [42, 'spiskummin, cumin, curry, curry powder, garam masala'],
  [40, 'fänkålsfrön, fänkål, fennel seeds'],
  [44, 'anis, aniseed'],
  [47, 'svartpeppar, vitpeppar, peppar, pepper, black pepper, white pepper'],
  [47, 'paprikapulver, paprika powder'],
  [54, 'chilipulver, chili powder'],
  [36, 'cayennepeppar, cayenne pepper, cayenne'],
  [62, 'gurkmeja, turmeric'],
  [64, 'vitlökspulver, garlic powder'],
  [48, 'lökpulver, onion powder'],
]

const byName = (rows: readonly (readonly [number, string])[]): Map<string, number> =>
  new Map(rows.flatMap(([weight, names]) => names.split(', ').map((name) => [name, weight] as const)))

const plainByName = byName(plain)
const groundByName = byName(ground)

export const measuredNames: readonly string[] = [...plainByName.keys(), ...groundByName.keys()]

const NOT_GROUND =
  /(?<!\p{L})(?:färsk|riven|rivet|rivna|fryst|hel|hela|hackad|skivad|bit|cm|fresh|grated|frozen|whole|chopped|sliced|bell|röd|grön|red|green)(?!\p{L})/iu
const MILLED = /(?<!\p{L})(?:mald|malda|ground)(?!\p{L})/iu
const PREPARED = /(?<!\p{L})(?:kokt|kokta|tillagad|tillagat|cooked|vispad|whipped)(?!\p{L})/iu

export const builtInDensity = (name: string | null, note: string | null): number | null => {
  if (name === null) return null

  const text = `${name} ${note ?? ''}`
  if (PREPARED.test(text)) return null

  const words = foldText(name).split(/\s+/)
  const tails = words.map((_, index) => words.slice(index).join(' '))
  const found = tails.map((tail) => plainByName.get(tail)).find((weight) => weight !== undefined)
  if (found !== undefined) return MILLED.test(text) ? null : found
  if (NOT_GROUND.test(text)) return null

  return tails.map((tail) => groundByName.get(tail)).find((weight) => weight !== undefined) ?? null
}
