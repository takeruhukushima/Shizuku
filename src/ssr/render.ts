// MAGI
import { getRecord, listRecords, resolveHandle } from '../resolve/records.js'
import { listBountySubmissions, verifyBountyApplication, verifyBountySubmission } from '../resolve/inspect.js'
import { parseAtUri, sharePath } from '../resolve/at-uri.js'
import { verifyCredential } from '../resolve/verify.js'
import { tokenCss } from '../shared/tokens.js'
import { baseCss } from '../shared/base-css.js'
import type { ResolvedRecord, VerificationResult } from '../resolve/types.js'

const labels = {
  record: { valid: '有効', revoked: '取り消し済み', 'revoked-or-inconsistent': '失効または不整合', expired: '期限切れ', 'not-found': '存在しない', unavailable: '確認できない' },
  evidence: { consistent: '整合', inconsistent: '不整合', unavailable: '取得できない' },
  issuer: { trusted: '認定 Issuer', untrusted: '未認定 Issuer', 'requester-issued': '依頼者発行', 'not-evaluated': '評価対象外' },
} as const

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!)
}

function truncate(value: unknown, length = 180) {
  const text = String(value ?? '')
  return text.length > length ? `${text.slice(0, length - 1)}…` : text
}

function layout(title: string, description: string, body: string) {
  const safeTitle = escapeHtml(title)
  const safeDescription = escapeHtml(truncate(description, 240))
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle} — Shizuku</title><meta name="description" content="${safeDescription}"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}"><meta property="og:type" content="article"><style>${tokenCss}${baseCss}${css}${requestsCss}</style></head><body><header><a href="/"><i>雫</i> Shizuku</a><nav class="site-nav"><a href="/requests">依頼をさがす</a></nav></header><main>${body}</main><footer><p>これは発行者の現在の主張の検証であり、完全な透明性ログではありません。</p><p>称号は資格・学位・免許ではなく、保有者の一意性も保証しません。</p></footer></body></html>`
}

const css = `header{padding:.9rem clamp(1rem,6vw,5rem);display:flex;justify-content:space-between;align-items:center;gap:2rem;background:var(--paper);border-bottom:1px solid var(--border)}footer{padding:1.4rem clamp(1rem,6vw,5rem);display:flex;justify-content:space-between;gap:2rem;background:var(--teal-900);color:#c9d9d2}header a{display:inline-flex;align-items:center;font:700 1.2rem var(--font-serif);color:var(--ink);text-decoration:none}main{width:min(960px,calc(100% - 2rem));margin:clamp(2rem,7vw,6rem) auto}h1{font:clamp(2.6rem,7vw,5.7rem)/.98 var(--font-serif);letter-spacing:-.04em;margin:.4rem 0 1rem;overflow-wrap:anywhere}h2{font:2rem var(--font-serif);margin:.4rem 0}.lede{font-size:1.15rem;line-height:1.75;max-width:48rem}.card,.axis{background:var(--surface);border:1px solid var(--border);border-radius:1rem;padding:clamp(1rem,3vw,2rem);margin:1rem 0}.axes{display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin:2rem 0}.axis{margin:0}.axis strong{display:block;font:1.65rem var(--font-serif);margin-top:.6rem}.good{border-top:5px solid var(--teal-400)}.bad{border-top:5px solid var(--accent-strong)}.neutral{border-top:5px solid #d6a13d}dl{display:grid;grid-template-columns:minmax(9rem,.3fr) 1fr;gap:.65rem 1rem}dt{font-weight:800}dd{margin:0;overflow-wrap:anywhere}code{font-size:.82rem;overflow-wrap:anywhere}.warning{padding:1rem;border-radius:.7rem;background:#fff0ce;border:1px solid #dec17b}.records{display:grid;gap:.75rem}.record{display:block;color:inherit;text-decoration:none}.record:hover{border-color:var(--teal-400)}.submission-card{border-left:5px solid var(--teal-400)}.submission-card h3{font:1.5rem var(--font-serif);margin:.2rem 0 .7rem}.submission-card p{line-height:1.55}.actions{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem}.button{display:inline-block;padding:.75rem 1rem;border-radius:999px;background:var(--teal);color:white;text-decoration:none;font-weight:800}.button.secondary{background:var(--accent)}.muted{color:#60736f;font-size:.88rem}.site-nav a{color:var(--teal);text-decoration:none;font-weight:750}.search{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:.6rem;margin:1.5rem 0;align-items:end}.search label{display:grid;gap:.3rem;font-size:.82rem;font-weight:700}.search input,.search select{padding:.7rem;border:1px solid var(--border);border-radius:.6rem;background:var(--surface);font:inherit}.search button{padding:.75rem 1.2rem;border:0;border-radius:999px;background:var(--accent);color:white;font-weight:800;cursor:pointer}.result-count{color:#60736f;font-size:.9rem;margin:.5rem 0}.request-card h3{font:1.4rem var(--font-serif);margin:.1rem 0 .5rem}.request-card .tags{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem}.tag{font-size:.75rem;font-weight:800;padding:.2rem .6rem;border-radius:999px;background:#e4ece2;color:#2f5c59}.tag.closed{background:#f3dcd4;color:#a2402a}.pager{display:flex;justify-content:space-between;margin:1.5rem 0}.pager a{color:var(--teal);font-weight:800;text-decoration:none}footer{font-size:.82rem;flex-wrap:wrap}@media(max-width:700px){.axes{grid-template-columns:1fr}dl{grid-template-columns:1fr;gap:.2rem}dd{margin-bottom:.8rem}.search{grid-template-columns:1fr}}`

