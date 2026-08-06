// MAGI
import { Client, type l } from '@atproto/lex'
import type { OAuthSession } from '@atproto/oauth-client-browser'
import * as Bounty from '../lexicons/app/shizuku/bounty.js'
import * as Submission from '../lexicons/app/shizuku/submission.js'
import * as SubmissionRef from '../lexicons/app/shizuku/submissionRef.js'
import * as Application from '../lexicons/app/shizuku/application.js'
import * as Credential from '../lexicons/app/shizuku/credential.js'
import * as Revocation from '../lexicons/app/shizuku/revocation.js'
import * as CredentialRef from '../lexicons/app/shizuku/credentialRef.js'
import type { Main as StrongRef } from '../lexicons/com/atproto/repo/strongRef.defs.js'
import { parseAtUri } from '../resolve/at-uri.js'

function clientFor(session: OAuthSession) { return new Client(session, { validateRequest: true }) }
function timestamp() { return new Date().toISOString() as l.DatetimeString }

export type CreatedRecord = { uri: string; cid: string }

export async function createBounty(session: OAuthSession, input: {
  title: string; description: string; taskType: string; awardTitle: string; estimate?: string;
  sourceUris?: string[]; ethicsStatus: 'notApplicable' | 'approved' | 'exempt'; irbNumber?: string; closesAt?: string;
}): Promise<CreatedRecord> {
  if (input.ethicsStatus === 'approved' && !input.irbNumber?.trim()) throw new Error('承認済みの場合はIRB番号が必要です')
  return clientFor(session).create(Bounty.main, {
    title: input.title,
    description: input.description,
    taskType: input.taskType,
    awardTitle: input.awardTitle,
    ethicsStatus: input.ethicsStatus,
    ...(input.estimate ? { estimate: input.estimate } : {}),
    ...(input.sourceUris?.length ? { sourceUris: input.sourceUris as l.UriString[] } : {}),
    ...(input.irbNumber ? { irbNumber: input.irbNumber } : {}),
    ...(input.closesAt ? { closesAt: input.closesAt as l.DatetimeString } : {}),
    createdAt: timestamp(),
  })
}

export async function createApplication(session: OAuthSession, input: {
  bounty: StrongRef; message?: string;
}): Promise<CreatedRecord> {
  if (parseAtUri(input.bounty.uri).did === session.sub) throw new Error('自分の依頼には応募できません')
  return clientFor(session).create(Application.main, {
    bounty: input.bounty,
    ...(input.message ? { message: input.message } : {}),
    createdAt: timestamp(),
  })
}

export async function createSubmission(session: OAuthSession, input: {
  bounty: StrongRef; resultUri: string; resultHash?: string; note?: string;
}): Promise<CreatedRecord> {
  const scheme = new URL(input.resultUri).protocol
  if (!['https:', 'doi:'].includes(scheme)) throw new Error('成果物URLはhttpsまたはdoiに限ります')
  if (input.resultHash && !/^[a-f0-9]{64}$/.test(input.resultHash)) throw new Error('SHA-256は64文字の16進小文字で入力してください')
  return clientFor(session).create(Submission.main, {
    bounty: input.bounty,
    resultUri: input.resultUri as l.UriString,
    ...(input.resultHash ? { resultHash: input.resultHash } : {}),
    ...(input.note ? { note: input.note } : {}),
    createdAt: timestamp(),
  })
}

export async function createCredential(session: OAuthSession, input: {
  subject: string; awardTitle: string; bounty: StrongRef; submission: StrongRef; statement?: string; expiresAt?: string;
}): Promise<CreatedRecord> {
  const bountyOwner = parseAtUri(input.bounty.uri).did
  if (bountyOwner !== session.sub) throw new Error('自分の依頼に対してのみ称号を発行できます')
  if (input.subject === session.sub) throw new Error('自分自身の提出に称号を発行することはできません')
  return clientFor(session).create(Credential.main, {
    subject: input.subject as l.DidString,
    awardTitle: input.awardTitle,
    bounty: input.bounty,
    submission: input.submission,
    ...(input.statement ? { statement: input.statement } : {}),
    ...(input.expiresAt ? { expiresAt: input.expiresAt as l.DatetimeString } : {}),
    createdAt: timestamp(),
  })
}

export async function saveSubmissionRef(session: OAuthSession, input: {
  bounty: StrongRef; submission: StrongRef;
}): Promise<CreatedRecord> {
  if (parseAtUri(input.bounty.uri).did !== session.sub) throw new Error('自分の依頼への提出だけを受信箱に保存できます')
  if (parseAtUri(input.submission.uri).did === session.sub) throw new Error('自分自身の提出は受信箱に保存できません')
  return clientFor(session).create(SubmissionRef.main, {
    bounty: input.bounty,
    submission: input.submission,
    receivedAt: timestamp(),
  })
}

export async function revokeCredential(session: OAuthSession, input: {
  credential: StrongRef; reason: 'misconduct' | 'requestedByRequester' | 'issuedInError' | 'expired' | 'other'; note?: string;
}): Promise<CreatedRecord> {
  const parsed = parseAtUri(input.credential.uri)
  if (parsed.did !== session.sub) throw new Error('自分が発行した称号のみ取り消せます')
  return clientFor(session).create(Revocation.main, {
    credential: input.credential,
    reason: input.reason,
    ...(input.note ? { note: input.note } : {}),
    createdAt: timestamp(),
  }, { rkey: parsed.rkey })
}

export async function deleteBounty(session: OAuthSession, rkey: string): Promise<void> {
  // 依頼（bounty）の取り消しは自分のPDSから当該レコードを削除する。
  // 称号のような追記型revocationは持たない（依頼にはrevocation lexiconが無い）。
  // 既に共有済みのURLや他者のコピーは回収できない点はUI側で明示する。
  await clientFor(session).delete(Bounty.main, { rkey })
}

export async function receiveCredential(session: OAuthSession, credential: StrongRef, subject: string): Promise<CreatedRecord> {
  if (subject !== session.sub) throw new Error('この称号のsubjectはログイン中のDIDではありません')
  return clientFor(session).create(CredentialRef.main, { credential, createdAt: timestamp() })
}

export async function listMine(session: OAuthSession) {
  const client = clientFor(session)
  const [bounties, submissions, submissionRefs, applications, credentials, refs] = await Promise.all([
    client.list(Bounty.main, { repo: session.sub, limit: 50 }),
    client.list(Submission.main, { repo: session.sub, limit: 50 }),
    client.list(SubmissionRef.main, { repo: session.sub, limit: 50 }),
    client.list(Application.main, { repo: session.sub, limit: 50 }),
    client.list(Credential.main, { repo: session.sub, limit: 50 }),
    client.list(CredentialRef.main, { repo: session.sub, limit: 50 }),
  ])
  return { bounties: bounties.records, submissions: submissions.records, submissionRefs: submissionRefs.records, applications: applications.records, credentials: credentials.records, refs: refs.records }
}
// /MAGI
