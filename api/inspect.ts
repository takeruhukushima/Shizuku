// MAGI
import { inspectBounty, inspectSubmission } from '../src/resolve/inspect.js'
import { verifyCredential } from '../src/resolve/verify.js'

type RequestLike = { query: Record<string, string | string[] | undefined> }
type ResponseLike = { status(code: number): ResponseLike; setHeader(name: string, value: string): void; json(body: unknown): void }
function one(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value }

export default async function handler(request: RequestLike, response: ResponseLike) {
  response.setHeader('Cache-Control', 'no-store')
  try {
    const uri = one(request.query.uri)
    const kind = one(request.query.kind)
    if (!uri) throw new Error('uriが必要です')
    if (kind === 'bounty') {
      response.status(200).json(await inspectBounty(uri))
      return
    }
    if (kind === 'submission') {
      const requesterDid = one(request.query.requesterDid)
      if (!requesterDid) throw new Error('requesterDidが必要です')
      response.status(200).json(await inspectSubmission(uri, requesterDid))
      return
    }
    if (kind === 'credential') {
      response.status(200).json(await verifyCredential(uri))
      return
    }
    throw new Error('kindが不正です')
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : '確認できません' })
  }
}
// /MAGI
