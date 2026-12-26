export const nutrientIds = [
  'energy_kj',
  'energy_kcal',
  'fat',
  'saturated_fat',
  'monounsaturated_fat',
  'polyunsaturated_fat',
  'carbohydrate',
  'sugars',
  'added_sugar',
  'free_sugar',
  'monosaccharides',
  'disaccharides',
  'sucrose',
  'fibre',
  'whole_grain',
  'protein',
  'salt',
  'alcohol',
  'water',
  'ash',
  'cholesterol',
  'short_fatty_acids',
  'lauric_acid',
  'myristic_acid',
  'palmitic_acid',
  'palmitoleic_acid',
  'stearic_acid',
  'oleic_acid',
  'linoleic_acid',
  'linolenic_acid',
  'arachidic_acid',
  'arachidonic_acid',
  'epa',
  'dpa',
  'dha',
  'vitamin_a',
  'retinol',
  'beta_carotene',
  'vitamin_d',
  'vitamin_e',
  'thiamin',
  'riboflavin',
  'niacin',
  'niacin_equivalents',
  'vitamin_b6',
  'folate',
  'vitamin_b12',
  'vitamin_c',
  'calcium',
  'phosphorus',
  'magnesium',
  'potassium',
  'iron',
  'zinc',
  'iodine',
  'selenium',
  'sodium',
] as const

export type NutrientId = (typeof nutrientIds)[number]

export type NutrientUnit = 'kJ' | 'kcal' | 'g' | 'mg' | 'µg'

export type NutrientGroup = 'energy' | 'macro' | 'fatty_acid' | 'vitamin' | 'mineral'

export type NutrientValues = Partial<Record<NutrientId, number>>

type Row = readonly [
  unit: NutrientUnit,
  group: NutrientGroup,
  code: string,
  sv: string,
  en: string,
  daily_reference?: number,
]

