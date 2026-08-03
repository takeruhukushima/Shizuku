// MAGI
type RequestLike = { headers: { host?: string; 'x-forwarded-proto'?: string } }
type ResponseLike = { status(code: number): ResponseLike; setHeader(name: string, value: string): void; json(body: unknown): void }

export default function handler(request: RequestLike, response: ResponseLike) {
  const host = request.headers.host ?? ''
  if (!/^[A-Za-z0-9.-]+(?::\d+)?$/.test(host)) {
    response.status(400).json({ error: 'Invalid Host header' })
    return
  }
  const origin = `https://${host}`
  const scope = [
    'atproto',
    'repo:app.shizuku.bounty?action=create',
    'repo:app.shizuku.submission?action=create',
    'repo:app.shizuku.submissionRef?action=create',
    'repo:app.shizuku.credential?action=create',
    'repo:app.shizuku.revocation?action=create',
    'repo:app.shizuku.credentialRef?action=create',
  ].join(' ')
  response.status(200)
  response.setHeader('Cache-Control', 'public, max-age=300')
  response.json({ client_id: `${origin}/client-metadata.json`, client_name: 'Shizuku', client_uri: origin, redirect_uris: [`${origin}/`], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope, token_endpoint_auth_method: 'none', application_type: 'web', dpop_bound_access_tokens: true })
}
// /MAGI
