// MAGI
import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { request } from 'node:https'

const MAX_BYTES = 1_048_576
const CONNECT_TIMEOUT_MS = 5_000
const TOTAL_TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 2

const blocked = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
  ['2001:db8::', 32], ['2001:10::', 28],
] as const) blocked.addSubnet(network, prefix, 'ipv6')

export function isPublicIp(address: string): boolean {
  const family = isIP(address)
  if (!family) return false
  if (family === 6 && address.toLowerCase().startsWith('::ffff:')) {
    return isPublicIp(address.slice(7))
  }
  return !blocked.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

async function vettedAddresses(hostname: string) {
  const addresses = await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => !isPublicIp(address))) {
    throw new Error('安全でないネットワーク宛先を拒否しました')
  }
  return addresses
}

function requestPinned(url: URL, addresses: Awaited<ReturnType<typeof vettedAddresses>>, signal: AbortSignal): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Uint8Array }> {
  return new Promise((resolve, reject) => {
    let index = 0
    const req = request(url, {
      method: 'GET',
      headers: { accept: 'application/json', 'user-agent': 'Shizuku/0.1' },
      signal,
      timeout: CONNECT_TIMEOUT_MS,
      lookup: (_hostname, options, callback) => {
        const address = addresses[index++ % addresses.length]
        if (typeof options === 'object' && options.all) {
          callback(null, addresses as never)
        } else {
          callback(null, address.address, address.family)
        }
      },
    }, (response) => {
      const chunks: Uint8Array[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > MAX_BYTES) {
          req.destroy(new Error('レスポンスが1 MBを超えました'))
          return
        }
        chunks.push(chunk)
      })
      response.on('end', () => resolve({
        status: response.statusCode ?? 0,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }))
    })
    req.on('timeout', () => req.destroy(new Error('接続がタイムアウトしました')))
    req.on('error', reject)
    req.end()
  })
}

export async function safeJsonFetch<T>(input: string | URL, redirects = 0, deadline = Date.now() + TOTAL_TIMEOUT_MS): Promise<{ status: number; json: T }> {
  const url = new URL(input)
  if (url.protocol !== 'https:') throw new Error('HTTPS以外の接続先を拒否しました')
  if (url.username || url.password) throw new Error('認証情報を含むURLを拒否しました')
  const addresses = await vettedAddresses(url.hostname)
  const controller = new AbortController()
  const remaining = deadline - Date.now()
  if (remaining <= 0) throw new Error('総タイムアウトを超えました')
  const timer = setTimeout(() => controller.abort(new Error('総タイムアウトを超えました')), remaining)
  try {
    const response = await requestPinned(url, addresses, controller.signal)
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.location
      const target = Array.isArray(location) ? location[0] : location
      if (!target) throw new Error('Locationのないリダイレクトです')
      if (redirects >= MAX_REDIRECTS) throw new Error('リダイレクト回数を超えました')
      return safeJsonFetch<T>(new URL(target, url), redirects + 1, deadline)
    }
    let json: T
    try { json = JSON.parse(Buffer.from(response.body).toString('utf8')) as T }
    catch { throw new Error('JSONではない応答を拒否しました') }
    return { status: response.status, json }
  } finally {
    clearTimeout(timer)
  }
}
// /MAGI
