// MAGI
import { computed, ref } from 'vue'
import { BrowserOAuthClient, type OAuthSession } from '@atproto/oauth-client-browser'

const session = ref<OAuthSession>()
const ready = ref(false)
const error = ref('')
let client: BrowserOAuthClient | undefined

function createClient() {
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
  return new BrowserOAuthClient({
    handleResolver: 'https://bsky.social',
    clientMetadata: isLoopback ? undefined : {
      client_id: `${window.location.origin}/client-metadata.json`,
      client_name: 'Shizuku',
      client_uri: window.location.origin,
      redirect_uris: [`${window.location.origin}/`],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: [
        'atproto',
        'repo:app.shizuku.bounty?action=create',
        'repo:app.shizuku.submission?action=create',
        'repo:app.shizuku.credential?action=create',
        'repo:app.shizuku.revocation?action=create',
        'repo:app.shizuku.credentialRef?action=create',
      ].join(' '),
      token_endpoint_auth_method: 'none',
      application_type: 'web',
      dpop_bound_access_tokens: true,
    },
  })
}

export function useAuth() {
  async function init() {
    if (ready.value) return
    try {
      client = createClient()
      const result = await client.init()
      session.value = result?.session
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'ログイン状態を復元できませんでした'
    } finally { ready.value = true }
  }
  async function signIn(handle: string) {
    error.value = ''
    if (!client) client = createClient()
    await client.signIn(handle.trim(), { state: window.location.pathname })
  }
  async function signOut() {
    if (client && session.value) await client.revoke(session.value.sub)
    session.value = undefined
    error.value = 'このブラウザのOAuthセッションを破棄しました。'
  }
  return { session, did: computed(() => session.value?.sub), ready, error, init, signIn, signOut }
}
// /MAGI
