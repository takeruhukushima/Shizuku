// MAGI
import { describe, expect, it } from 'vitest'
import { missingWriteScopes } from '../src/app/auth.js'

describe('OAuth write scopes', () => {
  it('detects a session created before submission inbox support', () => {
    const missing = missingWriteScopes('atproto repo:app.shizuku.bounty?action=create repo:app.shizuku.submission?action=create repo:app.shizuku.application?action=create repo:app.shizuku.credential?action=create repo:app.shizuku.revocation?action=create repo:app.shizuku.credentialRef?action=create')
    expect(missing).toEqual(['repo:app.shizuku.submissionRef?action=create'])
  })

  it('accepts full collection and transition grants', () => {
    expect(missingWriteScopes('atproto transition:generic')).toEqual([])
    expect(missingWriteScopes('atproto repo:*')).toEqual([])
  })
})
// /MAGI
