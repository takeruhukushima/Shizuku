// MAGI
import { describe, expect, it } from 'vitest'
import { mapCommit, statementFor, type JetstreamEvent } from '../worker/indexer-core.js'

const AT = '2026-08-06T00:00:00.000Z'
const did = 'did:plc:author'

function commit(collection: string, operation: 'create' | 'update' | 'delete', record?: Record<string, unknown>): JetstreamEvent {
  return { did, time_us: 1, kind: 'commit', commit: { operation, collection, rkey: '3krkey', cid: 'bafycid', record } }
}

describe('mapCommit', () => {
  it('maps a bounty create into a bounties upsert', () => {
    const mutation = mapCommit(commit('app.shizuku.bounty', 'create', {
      title: '再解析', description: '集計値を再現', taskType: 'reproduction', ethicsStatus: 'notApplicable',
      awardTitle: 'Reproduction', closesAt: '2026-09-01T00:00:00.000Z', createdAt: AT,
    }), AT)
    expect(mutation).toEqual({ kind: 'upsert', table: 'bounties', row: {
      uri: `at://${did}/app.shizuku.bounty/3krkey`, did, rkey: '3krkey', cid: 'bafycid',
      title: '再解析', description: '集計値を再現', task_type: 'reproduction', ethics_status: 'notApplicable',
      award_title: 'Reproduction', closes_at: '2026-09-01T00:00:00.000Z', created_at: AT, indexed_at: AT,
    } })
  })

  it('maps a submission using its bounty StrongRef', () => {
    const bountyUri = 'at://did:plc:req/app.shizuku.bounty/3kb'
    const mutation = mapCommit(commit('app.shizuku.submission', 'create', {
      bounty: { uri: bountyUri, cid: 'bafyb' }, resultUri: 'https://example.com/r', createdAt: AT,
    }), AT)
    expect(mutation).toMatchObject({ kind: 'upsert', table: 'submissions', row: {
      submission_uri: `at://${did}/app.shizuku.submission/3krkey`, bounty_uri: bountyUri,
      submission_cid: 'bafycid', contributor_did: did, created_at: AT,
    } })
  })

  it('maps an application', () => {
    const bountyUri = 'at://did:plc:req/app.shizuku.bounty/3kb'
    const mutation = mapCommit(commit('app.shizuku.application', 'create', {
      bounty: { uri: bountyUri, cid: 'bafyb' }, message: '担当したいです', createdAt: AT,
    }), AT)
    expect(mutation).toMatchObject({ kind: 'upsert', table: 'applications', row: {
      uri: `at://${did}/app.shizuku.application/3krkey`, bounty_uri: bountyUri, applicant_did: did, message: '担当したいです',
    } })
  })

  it('maps a credential keyed by subject', () => {
    const mutation = mapCommit(commit('app.shizuku.credential', 'create', {
      subject: 'did:plc:winner', awardTitle: 'Reproduction', bounty: { uri: 'at://did:plc:req/app.shizuku.bounty/3kb', cid: 'x' }, createdAt: AT,
    }), AT)
    expect(mutation).toMatchObject({ kind: 'upsert', table: 'credentials', row: {
      issuer_did: did, subject_did: 'did:plc:winner', award_title: 'Reproduction',
    } })
  })

  it('maps a delete to the right table and key column', () => {
    expect(mapCommit(commit('app.shizuku.submission', 'delete'), AT)).toEqual({
      kind: 'delete', table: 'submissions', column: 'submission_uri', uri: `at://${did}/app.shizuku.submission/3krkey`,
    })
    expect(mapCommit(commit('app.shizuku.bounty', 'delete'), AT)).toMatchObject({ table: 'bounties', column: 'uri' })
  })

  it('ignores non-commit events, unwanted collections, and broken references', () => {
    expect(mapCommit({ did, kind: 'identity', time_us: 1 }, AT)).toBeNull()
    expect(mapCommit(commit('app.bsky.feed.post', 'create', { text: 'hi' }), AT)).toBeNull()
    expect(mapCommit(commit('app.shizuku.submission', 'create', { resultUri: 'https://x' }), AT)).toBeNull()
    expect(mapCommit(commit('app.shizuku.credential', 'create', { awardTitle: 'x' }), AT)).toBeNull()
  })
})

describe('statementFor', () => {
  it('builds an upsert keyed on submission_uri for submissions', () => {
    const stmt = statementFor({ kind: 'upsert', table: 'submissions', row: { submission_uri: 'u', bounty_uri: 'b', submission_cid: 'c', contributor_did: 'd', created_at: null, indexed_at: 'i' } })
    expect(stmt.sql).toContain('INSERT INTO submissions')
    expect(stmt.sql).toContain('ON CONFLICT(submission_uri) DO UPDATE SET')
    expect(stmt.bindings).toEqual(['u', 'b', 'c', 'd', null, 'i'])
  })

  it('builds a delete on the given column', () => {
    expect(statementFor({ kind: 'delete', table: 'bounties', column: 'uri', uri: 'x' })).toEqual({
      sql: 'DELETE FROM bounties WHERE uri = ?', bindings: ['x'],
    })
  })
})
// /MAGI
