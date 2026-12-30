import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { team } from '../src/team.js'
import { repository, slipstream } from '../src/git.js'
import { preset } from '../src/take.js'
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'playfork-shared-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const trees = join(root, 'trees')
  const repo = repository(slipstream(join(root, 'game'), trees), trees)
  const folder = join(root, 'team')
  const dir = join(folder, 'playfork-v1', repo.rootCommit)
  const record = { branch: 'nitro', sha: repo.head('nitro'), author: 'Leo', kind: 'branch' }
  return { repo, dir, shared: team(repo, folder), record }
}

test('feedback stays local by default, tied to one revision and valid controls', (t) => {
  const { repo, shared, record } = setup(t)
  assert.throws(
    () => repo.plan('rear-wing', 'nitro', [repo.head('main'), record.sha]),
    /changed since comparison/,
  )
  const local = team(repo)
  assert.throws(() => local.submit(record), /PLAYFORK_TEAM/)
  const take = { ...preset('Slipstream'), time: 3800 }
  const note = { ...record, kind: 'changes', text: 'Slow down here', take }
  const saved = local.submit(note)
  assert.deepEqual(team(repo).list().items, [saved])
  assert.equal(shared.list().items.length, 0)
  assert.throws(() => shared.submit({ ...note, sha: repo.head('main') }), /moved/)
  assert.throws(() => shared.submit({ ...note, take: { ...take, time: 9000 } }), /position/)
  assert.throws(
    () => shared.submit({ ...note, take: { ...take, events: [{ at: 0, op: 'down', key: 'F5' }] } }),
    /Unsupported/,
  )
  assert.throws(() => shared.submit({ ...note, kind: 'other' }), /review/)
  assert.throws(() => shared.submit({ ...note, text: ' ' }), /message/)
  assert.throws(() => repo.forkRevision('HEAD', 'other'), /revision/)
  assert.throws(() => repo.forkRevision(record.sha, 'main'), /exists/)
})

test('bad records are isolated and a swapped bundle cannot create a ref', (t) => {
  const { dir, shared, repo, record } = setup(t)
  const { id, sha } = shared.submit(record)
  const bundle = join(dir, id + '.bundle')
  const original = readFileSync(bundle)
  const tip = repo.head('rear-wing')
  const other = Buffer.from(repo.pack('rear-wing', tip), 'base64')
  writeFileSync(join(dir, randomUUID() + '.json'), 'bad JSON')
  symlinkSync(join(dir, id + '.json'), join(dir, randomUUID() + '.json'))
  assert.equal(shared.list().invalid, 2)
  assert.equal(shared.list().items.length, 1)
  assert.throws(() => shared.receive('../' + id, 'test', sha), /Unknown/)
  assert.throws(() => shared.receive(id, 'main', sha), /exists/)
  assert.throws(() => shared.receive(id, 'test', tip), /current/)
  writeFileSync(bundle, other)
  assert.throws(() => shared.receive(id, 'test', sha), /match/)
  assert.ok(!repo.list().includes('test'))
  writeFileSync(bundle, original)
  assert.equal(shared.receive(id, 'test', sha), sha)
  assert.equal(repo.head('test'), sha)
})
