<!-- MAGI -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { AtUriString, CidString } from '@atproto/lex'
import { useAuth } from './auth.js'
import { createApplication, createBounty, createCredential, createSubmission, deleteBounty, listMine, receiveCredential, revokeCredential, saveSubmissionRef, type CreatedRecord } from './records.js'
import { parseAtUri, parseRecordInput, sharePath } from '../resolve/at-uri.js'

const auth = useAuth()
const route = useRoute()
const router = useRouter()
const handle = ref('')
const lookup = ref('')
const message = ref('')
const busy = ref(false)
const origin = window.location.origin
const created = ref<{ kind: 'bounty' | 'submission' | 'credential'; record: CreatedRecord; title: string }>()
const cancelTarget = ref<{ rkey: string; title: string }>()
const mine = ref<Awaited<ReturnType<typeof listMine>>>()
type ActivityItem = { uri: string; actorDid: string; bountyUri?: string; bountyTitle?: string; awardTitle?: string; createdAt: string | null }
type Activity = { applications: ActivityItem[]; submissions: ActivityItem[]; credentials: ActivityItem[] }
const activity = ref<Activity>()
const activityCount = computed(() => activity.value ? activity.value.applications.length + activity.value.submissions.length + activity.value.credentials.length : 0)
type BountyPreview = {
  uri: string
  cid: string
  value: {
    title: string
    description: string
    taskType: string
    awardTitle: string
    estimate?: string
    sourceUris?: string[]
    ethicsStatus: 'notApplicable' | 'approved' | 'exempt'
    irbNumber?: string
    closesAt?: string
    createdAt: string
  }
}
const submissionBounty = ref<BountyPreview>()
type SubmissionPreview = {
  submission: { uri: string; cid: string; value: { resultUri: string; resultHash?: string; note?: string; createdAt: string } }
  bounty: BountyPreview
  subject: string
}
const bounty = reactive({ title: '', description: '', taskType: 'extraction', awardTitle: '', estimate: '', sourceUris: '', ethicsStatus: 'notApplicable' as 'notApplicable' | 'approved' | 'exempt', irbNumber: '', accepted: false })
const submission = reactive({ bountyUri: '', resultUri: '', resultHash: '', note: '' })
const apply = reactive({ bountyUri: '', message: '' })
const applyBounty = ref<BountyPreview>()
const issue = reactive({ submissionUri: '', submissionCid: '', bountyUri: '', bountyCid: '', subject: '', awardTitle: '', statement: '' })
const receive = reactive({ credentialUri: '', credentialCid: '', subject: '', evidenceWarningAccepted: false })
const issueInspected = ref(false)
const issuePreview = ref<SubmissionPreview>()
const issueInboxSaved = ref(false)
const receiveEvidence = ref<'consistent' | 'inconsistent' | 'unavailable'>()
const revoke = reactive({ credentialUri: '', credentialCid: '', reason: 'issuedInError' as 'misconduct' | 'requestedByRequester' | 'issuedInError' | 'expired' | 'other', note: '' })

const shareUrl = computed(() => created.value ? `${window.location.origin}${sharePath(parseAtUri(created.value.record.uri))}` : '')
const template = computed(() => created.value?.kind === 'bounty'
  ? `${created.value.title} の協力者を募集します。依頼内容はこちらです。\n${shareUrl.value}`
  : created.value?.kind === 'submission'
    ? `${created.value.title} の成果を提出しました。内容をご確認ください。\n${shareUrl.value}`
    : `${created.value?.title} を発行しました。称号を受け取ってください。\n${shareUrl.value}`)

