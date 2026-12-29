// Exercise the browser decoder independently from the Python build. No network or stored game needed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { session, unpack } from './runtime.js'
const bytes = (s) => Buffer.from(s)
const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const digest = (s) => createHash('sha256').update(s).digest()
const shared = bytes('common text')
const page = bytes('one common line')
const delta = Buffer.concat([
  bytes('SPK1'),
  digest(shared),
  digest(page),
  u32(page.length),
  u32(4),
  bytes('one '),
  u32(0),
  u32(6),
  u32(5),
  bytes(' line'),
  u32(0),
  u32(0),
])
test('round trip with nonzero byte offset', async () => {
  assert.deepEqual(Buffer.from(await unpack(shared, delta)), page)
})
test('fail closed on a bad header, digest, offset, length or truncated body', async () => {
  for (const i of [0, 4, 36, 68, 72, 80, 84, 88, 94]) {
    const corrupt = Buffer.from(delta)
    corrupt[i] ^= 255
    await assert.rejects(unpack(shared, corrupt))
  }
  await assert.rejects(unpack(shared, delta.subarray(0, -1)))
  await assert.rejects(unpack(bytes('new build'), delta))
})
test('a cold deep link gets the original, one seed primes repeats, duplicate requests share work', async () => {
  const requests = []
  const get = session(async (name) => {
    requests.push(name)
    return name === 'shared' ? shared : name.endsWith('.patch') ? delta : page
  })
  assert.equal((await get('london')).mode, 'cold')
  await get('offpulse')
  const [a, b] = await Promise.all([get('london'), get('london')])
  assert.equal(a, b)
  assert.equal(b.mode, 'reuse')
  assert.deepEqual(requests, ['london', 'shared', 'offpulse.patch', 'london.patch'])
  await assert.rejects(get('../local'))
})
test('expired pack falls back, evicts, and does not loop', async () => {
  const get = session(async (name) =>
    name === 'shared' ? shared : name === 'offpulse.patch' ? delta : page,
  )
  await get('offpulse')
  assert.equal((await get('london')).mode, 'fallback')
  assert.equal((await get('london')).mode, 'cold')
})
import { fastSession, splitSeed } from './boost.js'
const seed = Buffer.concat([
  bytes('SED1'),
  digest(shared),
  digest(shared),
  u32(1),
  u32(0),
  u32(shared.length),
  shared,
])
const fake = async (name) =>
  name === 'offpulse.seed' ? seed : name.endsWith('.patch') ? delta : page
test('seed supports fixed build and rejects bad spans, page and pack', async () => {
  assert.deepEqual(Buffer.from((await splitSeed(seed)).body), shared)
  for (const i of [0, 4, 36, 68, 72, 76, 80]) {
    const bad = Buffer.from(seed)
    bad[i] ^= 255
    await assert.rejects(splitSeed(bad))
  }
})
test('memory entries expire without being extended and mutations do not leak', async () => {
  let t = 0
  const get = fastSession({ fetchFile: fake, lifetime: 60, now: () => t })
  assert.equal((await get('other')).mode, 'cold')
  assert.equal((await get('offpulse')).mode, 'seed')
  const [a, b] = await Promise.all([get('a'), get('a')])
  assert.equal(a, b)
  a.body[0] = 255
  t = 40
  const cached = await get('a')
  assert.equal(cached.mode, 'memory')
  assert.deepEqual(Buffer.from(cached.body), page)
  t = 60
  assert.equal((await get('a')).mode, 'reuse')
  get.clear()
  assert.equal(get.stats().decodedBytes, 0)
  assert.equal((await get('a')).mode, 'cold')
})
test('the least recently read page is evicted within the byte budget', async () => {
  const get = fastSession({ limit: page.length * 2, fetchFile: fake })
  await get('offpulse')
  await get('a')
  await get('b')
  assert.equal((await get('a')).mode, 'memory')
  await get('c')
  assert.equal((await get('a')).mode, 'memory')
  assert.equal((await get('b')).mode, 'reuse')
  assert.equal(get.stats().decodedBytes, page.length * 2)
})
test('a failed change discards the old build and returns the full file', async () => {
  const get = fastSession({ fetchFile: async (n) => (n === 'x.patch' ? page : fake(n)) })
  await get('offpulse')
  await get('a')
  assert.equal((await get('x')).mode, 'fallback')
  assert.equal((await get('a')).mode, 'cold')
  await assert.rejects(get('../x'))
})
test('a pending seed cannot repopulate a cleared build', async () => {
  let release
  const blocked = new Promise((resolve) => {
    release = resolve
  })
  const get = fastSession({
    fetchFile: async (name) => (name === 'offpulse.seed' ? blocked : fake(name)),
  })
  const old = get('offpulse')
  get.clear()
  release(seed)
  await old
  assert.deepEqual(get.stats(), { entries: 0, decodedBytes: 0, packBytes: 0 })
  assert.equal((await get('a')).mode, 'cold')
})
test('zero budget disables decoded page storage and preserves deduplication', async () => {
  let n = 0
  const get = fastSession({
    limit: 0,
    fetchFile: async (name) => {
      n++
      return fake(name)
    },
  })
  await get('offpulse')
  await Promise.all([get('a'), get('a'), get('a')])
  assert.equal(n, 2)
  assert.equal((await get('a')).mode, 'reuse')
  assert.equal(get.stats().entries, 0)
  assert.equal(n, 3)
})