const requestsCss = `.index-disclosure{max-width:48rem;margin:1rem 0 0;padding-left:1rem;border-left:3px solid var(--teal-400);color:var(--muted);font-size:.86rem;line-height:1.6}.search{margin-bottom:.5rem}.search-hint{margin:.5rem 0 2rem;color:var(--muted);font-size:.78rem}.request-card{transition:transform .16s,background .16s}.request-card:hover{background:#edf5f1;transform:translateY(-2px)}@media(max-width:700px){header,footer{flex-wrap:wrap}.site-nav a{min-height:44px;align-items:center}.search button{min-height:44px;width:100%}.request-card{padding:1.2rem}.tags{align-items:flex-start}}`

function value(record: ResolvedRecord, key: string) { return (record.value as Record<string, unknown>)[key] }
function pageError(title: string, error: unknown, status = '確認できません') {
  const detail = error instanceof Error ? error.message : '不明なエラー'
  return layout(`${status}: ${title}`, detail, `<p class="eyebrow">SAFE FAILURE</p><h1>${escapeHtml(status)}</h1><div class="card bad"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(detail)}</p><p>到達不能や不明なエラーを「有効」として扱うことはありません。</p></div>`)
}

function submissionCard(entry: { contributorDid?: string; submission?: { uri: string; value: Record<string, unknown> } }, saved: boolean): string {
  const submission = entry.submission!
  const resultUri = String(submission.value.resultUri ?? '成果物URLなし')
  const note = String(submission.value.note ?? '注記なし')
  const badge = saved ? '<span class="tag">受信箱に保存済み</span>' : ''
  return `<article class="card submission-card"><p class="eyebrow">SUBMISSION</p><h3>${escapeHtml(resultUri)}</h3><p>${escapeHtml(note)}</p><p class="muted">Contributor: <code>${escapeHtml(entry.contributorDid)}</code> ${badge}</p><div class="actions"><a class="button" href="/s/${encodeURIComponent(entry.contributorDid!)}/${encodeURIComponent(parseAtUri(submission.uri).rkey)}">提出詳細を見る</a><a class="button secondary" href="/review?submission=${encodeURIComponent(submission.uri)}">この提出を審査する</a></div></article>`
}

