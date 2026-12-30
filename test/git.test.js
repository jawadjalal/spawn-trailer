import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { repository } from '../src/git.js'
import { recommend } from '../src/advice.js'
import { flight } from '../honey/flight.js'
import { tuning } from '../honey/tuning.js'

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'playfork-test-'))
  const cleanups = []
  t.after(() => {
    for (const close of cleanups) close()
    rmSync(cwd, { force: true, recursive: true })
  })
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=test', '-c', 'user.email=local@example.invalid', ...args],
      { cwd, encoding: 'utf8' },
    ).trim()
  git('init', '-b', 'main')
  function set(path, text) {
    if (text === null) git('rm', '--', path)
    else writeFileSync(join(cwd, path), text)
  }
  function commit(name, files) {
    if (name !== 'main') git('switch', '--quiet', '-c', name, 'main')
    for (const [file, text] of Object.entries(files)) set(file, text)
    git('add', '-A')
    git('commit', '-m', name)
    git('switch', '--quiet', 'main')
  }
  const repo = repository(cwd, join(cwd, '.git', 'test-branches'))
  function plan() {
    const p = repo.plan('a', 'b')
    cleanups.push(p.close)
    return p
  }
  return { git, commit, set, repo, plan, cleanups }
}
test('edits in one file survive either clash resolution and main stays dirty', (t) => {
  const { git, commit, plan, set } = fixture(t)
  const base = Array.from({ length: 30 }, (_, i) => 'line ' + i + '\n').join('')
  commit('main', { 'play.js': base })
  commit('a', { 'play.js': base.replace('line 1\n', 'rainbow\n').replace('line 12', 'jump 12') })
  commit('b', { 'play.js': base.replace('line 27', 'shield').replace('line 12', 'jump 7') })
  const main = git('rev-parse', 'main')
  set('play.js', 'my unsaved work')
  const p = plan()
  assert.equal(p.conflicts.length, 1)
  assert.throws(() => p.build([]))
  const a = p.build([0])
  const b = p.build([1])
  assert.match(git('show', a.sha + ':play.js'), /rainbow[\s\S]*jump 12[\s\S]*shield/)
  assert.match(git('show', b.sha + ':play.js'), /rainbow[\s\S]*jump 7[\s\S]*shield/)
  assert.throws(() => p.accept('stale', a.sha))
  assert.throws(() => p.accept('main', b.sha))
  p.accept('mixed', b.sha)
  assert.equal(git('rev-parse', 'mixed'), b.sha)
  assert.equal(
    git('show', '-s', '--format=%P', 'mixed'),
    git('rev-parse', 'a') + ' ' + git('rev-parse', 'b'),
  )
  assert.equal(git('rev-parse', 'main'), main)
  assert.match(git('diff'), /my unsaved work/)
})
test('separate clashes in a single file can choose opposite sides', (t) => {
  const { git, commit, plan } = fixture(t)
  const source = 'jump: 40\n' + 'unchanged\n'.repeat(16) + 'gravity: 20\n'
  commit('main', { 'world.yml': source })
  commit('a', { 'world.yml': source.replace('40', '99').replace('20', '17') })
  commit('b', { 'world.yml': source.replace('40', '25').replace('20', '10') })
  const p = plan()
  assert.equal(p.conflicts.length, 2)
  const { sha } = p.build([1, 0])
  assert.equal(
    git('show', sha + ':world.yml'),
    source.replace('40', '25').replace('20', '17').trim(),
  )
})
test('a clean merge is blocked when a parent moves', (t) => {
  const { git, commit, plan } = fixture(t)
  commit('main', { start: 'x' })
  commit('a', { day: 'daylight' })
  commit('b', { night: 'twilight' })
  const p = plan()
  assert.equal(p.conflicts.length, 0)
  const { sha } = p.build([])
  git('branch', '-f', 'b', 'main')
  assert.throws(() => p.accept('combined', sha), /changed/)
  assert.equal(git('branch', '--list', 'combined'), '')
})
test('modify/delete, concurrent additions and binary data preserve whole blobs', (t) => {
  const { git, commit, plan } = fixture(t)
  commit('main', { delete: 'old', art: Buffer.from([0, 1]) })
  commit('a', { delete: null, 'new item': 'A', art: Buffer.from([0, 2]) })
  commit('b', { delete: 'new', 'new item': 'B', art: Buffer.from([0, 3]) })
  const p = plan()
  assert.equal(p.conflicts.length, 3)
  const { sha } = p.build(p.conflicts.map((c) => (c.file === 'delete' ? 0 : 1)))
  assert.equal(git('ls-tree', sha, 'delete'), '')
  assert.equal(git('rev-parse', sha + ':art'), git('rev-parse', 'b:art'))
  assert.equal(git('show', sha + ':new item'), 'B')
})
test('sample branches are worktrees and compare real tuning changes', (t) => {
  const { git, commit, repo, cleanups } = fixture(t)
  commit(
    'main',
    Object.fromEntries(
      ['flight.js', 'tuning.js', 'board.js'].map((file) => [file, readFileSync('honey/' + file)]),
    ),
  )
  for (const name of ['../bad', '--help', 'main', 'fake..name'])
    assert.throws(() => repo.branch('main', name))
  assert.throws(() => repo.branch('main', 'invalid', { lift: 0 }))
  assert.deepEqual(repo.list(), ['main'])
  repo.branch('main', 'a', { lift: 485, rainbow: true })
  repo.branch('main', 'b', { lift: 305, shield: true })
  const { left, right } = repo.compare('a', 'b')
  assert.match(left.changes[0], /rainbow/)
  assert.match(right.changes[0], /bubble/)
  const p = repo.plan('a', 'b')
  cleanups.push(p.close)
  assert.equal(p.conflicts[0].advice.pick, 1)
  assert.deepEqual(p.build([1]).game, { ...tuning, lift: 305, shield: true, rainbow: true })
  assert.equal(git('status', '--porcelain'), '')
})
test('local model follows lower disruption and abstains on ties', () => {
  assert.equal(recommend('speed: 4', 'speed: 5', 'speed: 12').pick, 0)
  assert.equal(recommend('speed: 4', 'speed: 12', 'speed: 5').pick, 1)
  assert.equal(recommend('x', 'y', 'z'), null)
})
test('same taps collect stars and spend the shield before losing a heart', () => {
  const scores = []
  let shields = 0,
    hearts = 0
  const ctx = new Proxy(
    {
      canvas: { width: 960, height: 600 },
      ellipse: (_x, _y, w) => {
        if (w === 91) shields++
      },
      fill: () => {
        if (ctx.fillStyle === '#ff4c76') hearts++
      },
      createLinearGradient: () => ({ addColorStop() {} }),
      fillText: (text) => scores.push(text),
    },
    { get: (target, key) => target[key] ?? (() => {}) },
  )
  const game = flight(ctx, { ...tuning, rainbow: true, shield: true, lift: 305 })
  for (let frame = 0; frame < 144; frame++) {
    if ([0, 13, 26, 38, 53, 71, 83, 95, 109, 122, 135].includes(frame)) game.hop()
    for (let i = 0; i < 3; i++) game.tick(1 / 72)
    game.draw()
  }
  assert.ok(shields > 0 && shields < 144)
  assert.equal(hearts, 144 * 3)
  assert.ok(scores.includes('03'))
  assert.ok(+scores.at(-1) >= 5)
  game.reset()
  game.draw()
  assert.equal(scores.at(-1), '00')
})
test('freeform player notes and familiar mechanics explain a non-sample branch', async () => {
  const { playerChanges } = await import('../src/changes.js')
  const diff =
    'diff --git a/setup.js b/setup.js\n-const walkSpeed = 2;\n+const walkSpeed = 5;\n-  gravity: -10\n+  gravity: -5'
  assert.deepEqual(playerChanges(diff, 'player: Dodge falling rocks'), [
    'Dodge falling rocks',
    'Walks faster',
    'Floats longer before landing',
  ])
  assert.deepEqual(playerChanges(diff + '\n+ const walkSpeed = 6;', ''), [
    'Floats longer before landing',
  ])
})

test('a friend can bring a branch by incremental Git bundle', (t) => {
  const { git, commit, repo, plan } = fixture(t)
  commit('main', { world: 'original' })
  commit('a', { pickup: 'stars' })
  const peer = mkdtempSync(join(tmpdir(), 'playfork-peer-'))
  t.after(() => rmSync(peer, { force: true, recursive: true }))
  git('clone', '-q', '--single-branch', '--no-local', '.', peer)
  const friend = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Friend', '-c', 'user.email=friend@example.invalid', ...args],
      { cwd: peer, stdio: 'pipe' },
    )
  friend('switch', '-c', 'night')
  writeFileSync(join(peer, 'sky'), 'twilight')
  friend('add', 'sky')
  friend('commit', '-m', 'The sky turns violet at dusk')
  friend('bundle', 'create', 'night.bundle', 'main..night')
  git('fetch', '--quiet', join(peer, 'night.bundle'), 'refs/heads/night:refs/heads/b')
  const p = plan()
  p.accept('joint', p.build([]).sha)
  assert.equal(git('show', 'joint:sky'), 'twilight')
  assert.equal(git('show', 'joint:pickup'), 'stars')
  assert.equal(repo.compare('a', 'b').right.author, 'Friend')
})
