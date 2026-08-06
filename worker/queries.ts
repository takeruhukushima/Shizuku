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
// /MAGI
