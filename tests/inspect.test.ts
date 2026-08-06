// MAGI
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bountyUri = 'at://did:plc:requester/app.shizuku.bounty/3kbounty'
const cid = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const { getRecord, listRecords } = vi.hoisted(() => ({ getRecord: vi.fn(), listRecords: vi.fn() }))

vi.mock('@/resolve/records.js', () => ({ getRecord, listRecords }))

const { inspectBounty, listBountySubmissions, verifyBountySubmission, verifyBountyApplication } = await import('@/resolve/inspect.js')

describe('bounty inspection', () => {
  beforeEach(() => {
    getRecord.mockReset()
    listRecords.mockReset()
    getRecord.mockResolvedValue({
      uri: bountyUri,
      cid,
      value: {
        $type: 'app.shizuku.bounty',
        title: '公開データを再解析する',
        description: '集計済みデータから結果を再現する',
        taskType: 'reproduction',
        awardTitle: 'Reproduction Contributor',
        sourceUris: ['https://example.com/data'],
        ethicsStatus: 'notApplicable',
        createdAt: '2026-08-03T00:00:00.000Z',
      },
    })
  })

  it('returns a validated record and its CID for submission', async () => {
    await expect(inspectBounty(bountyUri)).resolves.toMatchObject({
      bounty: { uri: bountyUri, cid, value: { title: '公開データを再解析する' } },
    })
  })

  it('rejects a non-bounty collection before fetching', async () => {
    await expect(inspectBounty('at://did:plc:requester/app.shizuku.submission/3krecord')).rejects.toThrow('bountyのAT-URIではありません')
    expect(getRecord).not.toHaveBeenCalled()
  })

  it('rejects a record that does not match the bounty Lexicon', async () => {
    getRecord.mockResolvedValue({ uri: bountyUri, cid, value: { $type: 'app.shizuku.bounty', title: '不足' } })
    await expect(inspectBounty(bountyUri)).rejects.toThrow('bountyがLexiconに適合しません')
  })

  it('lists only requester-received submissions with a consistent StrongRef chain', async () => {
    const submissionUri = 'at://did:plc:contributor/app.shizuku.submission/3ksubmission'
    listRecords.mockResolvedValue([{
      uri: 'at://did:plc:requester/app.shizuku.submissionRef/3kref',
      cid,
      value: { $type: 'app.shizuku.submissionRef', bounty: { uri: bountyUri, cid }, submission: { uri: submissionUri, cid }, receivedAt: '2026-08-03T01:00:00.000Z' },
    }])
    getRecord.mockResolvedValue({
      uri: submissionUri,
      cid,
      value: { $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid }, resultUri: 'https://example.com/result', note: '再現できました', createdAt: '2026-08-03T00:30:00.000Z' },
    })

    await expect(listBountySubmissions(bountyUri, cid)).resolves.toMatchObject([{
      state: 'consistent', contributorDid: 'did:plc:contributor', submission: { uri: submissionUri },
    }])
  })
})

describe('verifyBountySubmission (index discovery)', () => {
  const submissionUri = 'at://did:plc:contributor/app.shizuku.submission/3ksub'
  beforeEach(() => { getRecord.mockReset() })

  it('accepts a submission whose StrongRef points at this bounty', async () => {
    getRecord.mockResolvedValue({ uri: submissionUri, cid: 'bafysub', value: {
      $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid }, resultUri: 'https://example.com/r', createdAt: '2026-08-06T00:00:00.000Z',
    } })
    await expect(verifyBountySubmission(bountyUri, cid, submissionUri)).resolves.toMatchObject({
      state: 'consistent', contributorDid: 'did:plc:contributor', submission: { uri: submissionUri },
    })
  })

  it('rejects a submission that references a different bounty CID', async () => {
    getRecord.mockResolvedValue({ uri: submissionUri, cid: 'bafysub', value: {
      $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid: 'bafyOTHER' }, resultUri: 'https://example.com/r', createdAt: '2026-08-06T00:00:00.000Z',
    } })
    await expect(verifyBountySubmission(bountyUri, cid, submissionUri)).resolves.toMatchObject({ state: 'inconsistent' })
  })

  it('rejects a non-submission URI before fetching', async () => {
    await expect(verifyBountySubmission(bountyUri, cid, bountyUri)).resolves.toMatchObject({ state: 'inconsistent' })
    expect(getRecord).not.toHaveBeenCalled()
  })
})

describe('verifyBountyApplication (index discovery)', () => {
  const applicationUri = 'at://did:plc:applicant/app.shizuku.application/3kapp'
  beforeEach(() => { getRecord.mockReset() })

  it('accepts an application referencing this bounty and exposes applicant + message', async () => {
    getRecord.mockResolvedValue({ uri: applicationUri, cid: 'bafyapp', value: {
      $type: 'app.shizuku.application', bounty: { uri: bountyUri, cid }, message: '担当したいです', createdAt: '2026-08-06T00:00:00.000Z',
    } })
    await expect(verifyBountyApplication(bountyUri, applicationUri)).resolves.toMatchObject({
      state: 'consistent', applicantDid: 'did:plc:applicant', message: '担当したいです',
    })
  })

  it('rejects an application for a different bounty', async () => {
    getRecord.mockResolvedValue({ uri: applicationUri, cid: 'bafyapp', value: {
      $type: 'app.shizuku.application', bounty: { uri: 'at://did:plc:other/app.shizuku.bounty/x', cid }, createdAt: '2026-08-06T00:00:00.000Z',
    } })
    await expect(verifyBountyApplication(bountyUri, applicationUri)).resolves.toMatchObject({ state: 'inconsistent' })
  })
})
// /MAGI
