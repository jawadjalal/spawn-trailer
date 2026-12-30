// Two independent repositories, browsers and local servers. Only the folder is shared.
import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { slipstream, repository } from '../src/git.js'

const root = mkdtempSync(join(tmpdir(), 'playfork-team-'))
const servers = [],
  errors = [],
  pages = []
const seed = slipstream(join(root, 'seed'), join(root, 'trees'))
const games = ['studio', 'rival'].map((name) => {
  const dir = join(root, name)
  execFileSync('git', ['clone', '-q', '--single-branch', '--no-local', seed, dir])
  return dir
})
const main = repository(games[0]).head('main')
const browser = await chromium.launch(
  process.env.PLAYFORK_CHROME
    ? { executablePath: process.env.PLAYFORK_CHROME }
    : { channel: 'chrome' },
)
const shot = async (p, id) => {
  console.log(id)
  if (process.env.PLAYFORK_SHOTS) {
    await p.waitForTimeout(600)
    await p.screenshot({ path: join(process.env.PLAYFORK_SHOTS, id + '.png') })
  }
}
async function start(i) {
  const port = Number(process.env.TEST_PORT || 3497) + i
  const server = spawn(process.execPath, ['src/server.js', games[i]], {
    env: {
      ...process.env,
      HOME: join(root, String(i)),
      PORT: port,
      PLAYFORK_TEAM: join(root, 'team'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  servers.push(server)
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Server exited')
    }),
  ])
  const p = await browser.newPage({ viewport: { width: 1440, height: 930 } })
  pages.push(p)
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', async (r) => {
    if (!r.ok()) console.error('HTTP', r.status(), (await r.json()).error?.slice(0, 120))
  })
  await p.goto('http://127.0.0.1:' + port)
  const name = i ? 'nitro' : 'rear-wing'
  await p.click('#branch')
  await p.fill('#name', name)
  await p.fill('#author', i ? 'Leo' : 'Mia')
  await p.check('[data-field="' + (i ? 'nitro' : 'wing') + '"]')
  await p.selectOption('[data-field="topSpeed"]', i ? '250' : '160')
  await shot(p, 'create' + i)
  await p.click('#createBtn')
  await p.waitForFunction((n) => document.querySelector('#version1')?.value === n, name)
  await p.waitForSelector('canvas')
  return p
}
async function replay(p) {
  await p.click('#run')
  await p.waitForSelector('#time')
  await p.locator('#time').fill('3800')
}
try {
  const a = await start(0),
    b = await start(1)
  await b.click('#people')
  await b.fill('#owner', 'Leo')
  await shot(b, 'share')
  await b.click('#sendSnapshot')
  await b.waitForSelector('dialog', { state: 'hidden' })
  await a.click('#people')
  await a.waitForSelector('[data-incoming]')
  await shot(a, 'inbox')
  await a.click('[data-incoming]')
  await a.fill('#receiveName', 'nitro')
  await a.click('#receive')
  await a.waitForFunction(() => document.querySelector('#version1')?.value === 'nitro')
  assert.equal(await a.inputValue('#version0'), 'rear-wing')
  await a.waitForSelector('canvas')
  await shot(a, 'compare')
  await a.click('#inspect')
  await a.waitForFunction(() => parseFloat(document.querySelector('#pixelCount').textContent) > 0)
  await shot(a, 'inspect')
  await a.click('#inspect')
  await a.click('#historyTab')
  await shot(a, 'graph')
  await a.click('#compareTab')
  await a.click('#viewMode')
  await a.locator('#wipeRange').fill('50')
  await shot(a, 'overlay')
  await a.click('#viewMode')
  await replay(a)
  await shot(a, 'test')
  await a.click('[data-review="1"]')
  await a.fill('#reviewer', 'Mia')
  await a.fill('#comment', 'Love the boost. Can we cap it at 160 so I can still catch the rings?')
  await a.selectOption('#verdict', 'changes')
  assert.ok(await a.isChecked('#attach'))
  await shot(a, 'note')
  await a.click('#write')
  await a.waitForSelector('[data-replay]')
  await b.click('#reviewsTab')
  await b.waitForSelector('[data-replay]')
  await shot(b, 'reviews')
  await b.click('[data-replay]')
  await b.waitForSelector('#time')
  assert.equal(await b.inputValue('#time'), '3800')
  await shot(b, 'reproduced')
  await a.click('#compareTab')
  await a.click('#merge')
  await a.waitForSelector('.advice')
  await shot(a, 'clash')
  await a.click('#preview')
  await a.waitForSelector('#accept')
  assert.ok(await a.isDisabled('#accept'))
  await replay(a)
  await shot(a, 'merge')
  assert.match(await a.innerText('.readout'), /160/)
  await a.click('#accept')
  await a.waitForSelector('#again')
  await shot(a, 'done')
  await a.click('#again')
  await a.waitForFunction(() => document.querySelector('#version1')?.value === 'combined')
  await a.click('#historyTab')
  await shot(a, 'merged-history')
  await a.locator('[data-fork]').last().click()
  await a.fill('#forkName', 'from-history')
  await a.click('#forkGo')
  await a.waitForFunction(() => document.querySelector('#version1')?.value === 'from-history')
  for (const game of games) assert.equal(repository(game).head('main'), main)
  const repo = repository(games[0])
  assert.equal(repo.head('nitro'), repository(games[1]).head('nitro'))
  const { right, history } = repo.compare('main', 'combined')
  assert.deepEqual(history.find((h) => h.sha === right.sha).parents, [
    repo.head('rear-wing'),
    repo.head('nitro'),
  ])
  assert.deepEqual(Object.fromEntries(right.controls.map((c) => [c.key, JSON.parse(c.value)])), {
    wing: true,
    topSpeed: 160,
    nitro: true,
  })
  assert.deepEqual(errors, [])
  console.log('Two-clone collaboration passed')
} catch (e) {
  for (const [i, p] of pages.entries()) {
    console.error(await p.textContent('#toast'), errors)
    await shot(p, 'error' + i)
  }
  throw e
} finally {
  for (const s of servers) s.kill()
  await browser.close()
  await Promise.all(
    servers.filter((s) => s.exitCode === null && s.signalCode === null).map((s) => once(s, 'exit')),
  )
  rmSync(root, { recursive: true, force: true })
}