async function run(action: () => Promise<void>) {
  busy.value = true; message.value = ''
  try { await action() } catch (error) { message.value = error instanceof Error ? error.message : '処理に失敗しました' }
  finally { busy.value = false }
}
async function copy(value: string) { await navigator.clipboard.writeText(value); message.value = 'コピーしました' }
function strong(uri: string, cid: string) { return { uri: uri as AtUriString, cid: cid as CidString } }
function openRecord() {
  try {
    const parsed = parseRecordInput(lookup.value, undefined, origin)
    window.location.assign(sharePath(parsed))
  } catch (error) { message.value = error instanceof Error ? error.message : '入力を確認してください' }
}
async function refreshMine() { if (auth.session.value) mine.value = await listMine(auth.session.value) }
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
async function refreshActivity() {
  if (!auth.did.value) return
  try {
    const url = new URL('/api/activity', origin); url.searchParams.set('did', auth.did.value)
    const response = await fetch(url)
    const data = await response.json() as Activity & { error?: string }
    if (response.ok && !data.error) activity.value = data
  } catch { /* index unavailable (e.g. vite dev without the worker) */ }
}
async function login() {
  await run(async () => {
    await auth.signIn(handle.value)
    await refreshMine()
    await refreshActivity()
    await loadRouteContext()
  })
}
function resetSubmissionBounty() { submissionBounty.value = undefined }
function resetApplyBounty() { applyBounty.value = undefined }
function resetIssue() { issueInspected.value = false; issuePreview.value = undefined; issueInboxSaved.value = false }
function taskTypeLabel(value: string) {
  return ({ extraction: 'データ抽出', figureReading: '図表読解', reproduction: '再現性確認', annotation: 'アノテーション', translation: '翻訳', review: 'レビュー', other: 'その他' } as Record<string, string>)[value] ?? value
}
function ethicsLabel(value: BountyPreview['value']['ethicsStatus']) {
  return ({ notApplicable: '対象外', approved: '承認済み', exempt: '免除' } as const)[value]
}
function safeExternalUri(value: string) { return /^(https:|doi:)/.test(value) ? value : undefined }
async function fetchBountyPreview(input: string): Promise<BountyPreview> {
  const parsed = parseRecordInput(input, 'app.shizuku.bounty', origin)
  const uri = `at://${parsed.did}/${parsed.collection}/${parsed.rkey}`
  const url = new URL('/api/inspect', origin)
  url.searchParams.set('kind', 'bounty'); url.searchParams.set('uri', uri)
  const response = await fetch(url)
  const data = await response.json() as { error?: string; bounty?: BountyPreview }
  if (!response.ok || !data.bounty) throw new Error(data.error ?? '依頼を確認できません')
  return data.bounty
}
async function loadSubmissionBounty() {
  submissionBounty.value = undefined
  await run(async () => {
    const bounty = await fetchBountyPreview(submission.bountyUri)
    submission.bountyUri = bounty.uri
    submissionBounty.value = bounty
    message.value = '依頼の内容とCIDをPDSから読み込みました'
  })
}
async function loadApplyBounty() {
  applyBounty.value = undefined
  await run(async () => {
    const bounty = await fetchBountyPreview(apply.bountyUri)
    apply.bountyUri = bounty.uri
    applyBounty.value = bounty
    message.value = '依頼の内容を読み込みました'
  })
}
async function inspectIssue() {
  if (!auth.did.value) return
  await run(async () => {
    const parsed = parseRecordInput(issue.submissionUri, 'app.shizuku.submission', origin)
    const uri = `at://${parsed.did}/${parsed.collection}/${parsed.rkey}`
    const url = new URL('/api/inspect', origin)
    url.searchParams.set('kind', 'submission'); url.searchParams.set('uri', uri); url.searchParams.set('requesterDid', auth.did.value!)
    const response = await fetch(url)
    const data = await response.json() as { error?: string; submission?: SubmissionPreview['submission']; bounty?: BountyPreview; subject?: string }
    if (!response.ok || !data.submission || !data.bounty || !data.subject) throw new Error(data.error ?? '成果を確認できません')
    if (data.subject === auth.did.value) throw new Error('自分自身が提出した成果には称号を発行できません')
    issue.submissionUri = data.submission.uri; issue.submissionCid = data.submission.cid
    issue.bountyUri = data.bounty.uri; issue.bountyCid = data.bounty.cid; issue.subject = data.subject
    issue.awardTitle = data.bounty.value.awardTitle ?? ''
    issuePreview.value = { submission: data.submission, bounty: data.bounty, subject: data.subject }
    issueInboxSaved.value = Boolean(mine.value?.submissionRefs.some((item) => item.valid && item.value.submission.uri === data.submission!.uri))
    issueInspected.value = true; message.value = 'Contributorの成果と依頼のStrongRefを確認しました'
  })
}
async function saveIssueInbox() {
  if (!auth.session.value || !issuePreview.value) return
  await run(async () => {
    await saveSubmissionRef(auth.session.value!, {
      bounty: strong(issuePreview.value!.bounty.uri, issuePreview.value!.bounty.cid),
      submission: strong(issuePreview.value!.submission.uri, issuePreview.value!.submission.cid),
    })
    issueInboxSaved.value = true
    await refreshMine()
    message.value = 'この提出を依頼の受信箱へ保存しました'
  })
}
async function inspectReceive() {
  await run(async () => {
    const parsed = parseRecordInput(receive.credentialUri, 'app.shizuku.credential', origin)
    const uri = `at://${parsed.did}/${parsed.collection}/${parsed.rkey}`
    const url = new URL('/api/inspect', origin); url.searchParams.set('kind', 'credential'); url.searchParams.set('uri', uri)
    const response = await fetch(url)
    const data = await response.json() as { error?: string; evidenceState?: 'consistent' | 'inconsistent' | 'unavailable'; credentialCid?: string; credential?: { subject?: string }; checks?: unknown[] }
    if (!response.ok || !data.credential?.subject || !data.credentialCid || !data.evidenceState) throw new Error(data.error ?? '称号を確認できません')
    if (data.credential.subject !== auth.did.value) throw new Error('この称号のsubjectはログイン中のDIDではありません')
    receive.subject = data.credential.subject; receive.credentialCid = data.credentialCid; receiveEvidence.value = data.evidenceState
    message.value = data.evidenceState === 'consistent' ? '証拠チェーンは整合しています' : '証拠チェーンに警告があります。内容を確認してください'
  })
}

