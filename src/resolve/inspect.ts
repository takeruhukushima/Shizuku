// MAGI
import * as Bounty from '../lexicons/app/shizuku/bounty.defs.js'
import * as Submission from '../lexicons/app/shizuku/submission.defs.js'
import * as SubmissionRef from '../lexicons/app/shizuku/submissionRef.defs.js'
import * as Application from '../lexicons/app/shizuku/application.defs.js'
import { formatAtUri, parseAtUri } from './at-uri.js'
import { getRecord, listRecords } from './records.js'
import type { StrongRef } from './types.js'

function ref(value: unknown): StrongRef {
  if (!value || typeof value !== 'object') throw new Error('StrongRefがありません')
  const candidate = value as Record<string, unknown>
  if (typeof candidate.uri !== 'string' || typeof candidate.cid !== 'string') throw new Error('StrongRefが不正です')
  return { uri: candidate.uri, cid: candidate.cid }
}

export async function inspectBounty(uri: string) {
  const parsed = parseAtUri(uri)
  if (parsed.collection !== 'app.shizuku.bounty') throw new Error('bountyのAT-URIではありません')
  const bounty = await getRecord(uri)
  if (!Bounty.$safeValidate(bounty.value).success) throw new Error('bountyがLexiconに適合しません')
  return { bounty: { uri: formatAtUri(parsed), cid: bounty.cid, value: bounty.value } }
}

export type BountySubmissionEntry = {
  refUri: string
  receivedAt?: string
  state: 'consistent' | 'inconsistent' | 'unavailable'
  detail: string
  contributorDid?: string
  submission?: { uri: string; cid: string; value: Record<string, unknown> }
}

export async function listBountySubmissions(bountyUri: string, bountyCid: string): Promise<BountySubmissionEntry[]> {
  const bounty = parseAtUri(bountyUri)
  if (bounty.collection !== 'app.shizuku.bounty') throw new Error('bountyのAT-URIではありません')
  const refs = await listRecords(bounty.did, 'app.shizuku.submissionRef', 50)
  return Promise.all(refs.map(async (record): Promise<BountySubmissionEntry> => {
    const base = { refUri: record.uri, state: 'inconsistent' as const, detail: '受信参照が不正です' }
    const validation = SubmissionRef.$safeValidate(record.value)
    if (!validation.success) return base
    const value = record.value as Record<string, unknown>
    const bountyRef = ref(value.bounty)
    const submissionRef = ref(value.submission)
    const receivedAt = typeof value.receivedAt === 'string' ? value.receivedAt : undefined
    if (bountyRef.uri !== bountyUri || bountyRef.cid !== bountyCid) return { ...base, receivedAt, detail: '別の依頼を指す受信参照です' }
    try {
      const submission = await getRecord(submissionRef.uri)
      if (submission.cid !== submissionRef.cid) return { ...base, receivedAt, detail: '提出内容のCIDが受信時から変わっています' }
      if (!Submission.$safeValidate(submission.value).success) return { ...base, receivedAt, detail: '提出がLexiconに適合しません' }
      const submissionBounty = ref((submission.value as Record<string, unknown>).bounty)
      if (submissionBounty.uri !== bountyUri || submissionBounty.cid !== bountyCid) return { ...base, receivedAt, detail: '提出がこの依頼を参照していません' }
      return {
        refUri: record.uri,
        receivedAt,
        state: 'consistent',
        detail: '提出と依頼のStrongRefが整合しています',
        contributorDid: parseAtUri(submission.uri).did,
        submission: { uri: submission.uri, cid: submission.cid, value: submission.value as Record<string, unknown> },
      }
    } catch (error) {
      return { ...base, receivedAt, state: 'unavailable', detail: error instanceof Error ? error.message : '提出を取得できません' }
    }
  }))
}

// Verify a submission discovered from the index against a bounty. Unlike the
// submissionRef path there is no requester-saved CID to compare; we require the
// submission's own StrongRef to point at this exact bounty (uri + cid).
export async function verifyBountySubmission(bountyUri: string, bountyCid: string, submissionUri: string): Promise<BountySubmissionEntry> {
  const base = { refUri: submissionUri, state: 'inconsistent' as const, detail: '提出が不正です' }
  let parsed
  try { parsed = parseAtUri(submissionUri) } catch { return base }
  if (parsed.collection !== 'app.shizuku.submission') return base
  try {
    const submission = await getRecord(submissionUri)
    if (!Submission.$safeValidate(submission.value).success) return { ...base, detail: '提出がLexiconに適合しません' }
    const submissionBounty = ref((submission.value as Record<string, unknown>).bounty)
    if (submissionBounty.uri !== bountyUri || submissionBounty.cid !== bountyCid) return { ...base, detail: '提出がこの依頼を参照していません' }
    return {
      refUri: submissionUri,
      state: 'consistent',
      detail: '提出は依頼のStrongRefと整合しています',
      contributorDid: parsed.did,
      submission: { uri: submission.uri, cid: submission.cid, value: submission.value as Record<string, unknown> },
    }
  } catch (error) {
    return { ...base, state: 'unavailable', detail: error instanceof Error ? error.message : '提出を取得できません' }
  }
}

export type BountyApplicationEntry = {
  uri: string
  state: 'consistent' | 'inconsistent' | 'unavailable'
  detail: string
  applicantDid?: string
  message?: string
  createdAt?: string
}

// Verify an application discovered from the index against a bounty.
export async function verifyBountyApplication(bountyUri: string, applicationUri: string): Promise<BountyApplicationEntry> {
  const base = { uri: applicationUri, state: 'inconsistent' as const, detail: '応募が不正です' }
  let parsed
  try { parsed = parseAtUri(applicationUri) } catch { return base }
  if (parsed.collection !== 'app.shizuku.application') return base
  try {
    const record = await getRecord(applicationUri)
    if (!Application.$safeValidate(record.value).success) return { ...base, detail: '応募がLexiconに適合しません' }
    const value = record.value as Record<string, unknown>
    if (ref(value.bounty).uri !== bountyUri) return { ...base, detail: '別の依頼への応募です' }
    return {
      uri: applicationUri,
      state: 'consistent',
      detail: '応募は依頼を参照しています',
      applicantDid: parsed.did,
      message: typeof value.message === 'string' ? value.message : undefined,
      createdAt: typeof value.createdAt === 'string' ? value.createdAt : undefined,
    }
  } catch (error) {
    return { ...base, state: 'unavailable', detail: error instanceof Error ? error.message : '応募を取得できません' }
  }
}

export async function inspectSubmission(uri: string, requesterDid: string) {
  const parsed = parseAtUri(uri)
  if (parsed.collection !== 'app.shizuku.submission') throw new Error('submissionのAT-URIではありません')
  const submission = await getRecord(uri)
  if (!Submission.$safeValidate(submission.value).success) throw new Error('submissionがLexiconに適合しません')
  const bountyRef = ref((submission.value as Record<string, unknown>).bounty)
  const bountyUri = parseAtUri(bountyRef.uri)
  if (bountyUri.collection !== 'app.shizuku.bounty') throw new Error('参照先がbountyではありません')
  if (bountyUri.did !== requesterDid) throw new Error('他人の依頼への提出は承認できません')
  const bounty = await getRecord(bountyRef.uri)
  if (bounty.cid !== bountyRef.cid) throw new Error('依頼内容が提出後に変更されています')
  return {
    submission: { uri: formatAtUri(parsed), cid: submission.cid, value: submission.value },
    bounty: { uri: bounty.uri, cid: bounty.cid, value: bounty.value },
    subject: parsed.did,
  }
}
// /MAGI
