import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { starbreaker, repository } from '../src/git.js'
import { controls, tune } from '../src/loadout.js'
import { validateTake, parseTake, preset } from '../src/take.js'
import { metric, send } from '../src/replay.js'
import { play } from '../games/starbreaker/starbreaker.js'

test('the two trial commits vary only the cannon and accepting reuses the tested commit', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'starbreaker-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const home = join(dir, 'worktrees')
  const root = starbreaker(join(dir, 'game'), home)
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const repo = repository(root, home)
  const baseline = repo.head('main')
  const pair = repo.compare('wingmen', 'ion-shield')
  assert.equal(pair.left.author, 'Mia')
  assert.equal(pair.right.author, 'Leo')
  const plan = repo.plan('wingmen', 'ion-shield')
  try {
    assert.equal(plan.conflicts.length, 1)
    assert.deepEqual(plan.conflicts[0].labels, ['Rapid fire', 'Heavy blasts'])
    assert.equal(plan.conflicts[0].advice.pick, 0)
    const a = plan.build([0]),
      b = plan.build([1])
    assert.equal(a.game.fireDelay, 150)
    assert.equal(b.game.fireDelay, 480)
    for (const version of [a, b]) {
      assert.ok(version.game.drones && version.game.barrier)
      assert.equal(
        git('show', '-s', '--format=%P', version.sha),
        pair.left.sha + ' ' + pair.right.sha,
      )
    }
    assert.throws(() => plan.accept('stale', a.sha))
    assert.equal(plan.build([0]).sha, a.sha)
    plan.accept('winning', a.sha)
    assert.equal(repo.head('winning'), a.sha)
    assert.equal(repo.head('main'), baseline)
    assert.equal(git('status', '--porcelain'), '')
  } finally {
    plan.close()
  }
})
test('a creator can expose controls without executing project code or accepting arbitrary edits', () => {
  const src = '// @playfork Clouds | true=Cloudy | false=Clear\r\nexport const cloudy = true;\r\n'
  assert.equal(controls(src)[0].title, 'Clouds')
  assert.equal(tune(src, { cloudy: false }).text, src.replace('true;', 'false;'))
  for (const values of [{ cloudy: 'eval(0)' }, { cloudy: [false] }, { x: 2 }, null])
    assert.throws(() => tune(src, values))
  for (const malformed of [
    src.replace('false=Clear', 'bad'),
    src.replace('false=', 'true='),
    src.replace('true;', 'go();'),
  ])
    assert.deepEqual(controls(malformed), [])
  assert.throws(() => controls(src + src))
})
test('recordings are bounded, chronological and only address game controls', async () => {
  const events = [
    { at: 0, key: 'Space', op: 'down' },
    { at: 80, op: 'press', x: 1, y: 1 },
  ]
  assert.deepEqual(validateTake(events, 500), events)
  const flight = preset('Starbreaker')
  assert.deepEqual(parseTake(JSON.stringify(flight)), flight)
  assert.throws(() => parseTake(' '.repeat(33000)))
  assert.throws(() => parseTake('{"events":[1],"duration":1000}'))
  for (const bad of [
    [],
    events.toReversed(),
    Array(361).fill(events[0]),
    [{ at: 0, key: 'Meta', op: 'down' }],
    [{ at: 501, key: 'KeyX', op: 'up' }],
    [{ at: 0, x: -1, y: 0, op: 'move' }],
  ])
    assert.throws(() => validateTake(bad, 500))
  assert.throws(() => validateTake(events, 12001))
  const calls = []
  const page = {
    viewportSize: () => ({ width: 800, height: 500 }),
    mouse: { move: (...p) => calls.push(p), down: () => calls.push('click') },
  }
  await send(page, events[1])
  assert.deepEqual(calls, [[799, 499], 'click'])
  assert.deepEqual(metric('Playfork {"HP":5}'), { HP: 5 })
  for (const text of [
    'private',
    'Playfork {"note":"secret"}',
    'Playfork []',
    'Playfork {"<bad>":1}',
  ])
    assert.equal(metric(text), undefined)
})
test('the sample flight shoots, spends shield before hull, and repeats with the same controls', (t) => {
  // Skip the static background paint in Node. Movement and collisions still run.
  globalThis.OffscreenCanvas = class {
    getContext() {
      return new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
    }
  }
  t.after(() => delete globalThis.OffscreenCanvas)
  const fly = () => {
    const reports = []
    const flight = play(
      { getContext: () => ({}) },
      { drones: true, barrier: true, fireDelay: 150 },
      (data) => reports.push(data),
    )
    for (let i = 0; i < 1080; i++)
      flight.update(1 / 60, {
        launch: i === 0,
        dx: 0,
        dy: (i >= 67 && i < 82) || (i >= 275 && i < 289) ? -1 : i >= 165 && i < 192 ? 1 : 0,
      })
    return reports
  }
  const runs = fly()
  assert.deepEqual(runs, fly())
  assert.ok(runs.at(-1).Score > 0)
  assert.ok(runs.some((s) => s.Shield === 1 && s.Hull === 3))
})

test('a file carries one new branch between two separate clones without moving either main', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'exchange-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const trees = join(dir, 'trees')
  const src = starbreaker(join(dir, 'src'), trees)
  const dst = join(dir, 'dst')
  execFileSync('git', ['clone', '--quiet', '--single-branch', '--no-local', src, dst])
  const alice = repository(src, trees),
    bob = repository(dst, trees)
  const base = bob.head('main'),
    sha = alice.head('wingmen')
  assert.throws(() => alice.pack('wingmen', base))
  const file = alice.pack('wingmen', sha)
  assert.throws(() => bob.unpack('main', file))
  assert.throws(() => bob.unpack('new', 'garbage'))
  assert.equal(bob.unpack('friend/wingmen', file), sha)
  assert.throws(() => bob.unpack('friend/wingmen', file))
  assert.equal(bob.head('friend/wingmen'), sha)
  assert.equal(bob.head('main'), base)
  assert.equal(alice.head('main'), base)
  assert.deepEqual(bob.list().sort(), ['friend/wingmen', 'main'])
})
