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

export type ActivityItem = { uri: string; actorDid: string; bountyUri?: string; bountyTitle?: string; awardTitle?: string; createdAt: string | null }
export type Activity = { applications: ActivityItem[]; submissions: ActivityItem[]; credentials: ActivityItem[] }

// Index-derived notification feed for a DID. Every row is a real record captured
// from Jetstream (authors cannot forge others' repos); links resolve to pages that
// verify live. No always-authoritative claim is made here.
export async function activityForDid(db: D1Database, did: string): Promise<Activity> {
  const applications = await db.prepare(
    `SELECT a.uri, a.applicant_did AS actor, a.created_at, a.bounty_uri, b.title
     FROM applications a JOIN bounties b ON b.uri = a.bounty_uri
     WHERE b.did = ? ORDER BY a.created_at DESC LIMIT 50`,
  ).bind(did).all<{ uri: string; actor: string; created_at: string | null; bounty_uri: string; title: string }>()
  const submissions = await db.prepare(
    `SELECT s.submission_uri AS uri, s.contributor_did AS actor, s.created_at, s.bounty_uri, b.title
     FROM submissions s JOIN bounties b ON b.uri = s.bounty_uri
     WHERE b.did = ? ORDER BY s.created_at DESC LIMIT 50`,
  ).bind(did).all<{ uri: string; actor: string; created_at: string | null; bounty_uri: string; title: string }>()
  const credentials = await db.prepare(
    `SELECT uri, issuer_did AS actor, award_title, created_at, bounty_uri
     FROM credentials WHERE subject_did = ? ORDER BY created_at DESC LIMIT 50`,
  ).bind(did).all<{ uri: string; actor: string; award_title: string; created_at: string | null; bounty_uri: string | null }>()

  return {
    applications: (applications.results ?? []).map((r) => ({ uri: r.uri, actorDid: r.actor, bountyUri: r.bounty_uri, bountyTitle: r.title, createdAt: r.created_at })),
    submissions: (submissions.results ?? []).map((r) => ({ uri: r.uri, actorDid: r.actor, bountyUri: r.bounty_uri, bountyTitle: r.title, createdAt: r.created_at })),
    credentials: (credentials.results ?? []).map((r) => ({ uri: r.uri, actorDid: r.actor, awardTitle: r.award_title, bountyUri: r.bounty_uri ?? undefined, createdAt: r.created_at })),
  }
}
// /MAGI
