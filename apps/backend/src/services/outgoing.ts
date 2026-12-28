import type { LookupFunction } from 'node:net'

import { lookup } from 'node:dns'
import { request as askOpenly } from 'node:http'
import { request as askSafely } from 'node:https'
import { BlockList, isIP } from 'node:net'

export interface OutsideAnswer {
  status: number
  body: string
}

export interface Asking {
  limit: number
  patience: number
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  is_trusted?: boolean
}

export type AskOutside = (url: URL, asking: Asking) => Promise<OutsideAnswer>

const closed = () => {
  const networks = new BlockList()
  const ranges: [string, number][] = [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
  ]
  for (const [network, bits] of ranges) networks.addSubnet(network, bits)
  networks.addSubnet('2001::', 23, 'ipv6')
  networks.addSubnet('2001:db8::', 32, 'ipv6')
  networks.addSubnet('2002::', 16, 'ipv6')

  return networks
}

const open = () => {
  const networks = new BlockList()
  networks.addSubnet('2000::', 3, 'ipv6')

  return networks
}

const [closedNetworks, openNetworks] = [closed(), open()]

const NOT_PUBLIC = 'not_public'

const notPublic = (host: string) =>
  Object.assign(new Error(`${host} is not a public address`), { code: NOT_PUBLIC })

export const isNotPublic = (failure: unknown): boolean =>
  failure instanceof Error && 'code' in failure && failure.code === NOT_PUBLIC

export const isPublicAddress = (address: string): boolean => {
  const version = isIP(address)
  if (version === 4) return !closedNetworks.check(address)

  return version === 6 && openNetworks.check(address, 'ipv6') && !closedNetworks.check(address, 'ipv6')
}

export const areAllPublic = (found: readonly { address: string }[]): boolean =>
  found.length > 0 && found.every(({ address }) => isPublicAddress(address))

const publicLookup: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (failure, found) => {
    if (failure !== null) return done(failure, '')
    const [first] = found
    if (first === undefined || !areAllPublic(found)) {
      return done(notPublic(host), '')
    }

    return options.all === true ? done(null, found) : done(null, first.address, first.family)
  })
}

const mayAsk = ({ protocol, hostname }: URL): boolean => {
  const host = hostname.replaceAll(/^\[|\]$/g, '')

  return protocol === 'https:' && (isIP(host) === 0 || isPublicAddress(host))
}

export const askOutside: AskOutside = (
  url,
  { limit, patience, method = 'GET', headers = {}, body, is_trusted = false },
) =>
  new Promise((resolve, reject) => {
    if (!is_trusted && !mayAsk(url)) {
      reject(notPublic(url.host))

      return
    }

    const ask = url.protocol === 'http:' ? askOpenly : askSafely
    const asked = ask(
      url,
      {
        method,
        ...(is_trusted ? {} : { lookup: publicLookup }),
        agent: false,
        signal: AbortSignal.timeout(patience),
        headers: {
          accept: 'application/json',
          'user-agent': 'Byggvir',
          ...(body === undefined ? {} : { 'content-length': String(Buffer.byteLength(body)) }),
          ...headers,
        },
      },
      (answer) => {
        const parts: Buffer[] = []
        let size = 0
        answer.on('data', (part: Buffer) => {
          size += part.byteLength
          if (size > limit) asked.destroy(new Error(`${url.host} answered with too much`))
          else parts.push(part)
        })
        answer.on('end', () =>
          resolve({ status: answer.statusCode ?? 0, body: Buffer.concat(parts).toString('utf8') }),
        )
        answer.on('error', reject)
      },
    )
    asked.on('error', reject)
    asked.end(body)
  })
