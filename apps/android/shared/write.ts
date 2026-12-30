import { writeFileSync } from 'node:fs'

import { files } from './files.ts'

for (const { file, content } of files()) writeFileSync(file, content)
