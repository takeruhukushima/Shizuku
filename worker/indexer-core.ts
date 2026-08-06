// MAGI
// Pure, runtime-agnostic Jetstream event mapping. No Cloudflare bindings here so
// it can be unit-tested from the DOM-typed app/test project. The D1 side lives in
// worker/indexer.ts.

export const JETSTREAM_HOST = 'jetstream2.us-east.bsky.network'
export const WANTED = ['app.shizuku.bounty', 'app.shizuku.submission', 'app.shizuku.application', 'app.shizuku.credential']
export const CURSOR_KEY = 'jetstream_cursor'

export type JetstreamEvent = {
  did?: string
  time_us?: number
  kind?: string
  commit?: {
    operation?: 'create' | 'update' | 'delete'
    collection?: string
    rkey?: string
    cid?: string
    record?: Record<string, unknown>
  }
}

export type IndexMutation =
  | { kind: 'upsert'; table: 'bounties'; row: Record<string, string | null> }
  | { kind: 'upsert'; table: 'submissions'; row: Record<string, string | null> }
  | { kind: 'upsert'; table: 'applications'; row: Record<string, string | null> }
  | { kind: 'upsert'; table: 'credentials'; row: Record<string, string | null> }
  | { kind: 'delete'; table: string; column: string; uri: string }

const DELETE_TARGET: Record<string, { table: string; column: string }> = {
  'app.shizuku.bounty': { table: 'bounties', column: 'uri' },
  'app.shizuku.submission': { table: 'submissions', column: 'submission_uri' },
  'app.shizuku.application': { table: 'applications', column: 'uri' },
  'app.shizuku.credential': { table: 'credentials', column: 'uri' },
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function refUri(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const uri = (value as Record<string, unknown>).uri
  return typeof uri === 'string' ? uri : null
}

/** Pure: turn one Jetstream commit event into a single D1 mutation, or null. */
export function mapCommit(event: JetstreamEvent, indexedAt: string): IndexMutation | null {
  if (event.kind !== 'commit' || !event.commit || !event.did) return null
  const { operation, collection, rkey, cid, record } = event.commit
  if (!collection || !rkey || !WANTED.includes(collection)) return null
  const uri = `at://${event.did}/${collection}/${rkey}`

  if (operation === 'delete') {
    const target = DELETE_TARGET[collection]
    return target ? { kind: 'delete', table: target.table, column: target.column, uri } : null
  }
  if (operation !== 'create' && operation !== 'update') return null
  if (!cid || !record) return null

  if (collection === 'app.shizuku.bounty') {
    return { kind: 'upsert', table: 'bounties', row: {
      uri, did: event.did, rkey, cid,
      title: str(record.title) ?? '',
      description: str(record.description) ?? '',
      task_type: str(record.taskType) ?? 'other',
      ethics_status: str(record.ethicsStatus) ?? 'notApplicable',
      award_title: str(record.awardTitle) ?? '',
      closes_at: str(record.closesAt),
      created_at: str(record.createdAt),
      indexed_at: indexedAt,
    } }
  }
  if (collection === 'app.shizuku.submission') {
    const bountyUri = refUri(record.bounty)
    if (!bountyUri) return null
    return { kind: 'upsert', table: 'submissions', row: {
      submission_uri: uri, bounty_uri: bountyUri, submission_cid: cid,
      contributor_did: event.did, created_at: str(record.createdAt), indexed_at: indexedAt,
    } }
  }
  if (collection === 'app.shizuku.application') {
    const bountyUri = refUri(record.bounty)
    if (!bountyUri) return null
    return { kind: 'upsert', table: 'applications', row: {
      uri, bounty_uri: bountyUri, applicant_did: event.did,
      message: str(record.message), created_at: str(record.createdAt), indexed_at: indexedAt,
    } }
  }
  // app.shizuku.credential
  const subject = str(record.subject)
  if (!subject) return null
  return { kind: 'upsert', table: 'credentials', row: {
    uri, issuer_did: event.did, subject_did: subject, bounty_uri: refUri(record.bounty),
    award_title: str(record.awardTitle) ?? '', created_at: str(record.createdAt), indexed_at: indexedAt,
  } }
}

/** SQL for one mutation, as a parameterized statement + bindings. */
export function statementFor(mutation: IndexMutation): { sql: string; bindings: Array<string | null> } {
  if (mutation.kind === 'delete') {
    return { sql: `DELETE FROM ${mutation.table} WHERE ${mutation.column} = ?`, bindings: [mutation.uri] }
  }
  const columns = Object.keys(mutation.row)
  const placeholders = columns.map(() => '?').join(', ')
  const updates = columns.map((column) => `${column} = excluded.${column}`).join(', ')
  const key = mutation.table === 'submissions' ? 'submission_uri' : 'uri'
  const sql = `INSERT INTO ${mutation.table} (${columns.join(', ')}) VALUES (${placeholders})`
    + ` ON CONFLICT(${key}) DO UPDATE SET ${updates}`
  return { sql, bindings: columns.map((column) => mutation.row[column]) }
}
// /MAGI
