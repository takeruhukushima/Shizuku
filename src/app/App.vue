<!-- MAGI -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import type { AtUriString, CidString } from '@atproto/lex'
import { useAuth } from './auth.js'
import { createBounty, createCredential, createSubmission, listMine, receiveCredential, revokeCredential, type CreatedRecord } from './records.js'
import { parseAtUri, parseRecordInput, sharePath } from '../resolve/at-uri.js'

const auth = useAuth()
const handle = ref('')
const lookup = ref('')
const message = ref('')
const busy = ref(false)
const origin = window.location.origin
const created = ref<{ kind: 'submission' | 'credential'; record: CreatedRecord; title: string }>()
const mine = ref<Awaited<ReturnType<typeof listMine>>>()
const bounty = reactive({ title: '', description: '', taskType: 'extraction', awardTitle: '', estimate: '', sourceUris: '', ethicsStatus: 'notApplicable' as 'notApplicable' | 'approved' | 'exempt', irbNumber: '', accepted: false })
const submission = reactive({ bountyUri: '', bountyCid: '', resultUri: '', resultHash: '', note: '' })
const issue = reactive({ submissionUri: '', submissionCid: '', bountyUri: '', bountyCid: '', subject: '', awardTitle: '', statement: '' })
const receive = reactive({ credentialUri: '', credentialCid: '', subject: '', evidenceWarningAccepted: false })
const issueInspected = ref(false)
const receiveEvidence = ref<'consistent' | 'inconsistent' | 'unavailable'>()
const revoke = reactive({ credentialUri: '', credentialCid: '', reason: 'issuedInError' as 'misconduct' | 'requestedByRequester' | 'issuedInError' | 'expired' | 'other', note: '' })

