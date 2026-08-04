// MAGI
import type { DidDocument, ResolvedRecord } from './types.js'
import { safeJsonFetch } from './safe-fetch.js'
import { formatAtUri, parseAtUri } from './at-uri.js'

export class RecordNotFoundError extends Error {}

export async function resolveHandle(handle: string): Promise<string> {
  if (handle.startsWith('did:')) return handle
  const url = new URL('/xrpc/com.atproto.identity.resolveHandle', 'https://public.api.bsky.app')
  url.searchParams.set('handle', handle)
  const response = await safeJsonFetch<{ did?: string; error?: string }>(url)
  if (response.status !== 200 || !response.json.did) throw new Error('ハンドルをDIDへ解決できません')
  return response.json.did
}

export async function resolveDid(did: string): Promise<DidDocument> {
  let url: URL
  if (did.startsWith('did:plc:')) {
    url = new URL(encodeURIComponent(did), 'https://plc.directory/')
  } else if (did.startsWith('did:web:')) {
    const parts = did.slice(8).split(':').map(decodeURIComponent)
    const host = parts.shift()
    if (!host) throw new Error('did:webが不正です')
    url = parts.length ? new URL(`/${parts.map(encodeURIComponent).join('/')}/did.json`, `https://${host}`) : new URL('/.well-known/did.json', `https://${host}`)
  } else {
    throw new Error('Phase 0で対応していないDIDメソッドです')
  }
  const response = await safeJsonFetch<DidDocument>(url)
  if (response.status !== 200 || response.json.id !== did) throw new Error('DID Documentを解決できません')
  return response.json
}

export function pdsEndpoint(document: DidDocument): string {
  const service = document.service?.find((item) => item.id === '#atproto_pds' || item.id === `${document.id}#atproto_pds`)
  if (!service || service.type !== 'AtprotoPersonalDataServer' || typeof service.serviceEndpoint !== 'string') {
    throw new Error('DID Documentに有効なPDSがありません')
  }
  const endpoint = new URL(service.serviceEndpoint)
  if (endpoint.protocol !== 'https:') throw new Error('PDSはHTTPSでなければなりません')
  return endpoint.origin
}

export async function getRecord<T = Record<string, unknown>>(uri: string): Promise<ResolvedRecord<T>> {
  const atUri = parseAtUri(uri)
  const document = await resolveDid(atUri.did)
  const url = new URL('/xrpc/com.atproto.repo.getRecord', pdsEndpoint(document))
  url.searchParams.set('repo', atUri.did)
  url.searchParams.set('collection', atUri.collection)
  url.searchParams.set('rkey', atUri.rkey)
  const response = await safeJsonFetch<{ uri?: string; cid?: string; value?: T; error?: string }>(url)
  if (response.json.error === 'RecordNotFound') throw new RecordNotFoundError(uri)
  if (response.status !== 200 || !response.json.cid || !response.json.value) throw new Error('PDSからレコードを取得できません')
  return { uri: response.json.uri ?? formatAtUri(atUri), cid: response.json.cid, value: response.json.value }
}

export async function listRecords<T = Record<string, unknown>>(repo: string, collection: string, limit = 50): Promise<Array<ResolvedRecord<T>>> {
  const did = await resolveHandle(repo)
  const document = await resolveDid(did)
  const url = new URL('/xrpc/com.atproto.repo.listRecords', pdsEndpoint(document))
  url.searchParams.set('repo', did)
  url.searchParams.set('collection', collection)
  url.searchParams.set('limit', String(Math.min(Math.max(limit, 1), 50)))
  const response = await safeJsonFetch<{ records?: Array<ResolvedRecord<T>> }>(url)
  if (response.status !== 200 || !Array.isArray(response.json.records)) throw new Error('PDSから一覧を取得できません')
  return response.json.records
}
// /MAGI
