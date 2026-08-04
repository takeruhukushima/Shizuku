// MAGI
import { describe, expect, it } from 'vitest'
import { isPublicIp } from '@/resolve/safe-fetch.js'

describe('SSRF address policy', () => {
  it.each(['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fc00::1', 'fe80::1', '2001:db8::1'])('blocks %s', (ip) => {
    expect(isPublicIp(ip)).toBe(false)
  })
  it.each(['1.1.1.1', '8.8.8.8', '2606:4700:4700::1111'])('allows public %s', (ip) => {
    expect(isPublicIp(ip)).toBe(true)
  })
})
// /MAGI