const table: Record<NutrientId, Row> = {
  energy_kj: ['kJ', 'energy', 'ENERC', 'Energi', 'Energy'],
  energy_kcal: ['kcal', 'energy', 'ENERC', 'Energi', 'Energy'],
  fat: ['g', 'macro', 'FAT', 'Fett', 'Fat'],
  saturated_fat: ['g', 'macro', 'FASAT', 'Mättat fett', 'Saturated fat'],
  monounsaturated_fat: ['g', 'macro', 'FAMS', 'Enkelomättat fett', 'Monounsaturated fat'],
  polyunsaturated_fat: ['g', 'macro', 'FAPU', 'Fleromättat fett', 'Polyunsaturated fat'],
  carbohydrate: ['g', 'macro', 'CHO', 'Kolhydrat', 'Carbohydrate'],
  sugars: ['g', 'macro', 'SUGAR', 'Sockerarter', 'Sugars'],
  added_sugar: ['g', 'macro', 'SUGAD', 'Tillsatt socker', 'Added sugar'],
  free_sugar: ['g', 'macro', 'SUGFR', 'Fritt socker', 'Free sugar'],
  monosaccharides: ['g', 'macro', 'MNSAC', 'Monosackarider', 'Monosaccharides'],
  disaccharides: ['g', 'macro', 'DISAC', 'Disackarider', 'Disaccharides'],
  sucrose: ['g', 'macro', 'SUCS', 'Sackaros', 'Sucrose'],
  fibre: ['g', 'macro', 'FIBT', 'Fiber', 'Fibre'],
  whole_grain: ['g', 'macro', 'WHOLET', 'Fullkorn', 'Whole grain'],
  protein: ['g', 'macro', 'PROT', 'Protein', 'Protein'],
  salt: ['g', 'macro', 'NACL', 'Salt', 'Salt'],
  alcohol: ['g', 'macro', 'ALC', 'Alkohol', 'Alcohol'],
  water: ['g', 'macro', 'WATER', 'Vatten', 'Water'],
  ash: ['g', 'macro', 'ASH', 'Aska', 'Ash'],
  cholesterol: ['mg', 'macro', 'CHORL', 'Kolesterol', 'Cholesterol'],
  short_fatty_acids: ['g', 'fatty_acid', 'F4-10:0', 'Fettsyror 4:0–10:0', 'Fatty acids 4:0–10:0'],
  lauric_acid: ['g', 'fatty_acid', 'F12:0', 'Laurinsyra', 'Lauric acid'],
  myristic_acid: ['g', 'fatty_acid', 'F14:0', 'Myristinsyra', 'Myristic acid'],
  palmitic_acid: ['g', 'fatty_acid', 'F16:0', 'Palmitinsyra', 'Palmitic acid'],
  palmitoleic_acid: ['g', 'fatty_acid', 'F16:1', 'Palmitoljesyra', 'Palmitoleic acid'],
  stearic_acid: ['g', 'fatty_acid', 'F18:0', 'Stearinsyra', 'Stearic acid'],
  oleic_acid: ['g', 'fatty_acid', 'F18:1', 'Oljesyra', 'Oleic acid'],
  linoleic_acid: ['g', 'fatty_acid', 'F18:2', 'Linolsyra', 'Linoleic acid'],
  linolenic_acid: ['g', 'fatty_acid', 'F18:3', 'Linolensyra', 'Linolenic acid'],
  arachidic_acid: ['g', 'fatty_acid', 'F20:0', 'Arakidinsyra', 'Arachidic acid'],
  arachidonic_acid: ['g', 'fatty_acid', 'F20:4', 'Arakidonsyra', 'Arachidonic acid'],
  epa: ['g', 'fatty_acid', 'F20:5', 'EPA', 'EPA'],
  dpa: ['g', 'fatty_acid', 'F22:5', 'DPA', 'DPA'],
  dha: ['g', 'fatty_acid', 'F22:6', 'DHA', 'DHA'],
  vitamin_a: ['µg', 'vitamin', 'VITA', 'Vitamin A', 'Vitamin A', 800],
  retinol: ['µg', 'vitamin', 'RETOL', 'Retinol', 'Retinol'],
  beta_carotene: ['µg', 'vitamin', 'CARTBTOT', 'Betakaroten', 'Beta-carotene'],
  vitamin_d: ['µg', 'vitamin', 'VITD', 'Vitamin D', 'Vitamin D', 5],
  vitamin_e: ['mg', 'vitamin', 'VITE', 'Vitamin E', 'Vitamin E', 12],
  thiamin: ['mg', 'vitamin', 'THIACLHCL', 'Tiamin', 'Thiamin', 1.1],
  riboflavin: ['mg', 'vitamin', 'RIBF', 'Riboflavin', 'Riboflavin', 1.4],
  niacin: ['mg', 'vitamin', 'NIA', 'Niacin', 'Niacin'],
  niacin_equivalents: ['mg', 'vitamin', 'NIAEQ', 'Niacinekvivalenter', 'Niacin equivalents', 16],
  vitamin_b6: ['mg', 'vitamin', 'VITB6', 'Vitamin B6', 'Vitamin B6', 1.4],
  folate: ['µg', 'vitamin', 'FOL', 'Folat', 'Folate', 200],
  vitamin_b12: ['µg', 'vitamin', 'VITB12', 'Vitamin B12', 'Vitamin B12', 2.5],
  vitamin_c: ['mg', 'vitamin', 'VITC', 'Vitamin C', 'Vitamin C', 80],
  calcium: ['mg', 'mineral', 'CA', 'Kalcium', 'Calcium', 800],
  phosphorus: ['mg', 'mineral', 'P', 'Fosfor', 'Phosphorus', 700],
  magnesium: ['mg', 'mineral', 'MG', 'Magnesium', 'Magnesium', 375],
  potassium: ['mg', 'mineral', 'K', 'Kalium', 'Potassium', 2000],
  iron: ['mg', 'mineral', 'FE', 'Järn', 'Iron', 14],
  zinc: ['mg', 'mineral', 'ZN', 'Zink', 'Zinc', 10],
  iodine: ['µg', 'mineral', 'ID', 'Jod', 'Iodine', 150],
  selenium: ['µg', 'mineral', 'SE', 'Selen', 'Selenium', 55],
  sodium: ['mg', 'mineral', 'NA', 'Natrium', 'Sodium'],
}

export interface Nutrient {
  id: NutrientId
  unit: NutrientUnit
  group: NutrientGroup
  code: string
  name: { sv: string; en: string }
  daily_reference: number | null
}

export const nutrients: readonly Nutrient[] = nutrientIds.map((id) => {
  const [unit, group, code, sv, en, daily_reference] = table[id]

  return { id, unit, group, code, name: { sv, en }, daily_reference: daily_reference ?? null }
})

const massInMicrograms: Partial<Record<string, number>> = { g: 1_000_000, mg: 1000, µg: 1 }

export const nutrientFor = (code: string, unit: string): Nutrient | undefined =>
  nutrients.find((entry) => entry.code === code && (entry.group !== 'energy' || entry.unit === unit.trim()))

export const nutrientAmount = (nutrient: Nutrient, value: number, unit: string): number | undefined => {
  const written = unit.split('/').at(-1)?.trim() ?? ''
  if (written === nutrient.unit) return value

  const from = massInMicrograms[written]
  const to = massInMicrograms[nutrient.unit]

  return from === undefined || to === undefined ? undefined : (value * from) / to
}
