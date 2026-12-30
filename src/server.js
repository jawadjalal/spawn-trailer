import { team } from './team.js'
import { validateTake } from './take.js'
import { record } from './replay.js'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { sample, repository, slipstream, starbreaker } from './git.js'
import { consult } from './advice.js'
import { room, snapshot, check, withPreview } from './spawn.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const port = Number(process.env.PORT || 3000)
const address = '127.0.0.1:' + port
const repo = repository(
  process.argv[2] === '--honey'
    ? sample(join(homedir(), '.playfork', 'honey-hop'))
    : process.argv[2] === '--starbreaker'
      ? starbreaker(join(homedir(), '.playfork', 'starbreaker-lab'))
      : process.argv[2]
        ? resolve(process.argv[2])
        : slipstream(join(homedir(), '.playfork', 'slipstream')),
)
const people = team(repo, process.env.PLAYFORK_TEAM)
const files = {
  '/inspect.js': 'web/inspect.js',
  '/workspace.js': 'web/workspace.js',
  '/': 'web/index.html',
  '/app.js': 'web/app.js',
  '/race.js': 'games/slipstream/slipstream.js',
  '/graph.js': 'web/graph.js',
  '/space.js': 'games/starbreaker/starbreaker.js',
  '/replay.js': 'web/replay.js',
  '/take.js': 'src/take.js',
  '/flight.js': 'honey/flight.js',
  '/style.css': 'web/style.css',
  '/icons.js': 'node_modules/lucide/dist/umd/lucide.min.js',
  '/body.woff2': 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  '/display.woff2':
    'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
}
const rooms = new Map(),
  allowed = new Set()
let pending,
  recording = false
function dispose() {
  pending?.plan.close()
  pending = null
}
function stop() {
  for (const r of rooms.values()) r.close()
  dispose()
  process.exit()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
async function api({
  action,
  left,
  right,
  name,
  edit,
  id,
  choices,
  sha,
  events,
  duration,
  shas,
  bundle,
  record: entry,
}) {
  if (action === 'people') return people.list()
  if (action === 'submit') return people.submit(entry)
  if (action === 'receive') return { sha: people.receive(id, name, sha) }
  if (action === 'forkRevision') return { path: repo.forkRevision(sha, name) }
  if (action === 'compare') {
    const all = repo.list()
    left =
      left ||
      (all.includes('rear-wing') ? 'rear-wing' : null) ||
      (all.includes('wingmen') ? 'wingmen' : null) ||
      (all.includes('rainbow-trail') ? 'rainbow-trail' : all.includes('main') ? 'main' : all[0])
    right =
      right ||
      (all.includes('nitro') ? 'nitro' : null) ||
      (all.includes('ion-shield') ? 'ion-shield' : null) ||
      (all.includes('bubble-shield') ? 'bubble-shield' : all.find((v) => v !== left) || left)
    const data = repo.compare(left, right)
    allowed.add(data.left.sha)
    allowed.add(data.right.sha)
    return { ...data, shared: people.shared }
  }
  if (action === 'pack' && allowed.has(sha)) return { bundle: repo.pack(name, sha) }
  if (action === 'unpack') return { sha: repo.unpack(name, bundle) }
  if (action === 'branch') {
    if (sha && repo.head(left) !== sha)
      throw Error('Branch moved. Refresh to compare the latest settings.')
    return { path: repo.branch(left, name, edit) }
  }
  if (action === 'play' && repo.spawn && allowed.has(sha)) {
    if (recording && !rooms.has(sha))
      throw Error('Finish the current playtest before opening another room.')
    if (!rooms.has(sha)) {
      if (rooms.size >= 3) {
        const first = rooms.keys().next().value
        rooms.get(first).close()
        rooms.delete(first)
      }
      const r = room(repo, sha)
      rooms.set(sha, r)
      r.child.once('exit', () => {
        if (rooms.get(sha) === r) {
          rooms.delete(sha)
          r.close()
        }
      })
    }
    const r = rooms.get(sha)
    // Evict the least recently used room, never the other half of a fresh pair.
    rooms.delete(sha)
    rooms.set(sha, r)
    try {
      const url = await r.ready
      r.photo ??= snapshot(url).catch(() => null)
      return { url, photo: await r.photo }
    } catch (e) {
      if (rooms.get(sha) === r) rooms.delete(sha)
      r.close()
      throw e
    }
  }
  if (action === 'run' && repo.spawn) {
    if (recording) throw Error('A playtest is already running.')
    const tape = validateTake(events, duration)
    if (
      !Array.isArray(shas) ||
      shas.length < 1 ||
      shas.length > 2 ||
      shas.some((s) => !rooms.has(s))
    )
      throw Error('Wait for the previews, then run again.')
    recording = true
    try {
      // Separate fresh pages isolate state and avoid two games fighting for the GPU.
      const tracks = []
      for (const ref of shas) {
        const url = await rooms.get(ref).ready
        tracks.push(await withPreview(url, (page) => record(page, tape, duration)))
      }
      return { tracks }
    } finally {
      recording = false
    }
  }
  if (action === 'plan') {
    dispose()
    const plan = repo.plan(left, right, shas)
    const key = randomUUID()
    pending = { plan, key }
    const conflicts = await Promise.all(
      plan.conflicts.map(async (c) => {
        const { sources, ...view } = c
        return { ...view, advice: await consult(c) }
      }),
    )
    return { id: key, conflicts }
  }
  if (!pending || pending.key !== id) throw Error('Review expired. Start a new merge.')
  const item = pending
  if (action === 'build') {
    if (item.building) throw Error('Another preview is compiling.')
    item.checked = null
    item.building = true
    try {
      const candidate = item.plan.build(choices)
      if (repo.spawn) await check(repo, candidate.sha)
      allowed.add(candidate.sha)
      item.checked = candidate.sha
      return candidate
    } finally {
      item.building = false
    }
  }
  if (action === 'accept' && item.checked && sha === item.checked) {
    item.plan.accept(name, sha)
    dispose()
    return { name, sha }
  }
  if (action === 'cancel') {
    dispose()
    return {}
  }
  throw Error('Preview this merge first.')
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.headers.host !== address && req.headers.host !== 'localhost:' + port) {
    res.writeHead(403)
    return res.end()
  }
  const file = Object.hasOwn(files, req.url) ? files[req.url] : null
  if (req.method === 'GET' && file) {
    const type = { html: 'text/html', css: 'text/css', js: 'text/javascript', woff2: 'font/woff2' }[
      file.split('.').pop()
    ]
    res.setHeader('Content-Type', type)
    return res.end(readFileSync(join(root, file)))
  }
  if (
    req.method !== 'POST' ||
    !['/api', '/import'].includes(req.url) ||
    req.headers.origin !== 'http://' + req.headers.host ||
    req.headers['content-type'] !== 'application/json'
  ) {
    res.writeHead(403)
    return res.end()
  }
  res.setHeader('Content-Type', 'application/json')
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > (req.url === '/import' ? 22400000 : 32000))
        throw Error('Request too large.')
    }
    const request = JSON.parse(body)
    if ((request.action === 'unpack') !== (req.url === '/import')) throw Error('Invalid request.')
    res.end(JSON.stringify(await api(request)))
  } catch (err) {
    res.writeHead(400)
    res.end(
      JSON.stringify({
        error: err.message.replace(/sak_\S+|https?:\/\/\S+/g, '[private]').slice(0, 550),
      }),
    )
  }
}).listen(port, '127.0.0.1', () => console.log('Playfork · ' + repo.title + ' · http://' + address))
