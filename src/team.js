// An append-only drop folder. Each review and snapshot is a separate file
// so two offline writers never need to replace a shared index.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, lstatSync, readdirSync, renameSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { validateTake } from './take.js'

const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/
const uuid = /^[0-9a-f-]{36}$/
function field(s, max) {
  if (typeof s !== 'string' || !s.trim() || s.length > max || /[\x00-\x1f]/.test(s))
    throw Error('Check your name and message.')
  return s.trim()
}
function clean(row) {
  const { sha, at, kind } = row
  if (
    !oid.test(String(sha)) ||
    typeof sha !== 'string' ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    at > 8640000000000000
  )
    throw Error('Invalid revision.')
  const item = { sha, at, kind, author: field(row.author, 36), branch: field(row.branch, 90) }
  if (kind === 'branch') return item
  if (!['comment', 'approve', 'changes'].includes(kind)) throw Error('Choose a review.')
  item.text = field(row.text, 600)
  if (row.take) {
    const { events, duration, time } = row.take
    if (!Number.isInteger(time) || time < 0 || time > duration)
      throw Error('Invalid playtest position.')
    item.take = { events: validateTake(events, duration), duration, time }
  }
  return item
}
export function team(repo, folder) {
  const shared = Boolean(folder)
  const root = shared ? resolve(folder) : join(repo.gitDir, 'playfork')
  const dir = join(root, 'playfork-v1', repo.rootCommit)
  function save(record, bytes) {
    const row = clean({ ...record, at: Date.now() })
    const id = randomUUID()
    mkdirSync(dir, { recursive: true })
    const publish = (extension, data) => {
      const path = join(dir, id + extension)
      writeFileSync(path + '.part', data, { flag: 'wx', mode: shared ? 0o660 : 0o600 })
      renameSync(path + '.part', path)
    }
    if (bytes) publish('.bundle', bytes)
    publish('.json', JSON.stringify(row))
    return { ...row, id }
  }
  function file(id, ext, max) {
    if (!uuid.test(id)) throw Error('Unknown shared item.')
    const path = join(dir, id + ext)
    const stat = lstatSync(path)
    if (!stat.isFile() || stat.size > max) throw Error('Invalid shared file.')
    return readFileSync(path)
  }
  const read = (id) => ({ ...clean(JSON.parse(file(id, '.json', 65536).toString())), id })
  function list() {
    let files
    try {
      files = readdirSync(dir)
    } catch (err) {
      if (err.code === 'ENOENT') return { shared, items: [] }
      throw Error('Cannot open the review folder.')
    }
    const items = [],
      invalid = []
    for (const name of files) {
      if (!name.endsWith('.json') || !uuid.test(name.slice(0, -5))) continue
      try {
        items.push(read(name.slice(0, -5)))
      } catch {
        invalid.push(name)
      }
    }
    items.sort((a, b) => b.at - a.at)
    return { shared, items, invalid: invalid.length }
  }
  function submit(record) {
    if (!record || repo.head(record.branch) !== record.sha)
      throw Error('Branch moved. Refresh before reviewing.')
    if (record.kind === 'branch') {
      if (!shared) throw Error('Configure PLAYFORK_TEAM to share a branch.')
      return save(record, Buffer.from(repo.pack(record.branch, record.sha), 'base64'))
    }
    return save(record)
  }
  function receive(id, name, sha) {
    if (!shared || typeof id !== 'string') throw Error('No team folder.')
    const item = read(id)
    if (item.kind !== 'branch' || item.sha !== sha)
      throw Error('Review the current snapshot first.')
    return repo.unpack(name, file(id, '.bundle', 16 * 1024 * 1024).toString('base64'), sha)
  }
  return { list, submit, receive, shared }
}
