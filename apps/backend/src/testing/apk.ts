const NAME = Buffer.from('APK Sig Block 42')

const number = (value: number, size: 4 | 8): Buffer => {
  const bytes = Buffer.alloc(size)
  bytes.writeUInt32LE(value)

  return bytes
}

export const madeUpApk = ({
  entries = [[0x7109871a, 'the signature']],
  comment = '',
}: { entries?: [number, string][]; comment?: string } = {}): Buffer => {
  const files = Buffer.from('the files')
  const directory = Buffer.from('the directory')
  const content = Buffer.concat(
    entries.flatMap(([id, text]) => [number(4 + text.length, 8), number(id, 4), Buffer.from(text)]),
  )
  const size = number(content.length + 24, 8)
  const block = Buffer.concat([size, content, size, NAME])
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(files.length + block.length, 16)
  end.writeUInt16LE(comment.length, 20)

  return Buffer.concat([files, block, directory, end, Buffer.from(comment)])
}