async function loadRouteContext() {
  const bountyInput = typeof route.query.bounty === 'string' ? route.query.bounty : undefined
  if (route.path === '/submit' && bountyInput) { submission.bountyUri = bountyInput; await loadSubmissionBounty() }
  if (route.path === '/apply' && bountyInput) { apply.bountyUri = bountyInput; await loadApplyBounty() }
  const submissionInput = typeof route.query.submission === 'string' ? route.query.submission : undefined
  if (route.path === '/review' && submissionInput) { issue.submissionUri = submissionInput; await inspectIssue() }
  if (route.path === '/inbox') await refreshActivity()
}

onMounted(async () => {
  const returnPath = await auth.init()
  if (returnPath?.startsWith('/') && returnPath !== route.path) await router.replace(returnPath)
  if (auth.session.value && auth.canWrite.value) await run(async () => { await refreshMine(); await refreshActivity() })
  if (!auth.canWrite.value) return
  await loadRouteContext()
})
</script>

<template>
  <header class="site-header">
    <RouterLink class="brand" to="/" aria-label="Shizuku ホーム"><span>雫</span> Shizuku</RouterLink>
    <nav v-if="auth.did.value && auth.canWrite.value" class="primary-nav" aria-label="メインナビゲーション">
      <a href="/requests">さがす</a><RouterLink to="/request/new">依頼</RouterLink><RouterLink to="/apply">応募</RouterLink><RouterLink to="/submit">提出</RouterLink><RouterLink to="/review">審査・発行</RouterLink><RouterLink to="/receive">受取</RouterLink><RouterLink to="/records">記録</RouterLink><RouterLink to="/inbox">受信<span v-if="activityCount" class="nav-badge">{{ activityCount }}</span></RouterLink>
    </nav>
    <div v-if="auth.did.value" class="identity"><code>{{ auth.did.value }}</code><button class="text-button" @click="auth.signOut">ログアウト</button></div>
  </header>

  <main>
    <section v-if="route.path === '/'" class="hero">
      <p class="eyebrow">AT Protocol · Phase 0</p>
      <h1>一滴ずつ、科学に残す。</h1>
      <p>Shizukuは依頼板ではありません。URLを手で渡し合い、科学への貢献記録がサービス停止後もPDSから検証できるかを試す実証実験です。</p>
      <form class="lookup" @submit.prevent="openRecord"><label for="lookup">AT-URI または共有URLを開く</label><div><input id="lookup" v-model="lookup" placeholder="at://did:plc:…/app.shizuku.credential/…"><button>開く</button></div></form>
    </section>

    <aside v-if="route.path === '/'" class="notice"><strong>Lexiconは未公開です。</strong> 管理下ドメインが決まるまでは、第三者がNSIDから独立にスキーマを解決できるとは主張しません。</aside>
    <p v-if="message || auth.error.value" class="flash" role="status">{{ message || auth.error.value }}</p>

    <section v-if="!auth.ready.value" class="login panel loading-panel" aria-live="polite"><div><p class="eyebrow">RESTORING SESSION</p><h2>接続を確認しています</h2></div></section>
    <section v-else-if="!auth.session.value || !auth.canWrite.value" class="login panel">
      <div><p class="eyebrow">WRITE TO YOUR PDS</p><h2>{{ auth.session.value ? 'OAuth権限を更新' : 'Blueskyでログイン' }}</h2><p v-if="auth.session.value">提出受信箱の権限が追加されました。現在のアカウントで再認可すると、依頼・提出・称号の操作を続けられます。</p><p v-else>パスワードはShizukuに渡りません。セッションはこのブラウザのIndexedDBだけに保存され、ストレージを消すとログアウトします。</p></div>
      <form @submit.prevent="login"><template v-if="!auth.session.value"><label for="handle">ハンドル</label><input id="handle" v-model="handle" required placeholder="your-handle.bsky.social" autocomplete="username"></template><p v-else><code>{{ auth.did.value }}</code></p><button :disabled="busy">{{ auth.session.value ? 'このアカウントの権限を更新' : 'OAuthで続ける' }}</button></form>
    </section>

    <template v-else>
      <section v-if="route.path === '/'" class="workspace dashboard">
        <div class="dashboard-heading"><p class="eyebrow">YOUR PDS WORKSPACE</p><h2>次にすることを選ぶ</h2><p>役割と受け渡しの向きに沿って、操作を別々のページに分けました。</p></div>
        <div class="dashboard-grid">
          <a class="action-card step-one" href="/requests"><span>Discover</span><strong>依頼をさがす</strong><p>公開索引から依頼を検索し、応募・提出する相手を見つけます。</p></a>
          <RouterLink class="action-card step-two" to="/request/new"><span>Requester</span><strong>依頼を作る</strong><p>科学タスクを自分のPDSへ記録し、公開索引に載せます。</p></RouterLink>
          <RouterLink class="action-card step-three" to="/apply"><span>Contributor</span><strong>依頼に応募</strong><p>担当したい依頼に応募し、依頼者の受信トレイへ届けます。</p></RouterLink>
          <RouterLink class="action-card" to="/submit"><span>Contributor</span><strong>成果を提出</strong><p>依頼を受けて成果を記録し、公開索引と依頼者へ届けます。</p></RouterLink>
          <RouterLink class="action-card" to="/review"><span>Requester / Issuer</span><strong>提出を審査・発行</strong><p>受け取った提出を確認し、Contributorへ称号を発行します。</p></RouterLink>
          <RouterLink class="action-card return-path" to="/inbox"><span>Inbox</span><strong>受信トレイ</strong><p>自分の依頼への応募・提出、自分宛の称号をまとめて確認します。</p></RouterLink>
          <RouterLink class="action-card" to="/receive"><span>Return path</span><strong>称号を受け取る</strong><p>証拠チェーンを確認し、自分の索引へ保存します。</p></RouterLink>
          <RouterLink class="action-card quiet" to="/records"><span>Records</span><strong>自分の記録</strong><p>PDS上の依頼・提出・応募・称号を確認します。</p></RouterLink>
          <RouterLink class="action-card quiet" to="/revoke"><span>Current claim</span><strong>称号を取り消す</strong><p>削除せず、revocationを追記します。</p></RouterLink>
        </div>
      </section>

      <section v-else-if="route.path === '/request/new'" class="panel form-panel page-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 1 · REQUESTER</p><h2>科学タスクを記録する</h2><p>レコードは公開です。削除しても他者のコピーは回収できません。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value || !bounty.accepted) throw new Error('公開データに関する同意が必要です'); const record = await createBounty(auth.session.value, { ...bounty, sourceUris: bounty.sourceUris.split('\n').map(v => v.trim()).filter(Boolean) }); created = { kind: 'bounty', record, title: bounty.title }; await refreshMine() })">
          <label>依頼タイトル<input v-model="bounty.title" maxlength="300" required></label><label>説明<textarea v-model="bounty.description" maxlength="6000" required></textarea></label>
          <div class="grid"><label>タスク種別<select v-model="bounty.taskType"><option value="extraction">データ抽出</option><option value="figureReading">図表読解</option><option value="reproduction">再現性確認</option><option value="annotation">アノテーション</option><option value="translation">翻訳</option><option value="review">レビュー</option><option value="other">その他</option></select></label><label>称号名<input v-model="bounty.awardTitle" required maxlength="200"></label></div>
          <label>対象URI（1行1件）<textarea v-model="bounty.sourceUris" placeholder="https://doi.org/…"></textarea></label><div class="grid"><label>倫理審査<select v-model="bounty.ethicsStatus"><option value="notApplicable">対象外</option><option value="approved">承認済み</option><option value="exempt">免除</option></select></label><label v-if="bounty.ethicsStatus === 'approved'">IRB番号<input v-model="bounty.irbNumber" required></label></div>
          <label class="check"><input v-model="bounty.accepted" type="checkbox" required><span>非公開の患者単位データ、識別子、再識別可能な健康情報をレコードにも参照先にも含めません。公開済み論文の集計値等は対象外です。</span></label><button :disabled="busy">自分のPDSへ作成</button>
        </form>
      </section>

      <section v-else-if="route.path === '/apply'" class="panel form-panel page-panel">
        <div class="panel-intro"><p class="eyebrow">CONTRIBUTOR</p><h2>依頼に応募する</h2><p>依頼を読み込み、担当したい意思を記録します。応募は依頼者の受信トレイに数分以内に表示されます（自動通知の代わりです）。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value || !applyBounty) throw new Error('先に依頼を読み込んでください'); await createApplication(auth.session.value, { bounty: strong(applyBounty.uri, applyBounty.cid), message: apply.message || undefined }); message = '応募をPDSに記録しました。依頼者の受信トレイに数分以内に表示されます。'; apply.message = ''; await refreshMine() })">
          <div class="request-loader">
            <label for="apply-bounty">依頼のAT-URI / 共有URL<input id="apply-bounty" v-model="apply.bountyUri" required placeholder="at://… または http://…/b/…" @input="resetApplyBounty"></label>
            <button type="button" class="secondary" :disabled="busy || !apply.bountyUri.trim()" @click="loadApplyBounty">依頼を読み込む</button>
          </div>
          <article v-if="applyBounty" class="request-preview" aria-live="polite">
            <header><div><p class="eyebrow">REQUEST LOADED</p><h3>{{ applyBounty.value.title }}</h3></div><span class="verified-mark">PDSから取得</span></header>
            <p class="request-description">{{ applyBounty.value.description }}</p>
            <dl><div><dt>タスク種別</dt><dd>{{ taskTypeLabel(applyBounty.value.taskType) }}</dd></div><div><dt>予定する称号</dt><dd>{{ applyBounty.value.awardTitle }}</dd></div></dl>
          </article>
          <div v-else class="request-preview-empty" aria-live="polite"><strong>依頼の内容はここに表示されます</strong><p>URLを入力して「依頼を読み込む」を押してください。</p></div>
          <fieldset class="submission-fields" :disabled="!applyBounty">
            <legend>応募メッセージ（任意）</legend>
            <label>メッセージ<textarea v-model="apply.message" maxlength="3000" placeholder="実施計画や関連する経験など、依頼者に伝える内容"></textarea></label>
            <button :disabled="busy || !applyBounty">この依頼に応募する</button>
          </fieldset>
        </form>
      </section>

      <section v-else-if="route.path === '/submit'" class="panel form-panel page-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 2 · CONTRIBUTOR</p><h2>依頼を確認して、成果を提出する</h2><p>先に受け取ったURLを読み込み、対象・条件・称号を確認します。CIDはPDSから自動取得するので手入力は不要です。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value || !submissionBounty) throw new Error('先に依頼を読み込んでください'); const record = await createSubmission(auth.session.value, { bounty: strong(submissionBounty.uri, submissionBounty.cid), resultUri: submission.resultUri, resultHash: submission.resultHash || undefined, note: submission.note || undefined }); created = { kind: 'submission', record, title: submissionBounty.value.title }; await refreshMine() })">
          <div class="request-loader">
            <label for="submission-bounty">依頼のAT-URI / 共有URL<input id="submission-bounty" v-model="submission.bountyUri" required placeholder="at://… または http://…/b/…" @input="resetSubmissionBounty"></label>
            <button type="button" class="secondary" :disabled="busy || !submission.bountyUri.trim()" @click="loadSubmissionBounty">依頼を読み込む</button>
          </div>
          <article v-if="submissionBounty" class="request-preview" aria-live="polite">
            <header><div><p class="eyebrow">REQUEST LOADED</p><h3>{{ submissionBounty.value.title }}</h3></div><span class="verified-mark">PDSから取得</span></header>
            <p class="request-description">{{ submissionBounty.value.description }}</p>
            <dl>
              <div><dt>タスク種別</dt><dd>{{ taskTypeLabel(submissionBounty.value.taskType) }}</dd></div>
              <div><dt>予定する称号</dt><dd>{{ submissionBounty.value.awardTitle }}</dd></div>
              <div><dt>倫理審査</dt><dd>{{ ethicsLabel(submissionBounty.value.ethicsStatus) }}<template v-if="submissionBounty.value.irbNumber"> · {{ submissionBounty.value.irbNumber }}</template></dd></div>
              <div v-if="submissionBounty.value.estimate"><dt>作業量の目安</dt><dd>{{ submissionBounty.value.estimate }}</dd></div>
              <div v-if="submissionBounty.value.closesAt"><dt>締切</dt><dd>{{ new Date(submissionBounty.value.closesAt).toLocaleString('ja-JP') }}</dd></div>
            </dl>
            <section v-if="submissionBounty.value.sourceUris?.length" class="source-list"><h4>対象・参照資料</h4><ul><li v-for="sourceUri in submissionBounty.value.sourceUris" :key="sourceUri"><a v-if="safeExternalUri(sourceUri)" :href="safeExternalUri(sourceUri)" target="_blank" rel="noopener noreferrer nofollow ugc">{{ sourceUri }}</a><code v-else>{{ sourceUri }}</code></li></ul></section>
            <details><summary>レコード識別情報</summary><dl class="record-identity"><div><dt>AT-URI</dt><dd><code>{{ submissionBounty.uri }}</code></dd></div><div><dt>CID</dt><dd><code>{{ submissionBounty.cid }}</code></dd></div></dl></details>
          </article>
          <div v-else class="request-preview-empty" aria-live="polite"><strong>依頼の内容はここに表示されます</strong><p>URLを入力して「依頼を読み込む」を押してください。内容を確認するまで成果は提出できません。</p></div>
          <fieldset class="submission-fields" :disabled="!submissionBounty">
            <legend>成果の記録</legend>
            <label>成果物URL<input v-model="submission.resultUri" required placeholder="https://… または doi:…"></label><label>SHA-256（任意）<input v-model="submission.resultHash" pattern="[a-f0-9]{64}"></label><label>注記<textarea v-model="submission.note" maxlength="3000" placeholder="実施内容や再現条件など、依頼者に伝える補足"></textarea></label><button :disabled="busy || !submissionBounty">成果を自分のPDSへ作成</button>
          </fieldset>
          <p class="handoff-note">作成後、Requesterへの通知は自動では届きません。表示される共有文を外部チャネルで送ってください。</p>
        </form>
      </section>

      <section v-else-if="route.path === '/review'" class="panel form-panel page-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 3 · REQUESTER / ISSUER</p><h2>提出を審査して、Contributorへ発行</h2><p>発行者はログイン中のRequester、称号を受け取るsubjectは提出した別アカウントです。自分自身への授与はできません。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value) return; if (!issueInspected) throw new Error('先に成果を読み込んでStrongRefを確認してください'); const s = parseRecordInput(issue.submissionUri, 'app.shizuku.submission', origin); const b = parseRecordInput(issue.bountyUri, 'app.shizuku.bounty', origin); if (b.did !== auth.did.value) throw new Error('他人の依頼への提出は承認できません'); const record = await createCredential(auth.session.value, { subject: issue.subject, awardTitle: issue.awardTitle, submission: strong(`at://${s.did}/${s.collection}/${s.rkey}`, issue.submissionCid), bounty: strong(`at://${b.did}/${b.collection}/${b.rkey}`, issue.bountyCid), statement: issue.statement || undefined }); created = { kind: 'credential', record, title: issue.awardTitle }; await refreshMine() })">
          <div class="request-loader"><label for="issue-submission">提出のAT-URI / 共有URL<input id="issue-submission" v-model="issue.submissionUri" required placeholder="at://… または http://…/s/…" @input="resetIssue"></label><button type="button" class="secondary" :disabled="busy || !issue.submissionUri.trim()" @click="inspectIssue">提出を読み込む</button></div>
          <article v-if="issuePreview" class="review-preview" aria-live="polite">
            <header><div><p class="eyebrow">SUBMISSION VERIFIED</p><h3>{{ issuePreview.bounty.value.title }}</h3></div><span class="verified-mark">StrongRef整合</span></header>
            <div class="role-flow"><div><small>発行者 · Requester</small><strong>あなた</strong><code>{{ auth.did.value }}</code></div><span aria-hidden="true">→</span><div><small>受取人 · Contributor</small><strong>提出者</strong><code>{{ issuePreview.subject }}</code></div></div>
            <section class="result-summary"><h4>提出された成果</h4><a v-if="safeExternalUri(issuePreview.submission.value.resultUri)" :href="safeExternalUri(issuePreview.submission.value.resultUri)" target="_blank" rel="noopener noreferrer nofollow ugc">{{ issuePreview.submission.value.resultUri }}</a><code v-else>{{ issuePreview.submission.value.resultUri }}</code><p>{{ issuePreview.submission.value.note || '注記はありません。' }}</p><dl><div><dt>提出日時</dt><dd>{{ new Date(issuePreview.submission.value.createdAt).toLocaleString('ja-JP') }}</dd></div><div v-if="issuePreview.submission.value.resultHash"><dt>SHA-256</dt><dd><code>{{ issuePreview.submission.value.resultHash }}</code></dd></div></dl></section>
            <section class="inbox-action"><div><strong>{{ issueInboxSaved ? '依頼の受信箱に保存済み' : '比較・後日の審査用に保存' }}</strong><p>Requester側のPDSへ非権威的な参照を保存すると、依頼詳細の一覧から戻れます。</p></div><button v-if="!issueInboxSaved" type="button" class="secondary" :disabled="busy" @click="saveIssueInbox">受信箱へ保存</button><a v-else :href="sharePath(parseAtUri(issuePreview.bounty.uri))">依頼詳細の一覧を見る</a></section>
            <details><summary>StrongRefとレコード識別情報</summary><dl class="record-identity"><div><dt>提出</dt><dd><code>{{ issuePreview.submission.uri }}</code><br><code>{{ issuePreview.submission.cid }}</code></dd></div><div><dt>依頼</dt><dd><code>{{ issuePreview.bounty.uri }}</code><br><code>{{ issuePreview.bounty.cid }}</code></dd></div></dl></details>
          </article>
          <div v-else class="request-preview-empty"><strong>提出内容はここに表示されます</strong><p>Contributorから届いたURL、または依頼詳細の「この提出を審査する」から読み込んでください。</p></div>
          <fieldset class="submission-fields" :disabled="!issueInspected"><legend>称号を発行する</legend><label>称号名<input v-model="issue.awardTitle" required></label><label>発行根拠<textarea v-model="issue.statement" placeholder="どの成果をどの基準で承認したか"></textarea></label><button :disabled="busy || !issueInspected">このContributorへ称号を発行</button></fieldset>
        </form>
      </section>

      <section v-else-if="route.path === '/receive'" class="panel form-panel page-panel">
        <div class="panel-intro"><p class="eyebrow">RETURN PATH · CONTRIBUTOR</p><h2>称号を受け取る</h2><p>credentialRefは自分の一覧用ポインタで、称号の実体でも権威でもありません。未保存でも称号自体は検証できます。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value) return; const c = parseRecordInput(receive.credentialUri, 'app.shizuku.credential', origin); if (!receiveEvidence) throw new Error('先に称号を検証してください'); if (receiveEvidence !== 'consistent' && !receive.evidenceWarningAccepted) throw new Error('警告を確認して保存判断を選択してください'); const record = await receiveCredential(auth.session.value, strong(`at://${c.did}/${c.collection}/${c.rkey}`, receive.credentialCid), receive.subject); message = `称号ポインタを保存しました: ${record.uri}`; await refreshMine() })">
          <label>称号のAT-URI / 共有URL<input v-model="receive.credentialUri" required @input="receiveEvidence = undefined"></label><label>称号のCID<input v-model="receive.credentialCid" readonly required></label><button type="button" class="secondary" @click="inspectReceive">証拠チェーンを検証</button><p v-if="receiveEvidence" class="notice">証拠チェーン: {{ receiveEvidence === 'consistent' ? '整合' : receiveEvidence === 'inconsistent' ? '不整合' : '取得できない' }}</p><label>称号のsubject DID<input v-model="receive.subject" readonly required></label><label v-if="receiveEvidence && receiveEvidence !== 'consistent'" class="check"><input v-model="receive.evidenceWarningAccepted" type="checkbox"><span>証拠チェーンの警告を確認しました。それでも自分の判断で索引へ保存します。</span></label><button :disabled="busy || !receiveEvidence">credentialRefを自分のPDSへ保存</button>
        </form>
      </section>

      <section v-else-if="route.path === '/records'" class="panel page-panel"><div class="panel-intro"><p class="eyebrow">LIST RECORDS · MAX 50</p><h2>自分の記録</h2><p>外部DBは使わず、その都度あなたのPDSから列挙します。</p><button @click="run(refreshMine)">再読み込み</button></div><div class="record-columns"><section><h3>依頼</h3><div v-for="item in mine?.bounties" :key="item.uri" class="record-row"><a :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.title : '不正なレコード' }}</a><button type="button" class="text-button danger" @click="askCancelBounty(item.uri, item.valid ? item.value.title : '(無題)')">取り消す</button></div></section><section><h3>受信済みの提出</h3><RouterLink v-for="item in mine?.submissionRefs" :key="item.uri" :to="item.valid ? { path: '/review', query: { submission: item.value.submission.uri } } : '/records'">{{ item.valid ? item.value.submission.uri : '不正な受信参照' }}</RouterLink></section><section><h3>自分の応募</h3><a v-for="item in mine?.applications" :key="item.uri" :href="item.valid ? sharePath(parseAtUri(item.value.bounty.uri)) : '#'">{{ item.valid ? item.value.bounty.uri : '不正な応募' }}</a></section><section><h3>自分が提出した成果</h3><a v-for="item in mine?.submissions" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.uri }}</a></section><section><h3>発行した称号</h3><a v-for="item in mine?.credentials" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.awardTitle : '不正なレコード' }}</a></section><section><h3>受け取った称号ポインタ</h3><code v-for="item in mine?.refs" :key="item.uri">{{ item.uri }}</code></section></div></section>

      <section v-else-if="route.path === '/inbox'" class="panel page-panel">
        <div class="panel-intro"><p class="eyebrow">INBOX · FROM INDEX</p><h2>受信トレイ</h2><p>公開索引から集めた、自分の依頼への応募・提出、そして自分宛に発行された称号です。反映まで数分の遅延があり、内容は各詳細ページでPDSから再検証されます。</p><button @click="run(refreshActivity)">再読み込み</button></div>
        <div class="record-columns">
          <section><h3>依頼への応募（{{ activity?.applications.length ?? 0 }}）</h3><a v-for="item in activity?.applications" :key="item.uri" :href="item.bountyUri ? sharePath(parseAtUri(item.bountyUri)) : '#'"><strong>{{ item.bountyTitle || item.bountyUri }}</strong><br><code>{{ item.actorDid }}</code></a><p v-if="!activity?.applications.length" class="muted">応募はまだありません。</p></section>
          <section><h3>依頼への提出（{{ activity?.submissions.length ?? 0 }}）</h3><a v-for="item in activity?.submissions" :key="item.uri" :href="sharePath(parseAtUri(item.uri))"><strong>{{ item.bountyTitle || item.bountyUri }}</strong><br><code>{{ item.actorDid }}</code></a><p v-if="!activity?.submissions.length" class="muted">提出はまだありません。</p></section>
          <section><h3>自分宛の称号（{{ activity?.credentials.length ?? 0 }}）</h3><a v-for="item in activity?.credentials" :key="item.uri" :href="sharePath(parseAtUri(item.uri))"><strong>{{ item.awardTitle || '称号' }}</strong><br><code>発行者 {{ item.actorDid }}</code></a><p v-if="!activity?.credentials.length" class="muted">称号はまだありません。</p></section>
        </div>
        <p class="handoff-note">この一覧は未審査の索引データです。応募・提出・称号の正当性は各詳細ページで確認してください。</p>
      </section>

      <section v-else-if="route.path === '/revoke'" class="panel form-panel page-panel"><div class="panel-intro"><p class="eyebrow">CURRENT CLAIM</p><h2>称号を取り消す</h2><p>称号は削除・更新せず、同じrkeyのrevocationを追記します。</p></div><form @submit.prevent="run(async () => { if (!auth.session.value) return; const record = await revokeCredential(auth.session.value, { credential: strong(revoke.credentialUri, revoke.credentialCid), reason: revoke.reason, note: revoke.note || undefined }); message = `取り消しを記録しました: ${record.uri}` })"><label>称号AT-URI<input v-model="revoke.credentialUri" required></label><label>称号CID<input v-model="revoke.credentialCid" required></label><label>理由<select v-model="revoke.reason"><option value="misconduct">不正行為</option><option value="requestedByRequester">依頼者の要請</option><option value="issuedInError">誤発行</option><option value="expired">期限切れ</option><option value="other">その他</option></select></label><label>注記<textarea v-model="revoke.note"></textarea></label><button :disabled="busy">revocationを追記</button></form></section>

      <section v-else class="panel page-panel"><p class="eyebrow">404</p><h2>ページが見つかりません</h2><RouterLink to="/">ワークスペースへ戻る</RouterLink></section>
    </template>

    <DialogRoot :open="Boolean(created)" @update:open="(open) => { if (!open) created = undefined }">
      <DialogPortal>
        <DialogOverlay class="handoff-overlay" />
        <DialogContent v-if="created" class="handoff-content">
          <p class="eyebrow">手動受け渡しが必要です</p>
          <DialogTitle class="handoff-title">{{ created.kind === 'bounty' ? 'この依頼URLを公開してください' : 'この情報を相手へ送ってください' }}</DialogTitle>
          <DialogDescription>{{ created.kind === 'bounty' ? '協力者が依頼を見つけられるよう、Bluesky・メール・Slack等でURLを共有してください。' : 'この画面を閉じる前に、メール・Bluesky・Slack等へ貼り付けてください。Shizukuから自動通知は届きません。' }}</DialogDescription>
          <label>AT-URI<input :value="created.record.uri" readonly></label><button @click="copy(created.record.uri)">AT-URIをコピー</button><label>共有URL<input :value="shareUrl" readonly></label><button @click="copy(shareUrl)">共有URLをコピー</button><label>定型文<textarea :value="template" readonly></textarea></label><button @click="copy(template)">定型文をコピー</button><button class="secondary" @click="created = undefined">送付を確認して閉じる</button>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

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
  </main>

  <footer><p>称号は資格・学位・免許ではありません。保有者の一意性も、貢献の真正性も保証しません。</p><p>One drop at a time.</p></footer>
</template>
<!-- /MAGI -->
