import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { sample, repository } from './git.js'
import { consult } from './advice.js'
import { room, snapshot, check } from './spawn.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const port = Number(process.env.PORT || 3000)
const address = '127.0.0.1:' + port
const repo = repository(
  process.argv[2] ? resolve(process.argv[2]) : sample(join(homedir(), '.playfork', 'honey-hop')),
)
const files = {
  '/': 'web/index.html',
  '/app.js': 'web/app.js',
  '/flight.js': 'honey/flight.js',
  '/style.css': 'web/style.css',
  '/icons.js': 'node_modules/lucide/dist/umd/lucide.min.js',
  '/body.woff2': 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  '/display.woff2':
    'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
}
const rooms = new Map(),
  allowed = new Set()
let pending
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
async function api({ action, left, right, name, edit, id, choices, sha }) {
  if (action === 'compare') {
    const all = repo.list()
    left =
      left ||
      (all.includes('rainbow-trail') ? 'rainbow-trail' : all.includes('main') ? 'main' : all[0])
    right =
      right ||
      (all.includes('bubble-shield') ? 'bubble-shield' : all.find((v) => v !== left) || left)
    const data = repo.compare(left, right)
    allowed.add(data.left.sha)
    allowed.add(data.right.sha)
    return data
  }
  if (action === 'branch') return { path: repo.branch(left, name, edit) }
  if (action === 'play' && repo.spawn && allowed.has(sha)) {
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
    try {
      const url = await r.ready
      r.photo ??= snapshot(url).catch(() => null)
      return { url, photo: await r.photo }
    } catch (e) {
      rooms.delete(sha)
      r.close()
      throw e
    }
  }
  if (action === 'plan') {
    dispose()
    const plan = repo.plan(left, right)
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
    item.checked = null
    const candidate = item.plan.build(choices)
    if (repo.spawn) await check(repo, candidate.sha)
    allowed.add(candidate.sha)
    item.checked = candidate.sha
    return candidate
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
    req.url !== '/api' ||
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
      if (body.length > 32000) throw Error('Request too large.')
    }
    res.end(JSON.stringify(await api(JSON.parse(body))))
  } catch (err) {
    res.writeHead(400)
    res.end(
      JSON.stringify({
        error: err.message.replace(/sak_\S+|https?:\/\/\S+/g, '[private]').slice(0, 550),
      }),
    )
  }
}).listen(port, '127.0.0.1', () => console.log('Playfork · ' + repo.title + ' · http://' + address))
