// MAGI
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bountyUri = 'at://did:plc:requester/app.shizuku.bounty/3kbounty'
const cid = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const { getRecord } = vi.hoisted(() => ({ getRecord: vi.fn() }))

vi.mock('@/resolve/records.js', () => ({ getRecord }))

const { inspectBounty } = await import('@/resolve/inspect.js')

describe('bounty inspection', () => {
  beforeEach(() => {
    getRecord.mockReset()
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
})
// /MAGI
