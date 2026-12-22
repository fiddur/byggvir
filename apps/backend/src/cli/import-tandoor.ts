import { parseArgs } from 'node:util'

import { readConfig } from '../config.ts'
import { createDb } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { importFromTandoor } from '../services/import-tandoor.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    token: { type: 'string' },
    'public-keyword': { type: 'string', default: 'Public' },
    'category-keyword': { type: 'string', default: 'Categories' },
  },
})

const token = values.token ?? process.env.TANDOOR_TOKEN
if (values.url === undefined || token === undefined) {
  console.error(
    'Usage: node src/cli/import-tandoor.ts --url https://tandoor.example --token <API token>\n' +
      '       [--public-keyword Public] [--category-keyword Categories]\n' +
      'The token can also be given as TANDOOR_TOKEN. Recipes already imported are skipped, so it is safe to run again.',
  )
  process.exit(2)
}

const config = readConfig(process.env)
const handle = createDb({ url: `${config.data_dir}/byggvir.sqlite` })
runMigrations(handle)

const report = await importFromTandoor(
  { db: handle.db, config, now: () => new Date(), fetch },
  {
    url: values.url,
    token,
    public_keyword: values['public-keyword'],
    category_keyword: values['category-keyword'],
  },
  (line) => console.info(line),
)

handle.close()

console.info(
  `\nImported ${report.imported.length}, skipped ${report.skipped.length} already imported, failed ${report.failed.length}.`,
)
for (const { name, reason } of report.failed) console.info(`  failed: ${name} (${reason})`)
for (const name of report.without_image) console.info(`  picture could not be copied: ${name}`)

process.exit(report.failed.length === 0 ? 0 : 1)
