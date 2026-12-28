import { createServer } from 'node:http'
import { describe, expect, it } from 'vitest'

import { areAllPublic, askOutside, isPublicAddress } from './outgoing.ts'

describe('asking other servers', () => {
  it.each(['8.8.8.8', '172.15.0.1', '172.32.0.1', '2a00:1450:400f:80c::200e'])('may ask %s', (address) => {
    expect(isPublicAddress(address)).toBe(true)
  })

  it.each([
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'fd00::1',
    'fe80::1',
    'grotti.example.org',
  ])('may not ask %s', (address) => {
    expect(isPublicAddress(address)).toBe(false)
  })

  it('stops at a name with even one address that is not public', () => {
    const [outside, inside] = [{ address: '8.8.8.8' }, { address: '192.168.1.1' }]

    expect(areAllPublic([outside, outside])).toBe(true)
    expect(areAllPublic([outside, inside])).toBe(false)
    expect(areAllPublic([])).toBe(false)
  })

  it.each(['http://example.org/app', 'https://127.0.0.1/app', 'https://[::1]/app', 'https://localhost/app'])(
    'refuses %s before it connects',
    async (address) => {
      await expect(askOutside(new URL(address), { limit: 10, patience: 1000 })).rejects.toThrow(
        'is not a public address',
      )
    },
  )

  it('asks an address on the own network that is trusted, and only that', async () => {
    const seen: (string | undefined)[] = []
    const server = createServer((request, answer) => {
      request.setEncoding('utf8').on('data', (part: string) => {
        seen.push(request.method, request.headers.authorization, part)
      })
      request.on('end', () => answer.writeHead(302, { location: 'http://example.org' }).end('there'))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const held = server.address()
    const url = new URL(`http://127.0.0.1:${typeof held === 'object' ? held?.port : ''}/a`)
    const asking = { limit: 10, patience: 1000, method: 'POST', body: 'åä' } as const

    await expect(askOutside(url, asking)).rejects.toThrow('is not a public address')
    expect(
      await askOutside(url, { ...asking, is_trusted: true, headers: { authorization: 'Bearer a' } }),
    ).toEqual({ status: 302, body: 'there' })
    expect(seen).toEqual(['POST', 'Bearer a', 'åä'])
    server.close()
  })
})
