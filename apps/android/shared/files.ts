import { cases } from './cases.ts'
import { kotlinTexts } from './texts.ts'

const root = new URL('../', import.meta.url)

export const files = (): { file: URL; content: string }[] => [
  {
    file: new URL('core/src/main/kotlin/io/github/fiddur/byggvir/core/Written.kt', root),
    content: kotlinTexts(),
  },
  ...Object.entries(cases()).map(([name, content]) => ({
    file: new URL(`cases/${name}.json`, root),
    content: `[\n${content.map((each) => JSON.stringify(each)).join(',\n')}\n]\n`,
  })),
]
