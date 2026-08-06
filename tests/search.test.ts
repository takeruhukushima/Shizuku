// MAGI
import { describe, expect, it } from 'vitest'
import { buildBountySearch, mapBountyRow } from '../worker/queries-core.js'
import type { SearchQuery } from '@/ssr/render.js'

const NOW = '2026-08-06T00:00:00.000Z'
const base: SearchQuery = { status: 'open', limit: 20, offset: 0 }

describe('buildBountySearch', () => {
  it('defaults to open bounties ordered by recency', () => {
    const { count, list } = buildBountySearch(base, NOW)
    expect(list.sql).toContain('ORDER BY b.created_at DESC')
    expect(list.sql).not.toContain('bounties_fts')
    expect(list.sql).toContain('(b.closes_at IS NULL OR b.closes_at > ?)')
    expect(list.binds).toEqual([NOW, 20, 0])
    expect(count.binds).toEqual([NOW])
  })

  it('joins FTS and ranks when a query is present, quoting the term', () => {
    const { list } = buildBountySearch({ ...base, q: '再解析' }, NOW)
    expect(list.sql).toContain('JOIN bounties_fts f ON b.rowid = f.rowid')
    expect(list.sql).toContain('bounties_fts MATCH ?')
    expect(list.sql).toContain('ORDER BY rank')
    expect(list.binds[0]).toBe('"再解析"')
  })

  it('escapes embedded quotes in the FTS phrase', () => {
    const { list } = buildBountySearch({ ...base, q: 'a"b' }, NOW)
    expect(list.binds[0]).toBe('"a""b"')
  })

  it('filters by task type and closed status', () => {
    const { list } = buildBountySearch({ ...base, taskType: 'reproduction', status: 'closed' }, NOW)
    expect(list.sql).toContain('b.task_type = ?')
    expect(list.sql).toContain('(b.closes_at IS NOT NULL AND b.closes_at <= ?)')
    expect(list.binds).toEqual(['reproduction', NOW, 20, 0])
  })

  it('omits the closes filter and WHERE clause when status is all', () => {
    const { list } = buildBountySearch({ ...base, status: 'all' }, NOW)
    expect(list.sql).not.toContain('WHERE')
    expect(list.sql).not.toContain('closes_at >')
    expect(list.binds).toEqual([20, 0])
  })

  it('maps a D1 row to a list item', () => {
    expect(mapBountyRow({ uri: 'u', did: 'd', title: 't', description: 'x', task_type: 'review', award_title: 'A', closes_at: null, created_at: NOW }))
      .toEqual({ uri: 'u', did: 'd', title: 't', description: 'x', taskType: 'review', awardTitle: 'A', closesAt: null, createdAt: NOW })
  })
})
// /MAGI
