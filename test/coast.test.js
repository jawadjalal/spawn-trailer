import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { repository, slipstream } from '../src/git.js'
import { layout } from '../web/graph.js'
import { play } from '../games/slipstream/slipstream.js'

test('the graph follows the real split, clash, preview and merge commit', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'coast-'))
  let cleanup
  t.after(() => {
    cleanup?.()
    rmSync(root, { recursive: true, force: true })
  })
  const dest = join(root, 'worktrees')
  const repo = repository(slipstream(join(root, 'game'), dest), dest)
  const pair = ['rear-wing', 'nitro']
  const before = repo.compare(...pair)
  assert.equal(before.title, 'Slipstream')
  assert.equal(layout(before.history, pair).lanes, 2)
  const merge = repo.plan(...pair)
  cleanup = merge.close
  assert.equal(merge.conflicts.length, 1)
  assert.equal(merge.conflicts[0].advice.pick, 0)
  const fast = merge.build([1]),
    balanced = merge.build([0])
  assert.equal(fast.game.topSpeed, 250)
  assert.equal(balanced.game.topSpeed, 160)
  assert.ok(balanced.game.wing && balanced.game.nitro)
  assert.deepEqual(repo.compare(...pair).history, before.history)
  merge.accept('both', balanced.sha)
  const after = repo.compare('main', 'both')
  const tip = layout(after.history, pair).rows.find((n) => n.sha === balanced.sha)
  assert.deepEqual(
    tip.edges.map((e) => e.from.sha),
    [before.left.sha, before.right.sha],
  )
  assert.equal(after.left.sha, before.base)
  assert.equal(after.left.game.topSpeed, 190)
  assert.equal(after.left.game.wing, false)
})

test('linear commits collapse, including history truncated before a fork', () => {
  const node = (sha, parents, refs = []) => ({ sha, parents, refs })
  const a = node('a', ['0']),
    b = node('b', ['a']),
    c = node('c', ['b'], ['main', 'stock'])
  const { rows } = layout([a, b, c], ['stock', 'main'])
  assert.deepEqual(
    rows.map((r) => r.sha),
    ['a', 'c'],
  )
  assert.equal(rows.at(-1).edges[0].count, 2)
})

test('nitro accelerates, steering affects pickups and the sprint ends', () => {
  function drive(nitro, dx = 0) {
    const records = []
    const race = play({ getContext: () => null }, { nitro, wing: true, topSpeed: 160 }, (v) =>
      records.push(v),
    )
    for (let i = 0; i < 2400; i++) race.update(1 / 60, { launch: i === 0, dx })
    return records
  }
  const slow = drive(false),
    fast = drive(true)
  assert.ok(slow.findIndex((v) => v.Speed === 160) > fast.findIndex((v) => v.Speed === 160))
  assert.equal(fast.at(-1).Metres, 900)
  assert.ok(fast.at(-1).Rings > drive(true, 1).at(-1).Rings)
})

test('a team can see an asset change alongside annotated tuning', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'coast-assets-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dest = join(root, 'worktrees')
  const repo = repository(slipstream(join(root, 'game'), dest), dest)
  const before = repo.compare('rear-wing', 'nitro')
  const cwd = before.left.path
  assert.deepEqual(before.left.extra, [])
  writeFileSync(join(cwd, 'track.map'), 'new finish line')
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Mia', '-c', 'user.email=mia@example.test', ...args], {
      cwd,
    })
  git('add', 'track.map')
  git('commit', '-m', 'Move the finish line past the bridge')
  const after = repo.compare('rear-wing', 'nitro')
  assert.deepEqual(after.differences, before.differences)
  assert.deepEqual(after.left.extra, ['Move the finish line past the bridge'])
  assert.deepEqual(after.right.extra, [])
})
