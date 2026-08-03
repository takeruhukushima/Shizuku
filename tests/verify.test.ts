// MAGI
import { beforeEach, describe, expect, it, vi } from 'vitest'

const cid = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const issuer = 'did:plc:issuer'
const subject = 'did:plc:contributor'
const credentialUri = `at://${issuer}/app.shizuku.credential/3kcredential`
const submissionUri = `at://${subject}/app.shizuku.submission/3ksubmission`
const bountyUri = `at://${issuer}/app.shizuku.bounty/3kbounty`

const { getRecord } = vi.hoisted(() => ({ getRecord: vi.fn() }))
vi.mock('@/resolve/records.js', async (original) => {
  const module = await original<typeof import('@/resolve/records.js')>()
  return { ...module, getRecord, resolveDid: vi.fn(async () => ({ id: issuer, alsoKnownAs: ['at://issuer.example'] })), resolveHandle: vi.fn(async () => issuer) }
})

const { RecordNotFoundError } = await import('@/resolve/records.js')
const { verifyCredential } = await import('@/resolve/verify.js')

function fixture(uri: string) {
  if (uri === credentialUri) return { uri, cid, value: { $type: 'app.shizuku.credential', subject, awardTitle: 'Open Data Contributor', bounty: { uri: bountyUri, cid }, submission: { uri: submissionUri, cid }, createdAt: '2026-08-03T00:00:00.000Z' } }
  if (uri.includes('/app.shizuku.revocation/')) throw new RecordNotFoundError(uri)
  if (uri === submissionUri) return { uri, cid, value: { $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid }, resultUri: 'https://example.com/result', createdAt: '2026-08-03T00:00:00.000Z' } }
  if (uri === bountyUri) return { uri, cid, value: { $type: 'app.shizuku.bounty', title: 'Extract data', description: 'Published aggregate data only', taskType: 'extraction', awardTitle: 'Open Data Contributor', ethicsStatus: 'notApplicable', createdAt: '2026-08-03T00:00:00.000Z' } }
  throw new Error('unreachable')
}

describe('credential evidence verification', () => {
  beforeEach(() => { getRecord.mockReset(); getRecord.mockImplementation(async (uri: string) => fixture(uri)) })

  it('keeps the three axes independent for a requester-issued valid chain', async () => {
    const result = await verifyCredential(credentialUri)
    expect(result.recordState).toBe('valid')
    expect(result.evidenceState).toBe('consistent')
    expect(result.issuerState).toBe('requester-issued')
  })

  it('does not report a missing submission as a consistent chain', async () => {
    getRecord.mockImplementation(async (uri: string) => {
      if (uri === submissionUri) throw new RecordNotFoundError(uri)
      return fixture(uri)
    })
    const result = await verifyCredential(credentialUri)
    expect(result.recordState).toBe('valid')
    expect(result.evidenceState).toBe('inconsistent')
  })

  it('detects a submission owned by someone other than the subject', async () => {
    const impostorUri = 'at://did:plc:impostor/app.shizuku.submission/3ksubmission'
    getRecord.mockImplementation(async (uri: string) => uri === impostorUri ? { ...fixture(submissionUri), uri: impostorUri } : fixture(uri))
    getRecord.mockImplementationOnce(async () => ({ ...fixture(credentialUri), value: { ...fixture(credentialUri).value, submission: { uri: impostorUri, cid } } }))
    const result = await verifyCredential(credentialUri)
    expect(result.evidenceState).toBe('inconsistent')
    expect(result.checks.find((check) => check.id === 'B6')?.ok).toBe(false)
  })
})
// /MAGI
