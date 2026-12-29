// Cross-check the final JS loader directly against the original files without a browser.
import { readFile, writeFile } from 'node:fs/promises'
import { brotliDecompressSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { fastSession } from './boost.js'
import { join } from 'node:path'
const root = process.argv[2]
const { pages } = JSON.parse(await readFile(join(root, 'pack.json')))
const requests = []
const get = fastSession({
  fetchFile: async (name) => {
    const data = await readFile(join(root, name + '.br'))
    requests.push({ name, bytes: data.length })
    return new Uint8Array(brotliDecompressSync(data))
  },
})
const audit = []
for (const name of ['offpulse', ...Object.keys(pages).filter((s) => s !== 'offpulse')]) {
  const expected = brotliDecompressSync(await readFile(join(root, name + '.br')))
  const { body, mode } = await get(name)
  assert.equal(mode, name === 'offpulse' ? 'seed' : 'reuse')
  assert.ok(expected.equals(body), name)
  const count = requests.length
  const again = await get(name)
  assert.equal(again.mode, 'memory')
  assert.equal(count, requests.length)
  assert.ok(expected.equals(again.body), name)
  const bytes = get.stats().decodedBytes
  assert.ok(bytes <= 2 * 1024 * 1024)
  audit.push({
    name,
    mode,
    decoded: body.length,
    cacheTotal: bytes,
    verified: true,
    repeatRequests: 0,
  })
}
assert.equal(requests.length, audit.length)
await writeFile(
  process.argv[3] || 'audit-fast.json',
  JSON.stringify({ audit, requests }, null, 2) + '\n',
)
console.log(audit.length, 'pages identical on first and repeat reads')

const held = Object.entries(pages).filter(([name]) => name !== 'offpulse')
const full = held.reduce((sum, [, page]) => sum + page.before, 0)
const diff = requests.slice(1).reduce((sum, item) => sum + item.bytes, 0)
console.log('Warm transfers, full pages vs patches (bytes)', full, diff)
console.log(
  'First page overhead (bytes, excluding decoder)',
  requests[0].bytes - pages.offpulse.before,
)
console.log(
  'Patches no smaller than full pages',
  held.filter(([, p]) => p.after >= p.before).map(([name]) => name),
)
