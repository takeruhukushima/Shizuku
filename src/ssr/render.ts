// MAGI
import { getRecord, listRecords, resolveHandle } from '../resolve/records.js'
import { listBountySubmissions } from '../resolve/inspect.js'
import { parseAtUri } from '../resolve/at-uri.js'
import { verifyCredential } from '../resolve/verify.js'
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
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle} — Shizuku</title><meta name="description" content="${safeDescription}"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}"><meta property="og:type" content="article"><style>${css}</style></head><body><header><a href="/"><i>雫</i> Shizuku</a><span>AT Protocol · Phase 0</span></header><main>${body}</main><footer><p>これは発行者の現在の主張の検証であり、完全な透明性ログではありません。</p><p>称号は資格・学位・免許ではなく、保有者の一意性も保証しません。</p></footer></body></html>`
}

const css = `:root{font-family:Inter,system-ui,sans-serif;color:#163332;background:#f5f4ec}*{box-sizing:border-box}body{margin:0}header,footer{padding:1.2rem clamp(1rem,6vw,5rem);display:flex;justify-content:space-between;gap:2rem;background:#082c2b;color:#d4e1db}header a{font:700 1.25rem Georgia,serif;color:white;text-decoration:none}header i{font-style:normal;color:#efa65f}main{width:min(960px,calc(100% - 2rem));margin:clamp(2rem,7vw,6rem) auto}h1{font:clamp(2.6rem,7vw,5.7rem)/.98 Georgia,serif;letter-spacing:-.04em;margin:.4rem 0 1rem;overflow-wrap:anywhere}h2{font:2rem Georgia,serif;margin:.4rem 0}.eyebrow{color:#c94f2e;font-size:.75rem;font-weight:800;letter-spacing:.15em;text-transform:uppercase}.lede{font-size:1.15rem;line-height:1.75;max-width:48rem}.card,.axis{background:#fffdf7;border:1px solid #ccd5c9;border-radius:1rem;padding:clamp(1rem,3vw,2rem);margin:1rem 0}.axes{display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin:2rem 0}.axis{margin:0}.axis strong{display:block;font:1.65rem Georgia,serif;margin-top:.6rem}.good{border-top:5px solid #19846c}.bad{border-top:5px solid #c94f2e}.neutral{border-top:5px solid #d6a13d}dl{display:grid;grid-template-columns:minmax(9rem,.3fr) 1fr;gap:.65rem 1rem}dt{font-weight:800}dd{margin:0;overflow-wrap:anywhere}code{font-size:.82rem;overflow-wrap:anywhere}.warning{padding:1rem;border-radius:.7rem;background:#fff0ce;border:1px solid #dec17b}.records{display:grid;gap:.75rem}.record{display:block;color:inherit;text-decoration:none}.record:hover{border-color:#19846c}.submission-card{border-left:5px solid #19846c}.submission-card h3{font:1.5rem Georgia,serif;margin:.2rem 0 .7rem}.submission-card p{line-height:1.55}.actions{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem}.button{display:inline-block;padding:.75rem 1rem;border-radius:999px;background:#0f5552;color:white;text-decoration:none;font-weight:800}.button.secondary{background:#d96442}.muted{color:#60736f;font-size:.88rem}footer{font-size:.82rem;flex-wrap:wrap}@media(max-width:700px){.axes{grid-template-columns:1fr}dl{grid-template-columns:1fr;gap:.2rem}dd{margin-bottom:.8rem}header span{display:none}}`

function value(record: ResolvedRecord, key: string) { return (record.value as Record<string, unknown>)[key] }
function pageError(title: string, error: unknown, status = '確認できません') {
  const detail = error instanceof Error ? error.message : '不明なエラー'
  return layout(`${status}: ${title}`, detail, `<p class="eyebrow">SAFE FAILURE</p><h1>${escapeHtml(status)}</h1><div class="card bad"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(detail)}</p><p>到達不能や不明なエラーを「有効」として扱うことはありません。</p></div>`)
}

