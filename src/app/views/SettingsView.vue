<!-- MAGI -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { RouterLink, useRoute } from 'vue-router'
import type { AtUriString, CidString } from '@atproto/lex'
import { useAuth } from '../auth.js'
import { deleteBounty, listMine, revokeCredential } from '../records.js'
import { pushToast } from '../useToast.js'
import { parseAtUri, parseRecordInput, sharePath } from '../../resolve/at-uri.js'
import DocPage from '../components/ui/DocPage.vue'

// Account hub: consolidates records, inbox, credential verification and
// revocation behind one tabbed page. Self-contained so App.vue stays lean.
type Tab = 'records' | 'inbox' | 'verify' | 'revoke'
const auth = useAuth()
const route = useRoute()
const origin = window.location.origin
const busy = ref(false)
const messageText = ref('')
const message = computed({ get: () => messageText.value, set: (value: string) => { messageText.value = value; pushToast(value) } })
const tab = ref<Tab>((['records', 'inbox', 'verify', 'revoke'] as const).includes(route.query.tab as Tab) ? route.query.tab as Tab : 'records')

const mine = ref<Awaited<ReturnType<typeof listMine>>>()
type ActivityItem = { uri: string; actorDid: string; bountyUri?: string; bountyTitle?: string; awardTitle?: string; createdAt: string | null }
type Activity = { applications: ActivityItem[]; submissions: ActivityItem[]; credentials: ActivityItem[] }
const activity = ref<Activity>()

const cancelTarget = ref<{ rkey: string; title: string }>()
const revoke = reactive({ credentialUri: '', credentialCid: '', reason: 'issuedInError' as 'misconduct' | 'requestedByRequester' | 'issuedInError' | 'expired' | 'other', note: '' })
const lookup = ref('')

const tabs: { id: Tab; label: string }[] = [
  { id: 'records', label: '自分の記録' },
  { id: 'inbox', label: '受信トレイ' },
  { id: 'verify', label: 'AT-URIを開く' },
  { id: 'revoke', label: '称号の取り消し' },
]

async function run(action: () => Promise<void>) {
  busy.value = true; message.value = ''
  try { await action() } catch (error) { message.value = error instanceof Error ? error.message : '処理に失敗しました' }
  finally { busy.value = false }
}
async function refreshMine() { if (auth.session.value) mine.value = await listMine(auth.session.value) }
async function refreshActivity() {
  if (!auth.did.value) return
  try {
    const url = new URL('/api/activity', origin); url.searchParams.set('did', auth.did.value)
    const response = await fetch(url)
    const data = await response.json() as Activity & { error?: string }
    if (response.ok && !data.error) activity.value = data
  } catch { /* index unavailable (e.g. vite dev without the worker) */ }
}
function askCancelBounty(uri: string, title: string) { cancelTarget.value = { rkey: parseAtUri(uri).rkey, title } }
async function confirmCancelBounty() {
  if (!auth.session.value || !cancelTarget.value) return
  const target = cancelTarget.value
  await run(async () => {
    await deleteBounty(auth.session.value!, target.rkey)
    cancelTarget.value = undefined
    await refreshMine()
    message.value = '依頼を取り消しました。自分のPDSから削除しましたが、共有済みのURLや他者のコピーは回収できません。'
  })
}
function submitRevoke() {
  run(async () => {
    if (!auth.session.value) return
    const record = await revokeCredential(auth.session.value, { credential: { uri: revoke.credentialUri as AtUriString, cid: revoke.credentialCid as CidString }, reason: revoke.reason, note: revoke.note || undefined })
    message.value = `取り消しを記録しました: ${record.uri}`
  })
}
function openRecord() {
  try {
    const parsed = parseRecordInput(lookup.value, undefined, origin)
    window.location.assign(sharePath(parsed))
  } catch (error) { message.value = error instanceof Error ? error.message : '入力を確認してください' }
}

const activityCount = computed(() => activity.value ? activity.value.applications.length + activity.value.submissions.length + activity.value.credentials.length : 0)

onMounted(async () => {
  if (!auth.canWrite.value) return
  await run(async () => { await refreshMine(); await refreshActivity() })
})
</script>

