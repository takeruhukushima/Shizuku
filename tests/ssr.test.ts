// MAGI
import { describe, expect, it } from 'vitest'
import { escapeHtml, renderRequests, type BountyListItem, type SearchQuery } from '@/ssr/render.js'

describe('SSR output escaping', () => {
  it('renders record strings as text, never HTML', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)> & "quoted"')).toBe('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quoted&quot;')
  })
})

describe('renderRequests', () => {
  const item: BountyListItem = {
    uri: 'at://did:plc:req/app.shizuku.bounty/3kb', did: 'did:plc:req',
    title: '公開データの再解析', description: '集計値から結果を再現する',
    taskType: 'reproduction', awardTitle: 'Reproduction Contributor', closesAt: null, createdAt: '2026-08-06T00:00:00.000Z',
  }

  it('renders indexed bounties as cards linking to the detail page', async () => {
    const html = await renderRequests(new URL('https://shizuku.example/requests?q=再解析'), {
      searchBounties: async (query: SearchQuery) => { expect(query.q).toBe('再解析'); return { items: [item], total: 1 } },
    })
    expect(html).toContain('公開データの再解析')
    expect(html).toContain('再現性確認')
    expect(html).toContain('/b/did%3Aplc%3Areq/3kb')
    expect(html).toContain('1件中 1–1件を表示')
    expect(html).toContain('閲覧にログインは必要ありません')
    expect(html).toContain('minlength="3"')
  })

  it('escapes a malicious indexed title', async () => {
    const html = await renderRequests(new URL('https://shizuku.example/requests'), {
      searchBounties: async () => ({ items: [{ ...item, title: '<script>alert(1)</script>' }], total: 1 }),
    })
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('shows a notice when the index is unavailable', async () => {
    const html = await renderRequests(new URL('https://shizuku.example/requests'), {})
    expect(html).toContain('現在、依頼の検索一覧を読み込めません')
  })
})
// /MAGI