async function renderBounty(did: string, rkey: string) {
  const record = await getRecord(`at://${did}/app.shizuku.bounty/${rkey}`)
  const title = value(record, 'title')
  let inbox = ''
  try {
    const entries = await listBountySubmissions(record.uri, record.cid)
    const consistent = entries.filter((entry) => entry.state === 'consistent' && entry.submission)
    inbox = consistent.length
      ? `<div class="records">${consistent.map((entry) => { const submission = entry.submission!; const resultUri = String(submission.value.resultUri ?? '成果物URLなし'); const note = String(submission.value.note ?? '注記なし'); return `<article class="card submission-card"><p class="eyebrow">RECEIVED SUBMISSION</p><h3>${escapeHtml(resultUri)}</h3><p>${escapeHtml(note)}</p><p class="muted">Contributor: <code>${escapeHtml(entry.contributorDid)}</code></p><div class="actions"><a class="button" href="/s/${encodeURIComponent(entry.contributorDid!)}/${encodeURIComponent(parseAtUri(submission.uri).rkey)}">提出詳細を見る</a><a class="button secondary" href="/review?submission=${encodeURIComponent(submission.uri)}">この提出を審査する</a></div></article>` }).join('')}</div>`
      : '<div class="card"><p>受信済みの提出はまだありません。Contributorから届いた提出URLを審査画面で読み込み、受信箱へ保存するとここに表示されます。</p></div>'
  } catch (error) {
    inbox = `<div class="card bad"><p>受信済み提出を確認できませんでした: ${escapeHtml(error instanceof Error ? error.message : '取得失敗')}</p></div>`
  }
  return layout(String(title), String(value(record, 'description')), `<p class="eyebrow">SCIENCE CONTRIBUTION TASK</p><h1>${escapeHtml(title)}</h1><p class="lede">${escapeHtml(value(record, 'description'))}</p><div class="card"><dl><dt>称号</dt><dd>${escapeHtml(value(record, 'awardTitle'))}</dd><dt>タスク種別</dt><dd>${escapeHtml(taskType(value(record, 'taskType')))}</dd><dt>倫理審査</dt><dd>${escapeHtml(value(record, 'ethicsStatus'))}</dd><dt>Requester</dt><dd><code>${escapeHtml(did)}</code></dd><dt>AT-URI</dt><dd><code>${escapeHtml(record.uri)}</code></dd><dt>CID</dt><dd><code>${escapeHtml(record.cid)}</code></dd></dl><div class="actions"><a class="button" href="/submit?bounty=${encodeURIComponent(record.uri)}">この依頼へ成果を提出する</a></div></div><section><p class="eyebrow">REQUESTER INBOX</p><h2>受信済みの提出</h2><p class="muted">Requesterが提出URLを受け取り、StrongRefを検証して自分のPDSへ保存したものです。ネットワーク上の全提出一覧ではありません。</p>${inbox}</section><p class="warning">このURLを知っている人だけが依頼へ到達できます。提出の通知は自動ではないため、作成後の共有URLをRequesterへ送ってください。</p>`)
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

export async function renderPath(pathname: string): Promise<{ status: number; html: string }> {
  try {
    const url = new URL(pathname, 'https://shizuku.invalid')
    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    if (segments[0] === 'b' && segments.length === 3) return { status: 200, html: await renderBounty(segments[1], segments[2]) }
    if (segments[0] === 's' && segments.length === 3) return { status: 200, html: await renderSubmission(segments[1], segments[2]) }
    if (segments[0] === 'c' && segments.length === 3) return { status: 200, html: await renderCredential(segments[1], segments[2]) }
    if (segments[0] === 'u' && segments.length === 2) return { status: 200, html: await renderUser(segments[1]) }
    return { status: 404, html: pageError('ページ', new Error('対応する公開レコードページではありません'), '見つかりません') }
  } catch (error) { return { status: 502, html: pageError('PDSレコード', error) } }
}
// /MAGI
