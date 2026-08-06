// MAGI
// Runtime-agnostic safe fetch. Works on Cloudflare Workers and Node 22 (global fetch).
//
// SSRF posture: Cloudflare Workers `fetch` cannot pin resolved IP addresses or run
// DNS lookups, so the DNS-pinning + BlockList TOCTOU defense of the original Node
// implementation is not reproducible here. We keep every protection the fetch()
// runtime allows: HTTPS only, no embedded credentials, blocked loopback/private
// hostnames and IP literals, a manual redirect cap, a total timeout, and a 1 MB
// response cap enforced while streaming.

const MAX_BYTES = 1_048_576
const TOTAL_TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 2

function parseIpv4(input: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(input)
  if (!match) return null
  const parts = match.slice(1, 5).map(Number)
  if (parts.some((value) => value > 255)) return null
  return parts
}

function ipv4ToInt(parts: number[]): number {
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function inV4(ip: number, network: string, prefix: number): boolean {
  const net = ipv4ToInt(parseIpv4(network)!)
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  return (ip & mask) >>> 0 === (net & mask) >>> 0
}

function parseIpv6(input: string): number[] | null {
  let text = input.toLowerCase()
  const v4 = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(text)
  if (v4) {
    const octets = parseIpv4(v4[1])
    if (!octets) return null
    const high = ((octets[0] << 8) | octets[1]).toString(16)
    const low = ((octets[2] << 8) | octets[3]).toString(16)
    text = `${text.slice(0, v4.index)}${high}:${low}`
  }
  const halves = text.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 ? (halves[1] ? halves[1].split(':') : []) : []
  const groups = halves.length === 2
    ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail]
    : head
  if (groups.length !== 8) return null
  const out: number[] = []
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null
    out.push(parseInt(group, 16))
  }
  return out
}

function inV6(groups: number[], network: string, prefix: number): boolean {
  const net = parseIpv6(network)!
  let bits = prefix
  for (let index = 0; index < 8; index += 1) {
    if (bits <= 0) break
    const take = Math.min(16, bits)
    const mask = take === 0 ? 0 : (0xffff << (16 - take)) & 0xffff
    if ((groups[index] & mask) !== (net[index] & mask)) return false
    bits -= 16
  }
  return true
}

const V4_BLOCKS: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
]
const V6_BLOCKS: Array<[string, number]> = [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
  ['2001:db8::', 32], ['2001:10::', 28],
]

export function isPublicIp(address: string): boolean {
  const v4 = parseIpv4(address)
  if (v4) {
    const ip = ipv4ToInt(v4)
    return !V4_BLOCKS.some(([network, prefix]) => inV4(ip, network, prefix))
  }
  const groups = parseIpv6(address)
  if (groups) {
    if (groups.slice(0, 5).every((value) => value === 0) && groups[5] === 0xffff) {
      const ip = ((groups[6] << 16) | groups[7]) >>> 0
      return !V4_BLOCKS.some(([network, prefix]) => inV4(ip, network, prefix))
    }
    return !V6_BLOCKS.some(([network, prefix]) => inV6(groups, network, prefix))
  }
  return false
}

function assertSafeHost(hostname: string): void {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('安全でないネットワーク宛先を拒否しました')
  }
  if ((parseIpv4(host) || parseIpv6(host)) && !isPublicIp(host)) {
    throw new Error('安全でないネットワーク宛先を拒否しました')
  }
}

async function readCapped(response: Response, max: number): Promise<Uint8Array> {
  const declared = response.headers.get('content-length')
  if (declared && Number(declared) > max) throw new Error('レスポンスが1 MBを超えました')
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer())
    if (buffer.byteLength > max) throw new Error('レスポンスが1 MBを超えました')
    return buffer
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      throw new Error('レスポンスが1 MBを超えました')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

export async function safeJsonFetch<T>(input: string | URL, redirects = 0, deadline = Date.now() + TOTAL_TIMEOUT_MS): Promise<{ status: number; json: T }> {
  const url = new URL(input)
  if (url.protocol !== 'https:') throw new Error('HTTPS以外の接続先を拒否しました')
  if (url.username || url.password) throw new Error('認証情報を含むURLを拒否しました')
  assertSafeHost(url.hostname)
  const remaining = deadline - Date.now()
  if (remaining <= 0) throw new Error('総タイムアウトを超えました')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('総タイムアウトを超えました')), remaining)
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': 'Shizuku/0.1' },
    })
    if (response.status >= 300 && response.status < 400) {
      const target = response.headers.get('location')
      if (!target) throw new Error('Locationのないリダイレクトです')
      if (redirects >= MAX_REDIRECTS) throw new Error('リダイレクト回数を超えました')
      return safeJsonFetch<T>(new URL(target, url), redirects + 1, deadline)
    }
    const body = await readCapped(response, MAX_BYTES)
    let json: T
    try { json = JSON.parse(new TextDecoder().decode(body)) as T }
    catch { throw new Error('JSONではない応答を拒否しました') }
    return { status: response.status, json }
  } finally {
    clearTimeout(timer)
  }
}
// /MAGI
