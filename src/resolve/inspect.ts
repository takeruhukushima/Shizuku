// MAGI
import * as Bounty from '../lexicons/app/shizuku/bounty.defs.js'
import * as Submission from '../lexicons/app/shizuku/submission.defs.js'
import { formatAtUri, parseAtUri } from './at-uri.js'
import { getRecord } from './records.js'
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
