const fs = require('node:fs'),
  assert = require('node:assert/strict')
const rows = require('./measure-fast.json')
const recorded = require('./record-fast.json'),
  visits = require('./returns.json').results
assert.equal(rows.length, 15)
assert.equal(recorded.length, 3)
const median = (list) => list.slice().sort((a, b) => a - b)[2]
const report = {}
for (const sample of recorded) {
  const pairs = rows.filter((r) => r.id === sample.id)
  assert.equal(pairs.length, 5)
  for (const r of [...pairs, sample]) {
    assert.ok(r.verified && r.variant === 'fast')
    assert.deepEqual(
      r.rows.map((row) => row.mode),
      ['baseline', 'reuse'],
    )
    assert.deepEqual(
      r.rows.map((row) => row.format),
      ['H264', 'AV1'],
    )
    for (const { html, poster, first } of r.rows)
      assert.ok(html > 0 && poster >= html && first > poster)
  }
  const diffs = pairs.map(({ rows: [a, b] }) => a.first - b.first)
  const times = [0, 1].map((n) => pairs.map((r) => r.rows[n].first))
  const range = (arr) => [Math.min(...arr), median(arr), Math.max(...arr)]
  report[sample.id] = {
    baseline: range(times[0]),
    prototype: range(times[1]),
    pairedSavings: range(diffs),
    wins: diffs.filter((v) => v > 0).length,
    recorded: sample.rows.map((r) => r.first),
  }
}
assert.equal(visits.length, 4)
for (const row of visits) assert.equal(row.verified, true)
assert.deepEqual(
  visits.map((row) => row.change.mode),
  ['seed', 'reuse', 'reuse', 'memory'],
)
assert.deepEqual(
  visits.map((row) => row.change.requests),
  [1, 1, 1, 0],
)
assert.equal(visits.at(-1).change.wire, 0)
console.log(report)
assert.deepEqual(require('./fast-report.json'), {
  units: 'ms',
  order: ['min', 'median', 'max'],
  report,
})
const audit = require('./audit-fast.json')
assert.equal(audit.audit.length, 13)
assert.equal(audit.requests.length, 13)
assert.equal(audit.requests[0].bytes, visits[0].change.wire)
const patches = audit.requests.slice(1).reduce((s, r) => s + r.bytes, 0)
const pages = require('./pages.json')
const held = Object.entries(pages).filter(([name]) => name !== 'offpulse')
assert.equal(held.length, 12)
assert.equal(
  held.reduce((sum, [, p]) => sum + p.before, 0),
  1451227,
)
assert.equal(patches, 124112)
for (const [name, p] of held) {
  assert.equal(audit.requests.find((row) => row.name === name + '.patch').bytes, p.after)
  assert.equal(audit.audit.find((row) => row.name === name).decoded, p.raw)
  assert.ok(p.verified)
}
for (const a of audit.audit)
  assert.ok(a.verified && a.cacheTotal <= 2097152 && a.repeatRequests === 0)
const controls = require('./controls.json')
assert.equal(controls.pairs.length, 8)
assert.deepEqual(controls.batch, { callers: 3, requests: 1, wire: 11037, verified: true })
for (const key of ['direct', 'poster']) {
  const values = controls.pairs.map((pair) => pair[key].first).sort((a, b) => a - b)
  assert.equal(controls.medians[key], (values[3] + values[4]) / 2)
}
console.log('Verified 15 pairs, 12 page sizes, the poster control and cache trace.')
