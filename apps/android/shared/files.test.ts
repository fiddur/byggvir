import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

import { files } from './files.ts'

test.each(files().map(({ file, content }) => [file.pathname.split('/').at(-1), file, content] as const))(
  'the app has the current %s, otherwise run pnpm --filter byggvir-android write',
  (_name, file, content) => {
    expect(readFileSync(file, 'utf8')).toBe(content)
  },
)