async function renderBounty(did: string, rkey: string, deps: RenderDeps) {
  const record = await getRecord(`at://${did}/app.shizuku.bounty/${rkey}`)
  const title = value(record, 'title')

  // Submissions: requester-saved (submissionRef) merged with index-discovered ones,
  // every one re-verified live against the contributor's PDS before it is shown.
  let inbox = ''
  try {
    const saved = (await listBountySubmissions(record.uri, record.cid)).filter((entry) => entry.state === 'consistent' && entry.submission)
    const savedUris = new Set(saved.map((entry) => entry.submission!.uri))
    const candidates = deps.indexedSubmissionUris ? await deps.indexedSubmissionUris(record.uri) : []
    const discovered = (await Promise.all(candidates.filter((uri) => !savedUris.has(uri)).map((uri) => verifyBountySubmission(record.uri, record.cid, uri))))
      .filter((entry) => entry.state === 'consistent' && entry.submission)
    const cards = [...saved.map((entry) => submissionCard(entry, true)), ...discovered.map((entry) => submissionCard(entry, false))]
    inbox = cards.length
      ? `<div class="records">${cards.join('')}</div>`
      : '<div class="card"><p>この依頼への提出はまだありません。</p></div>'
  } catch (error) {
    inbox = `<div class="card bad"><p>提出を確認できませんでした: ${escapeHtml(error instanceof Error ? error.message : '取得失敗')}</p></div>`
  }

  // Applications: index-discovered signals of intent, re-verified live.
  let applicantsBlock = ''
  try {
    const candidates = deps.indexedApplicationUris ? await deps.indexedApplicationUris(record.uri) : []
    const applicants = (await Promise.all(candidates.map((uri) => verifyBountyApplication(record.uri, uri)))).filter((entry) => entry.state === 'consistent')
    applicantsBlock = applicants.length
      ? `<div class="records">${applicants.map((entry) => `<article class="card"><p class="muted">Applicant: <code>${escapeHtml(entry.applicantDid)}</code></p><p>${escapeHtml(entry.message ?? '（メッセージなし）')}</p></article>`).join('')}</div>`
      : '<div class="card"><p>まだ応募はありません。</p></div>'
  } catch (error) {
    applicantsBlock = `<div class="card bad"><p>応募を確認できませんでした: ${escapeHtml(error instanceof Error ? error.message : '取得失敗')}</p></div>`
  }

  return layout(String(title), String(value(record, 'description')), `<p class="eyebrow">SCIENCE CONTRIBUTION TASK</p><h1>${escapeHtml(title)}</h1><p class="lede">${escapeHtml(value(record, 'description'))}</p><div class="card"><dl><dt>称号</dt><dd>${escapeHtml(value(record, 'awardTitle'))}</dd><dt>タスク種別</dt><dd>${escapeHtml(taskType(value(record, 'taskType')))}</dd><dt>倫理審査</dt><dd>${escapeHtml(value(record, 'ethicsStatus'))}</dd><dt>Requester</dt><dd><code>${escapeHtml(did)}</code></dd><dt>AT-URI</dt><dd><code>${escapeHtml(record.uri)}</code></dd><dt>CID</dt><dd><code>${escapeHtml(record.cid)}</code></dd></dl><div class="actions"><a class="button" href="/apply?bounty=${encodeURIComponent(record.uri)}">この依頼に応募する</a><a class="button secondary" href="/submit?bounty=${encodeURIComponent(record.uri)}">成果を提出する</a></div></div><section><p class="eyebrow">APPLICANTS</p><h2>応募</h2><p class="muted">この依頼を参照する応募を公開索引から収集し、各件をPDSから再検証しています。未審査です。</p>${applicantsBlock}</section><section><p class="eyebrow">SUBMISSIONS</p><h2>提出</h2><p class="muted">この依頼を参照する提出を公開索引から収集し、各件をPDSから再検証しています。未審査です。</p>${inbox}</section>`)
}

async function renderSubmission(did: string, rkey: string) {
  const record = await getRecord(`at://${did}/app.shizuku.submission/${rkey}`)
  const resultUri = String(value(record, 'resultUri'))
  const safeLink = /^(https:|doi:)/.test(resultUri) ? `<a href="${escapeHtml(resultUri)}" rel="noopener noreferrer nofollow ugc">${escapeHtml(resultUri)}</a>` : escapeHtml(resultUri)
  const bountyRef = value(record, 'bounty') as { uri?: string; cid?: string } | undefined
  let bountySummary = '<p class="muted">参照する依頼を確認できません。</p>'
  if (bountyRef?.uri && bountyRef.cid) {
    try {
      const bounty = await getRecord(bountyRef.uri)
      bountySummary = bounty.cid === bountyRef.cid
        ? `<h2>${escapeHtml(value(bounty, 'title'))}</h2><p>${escapeHtml(value(bounty, 'description'))}</p><p class="muted">Requester: <code>${escapeHtml(parseAtUri(bounty.uri).did)}</code></p>`
        : '<p class="warning">依頼内容のCIDが提出時から変わっています。</p>'
    } catch { bountySummary = '<p class="warning">参照する依頼を取得できません。</p>' }
  }
  return layout('成果提出', String(value(record, 'note') ?? resultUri), `<p class="eyebrow">CONTRIBUTION SUBMISSION</p><h1>成果提出</h1><div class="card"><dl><dt>Contributor</dt><dd><code>${escapeHtml(did)}</code></dd><dt>成果物URL</dt><dd>${safeLink}</dd><dt>SHA-256</dt><dd><code>${escapeHtml(value(record, 'resultHash') ?? '未記録')}</code></dd><dt>注記</dt><dd>${escapeHtml(value(record, 'note') ?? '—')}</dd><dt>AT-URI</dt><dd><code>${escapeHtml(record.uri)}</code></dd><dt>CID</dt><dd><code>${escapeHtml(record.cid)}</code></dd></dl></div><section class="card"><p class="eyebrow">SUBMITTED FOR</p>${bountySummary}<div class="actions"><a class="button secondary" href="/review?submission=${encodeURIComponent(record.uri)}">Requesterとして審査する</a></div></section><p class="warning">Requesterへの通知は自動では届きません。この共有URLを外部チャネルで送ってください。</p>`)
}

