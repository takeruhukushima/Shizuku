// MAGI
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bountyUri = 'at://did:plc:req/app.shizuku.bounty/3kb'
const submissionUri = 'at://did:plc:contrib/app.shizuku.submission/3ks'
const applicationUri = 'at://did:plc:applicant/app.shizuku.application/3ka'
const cid = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const otherCid = 'bafyreib7f3xg3n2r5oq2m4k6l7p8s9t0u1v2w3x4y5z6a7b8c9d0e1f2g3'

const { getRecord, listRecords } = vi.hoisted(() => ({ getRecord: vi.fn(), listRecords: vi.fn() }))
vi.mock('@/resolve/records.js', () => ({ getRecord, listRecords, resolveHandle: vi.fn() }))

const { renderPath } = await import('@/ssr/render.js')

describe('renderBounty with the discovery index', () => {
  beforeEach(() => {
    listRecords.mockResolvedValue([]) // no requester-saved submissionRefs
    getRecord.mockImplementation(async (uri: string) => {
      if (uri === bountyUri) return { uri: bountyUri, cid, value: { $type: 'app.shizuku.bounty', title: '再解析依頼', description: '再現する', taskType: 'reproduction', awardTitle: 'Repro', ethicsStatus: 'notApplicable', createdAt: '2026-08-06T00:00:00.000Z' } }
      if (uri === submissionUri) return { uri: submissionUri, cid: 'bafysub', value: { $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid }, resultUri: 'https://example.com/result', note: '再現できました', createdAt: '2026-08-06T00:00:00.000Z' } }
      if (uri === applicationUri) return { uri: applicationUri, cid: 'bafyapp', value: { $type: 'app.shizuku.application', bounty: { uri: bountyUri, cid }, message: '担当します', createdAt: '2026-08-06T00:00:00.000Z' } }
      throw new Error(`unexpected ${uri}`)
    })
  })

  it('shows index-discovered, live-verified submissions and applicants', async () => {
    const { status, html } = await renderPath('/b/did:plc:req/3kb', {
      indexedSubmissionUris: async () => [submissionUri],
      indexedApplicationUris: async () => [applicationUri],
    })
    expect(status).toBe(200)
    expect(html).toContain('再解析依頼')
    expect(html).toContain('did:plc:contrib') // submission contributor
    expect(html).toContain('https://example.com/result')
    expect(html).toContain('did:plc:applicant') // applicant
    expect(html).toContain('担当します') // application message
  })

  it('drops discovered records that fail live verification', async () => {
    getRecord.mockImplementation(async (uri: string) => {
      if (uri === bountyUri) return { uri: bountyUri, cid, value: { $type: 'app.shizuku.bounty', title: '再解析依頼', description: '再現する', taskType: 'reproduction', awardTitle: 'Repro', ethicsStatus: 'notApplicable', createdAt: '2026-08-06T00:00:00.000Z' } }
      // submission references a different bounty CID -> must be dropped
      if (uri === submissionUri) return { uri: submissionUri, cid: 'bafysub', value: { $type: 'app.shizuku.submission', bounty: { uri: bountyUri, cid: otherCid }, resultUri: 'https://example.com/result', createdAt: '2026-08-06T00:00:00.000Z' } }
      throw new Error(`unexpected ${uri}`)
    })
    const { html } = await renderPath('/b/did:plc:req/3kb', { indexedSubmissionUris: async () => [submissionUri] })
    expect(html).not.toContain('https://example.com/result')
    expect(html).toContain('この依頼への提出はまだありません')
  })
})
// /MAGI
