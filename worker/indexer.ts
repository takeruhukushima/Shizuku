// MAGI
// Jetstream drain: a Cron-triggered worker connects to the filtered firehose,
// records app.shizuku.* commits into D1, advances a cursor, and disconnects.
// No always-on connection, so it stays within the Cloudflare free tier.
//
// The index is a DISCOVERY HINT only. Rows carry unverified record fields as
// authored; anything shown to a user is re-fetched and verified live elsewhere.

import type { Env } from './index.js'
import { CURSOR_KEY, JETSTREAM_HOST, WANTED, mapCommit, statementFor, type IndexMutation, type JetstreamEvent } from './indexer-core.js'

const DRAIN_MS = 20_000
const IDLE_MS = 2_500

function toStatement(db: D1Database, mutation: IndexMutation): D1PreparedStatement {
  const { sql, bindings } = statementFor(mutation)
  return db.prepare(sql).bind(...bindings)
}

/** Drain the filtered Jetstream once, persist mutations + cursor, then disconnect. */
export async function runIndexer(env: Env, now: () => string = () => new Date().toISOString()): Promise<{ processed: number; cursor: number | null }> {
  const cursorRow = await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind(CURSOR_KEY).first<{ value: string }>()
  const cursor = cursorRow?.value

  const url = new URL(`https://${JETSTREAM_HOST}/subscribe`)
  for (const collection of WANTED) url.searchParams.append('wantedCollections', collection)
  if (cursor) url.searchParams.set('cursor', cursor)

  const response = await fetch(url, { headers: { Upgrade: 'websocket' } })
  const ws = response.webSocket
  if (!ws) throw new Error('Jetstreamへのwebsocket接続に失敗しました')
  ws.accept()

  const mutations: IndexMutation[] = []
  let maxTimeUs = cursor ? Number(cursor) : 0

  await new Promise<void>((resolve) => {
    let idle: ReturnType<typeof setTimeout>
    const stop = () => {
      clearTimeout(idle)
      clearTimeout(hard)
      try { ws.close() } catch { /* already closed */ }
      resolve()
    }
    const hard = setTimeout(stop, DRAIN_MS)
    const bumpIdle = () => { clearTimeout(idle); idle = setTimeout(stop, IDLE_MS) }
    bumpIdle()
    ws.addEventListener('message', (message: MessageEvent) => {
      bumpIdle()
      try {
        const event = JSON.parse(String(message.data)) as JetstreamEvent
        if (typeof event.time_us === 'number' && event.time_us > maxTimeUs) maxTimeUs = event.time_us
        const mutation = mapCommit(event, now())
        if (mutation) mutations.push(mutation)
      } catch { /* ignore malformed frame */ }
    })
    ws.addEventListener('close', stop)
    ws.addEventListener('error', stop)
  })

  const statements = mutations.map((mutation) => toStatement(env.DB, mutation))
  if (maxTimeUs > 0) {
    statements.push(env.DB.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .bind(CURSOR_KEY, String(maxTimeUs)))
  }
  if (statements.length) await env.DB.batch(statements)

  return { processed: mutations.length, cursor: maxTimeUs || null }
}
// /MAGI
