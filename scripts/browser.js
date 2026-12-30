import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const home = mkdtempSync(join(tmpdir(), 'playfork-browser-'))
const port = process.env.TEST_PORT || '3417'
const server = spawn(process.execPath, ['src/server.js'], {
  env: { ...process.env, HOME: home, PORT: port },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Server failed to start')
    }),
  ])
  browser = await chromium.launch(
    process.env.PLAYFORK_CHROME
      ? { executablePath: process.env.PLAYFORK_CHROME }
      : { channel: 'chrome' },
  )
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const url = 'http://127.0.0.1:' + port
  const attack = await fetch(url + '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.org' },
    body: '{}',
  })
  assert.equal(attack.status, 403)
  await p.goto(url)
  await p.waitForSelector('canvas')
  for (const width of [1360, 820, 390, 340]) {
    await p.setViewportSize({ width, height: 850 })
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await p.click('#branch')
  await p.fill('#name', 'my-flight')
  await p.check('#shield')
  await p.selectOption('#lift', '305')
  await p.click('#createBtn')
  await p.waitForFunction(() => document.querySelector('#version1')?.value === 'my-flight')
  await p.setViewportSize({ width: 1280, height: 900 })
  await p.keyboard.press('Space')
  await p.getByText('Pause').waitFor()
  await p.click('#reset')
  await p.click('#merge')
  await p.click('#choice0-0')
  await p.click('#preview')
  await p.waitForSelector('#accept')
  await p.click('#choice0-1')
  assert.equal(await p.locator('#accept').count(), 0)
  await p.click('#preview')
  await p.click('#play')
  await p.click('#accept')
  await p.getByText('Branches merged').waitFor()
  const git = (...args) =>
    execFileSync('git', args, { cwd: join(home, '.playfork', 'honey-hop'), encoding: 'utf8' })
  assert.match(
    git('show', 'combined:tuning.js'),
    /rainbow: true[\s\S]*lift: 305[\s\S]*shield: true/,
  )
  assert.match(git('show', 'main:tuning.js'), /rainbow: false[\s\S]*lift: 360[\s\S]*shield: false/)
  assert.deepEqual(errors, [])
  console.log('Browser workflow passed')
} finally {
  await browser?.close()
  server.kill('SIGINT')
  rmSync(home, { recursive: true, force: true })
}
