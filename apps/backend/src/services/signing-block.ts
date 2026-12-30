const BLOCK_NAME = Buffer.from('APK Sig Block 42')
const END_OF_ARCHIVE = 0x06054b50
const END_SIZE = 22
const LONGEST_COMMENT = 0xffff
const PADDING = 0x42726577
const PAGE = 4096
const AROUND_ENTRIES = 8 + 8 + BLOCK_NAME.length
const BEFORE_CONTENT = 8 + 4

export const CAME_FROM = 0x62796776

interface Entry {
  id: number
  content: Buffer
}

interface SigningBlock {
  start: number
  directory: number
  end: number
  entries: Entry[]
}

const endOf = (apk: Buffer): number | undefined => {
  const last = apk.length - END_SIZE
  for (let at = last; at >= Math.max(0, last - LONGEST_COMMENT); at--) {
    if (apk.readUInt32LE(at) === END_OF_ARCHIVE && apk.readUInt16LE(at + 20) === last - at) return at
  }

  return undefined
}

const entriesIn = (block: Buffer): Entry[] | undefined => {
  const entries: Entry[] = []
  let at = 0
  while (at < block.length) {
    if (at + BEFORE_CONTENT > block.length) return undefined
    const next = at + 8 + Number(block.readBigUInt64LE(at))
    if (next < at + BEFORE_CONTENT || next > block.length) return undefined
    entries.push({ id: block.readUInt32LE(at + 8), content: block.subarray(at + BEFORE_CONTENT, next) })
    at = next
  }

  return entries
}

export const signingBlockIn = (apk: Buffer): SigningBlock | undefined => {
  const end = endOf(apk)
  if (end === undefined) return undefined
  const directory = apk.readUInt32LE(end + 16)
  const footer = directory - BLOCK_NAME.length - 8
  if (footer < 8 || directory > end) return undefined
  if (!apk.subarray(footer + 8, directory).equals(BLOCK_NAME)) return undefined
  const size = apk.readBigUInt64LE(footer)
  const start = directory - Number(size) - 8
  if (start < 0 || start + 8 > footer || apk.readBigUInt64LE(start) !== size) return undefined
  const entries = entriesIn(apk.subarray(start + 8, footer))

  return entries && { start, directory, end, entries }
}

const long = (value: number): Buffer => {
  const bytes = Buffer.alloc(8)
  bytes.writeBigUInt64LE(BigInt(value))

  return bytes
}

const written = ({ id, content }: Entry): Buffer => {
  const name = Buffer.alloc(4)
  name.writeUInt32LE(id)

  return Buffer.concat([long(4 + content.length), name, content])
}

const paddingAfter = (size: number): Entry => {
  const missing = PAGE - ((size + BEFORE_CONTENT) % PAGE)

  return { id: PADDING, content: Buffer.alloc(missing % PAGE) }
}

const blockOf = (entries: Entry[]): Buffer => {
  const kept = Buffer.concat(entries.map(written))
  const content = Buffer.concat([kept, written(paddingAfter(kept.length + AROUND_ENTRIES))])
  const size = long(content.length + AROUND_ENTRIES - 8)

  return Buffer.concat([size, content, size, BLOCK_NAME])
}

export const withAddress = (apk: Buffer, address: string): Buffer => {
  const found = signingBlockIn(apk)
  if (found === undefined) return apk

  const others = found.entries.filter(({ id }) => id !== PADDING && id !== CAME_FROM)
  const block = blockOf([...others, { id: CAME_FROM, content: Buffer.from(address) }])
  const end = Buffer.from(apk.subarray(found.end))
  end.writeUInt32LE(found.start + block.length, 16)

  return Buffer.concat([apk.subarray(0, found.start), block, apk.subarray(found.directory, found.end), end])
}
