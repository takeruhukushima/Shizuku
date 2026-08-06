// MAGI
// Pure SQL builders + row mappers for the discovery index. No Cloudflare bindings,
// so they can be unit-tested from the app/test project. Execution lives in queries.ts.

import type { BountyListItem, SearchQuery } from '../src/ssr/render.js'

export type SqlStatement = { sql: string; binds: Array<string | number> }

export type BountyRow = {
  uri: string; did: string; title: string; description: string
  task_type: string; award_title: string; closes_at: string | null; created_at: string | null
}

// trigram FTS: quote the whole query as a phrase and escape embedded quotes so a
// user string can never inject FTS5 operators.
function ftsMatch(q: string): string {
  return `"${q.replace(/"/g, '""')}"`
}

function squish(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim()
}

export function buildBountySearch(query: SearchQuery, now: string): { count: SqlStatement; list: SqlStatement } {
  const wheres: string[] = []
  const binds: Array<string | number> = []
  let from = 'FROM bounties b'
  let order = 'ORDER BY b.created_at DESC'
  if (query.q) {
    from += ' JOIN bounties_fts f ON b.rowid = f.rowid'
    wheres.push('bounties_fts MATCH ?')
    binds.push(ftsMatch(query.q))
    order = 'ORDER BY rank'
  }
  if (query.taskType) {
    wheres.push('b.task_type = ?')
    binds.push(query.taskType)
  }
  if (query.status === 'open') {
    wheres.push('(b.closes_at IS NULL OR b.closes_at > ?)')
    binds.push(now)
  } else if (query.status === 'closed') {
    wheres.push('(b.closes_at IS NOT NULL AND b.closes_at <= ?)')
    binds.push(now)
  }
  const where = wheres.length ? `WHERE ${wheres.join(' AND ')}` : ''
  return {
    count: { sql: squish(`SELECT COUNT(*) AS n ${from} ${where}`), binds: [...binds] },
    list: {
      sql: squish(`SELECT b.uri, b.did, b.title, b.description, b.task_type, b.award_title, b.closes_at, b.created_at ${from} ${where} ${order} LIMIT ? OFFSET ?`),
      binds: [...binds, query.limit, query.offset],
    },
  }
}

export function mapBountyRow(row: BountyRow): BountyListItem {
  return {
    uri: row.uri, did: row.did, title: row.title, description: row.description,
    taskType: row.task_type, awardTitle: row.award_title, closesAt: row.closes_at, createdAt: row.created_at,
  }
}
// /MAGI
