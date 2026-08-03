// MAGI
import { describe, expect, it } from 'vitest'
import type { OAuthSession } from '@atproto/oauth-client-browser'
import { createBounty } from '../src/app/records.js'

const did = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const cid = 'bafyreigx5xqv5h5kpcv4u3mkxgft6t5kj2m3xogw2n7m2h2bqv2q2xj2wa'

function recordingSession(requests: unknown[]): OAuthSession {
  return {
    sub: did,
    did,
    async fetchHandler(_pathname: string, init?: RequestInit) {
      requests.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify({
        uri: `at://${did}/app.shizuku.bounty/3mtestrecord`,
        cid,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    },
  } as unknown as OAuthSession
}

describe('record writes', () => {
  it('sends only defined Lexicon fields for a bounty', async () => {
    const requests: unknown[] = []
    await createBounty(recordingSession(requests), {
      title: '再現性を確認する',
      description: '公開データで解析結果を確認する',
      taskType: 'reproduction',
      awardTitle: 'Reproduction Contributor',
      estimate: '',
      sourceUris: [],
      ethicsStatus: 'notApplicable',
      irbNumber: '',
      closesAt: undefined,
      accepted: true,
    } as Parameters<typeof createBounty>[1] & { accepted: boolean })

    expect(requests).toHaveLength(1)
    const request = requests[0] as { record: Record<string, unknown> }
    expect(request.record).toMatchObject({
      $type: 'app.shizuku.bounty',
      title: '再現性を確認する',
      taskType: 'reproduction',
    })
    expect(request.record).not.toHaveProperty('accepted')
    expect(request.record).not.toHaveProperty('estimate')
    expect(request.record).not.toHaveProperty('sourceUris')
    expect(request.record).not.toHaveProperty('irbNumber')
    expect(request.record).not.toHaveProperty('closesAt')
  })
})
// /MAGI
