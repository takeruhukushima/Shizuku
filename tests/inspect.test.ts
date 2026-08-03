// MAGI
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bountyUri = 'at://did:plc:requester/app.shizuku.bounty/3kbounty'
const cid = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const { getRecord, listRecords } = vi.hoisted(() => ({ getRecord: vi.fn(), listRecords: vi.fn() }))

vi.mock('@/resolve/records.js', () => ({ getRecord, listRecords }))

const { inspectBounty, listBountySubmissions } = await import('@/resolve/inspect.js')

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
// /MAGI
