// MAGI
import { renderPath } from '../src/ssr/render.js'

type RequestLike = { query: Record<string, string | string[] | undefined>; url?: string }
type ResponseLike = { status(code: number): ResponseLike; setHeader(name: string, value: string): void; send(body: string): void }

export default async function handler(request: RequestLike, response: ResponseLike) {
  const raw = request.query.path
  const path = Array.isArray(raw) ? raw[0] : raw ?? request.url ?? '/'
  const rendered = await renderPath(path)
  response.status(rendered.status)
  response.setHeader('Content-Type', 'text/html; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.send(rendered.html)
}
// /MAGI
