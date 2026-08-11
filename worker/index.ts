// MAGI
import { renderPath, type RenderDeps } from '../src/ssr/render.js'
import { inspectBounty, inspectSubmission } from '../src/resolve/inspect.js'
import { verifyCredential } from '../src/resolve/verify.js'
import { runIndexer } from './indexer.js'
import { activityForDid, indexedApplicationUris, indexedSubmissionUris, searchBounties } from './queries.js'

export interface Env {
  ASSETS: Fetcher
  DB: D1Database
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
}

const CLIENT_SCOPES = [
  'atproto',
  'repo:app.shizuku.bounty?action=create',
  'repo:app.shizuku.submission?action=create',
  'repo:app.shizuku.submissionRef?action=create',
  'repo:app.shizuku.application?action=create',
  'repo:app.shizuku.credential?action=create',
  'repo:app.shizuku.revocation?action=create',
  'repo:app.shizuku.credentialRef?action=create',
].join(' ')

function json(body: unknown, status = 200, cache = 'no-store'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, ...SECURITY_HEADERS },
  })
}

function html(body: string, status = 200, cache = 'no-store'): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache, ...SECURITY_HEADERS },
  })
}

function clientMetadata(origin: string): Response {
  return json({
    client_id: `${origin}/client-metadata.json`,
    client_name: 'Shizuku',
    client_uri: origin,
    redirect_uris: [`${origin}/`],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    scope: CLIENT_SCOPES,
    token_endpoint_auth_method: 'none',
    application_type: 'web',
    dpop_bound_access_tokens: true,
  }, 200, 'public, max-age=300')
}

async function handleInspect(url: URL): Promise<Response> {
  try {
    const uri = url.searchParams.get('uri')
    const kind = url.searchParams.get('kind')
    if (!uri) throw new Error('uriが必要です')
    if (kind === 'bounty') return json(await inspectBounty(uri))
    if (kind === 'submission') {
      const requesterDid = url.searchParams.get('requesterDid')
      if (!requesterDid) throw new Error('requesterDidが必要です')
      return json(await inspectSubmission(uri, requesterDid))
    }
    if (kind === 'credential') return json(await verifyCredential(uri))
    throw new Error('kindが不正です')
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : '確認できません' }, 400)
  }
}

const RECORD_PAGE = /^\/(b|s|c|u)\//

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    if (path === '/client-metadata.json') return clientMetadata(url.origin)
    if (path === '/api/inspect') return handleInspect(url)
    if (path === '/api/activity') {
      const did = url.searchParams.get('did')
      if (!did || !did.startsWith('did:')) return json({ error: 'didが必要です' }, 400)
      return json(await activityForDid(env.DB, did))
    }
    if (path === '/api/requests/recent') {
      try {
        return json(await searchBounties(env.DB, { status: 'open', limit: 6, offset: 0 }), 200, 'public, max-age=60')
      } catch {
        return json({ error: '依頼一覧を取得できません' }, 503)
      }
    }
    if (path === '/requests' || RECORD_PAGE.test(path)) {
      const deps: RenderDeps = {
        searchBounties: (query) => searchBounties(env.DB, query),
        indexedSubmissionUris: (bountyUri) => indexedSubmissionUris(env.DB, bountyUri),
        indexedApplicationUris: (bountyUri) => indexedApplicationUris(env.DB, bountyUri),
      }
      const rendered = await renderPath(path + url.search, deps)
      return html(rendered.html, rendered.status)
    }
    return env.ASSETS.fetch(request)
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runIndexer(env))
  },
}
// /MAGI
