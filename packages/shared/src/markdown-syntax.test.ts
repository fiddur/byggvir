import { describe, expect, it } from 'vitest'

import { insertPictures, LINK_START, markMarkdown } from './markdown-syntax.ts'

describe('markMarkdown', () => {
  it('wraps the selection and takes the marks off again', () => {
    const bold = markMarkdown('bold', { value: 'en god kaka', start: 3, end: 6 })

    expect(bold).toEqual({ value: 'en **god** kaka', start: 5, end: 8 })
    expect(markMarkdown('bold', bold)).toEqual({ value: 'en god kaka', start: 3, end: 6 })
    expect(markMarkdown('italic', bold).value).toBe('en **_god_** kaka')
  })

  it('makes the selection a link and selects the address', () => {
    const { value, start, end } = markMarkdown('link', { value: 'se kakan', start: 3, end: 8 })

    expect(value).toBe('se [kakan](https://)')
    expect(value.slice(start, end)).toBe(LINK_START)
  })

  it('marks every line the selection touches, once', () => {
    const list = markMarkdown('list', { value: '- ett\ntvå\ntre', start: 2, end: 8 })

    expect(list.value).toBe('- ett\n- två\ntre')
    expect(markMarkdown('list', list).value).toBe('ett\ntvå\ntre')
  })

  it('makes the first line a heading, also when a line break follows the caret', () => {
    expect(markMarkdown('heading', { value: '\nhej', start: 0, end: 0 })).toEqual({
      value: '# \nhej',
      start: 2,
      end: 2,
    })
  })
})

describe('insertPictures', () => {
  it('puts the picture in a paragraph of its own with the caret in the description', () => {
    const { value, start } = insertPictures('ett\ntvå', 3, ['/img/a.jpg'])

    expect(value).toBe('ett\n\n![](/img/a.jpg)\n\ntvå')
    expect(value.slice(start)).toMatch(/^\]\(/)
    expect(insertPictures('', 0, ['/img/a.jpg', '/img/b.jpg']).value).toBe(
      '![](/img/a.jpg)\n\n![](/img/b.jpg)\n\n',
    )
  })
})