function axisClass(ok: boolean | undefined) { return ok === true ? 'good' : ok === false ? 'bad' : 'neutral' }
function renderVerificationBody(result: VerificationResult) {
  const recordOk = result.recordState === 'valid'
  const evidenceOk = result.evidenceState === 'consistent'
  const issuerOk = result.issuerState === 'trusted'
  const positive = recordOk && evidenceOk && issuerOk
  const credential = result.credential ?? {}
  const bounty = result.bounty ?? {}
  const mismatch = credential.awardTitle && bounty.awardTitle && credential.awardTitle !== bounty.awardTitle
  const axes = `<section class="axes"><div class="axis ${axisClass(recordOk)}"><small>レコード状態</small><strong>${escapeHtml(labels.record[result.recordState])}</strong></div><div class="axis ${axisClass(evidenceOk)}"><small>証拠チェーン</small><strong>${escapeHtml(labels.evidence[result.evidenceState])}</strong></div><div class="axis ${axisClass(issuerOk)}"><small>発行者の立場</small><strong>${escapeHtml(labels.issuer[result.issuerState])}</strong></div></section>`
  const identity = `<div class="card"><h2>${escapeHtml(credential.awardTitle ?? '称号を取得できません')}</h2><dl><dt>保有者</dt><dd><code>${escapeHtml(credential.subject ?? '—')}</code></dd><dt>Issuer handle</dt><dd>${escapeHtml(result.issuerHandle ?? '解決できません')}</dd><dt>Issuer DID</dt><dd><code>${escapeHtml(result.issuerDid)}</code></dd><dt>AT-URI</dt><dd><code>${escapeHtml(result.credentialUri)}</code></dd><dt>CID</dt><dd><code>${escapeHtml(result.credentialCid ?? '—')}</code></dd><dt>DID method</dt><dd>${escapeHtml(result.didMethod)}</dd><dt>発行根拠</dt><dd>${escapeHtml(credential.statement ?? '—')}</dd><dt>作成日時</dt><dd>${escapeHtml(credential.createdAt ?? '—')}（投稿者の自己申告時刻で、信頼できるタイムスタンプではありません）</dd>${mismatch ? `<dt>依頼時の称号名</dt><dd>${escapeHtml(bounty.awardTitle)}（発行時の称号名と異なります。credential側を表示しています）</dd>` : ''}</dl></div>`
  const checks = `<div class="card"><h2>検証項目</h2><div class="records">${result.checks.map((check) => `<div><strong>${check.ok ? '✓' : '×'} ${escapeHtml(check.id)}</strong> — ${escapeHtml(check.detail)}</div>`).join('')}</div></div>`
  const issuerNote = result.issuerState === 'requester-issued' ? '<p class="warning">「依頼者発行」はRequesterとIssuerが同じという意味です。称号を受け取るContributor本人による自己授与ではありません。</p>' : ''
  return `<p class="eyebrow">T1 · CURRENT PDS STATE</p><h1>${positive ? '検証できました' : '確認が必要です'}</h1><p class="lede">T1はPDSが現在返す内容を検証します。個別レコードへの暗号学的包含証明ではありません。</p>${axes}${issuerNote}${identity}${checks}<p class="warning">「認定 Issuer」はGit管理された許可リストによる表示上の注記で、レコード状態や証拠の整合性とは独立です。貢献が実際に行われたことはAT Protocolだけでは証明されません。</p>`
}

async function renderCredential(did: string, rkey: string) {
  const result = await verifyCredential(`at://${did}/app.shizuku.credential/${rkey}`)
  const title = String(result.credential?.awardTitle ?? '称号の検証')
  return layout(title, `${labels.record[result.recordState]} / ${labels.evidence[result.evidenceState]} / ${labels.issuer[result.issuerState]}`, renderVerificationBody(result))
}

