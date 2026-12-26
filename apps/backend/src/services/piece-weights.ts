import { foldText } from '@byggvir/shared'

const grams: readonly (readonly [number, string])[] = [
  [53, 'ägg, egg, eggs'],
  [60, 'stort ägg'],
  [17, 'äggula, äggulor'],
  [33, 'äggvita, äggvitor'],
  [110, 'lök, gul lök, onion'],
  [100, 'rödlök'],
  [15, 'salladslök'],
  [200, 'purjolök'],
  [3, 'vitlöksklyfta, vitlöksklyftor'],
  [75, 'morot, morötter'],
  [120, 'palsternacka'],
  [110, 'rödbeta, rödbetor'],
  [85, 'potatis'],
  [250, 'sötpotatis'],
  [100, 'tomat, tomater'],
  [300, 'gurka'],
  [150, 'paprika, röd paprika, gul paprika, grön paprika'],
  [15, 'chili, röd chili'],
  [250, 'zucchini, squash'],
  [280, 'aubergine'],
  [250, 'fänkål'],
  [140, 'avokado'],
  [140, 'apelsin, apelsiner'],
  [60, 'citron'],
  [45, 'lime'],
  [110, 'banan'],
  [150, 'äpple, äpplen'],
  [150, 'päron'],
  [120, 'nektarin, persika'],
  [8, 'dadlar, dadel'],
  [8, 'torkade aprikoser'],
  [18, 'torkade fikon'],
  [4, 'kanelstänger, kanelstång'],
  [3, 'klyfta vitlök'],
  [50, 'paket jäst'],
  [12, 'paket torrjäst'],
  [400, 'burk kokosmjölk, burk krossade tomater, burk kikärtor, burk bönor'],
  [30, 'knippe dill, knippe persilja, knippe koriander, knippe gräslök'],
]

const byName = new Map(
  grams.flatMap(([weight, names]) =>
    names.split(',').map((name) => [foldText(name.trim()), weight] as const),
  ),
)

export const builtInPieceWeight = (name: string | null): number | null =>
  name === null ? null : (byName.get(foldText(name.trim())) ?? null)
