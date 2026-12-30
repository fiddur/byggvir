import { describe, expect, it } from 'vitest'

import { madeUpApk } from '../testing/apk.ts'
import { CAME_FROM, signingBlockIn, withAddress } from './signing-block.ts'

const ADDRESS = 'https://byggvir.example.org'
const SIGNATURE = 0x7109871a
const PADDING = 0x42726577

const read = (apk: Buffer) => {
  const found = signingBlockIn(apk)
  if (found === undefined) throw new Error('There is no signing block')
  const { start, directory, end, entries } = found

  return {
    size: directory - start,
    files: apk.subarray(0, start).toString(),
    directory: apk.subarray(directory, end).toString(),
    end: apk.subarray(end + 20).toString(),
    entries: entries.map(({ id, content }) => [id, content.toString()]),
  }
}

describe('the address in an app', () => {
  it('stands beside the signature, and leaves all else as it was', () => {
    for (const comment of ['', 'a comment', `PK\u0005\u0006${'a'.repeat(30)}`]) {
      const before = read(madeUpApk({ comment }))
      const after = read(withAddress(madeUpApk({ comment }), ADDRESS))

      expect(after.entries.slice(0, 2)).toEqual([
        [SIGNATURE, 'the signature'],
        [CAME_FROM, ADDRESS],
      ])
      expect([after.files, after.directory, after.end]).toEqual([before.files, before.directory, before.end])
    }
  })

  it('fills whole pages with the block, whatever the lengths', () => {
    for (let length = 0; length < 4200; length++) {
      const signed = madeUpApk({ entries: [[SIGNATURE, 'a'.repeat(length)]] })

      expect([length, read(withAddress(signed, ADDRESS)).size % 4096]).toEqual([length, 0])
    }
  })

  it('takes the place of padding and of an earlier address', () => {
    const padded = madeUpApk({
      entries: [
        [SIGNATURE, 'the signature'],
        [PADDING, 'a'.repeat(5000)],
      ],
    })
    const moved = withAddress(withAddress(padded, 'https://before.example.org'), ADDRESS)

    expect(moved).toEqual(withAddress(madeUpApk(), ADDRESS))
  })

  it('is left out of a file that is not a signed app', () => {
    const apk = madeUpApk()
    const broken = Buffer.from(apk)
    broken.writeUInt32LE(0xffffff, 'the files'.length + 8)

    for (const file of [Buffer.alloc(0), Buffer.from('not an app'), apk.subarray(0, -1), broken]) {
      expect(withAddress(file, ADDRESS)).toBe(file)
    }
  })
})
