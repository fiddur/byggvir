import { readConfig } from '../config.ts'
import { createDb } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { importNutrition } from '../services/nutrition-data.ts'

const config = readConfig(process.env)
const handle = createDb({ url: `${config.data_dir}/byggvir.sqlite` })
runMigrations(handle)

const status = await importNutrition({ db: handle.db, config, now: () => new Date(), fetch }, (line) =>
  console.info(line),
)

handle.close()

console.info(
  `\n${status.state === 'done' ? 'Fetched' : 'Failed after'} ${status.done} of ${status.total} foods from Livsmedelsverket, ${status.skipped} skipped. The local copy now holds ${status.food_count}.`,
)

process.exit(status.state === 'done' ? 0 : 1)
