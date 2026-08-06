// MAGI
import { computed, ref, shallowRef } from 'vue'
import { BrowserOAuthClient, type OAuthSession } from '@atproto/oauth-client-browser'

// OAuthSession uses JavaScript private fields and must not be wrapped in a Vue Proxy.
const session = shallowRef<OAuthSession>()
const ready = ref(false)
const error = ref('')
const canWrite = ref(false)
let client: BrowserOAuthClient | undefined
const requiredWriteScopes = [
  'repo:app.shizuku.bounty?action=create',
  'repo:app.shizuku.submission?action=create',
  'repo:app.shizuku.submissionRef?action=create',
  'repo:app.shizuku.application?action=create',
  'repo:app.shizuku.credential?action=create',
  'repo:app.shizuku.revocation?action=create',
  'repo:app.shizuku.credentialRef?action=create',
] as const
const writeScope = ['atproto', ...requiredWriteScopes].join(' ')
const appPaths = ['/', '/request/new', '/submit', '/apply', '/review', '/receive', '/settings', '/records', '/revoke', '/inbox']

export function missingWriteScopes(scope: string) {
  const granted = new Set(scope.split(/\s+/).filter(Boolean))
  if (granted.has('transition:generic') || granted.has('repo:*')) return []
  return requiredWriteScopes.filter((required) => {
    const collectionGrant = required.split('?')[0]
    return !granted.has(required) && !granted.has(collectionGrant)
  })
}

async function createClient() {
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
  if (isLoopback) {
    const clientId = new URL('http://localhost')
    for (const path of appPaths) clientId.searchParams.append('redirect_uri', `${window.location.origin}${path}`)
    clientId.searchParams.set('scope', writeScope)
    return BrowserOAuthClient.load({
      clientId: clientId.href,
      handleResolver: 'https://bsky.social',
    })
  }
  const clientMetadata = {
        client_id: `${window.location.origin}/client-metadata.json`,
        client_name: 'Shizuku',
        client_uri: window.location.origin,
        redirect_uris: [`${window.location.origin}/`] as [string],
        grant_types: ['authorization_code', 'refresh_token'] as ['authorization_code', 'refresh_token'],
        response_types: ['code'] as ['code'],
        scope: writeScope,
        token_endpoint_auth_method: 'none' as const,
        application_type: 'web' as const,
        dpop_bound_access_tokens: true,
      }
  return new BrowserOAuthClient({
    handleResolver: 'https://bsky.social',
    clientMetadata,
  })
}

export function useAuth() {
  async function applySession(next: OAuthSession | undefined) {
    session.value = next
    canWrite.value = false
    if (!next) return
    const token = await next.getTokenInfo()
    const missing = missingWriteScopes(String(token.scope))
    canWrite.value = missing.length === 0
    if (missing.length) error.value = 'アプリの書き込み権限が更新されました。OAuth権限を更新してください。'
  }
  async function init() {
    if (ready.value) return undefined
    try {
      client = await createClient()
      const result = await client.init()
      await applySession(result?.session)
      return result?.state ?? undefined
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'ログイン状態を復元できませんでした'
    } finally { ready.value = true }
  }
  async function signIn(handle: string) {
    error.value = ''
    if (!client) client = await createClient()
    const loginHint = handle.trim() || session.value?.sub
    if (!loginHint) throw new Error('Blueskyハンドルを入力してください')
    const next = await client.signIn(loginHint, { state: window.location.pathname, display: 'popup', scope: writeScope })
    await applySession(next)
    if (!canWrite.value) throw new Error('必要な書き込み権限を取得できませんでした')
  }
  async function signOut() {
    if (client && session.value) await client.revoke(session.value.sub)
    session.value = undefined
    canWrite.value = false
    error.value = 'このブラウザのOAuthセッションを破棄しました。'
  }
  return { session, did: computed(() => session.value?.sub), canWrite, ready, error, init, signIn, signOut }
}
// /MAGI