<template>
  <DocPage>
    <template #header>
      <p class="eyebrow">ACCOUNT</p>
      <h1 class="doc-title">設定</h1>
      <p class="doc-lede">記録・受信トレイ・AT-URIの検証・称号の取り消しをここにまとめています。<code class="did-inline">{{ auth.did.value }}</code></p>
    </template>

    <div class="settings-tabs" role="tablist">
      <button v-for="t in tabs" :key="t.id" type="button" role="tab" :aria-selected="tab === t.id" class="settings-tab" :class="{ active: tab === t.id }" @click="tab = t.id">
        {{ t.label }}<span v-if="t.id === 'inbox' && activityCount" class="nav-badge">{{ activityCount }}</span>
      </button>
    </div>

    <!-- 記録 -->
    <div v-show="tab === 'records'">
      <div class="settings-tab-head"><p class="muted">外部DBは使わず、その都度あなたのPDSから最大50件を列挙します。</p><button type="button" class="secondary" :disabled="busy" @click="run(refreshMine)">再読み込み</button></div>
      <div class="record-columns">
        <section><h3>依頼</h3><div v-for="item in mine?.bounties" :key="item.uri" class="record-row"><a :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.title : '不正なレコード' }}</a><button type="button" class="text-button danger" @click="askCancelBounty(item.uri, item.valid ? item.value.title : '(無題)')">取り消す</button></div></section>
        <section><h3>受信済みの提出</h3><RouterLink v-for="item in mine?.submissionRefs" :key="item.uri" :to="item.valid ? { path: '/review', query: { submission: item.value.submission.uri } } : '/settings'">{{ item.valid ? item.value.submission.uri : '不正な受信参照' }}</RouterLink></section>
        <section><h3>自分の応募</h3><a v-for="item in mine?.applications" :key="item.uri" :href="item.valid ? sharePath(parseAtUri(item.value.bounty.uri)) : '#'">{{ item.valid ? item.value.bounty.uri : '不正な応募' }}</a></section>
        <section><h3>自分が提出した成果</h3><a v-for="item in mine?.submissions" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.uri }}</a></section>
        <section><h3>発行した称号</h3><a v-for="item in mine?.credentials" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.awardTitle : '不正なレコード' }}</a></section>
        <section><h3>受け取った称号ポインタ</h3><code v-for="item in mine?.refs" :key="item.uri">{{ item.uri }}</code></section>
      </div>
    </div>

    <!-- 受信トレイ -->
    <div v-show="tab === 'inbox'">
      <div class="settings-tab-head"><p class="muted">公開索引から集めた、自分の依頼への応募・提出、自分宛の称号です。反映まで数分の遅延があり、内容は各詳細ページでPDSから再検証されます。</p><button type="button" class="secondary" :disabled="busy" @click="run(refreshActivity)">再読み込み</button></div>
      <div class="record-columns">
        <section><h3>依頼への応募（{{ activity?.applications.length ?? 0 }}）</h3><a v-for="item in activity?.applications" :key="item.uri" :href="item.bountyUri ? sharePath(parseAtUri(item.bountyUri)) : '#'"><strong>{{ item.bountyTitle || item.bountyUri }}</strong><br><code>{{ item.actorDid }}</code></a><p v-if="!activity?.applications.length" class="muted">応募はまだありません。</p></section>
        <section><h3>依頼への提出（{{ activity?.submissions.length ?? 0 }}）</h3><a v-for="item in activity?.submissions" :key="item.uri" :href="sharePath(parseAtUri(item.uri))"><strong>{{ item.bountyTitle || item.bountyUri }}</strong><br><code>{{ item.actorDid }}</code></a><p v-if="!activity?.submissions.length" class="muted">提出はまだありません。</p></section>
        <section><h3>自分宛の称号（{{ activity?.credentials.length ?? 0 }}）</h3><a v-for="item in activity?.credentials" :key="item.uri" :href="sharePath(parseAtUri(item.uri))"><strong>{{ item.awardTitle || '称号' }}</strong><br><code>発行者 {{ item.actorDid }}</code></a><p v-if="!activity?.credentials.length" class="muted">称号はまだありません。</p></section>
      </div>
    </div>

    <!-- 検証 -->
    <div v-show="tab === 'verify'">
      <p class="muted">共有URL または AT-URI を開くと、その依頼・提出・称号の公開ページ（PDSから再検証）へ移動します。</p>
      <form class="verify-form" @submit.prevent="openRecord">
        <input v-model="lookup" placeholder="at://did:plc:…/app.shizuku.credential/… または http://…/c/…">
        <button :disabled="!lookup.trim()">開く</button>
      </form>
    </div>

    <!-- 取り消し -->
    <div v-show="tab === 'revoke'">
      <p class="muted">称号は削除・更新せず、同じrkeyのrevocationを追記します。</p>
      <form @submit.prevent="submitRevoke">
        <label>称号AT-URI<input v-model="revoke.credentialUri" required></label>
        <label>称号CID<input v-model="revoke.credentialCid" required></label>
        <label>理由<select v-model="revoke.reason"><option value="misconduct">不正行為</option><option value="requestedByRequester">依頼者の要請</option><option value="issuedInError">誤発行</option><option value="expired">期限切れ</option><option value="other">その他</option></select></label>
        <label>注記<textarea v-model="revoke.note"></textarea></label>
        <div class="doc-actions"><button :disabled="busy">revocationを追記</button></div>
      </form>
    </div>

    <DialogRoot :open="Boolean(cancelTarget)" @update:open="(open) => { if (!open) cancelTarget = undefined }">
      <DialogPortal>
        <DialogOverlay class="handoff-overlay" />
        <DialogContent v-if="cancelTarget" class="handoff-content confirm-content">
          <p class="eyebrow">この操作は取り消せません</p>
          <DialogTitle class="handoff-title">依頼を取り消しますか？</DialogTitle>
          <DialogDescription>「{{ cancelTarget.title }}」を自分のPDSから削除します。既に共有済みのURLや、公開索引・他者が取得したコピーは回収できません。</DialogDescription>
          <div class="confirm-actions"><button class="secondary" :disabled="busy" @click="cancelTarget = undefined">やめる</button><button class="danger" :disabled="busy" @click="confirmCancelBounty">依頼を取り消す</button></div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </DocPage>
</template>
<!-- /MAGI -->