async function renderUser(identifier: string) {
  const did = await resolveHandle(identifier)
  const [bounties, submissions, credentials, refs] = await Promise.all([
    listRecords(did, 'app.shizuku.bounty', 50), listRecords(did, 'app.shizuku.submission', 50),
    listRecords(did, 'app.shizuku.credential', 50), listRecords(did, 'app.shizuku.credentialRef', 50),
  ])
  const owned = (await Promise.allSettled(refs.slice(0, 50).map(async (ref) => {
    const pointer = (ref.value as Record<string, unknown>).credential as { uri?: string } | undefined
    if (!pointer?.uri) return undefined
    const record = await getRecord(pointer.uri)
    return (record.value as Record<string, unknown>).subject === did ? record : undefined
  }))).flatMap((item) => item.status === 'fulfilled' && item.value ? [item.value] : [])
  const section = (heading: string, records: ResolvedRecord[], prefix: string, label: (record: ResolvedRecord) => unknown) => `<section><h2>${heading}</h2><div class="records">${records.length ? records.map((record) => `<a class="card record" href="/${prefix}/${encodeURIComponent(record.uri.split('/')[2])}/${encodeURIComponent(record.uri.split('/').at(-1) ?? '')}">${escapeHtml(label(record))}</a>`).join('') : '<p>記録はありません。</p>'}</div></section>`
  return layout(`${identifier} の記録`, 'PDSから直接取得した公開レコード', `<p class="eyebrow">DIRECT FROM PDS</p><h1>${escapeHtml(identifier)}</h1><p><code>${escapeHtml(did)}</code></p><p class="warning">最大50件をその都度PDSから取得しています。全体一覧ではありません。credentialRefは索引としてのみ使い、実称号のsubjectが本人と一致したものだけを表示します。</p>${section('依頼', bounties, 'b', (r) => value(r, 'title'))}${section('成果提出', submissions, 's', (r) => value(r, 'resultUri'))}${section('発行した称号', credentials, 'c', (r) => value(r, 'awardTitle'))}${section('受け取った称号', owned, 'c', (r) => value(r, 'awardTitle'))}`)
}

function taskType(input: unknown) {
  const map: Record<string, string> = { extraction: 'データ抽出', figureReading: '図表読解', reproduction: '再現性確認', annotation: 'アノテーション', translation: '翻訳', review: 'レビュー', other: 'その他' }
  return map[String(input)] ?? 'その他'
}

// A row from the discovery index, shown as a fast list. The detail page re-verifies live.
export type BountyListItem = {
  uri: string; did: string; title: string; description: string
  taskType: string; awardTitle: string; closesAt: string | null; createdAt: string | null
}
export type SearchQuery = { q?: string; taskType?: string; status: 'open' | 'closed' | 'all'; limit: number; offset: number }
export type RenderDeps = {
  searchBounties?(query: SearchQuery): Promise<{ items: BountyListItem[]; total: number }>
  indexedSubmissionUris?(bountyUri: string): Promise<string[]>
  indexedApplicationUris?(bountyUri: string): Promise<string[]>
}

const TASK_OPTIONS: Array<[string, string]> = [
  ['', 'すべての種別'], ['extraction', 'データ抽出'], ['figureReading', '図表読解'], ['reproduction', '再現性確認'],
  ['annotation', 'アノテーション'], ['translation', '翻訳'], ['review', 'レビュー'], ['other', 'その他'],
]

function parseSearchQuery(url: URL): SearchQuery {
  const q = (url.searchParams.get('q') ?? '').trim()
  const taskType = url.searchParams.get('taskType') ?? ''
  const statusRaw = url.searchParams.get('status') ?? 'open'
  const status = statusRaw === 'closed' || statusRaw === 'all' ? statusRaw : 'open'
  const page = Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1))
  const limit = 20
  return { q: q.length >= 3 ? q : undefined, taskType: taskType || undefined, status, limit, offset: (page - 1) * limit }
}

