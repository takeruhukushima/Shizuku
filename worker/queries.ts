// MAGI
// D1-backed reads for the discovery index. These return unverified hints; callers
// that show records to users re-fetch and verify them live.

import type { BountyListItem, SearchQuery } from '../src/ssr/render.js'
import { buildBountySearch, mapBountyRow, type BountyRow } from './queries-core.js'

export async function searchBounties(db: D1Database, query: SearchQuery): Promise<{ items: BountyListItem[]; total: number }> {
  const { count, list } = buildBountySearch(query, new Date().toISOString())
  const countRow = await db.prepare(count.sql).bind(...count.binds).first<{ n: number }>()
  const rows = await db.prepare(list.sql).bind(...list.binds).all<BountyRow>()
  return { items: (rows.results ?? []).map(mapBountyRow), total: countRow?.n ?? 0 }
}

export async function indexedSubmissionUris(db: D1Database, bountyUri: string): Promise<string[]> {
  const rows = await db.prepare('SELECT submission_uri FROM submissions WHERE bounty_uri = ? ORDER BY created_at DESC LIMIT 50')
    .bind(bountyUri).all<{ submission_uri: string }>()
  return (rows.results ?? []).map((row) => row.submission_uri)
}

export async function indexedApplicationUris(db: D1Database, bountyUri: string): Promise<string[]> {
  const rows = await db.prepare('SELECT uri FROM applications WHERE bounty_uri = ? ORDER BY created_at DESC LIMIT 50')
    .bind(bountyUri).all<{ uri: string }>()
  return (rows.results ?? []).map((row) => row.uri)
}
// /MAGI
