import { createServer } from 'node:http'

import { makeGrotti } from '../apps/backend/src/testing/grotti.ts'

export const startGrotti = (port) => {
  const made = makeGrotti(`http://localhost:${port}`)

  const consent = (url) => {
    const back = new URL(url.searchParams.get('redirect_uri'))
    const yes = made.approve(url.href)
    back.search = yes.slice(yes.indexOf('?'))

    return `<!doctype html><meta charset="utf-8"><title>Grotti</title><a href="${back.href.replaceAll('&', '&amp;')}">Tillåt</a>`
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, made.address)
    if (url.pathname === '/oauth/authorize') {
      response.setHeader('content-type', 'text/html')
      response.end(consent(url))

      return
    }
    const parts = []
    for await (const part of request) parts.push(part)
    try {
      const answer = await made.ask_outside(url, {
        method: request.method,
        headers: request.headers,
        body: Buffer.concat(parts).toString('utf8'),
      })
      response.statusCode = answer.status
      response.setHeader('content-type', 'application/json')
      response.end(answer.body)
    } catch {
      request.socket.destroy()
    }
  }).listen(port, '127.0.0.1')

  return { ...made, close: () => server.close() }
}
