const folded: Record<string, string> = {
  å: 'a',
  ä: 'a',
  ö: 'o',
  é: 'e',
  è: 'e',
  ü: 'u',
  ø: 'o',
  æ: 'ae',
  ð: 'd',
  þ: 'th',
}

export const slugify = (text: string): string => {
  const slug = [...text.toLowerCase()]
    .map((letter) => folded[letter] ?? letter)
    .join('')
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')

  return slug === '' ? 'recept' : slug
}

export const foldText = (text: string): string => text.trim().normalize('NFC').toLowerCase()
