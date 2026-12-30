import type { Lang } from '@byggvir/shared'

import { nutrients, siteTexts } from '@byggvir/shared'

import { editorTexts } from '../../web/src/strings.ts'

const quoted = (text: string): string => JSON.stringify(text).replaceAll('$', String.raw`\$`)

const entries = (texts: Record<Lang, Record<string, string>>): string =>
  Object.entries(texts.sv)
    .map(
      ([key, sv]) =>
        `    ${key.toUpperCase()}(\n        ${quoted(sv)},\n        ${quoted(texts.en[key] ?? '')},\n    ),`,
    )
    .join('\n')

const wording = (name: string, texts: Record<Lang, Record<string, string>>): string =>
  `enum class ${name}(override val sv: String, override val en: String) : Wording {\n${entries(texts)}\n}`

const table = nutrients
  .map(({ id, unit, name, daily_reference }) => {
    const reference = daily_reference === null ? 'null' : daily_reference.toFixed(1)

    return `    Nutrient(${[id, unit, name.sv, name.en].map(quoted).join(', ')}, ${reference}),`
  })
  .join('\n')

export const kotlinTexts = (): string =>
  [
    'package io.github.fiddur.byggvir.core',
    wording('SiteText', siteTexts),
    wording('EditorText', editorTexts),
    `val nutrients: List<Nutrient> = listOf(\n${table}\n)`,
  ].join('\n\n') + '\n'
