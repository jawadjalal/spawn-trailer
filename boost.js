// Opt-in path for immutable public builds only. Allocate a fresh session per build.
import { unpack, read } from './runtime.js'
const MAX = 8 * 1024 * 1024
async function check(data, expected) {
  const got = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  if (!got.every((v, i) => v === expected[i])) throw Error('corrupt seed')
}
export async function splitSeed(input) {
  const v = new DataView(input.buffer, input.byteOffset, input.length)
  const count = v.getUint32(68, true),
    end = 72 + 8 * count
  if (
    v.getUint32(0, true) !== 0x31444553 ||
    !count ||
    count > 16384 ||
    end >= input.length ||
    input.length - end > MAX
  )
    throw Error('invalid seed')
  const body = input.subarray(end)
  let last = 0,
    n = 0
  const spans = []
  for (let p = 72; p < end; p += 8) {
    const start = v.getUint32(p, true),
      size = v.getUint32(p + 4, true)
    if (!size || start < last || start + size > body.length) throw Error('invalid span')
    spans.push(body.subarray(start, start + size))
    n += size
    last = start + size
  }
  const pack = new Uint8Array(n)
  let offset = 0
  for (const span of spans) {
    pack.set(span, offset)
    offset += span.length
  }
  await Promise.all([check(body, input.subarray(4, 36)), check(pack, input.subarray(36, 68))])
  return { body, pack }
}
export function fastSession({
  fetchFile = read,
  limit = 2 * 1024 * 1024,
  lifetime = 60000,
  now = () => performance.now(),
} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 0 || !Number.isFinite(lifetime) || lifetime < 0)
    throw Error('bad cache limits')
  let pack = null,
    total = 0,
    generation = 0
  const recent = new Map(),
    pending = new Map()
  function clear() {
    recent.clear()
    pending.clear()
    pack = null
    total = 0
    generation++
  }
  function drop(key) {
    total -= recent.get(key).body.byteLength
    recent.delete(key)
  }
  function keep(name, body) {
    if (body.length > limit || !lifetime) return
    if (recent.has(name)) drop(name)
    while (total + body.length > limit) drop(recent.keys().next().value)
    recent.set(name, { body: body.slice(), until: now() + lifetime })
    total += body.length
  }
  async function load(name, epoch) {
    const old = recent.get(name)
    if (old) {
      if (old.until > now()) {
        recent.delete(name)
        recent.set(name, old)
        return { body: old.body.slice(), mode: 'memory' }
      }
      drop(name)
    }
    if (!pack && name !== 'offpulse') return { body: await fetchFile(name), mode: 'cold' }
    try {
      let body, mode
      if (!pack) {
        const seed = await splitSeed(await fetchFile('offpulse.seed'))
        if (epoch === generation) pack = seed.pack
        body = seed.body
        mode = 'seed'
      } else {
        body = await unpack(pack, await fetchFile(name + '.patch'))
        mode = 'reuse'
      }
      if (generation === epoch) keep(name, body)
      return { body, mode }
    } catch {
      if (generation === epoch) clear()
      return { body: await fetchFile(name), mode: 'fallback' }
    }
  }
  function get(name) {
    if (!/^[a-z0-9-]+$/.test(name)) return Promise.reject(Error('invalid slug'))
    if (!pending.has(name)) {
      const epoch = generation
      pending.set(
        name,
        load(name, epoch).finally(() => {
          if (epoch === generation) pending.delete(name)
        }),
      )
    }
    return pending.get(name)
  }
  get.clear = clear
  get.stats = () => ({ entries: recent.size, decodedBytes: total, packBytes: pack?.length ?? 0 })
  return get
}