function searchForm(query: SearchQuery, rawQ: string): string {
  const options = TASK_OPTIONS.map(([value, label]) =>
    `<option value="${escapeHtml(value)}"${(query.taskType ?? '') === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')
  const statusOptions = ([['open', '募集中'], ['all', 'すべて'], ['closed', '終了']] as const).map(([value, label]) =>
    `<option value="${value}"${query.status === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')
  return `<form class="search" method="get" action="/requests"><label>キーワード<input type="search" name="q" minlength="3" value="${escapeHtml(rawQ)}" placeholder="例: データ抽出"></label><label>種別<select name="taskType">${options}</select></label><label>状態<select name="status">${statusOptions}</select></label><button type="submit">さがす</button></form><p class="search-hint">キーワード検索は3文字以上で入力してください。種別と状態だけでも絞り込めます。</p>`
}

export async function renderRequests(url: URL, deps: RenderDeps): Promise<string> {
  const query = parseSearchQuery(url)
  const rawQ = url.searchParams.get('q') ?? ''
  const page = Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1))
  const intro = `<p class="eyebrow">SCIENCE CONTRIBUTION REQUESTS</p><h1>科学に参加できる依頼をさがす</h1><p class="lede">データ抽出、図表読解、再現性確認など、公開中の科学タスクを探せます。閲覧にログインは必要ありません。</p><p class="index-disclosure">依頼は誰でも作成できる未審査の公開レコードです。索引は発見の補助として使い、詳細ページでは作成者のPDSから再取得します。</p>${searchForm(query, rawQ)}`
  if (!deps.searchBounties) {
    return layout('依頼をさがす', '依頼の一覧・検索', `${intro}<div class="card"><p>現在、依頼の検索一覧を読み込めません。時間をおいてもう一度お試しください。</p></div>`)
  }
  const { items, total } = await deps.searchBounties(query)
  const list = items.length
    ? `<div class="records">${items.map((item) => {
        const closed = item.closesAt ? Date.parse(item.closesAt) <= Date.now() : false
        const closes = item.closesAt
          ? `<span class="tag${closed ? ' closed' : ''}">${closed ? '終了' : `締切 ${new Date(item.closesAt).toLocaleDateString('ja-JP')}`}</span>`
          : ''
        return `<a class="card record request-card" href="${escapeHtml(sharePath(parseAtUri(item.uri)))}"><h3>${escapeHtml(item.title || '(無題)')}</h3><p>${escapeHtml(truncate(item.description, 160))}</p><div class="tags"><span class="tag">${escapeHtml(taskType(item.taskType))}</span>${item.awardTitle ? `<span class="tag">称号: ${escapeHtml(item.awardTitle)}</span>` : ''}${closes}</div><p class="muted">Requester: <code>${escapeHtml(item.did)}</code></p></a>`
      }).join('')}</div>`
    : '<div class="card"><p>条件に合う依頼は見つかりませんでした。</p></div>'
  const from = query.offset
  const hasPrev = page > 1
  const hasNext = from + items.length < total
  const pageUrl = (target: number) => { const next = new URL(url.toString()); next.searchParams.set('page', String(target)); return escapeHtml(next.pathname + next.search) }
  const pager = hasPrev || hasNext
    ? `<nav class="pager">${hasPrev ? `<a href="${pageUrl(page - 1)}">← 前へ</a>` : '<span></span>'}${hasNext ? `<a href="${pageUrl(page + 1)}">次へ →</a>` : '<span></span>'}</nav>`
    : ''
  return layout('依頼をさがす', '依頼の一覧・検索', `${intro}<p class="result-count">${total}件中 ${items.length ? from + 1 : 0}–${from + items.length}件を表示</p>${list}${pager}`)
}

export async function renderPath(pathname: string, deps: RenderDeps = {}): Promise<{ status: number; html: string }> {
  try {
    const url = new URL(pathname, 'https://shizuku.invalid')
    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    if (segments[0] === 'requests' && segments.length === 1) return { status: 200, html: await renderRequests(url, deps) }
    if (segments[0] === 'b' && segments.length === 3) return { status: 200, html: await renderBounty(segments[1], segments[2], deps) }
    if (segments[0] === 's' && segments.length === 3) return { status: 200, html: await renderSubmission(segments[1], segments[2]) }
    if (segments[0] === 'c' && segments.length === 3) return { status: 200, html: await renderCredential(segments[1], segments[2]) }
    if (segments[0] === 'u' && segments.length === 2) return { status: 200, html: await renderUser(segments[1]) }
    return { status: 404, html: pageError('ページ', new Error('対応する公開レコードページではありません'), '見つかりません') }
  } catch (error) { return { status: 502, html: pageError('PDSレコード', error) } }
}
// /MAGI
