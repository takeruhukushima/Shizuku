// MAGI
import policy from '../../issuer-policy.json'
import * as Credential from '../lexicons/app/shizuku/credential.defs.js'
import * as Submission from '../lexicons/app/shizuku/submission.defs.js'
import * as Bounty from '../lexicons/app/shizuku/bounty.defs.js'
import * as Revocation from '../lexicons/app/shizuku/revocation.defs.js'
import { formatAtUri, parseAtUri } from './at-uri.js'
import { getRecord, RecordNotFoundError, resolveDid, resolveHandle } from './records.js'
import type { StrongRef, VerificationResult } from './types.js'

function strongRef(value: unknown): StrongRef | undefined {
  if (!value || typeof value !== 'object') return undefined
  const entry = value as Record<string, unknown>
  return typeof entry.uri === 'string' && typeof entry.cid === 'string' ? { uri: entry.uri, cid: entry.cid } : undefined
}

function add(result: VerificationResult, id: string, ok: boolean, detail: string) {
  result.checks.push({ id, ok, detail })
  return ok
}

export async function verifyCredential(uri: string): Promise<VerificationResult> {
  const parsed = parseAtUri(uri)
  if (parsed.collection !== 'app.shizuku.credential') throw new Error('称号のAT-URIではありません')
  const result: VerificationResult = {
    credentialUri: formatAtUri(parsed), recordState: 'unavailable', evidenceState: 'unavailable',
    issuerState: 'not-evaluated', issuerDid: parsed.did, didMethod: parsed.did.split(':')[1] ?? 'unknown', checks: [],
  }

  let credentialRecord
  try { credentialRecord = await getRecord(uri) }
  catch (error) {
    result.recordState = error instanceof RecordNotFoundError ? 'not-found' : 'unavailable'
    add(result, 'A2', false, error instanceof Error ? error.message : '取得失敗')
    return result
  }
  const credentialValidation = Credential.$safeValidate(credentialRecord.value)
  if (!credentialValidation.success) {
    add(result, 'A3', false, 'credentialがLexiconに適合しません')
    result.recordState = 'unavailable'
    return result
  }
  result.credential = credentialRecord.value
  result.credentialCid = credentialRecord.cid
  result.recordState = 'valid'
  add(result, 'A2-A3', true, 'credentialを直接取得しLexicon検証に合格')

  const credential = credentialRecord.value as Record<string, unknown>
  const expiresAt = typeof credential.expiresAt === 'string' ? Date.parse(credential.expiresAt) : undefined
  if (expiresAt !== undefined && Number.isFinite(expiresAt) && expiresAt <= Date.now()) result.recordState = 'expired'

  const revocationUri = `at://${parsed.did}/app.shizuku.revocation/${parsed.rkey}`
  try {
    const revocation = await getRecord(revocationUri)
    result.revocation = revocation.value
    const validation = Revocation.$safeValidate(revocation.value)
    const ref = strongRef((revocation.value as Record<string, unknown>).credential)
    if (!validation.success || ref?.uri !== result.credentialUri) {
      result.recordState = 'revoked-or-inconsistent'
      add(result, 'A4', false, '失効レコードのURIが称号と一致しません')
    } else {
      result.recordState = ref.cid === credentialRecord.cid ? 'revoked' : 'revoked-or-inconsistent'
      add(result, 'A4', false, ref.cid === credentialRecord.cid ? '取り消し済み' : '失効またはCID不整合')
    }
  } catch (error) {
    if (error instanceof RecordNotFoundError) add(result, 'A4', true, '明示的なRecordNotFound: 未取消')
    else {
      result.recordState = 'unavailable'
      add(result, 'A4', false, '失効状態を確認できません')
    }
  }

  const submissionRef = strongRef(credential.submission)
  const bountyRef = strongRef(credential.bounty)
  try {
    if (!submissionRef || parseAtUri(submissionRef.uri).collection !== 'app.shizuku.submission') throw new Error('submission参照のcollectionが不正です')
    if (!bountyRef || parseAtUri(bountyRef.uri).collection !== 'app.shizuku.bounty') throw new Error('bounty参照のcollectionが不正です')
    const [submissionRecord, bountyRecord] = await Promise.all([getRecord(submissionRef.uri), getRecord(bountyRef.uri)])
    result.submission = submissionRecord.value
    result.bounty = bountyRecord.value
    let consistent = true
    consistent = add(result, 'B2', submissionRecord.cid === submissionRef.cid, 'submissionのStrongRef CID') && consistent
    consistent = add(result, 'B4', bountyRecord.cid === bountyRef.cid, 'bountyのStrongRef CID') && consistent
    consistent = add(result, 'B7-submission', Submission.$safeValidate(submissionRecord.value).success, 'submissionのLexicon') && consistent
    consistent = add(result, 'B7-bounty', Bounty.$safeValidate(bountyRecord.value).success, 'bountyのLexicon') && consistent
    const submissionBounty = strongRef((submissionRecord.value as Record<string, unknown>).bounty)
    consistent = add(result, 'B5', submissionBounty?.uri === bountyRef.uri, 'submissionとcredentialが同じbountyを参照') && consistent
    consistent = add(result, 'B6', parseAtUri(submissionRecord.uri).did === credential.subject, 'subjectがsubmission所有者と一致') && consistent
    result.evidenceState = consistent ? 'consistent' : 'inconsistent'
  } catch (error) {
    result.evidenceState = error instanceof RecordNotFoundError ? 'inconsistent' : 'unavailable'
    add(result, 'B', false, error instanceof Error ? error.message : '証拠を取得できません')
  }

  try {
    const didDocument = await resolveDid(parsed.did)
    const handle = didDocument.alsoKnownAs?.find((value) => value.startsWith('at://'))?.slice(5)
    if (handle) {
      result.issuerHandle = handle
      const resolved = await resolveHandle(handle)
      add(result, 'C2', resolved === parsed.did, 'ハンドルとDIDの相互解決')
    } else add(result, 'C2', false, 'ハンドルが見つかりません')
    const bountyOwner = bountyRef ? parseAtUri(bountyRef.uri).did : undefined
    if (bountyOwner === parsed.did) result.issuerState = 'requester-issued'
    else result.issuerState = (policy.trustedIssuers as string[]).includes(parsed.did) ? 'trusted' : 'untrusted'
    add(result, 'C1-C3', true, result.issuerState)
  } catch {
    result.issuerState = 'not-evaluated'
    add(result, 'C', false, '発行者を評価できません')
  }
  return result
}
// /MAGI
