import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settingsDiff, flightSettings } from '../src/differences.js'
import { differentPixels } from '../web/inspect.js'

const speed = (n) => ({
  key: 'topSpeed',
  title: 'Speed',
  value: String(n),
  choices: [{ value: String(n), label: n + ' km/h' }],
})
const wing = (on) => ({
  key: 'wing',
  title: 'Wing',
  value: String(on),
  choices: [
    { value: 'true', label: 'Better grip' },
    { value: 'false', label: 'Stock' },
  ],
})
test('a common starting point separates conflicts from one-sided and identical changes', () => {
  const base = [wing(false), speed(190)],
    left = [wing(true), speed(160)],
    right = [speed(250), wing(false)]
  const [clash, solo] = settingsDiff(base, left, right)
  assert.deepEqual(clash.deltas, [-30, 60])
  assert.equal(clash.kind, 'conflict')
  assert.equal(clash.before, '190 km/h')
  assert.equal(solo.kind, 'independent')
  assert.deepEqual(solo.changed, [true, false])
  assert.deepEqual(solo.values, ['Better grip', 'Stock'])
  assert.deepEqual(settingsDiff(base, right, left)[0].deltas, [60, -30])
  assert.deepEqual(settingsDiff(base, base, base), [])
  assert.ok(settingsDiff(base, left, left).every((row) => row.kind === 'shared'))
  assert.equal(settingsDiff(base, base, right)[0].kind, 'independent')
})
test('added and missing controls stay distinct, and semantic labels are never subtracted', () => {
  const base = flightSettings({ lift: 360, shield: false, rainbow: false })
  const left = flightSettings({ lift: 485, shield: false, rainbow: true })
  const right = flightSettings({ lift: 305, shield: true, rainbow: false })
  const jump = settingsDiff(base, left, right)[0]
  assert.equal(jump.kind, 'conflict')
  assert.deepEqual(jump.values, ['High jump', 'Gentle hop'])
  assert.deepEqual(jump.deltas, [])
  assert.equal(settingsDiff([], [], [wing(true)])[0].kind, 'independent')
  assert.equal(settingsDiff([speed(190)], [], [speed(250)])[0].kind, 'conflict')
})
test('pixel comparison rejects small compression changes and isolated specks', () => {
  const a = new Uint8Array(4 * 16),
    b = new Uint8Array(a.length)
  assert.equal(differentPixels(a, b, 4, 4).count, 0)
  b.fill(4)
  b[0] = 255
  assert.equal(differentPixels(a, b, 4, 4).count, 0)
  for (const n of [10, 11, 14, 15]) b[4 * n] = 255
  assert.equal(differentPixels(a, b, 4, 4).count, 4)
})
