// MAGI
import { describe, expect, it } from 'vitest'
import { parseAtUri, parseRecordInput, sharePath } from '@/resolve/at-uri.js'

describe('AT-URI parsing', () => {
  const uri = 'at://did:plc:abc123/app.shizuku.credential/3kexample'
  it('parses and shares supported records', () => {
    const parsed = parseAtUri(uri)
    expect(parsed.collection).toBe('app.shizuku.credential')
    expect(sharePath(parsed)).toBe('/c/did%3Aplc%3Aabc123/3kexample')
  })
  it('accepts only same-origin Shizuku share URLs', () => {
    expect(parseRecordInput('https://shizuku.test/s/did%3Aplc%3Aabc/3k', 'app.shizuku.submission', 'https://shizuku.test').did).toBe('did:plc:abc')
    expect(() => parseRecordInput('https://evil.test/s/did%3Aplc%3Aabc/3k', undefined, 'https://shizuku.test')).toThrow()
  })
  it('rejects malformed collection and rkey', () => {
    expect(() => parseAtUri('at://did:plc:abc/not_a_nsid/!')).toThrow()
  })
})
// /MAGI
