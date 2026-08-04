// MAGI
import type { AtUri } from './types.js'

const DID_PATTERN = /^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/
const NSID_PATTERN = /^(?:[a-zA-Z][a-zA-Z0-9-]*\.)+[a-zA-Z][a-zA-Z0-9-]*$/
const RKEY_PATTERN = /^[A-Za-z0-9._~:-]{1,512}$/

export function parseAtUri(input: string): AtUri {
  const match = /^at:\/\/([^/]+)\/([^/]+)\/([^/?#]+)$/.exec(input.trim())
  if (!match) throw new Error('有効なAT-URIではありません')
  const [, did, collection, rkey] = match
  if (!DID_PATTERN.test(did)) throw new Error('AT-URIのDIDが不正です')
  if (!NSID_PATTERN.test(collection)) throw new Error('AT-URIのcollectionが不正です')
  if (!RKEY_PATTERN.test(rkey)) throw new Error('AT-URIのrkeyが不正です')
  return { did, collection, rkey }
}

export function parseRecordInput(
  input: string,
  expectedCollection?: string,
  baseUrl = 'https://shizuku.example',
): AtUri {
  const value = input.trim()
  let parsed: AtUri
  if (value.startsWith('at://')) {
    parsed = parseAtUri(value)
  } else {
    const url = new URL(value, baseUrl)
    if (url.origin !== new URL(baseUrl).origin) throw new Error('Shizukuの共有URLではありません')
    const match = /^\/(b|s|c)\/([^/]+)\/([^/]+)\/?$/.exec(url.pathname)
    if (!match) throw new Error('対応する共有URLではありません')
    const collections = { b: 'app.shizuku.bounty', s: 'app.shizuku.submission', c: 'app.shizuku.credential' }
    parsed = { did: decodeURIComponent(match[2]), collection: collections[match[1] as 'b' | 's' | 'c'], rkey: decodeURIComponent(match[3]) }
    parsed = parseAtUri(`at://${parsed.did}/${parsed.collection}/${parsed.rkey}`)
  }
  if (expectedCollection && parsed.collection !== expectedCollection) {
    throw new Error(`期待するレコード種別は ${expectedCollection} です`)
  }
  return parsed
}

export function formatAtUri(value: AtUri): string {
  return `at://${value.did}/${value.collection}/${value.rkey}`
}

export function sharePath(value: AtUri): string {
  const prefix: Record<string, string> = {
    'app.shizuku.bounty': 'b',
    'app.shizuku.submission': 's',
    'app.shizuku.credential': 'c',
  }
  const segment = prefix[value.collection]
  if (!segment) throw new Error('共有ページのないレコード種別です')
  return `/${segment}/${encodeURIComponent(value.did)}/${encodeURIComponent(value.rkey)}`
}
// /MAGI