const shareUrl = computed(() => created.value ? `${window.location.origin}${sharePath(parseAtUri(created.value.record.uri))}` : '')
const template = computed(() => created.value?.kind === 'submission'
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
async function inspectIssue() {
  if (!auth.did.value) return
  await run(async () => {
    const parsed = parseRecordInput(issue.submissionUri, 'app.shizuku.submission', origin)
    const uri = `at://${parsed.did}/${parsed.collection}/${parsed.rkey}`
    const url = new URL('/api/inspect', origin)
    url.searchParams.set('kind', 'submission'); url.searchParams.set('uri', uri); url.searchParams.set('requesterDid', auth.did.value!)
    const response = await fetch(url)
    const data = await response.json() as { error?: string; submission?: { uri: string; cid: string }; bounty?: { uri: string; cid: string; value: { awardTitle?: string } }; subject?: string }
    if (!response.ok || !data.submission || !data.bounty || !data.subject) throw new Error(data.error ?? '成果を確認できません')
    issue.submissionUri = data.submission.uri; issue.submissionCid = data.submission.cid
    issue.bountyUri = data.bounty.uri; issue.bountyCid = data.bounty.cid; issue.subject = data.subject
    issue.awardTitle = data.bounty.value.awardTitle ?? ''; issueInspected.value = true; message.value = '成果と依頼のStrongRefを確認しました'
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

onMounted(async () => { await auth.init(); if (auth.session.value) await run(refreshMine) })
</script>

<template>
  <header class="site-header">
    <a class="brand" href="/" aria-label="Shizuku ホーム"><span>雫</span> Shizuku</a>
    <div v-if="auth.did.value" class="identity"><code>{{ auth.did.value }}</code><button class="text-button" @click="auth.signOut">ログアウト</button></div>
  </header>

  <main>
    <section class="hero">
      <p class="eyebrow">AT Protocol · Phase 0</p>
      <h1>一滴ずつ、科学に残す。</h1>
      <p>Shizukuは依頼板ではありません。URLを手で渡し合い、科学への貢献記録がサービス停止後もPDSから検証できるかを試す実証実験です。</p>
      <form class="lookup" @submit.prevent="openRecord"><label for="lookup">AT-URI または共有URLを開く</label><div><input id="lookup" v-model="lookup" placeholder="at://did:plc:…/app.shizuku.credential/…"><button>開く</button></div></form>
    </section>

    <aside class="notice"><strong>Lexiconは未公開です。</strong> 管理下ドメインが決まるまでは、第三者がNSIDから独立にスキーマを解決できるとは主張しません。</aside>
    <p v-if="message || auth.error.value" class="flash" role="status">{{ message || auth.error.value }}</p>

    <section v-if="!auth.session.value" class="login panel">
      <div><p class="eyebrow">WRITE TO YOUR PDS</p><h2>Blueskyでログイン</h2><p>パスワードはShizukuに渡りません。セッションはこのブラウザのIndexedDBだけに保存され、ストレージを消すとログアウトします。</p></div>
      <form @submit.prevent="auth.signIn(handle)"><label for="handle">ハンドル</label><input id="handle" v-model="handle" required placeholder="your-handle.bsky.social" autocomplete="username"><button :disabled="busy">OAuthで続ける</button></form>
    </section>

    <TabsRoot v-else default-value="bounty" class="workspace">
      <TabsList class="tabs" aria-label="操作を選択">
        <TabsTrigger value="bounty">依頼を作る</TabsTrigger><TabsTrigger value="submit">成果を提出</TabsTrigger><TabsTrigger value="issue">成果を確認・発行</TabsTrigger><TabsTrigger value="receive">称号を受け取る</TabsTrigger><TabsTrigger value="mine">自分の記録</TabsTrigger><TabsTrigger value="revoke">取り消す</TabsTrigger>
      </TabsList>

      <TabsContent value="bounty" class="panel form-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 1 · REQUESTER</p><h2>科学タスクを記録する</h2><p>レコードは公開です。削除しても他者のコピーは回収できません。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value || !bounty.accepted) throw new Error('公開データに関する同意が必要です'); const record = await createBounty(auth.session.value, { ...bounty, sourceUris: bounty.sourceUris.split('\n').map(v => v.trim()).filter(Boolean) }); message = `依頼を作成しました: ${record.uri}`; await refreshMine() })">
          <label>依頼タイトル<input v-model="bounty.title" maxlength="300" required></label><label>説明<textarea v-model="bounty.description" maxlength="6000" required></textarea></label>
          <div class="grid"><label>タスク種別<select v-model="bounty.taskType"><option value="extraction">データ抽出</option><option value="figureReading">図表読解</option><option value="reproduction">再現性確認</option><option value="annotation">アノテーション</option><option value="translation">翻訳</option><option value="review">レビュー</option><option value="other">その他</option></select></label><label>称号名<input v-model="bounty.awardTitle" required maxlength="200"></label></div>
          <label>対象URI（1行1件）<textarea v-model="bounty.sourceUris" placeholder="https://doi.org/…"></textarea></label><div class="grid"><label>倫理審査<select v-model="bounty.ethicsStatus"><option value="notApplicable">対象外</option><option value="approved">承認済み</option><option value="exempt">免除</option></select></label><label v-if="bounty.ethicsStatus === 'approved'">IRB番号<input v-model="bounty.irbNumber" required></label></div>
          <label class="check"><input v-model="bounty.accepted" type="checkbox" required><span>非公開の患者単位データ、識別子、再識別可能な健康情報をレコードにも参照先にも含めません。公開済み論文の集計値等は対象外です。</span></label><button :disabled="busy">自分のPDSへ作成</button>
        </form>
      </TabsContent>

      <TabsContent value="submit" class="panel form-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 2 · CONTRIBUTOR</p><h2>成果を提出する</h2><p>Requesterへの通知は自動では届きません。作成後に表示される共有文を必ず外部チャネルで送ってください。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value) return; const parsed = parseRecordInput(submission.bountyUri, 'app.shizuku.bounty', origin); const record = await createSubmission(auth.session.value, { bounty: strong(`at://${parsed.did}/${parsed.collection}/${parsed.rkey}`, submission.bountyCid), resultUri: submission.resultUri, resultHash: submission.resultHash || undefined, note: submission.note || undefined }); created = { kind: 'submission', record, title: '科学タスク' }; await refreshMine() })">
          <label>依頼のAT-URI / 共有URL<input v-model="submission.bountyUri" required></label><label>依頼のCID<input v-model="submission.bountyCid" required></label><label>成果物URL<input v-model="submission.resultUri" required placeholder="https://… または doi:…"></label><label>SHA-256（任意）<input v-model="submission.resultHash" pattern="[a-f0-9]{64}"></label><label>注記<textarea v-model="submission.note" maxlength="3000"></textarea></label><button :disabled="busy">成果を自分のPDSへ作成</button>
        </form>
      </TabsContent>

      <TabsContent value="issue" class="panel form-panel">
        <div class="panel-intro"><p class="eyebrow">STEP 3 · REQUESTER = ISSUER</p><h2>成果を確認して称号を発行</h2><p>Phase 0では依頼者が発行者を兼ねます。自分の依頼への提出だけを承認できます。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value) return; if (!issueInspected) throw new Error('先に成果を読み込んでStrongRefを確認してください'); const s = parseRecordInput(issue.submissionUri, 'app.shizuku.submission', origin); const b = parseRecordInput(issue.bountyUri, 'app.shizuku.bounty', origin); if (b.did !== auth.did.value) throw new Error('他人の依頼への提出は承認できません'); const record = await createCredential(auth.session.value, { subject: issue.subject, awardTitle: issue.awardTitle, submission: strong(`at://${s.did}/${s.collection}/${s.rkey}`, issue.submissionCid), bounty: strong(`at://${b.did}/${b.collection}/${b.rkey}`, issue.bountyCid), statement: issue.statement || undefined }); created = { kind: 'credential', record, title: issue.awardTitle }; await refreshMine() })">
          <label>成果のAT-URI / 共有URL<input v-model="issue.submissionUri" required @input="issueInspected = false"></label><button type="button" class="secondary" @click="inspectIssue">成果を安全に読み込む</button><label>成果のCID<input v-model="issue.submissionCid" readonly required></label><label>依頼のAT-URI<input v-model="issue.bountyUri" readonly required></label><label>依頼のCID<input v-model="issue.bountyCid" readonly required></label><div class="grid"><label>貢献者DID<input v-model="issue.subject" readonly required pattern="did:.*"></label><label>称号名<input v-model="issue.awardTitle" required></label></div><label>発行根拠<textarea v-model="issue.statement"></textarea></label><button :disabled="busy || !issueInspected">称号を自分のPDSへ発行</button>
        </form>
      </TabsContent>

      <TabsContent value="receive" class="panel form-panel">
        <div class="panel-intro"><p class="eyebrow">RETURN PATH · CONTRIBUTOR</p><h2>称号を受け取る</h2><p>credentialRefは自分の一覧用ポインタで、称号の実体でも権威でもありません。未保存でも称号自体は検証できます。</p></div>
        <form @submit.prevent="run(async () => { if (!auth.session.value) return; const c = parseRecordInput(receive.credentialUri, 'app.shizuku.credential', origin); if (!receiveEvidence) throw new Error('先に称号を検証してください'); if (receiveEvidence !== 'consistent' && !receive.evidenceWarningAccepted) throw new Error('警告を確認して保存判断を選択してください'); const record = await receiveCredential(auth.session.value, strong(`at://${c.did}/${c.collection}/${c.rkey}`, receive.credentialCid), receive.subject); message = `称号ポインタを保存しました: ${record.uri}`; await refreshMine() })">
          <label>称号のAT-URI / 共有URL<input v-model="receive.credentialUri" required @input="receiveEvidence = undefined"></label><label>称号のCID<input v-model="receive.credentialCid" readonly required></label><button type="button" class="secondary" @click="inspectReceive">証拠チェーンを検証</button><p v-if="receiveEvidence" class="notice">証拠チェーン: {{ receiveEvidence === 'consistent' ? '整合' : receiveEvidence === 'inconsistent' ? '不整合' : '取得できない' }}</p><label>称号のsubject DID<input v-model="receive.subject" readonly required></label><label v-if="receiveEvidence && receiveEvidence !== 'consistent'" class="check"><input v-model="receive.evidenceWarningAccepted" type="checkbox"><span>証拠チェーンの警告を確認しました。それでも自分の判断で索引へ保存します。</span></label><button :disabled="busy || !receiveEvidence">credentialRefを自分のPDSへ保存</button>
        </form>
      </TabsContent>

      <TabsContent value="mine" class="panel"><div class="panel-intro"><p class="eyebrow">LIST RECORDS · MAX 50</p><h2>自分の記録</h2><p>外部DBは使わず、その都度あなたのPDSから列挙します。</p><button @click="run(refreshMine)">再読み込み</button></div><div class="record-columns"><section><h3>依頼</h3><a v-for="item in mine?.bounties" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.title : '不正なレコード' }}</a></section><section><h3>成果</h3><a v-for="item in mine?.submissions" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.uri }}</a></section><section><h3>発行した称号</h3><a v-for="item in mine?.credentials" :key="item.uri" :href="sharePath(parseAtUri(item.uri))">{{ item.valid ? item.value.awardTitle : '不正なレコード' }}</a></section><section><h3>称号ポインタ</h3><code v-for="item in mine?.refs" :key="item.uri">{{ item.uri }}</code></section></div></TabsContent>

      <TabsContent value="revoke" class="panel form-panel"><div class="panel-intro"><p class="eyebrow">CURRENT CLAIM</p><h2>称号を取り消す</h2><p>称号は削除・更新せず、同じrkeyのrevocationを追記します。</p></div><form @submit.prevent="run(async () => { if (!auth.session.value) return; const record = await revokeCredential(auth.session.value, { credential: strong(revoke.credentialUri, revoke.credentialCid), reason: revoke.reason, note: revoke.note || undefined }); message = `取り消しを記録しました: ${record.uri}` })"><label>称号AT-URI<input v-model="revoke.credentialUri" required></label><label>称号CID<input v-model="revoke.credentialCid" required></label><label>理由<select v-model="revoke.reason"><option value="misconduct">不正行為</option><option value="requestedByRequester">依頼者の要請</option><option value="issuedInError">誤発行</option><option value="expired">期限切れ</option><option value="other">その他</option></select></label><label>注記<textarea v-model="revoke.note"></textarea></label><button :disabled="busy">revocationを追記</button></form></TabsContent>
    </TabsRoot>

    <div v-if="created" class="handoff" role="dialog" aria-modal="true" aria-labelledby="handoff-title"><div><p class="eyebrow">手動受け渡しが必要です</p><h2 id="handoff-title">この情報を相手へ送ってください</h2><p>この画面を閉じる前に、メール・Bluesky・Slack等へ貼り付けてください。Shizukuから自動通知は届きません。</p><label>AT-URI<input :value="created.record.uri" readonly></label><button @click="copy(created.record.uri)">AT-URIをコピー</button><label>共有URL<input :value="shareUrl" readonly></label><button @click="copy(shareUrl)">共有URLをコピー</button><label>定型文<textarea :value="template" readonly></textarea></label><button @click="copy(template)">定型文をコピー</button><button class="secondary" @click="created = undefined">送付を確認して閉じる</button></div></div>
  </main>

  <footer><p>称号は資格・学位・免許ではありません。保有者の一意性も、貢献の真正性も保証しません。</p><p>One drop at a time.</p></footer>
</template>
<!-- /MAGI -->
