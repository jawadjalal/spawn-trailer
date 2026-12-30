import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const home = mkdtempSync(join(tmpdir(), 'playfork-browser-'))
const port = process.env.TEST_PORT || '3417'
const star = process.argv.includes('--starbreaker')
const server = spawn(process.execPath, star ? ['src/server.js'] : ['src/server.js', '--honey'], {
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
  p.on('pageerror', (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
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
  if (star) {
    await p.setViewportSize({ width: 1360, height: 940 })
    await p.click('#exchange')
    const download = p.waitForEvent('download')
    await p.click('#download0')
    const file = await download
    assert.equal(file.suggestedFilename(), 'wingmen.bundle')
    await p.setInputFiles('#bundle', await file.path())
    await p.fill('#alias', 'friend/followers')
    await p.click('#import')
    await p.waitForFunction(() => document.querySelector('#version1')?.value === 'friend/followers')
    await p.locator('#version1').selectOption('ion-shield')
    await p.waitForFunction(() => !document.querySelector('#merge').disabled)
    await p.click('#record')
    await p.click('#pad')
    await p.keyboard.press('Space')
    await p.keyboard.press('ArrowDown', { delay: 230 })
    await p.click('#save')
    await p.click('#record')
    await p.click('summary')
    const exportTake = p.waitForEvent('download')
    await p.click('#saveTake')
    const controls = await exportTake
    await p.click('#default')
    await p.click('#record')
    await p.setInputFiles('#inputFile', await controls.path())
    await p.waitForSelector('dialog', { state: 'hidden' })
    await p.click('#run')
    await p.waitForSelector('#time')
    await p.locator('#time').fill('340')
    assert.equal(await p.locator('#keys').textContent(), 'Space   →   Down')
    await p.click('#closeTake')
    await p.click('#record')
    await p.click('#default')
    await p.click('#branch')
    await p.fill('#name', 'blasters')
    await p.fill('#author', 'Kit')
    await p.check('[data-field=barrier]')
    await p.selectOption('[data-field=fireDelay]', '480')
    await p.click('#createBtn')
    await p.waitForFunction(() => document.querySelector('#version1')?.value === 'blasters')
    await p.click('#merge')
    await p.click('#duel')
    await p.waitForSelector('#time')
    await p.locator('#time').fill('4000')
    assert.equal(await p.locator('.readout').count(), 2)
    for (const row of await p.locator('.readout').allTextContents())
      assert.match(row, /Score [1-9]00 +· +Hull 3/)
    await p.click('#keep1')
    await p.waitForSelector('#accept')
    await p.click('#run')
    await p.waitForSelector('#time')
    await p.click('#accept')
    await p.getByText('Branches merged').waitFor()
    const git = (...args) =>
      execFileSync('git', args, {
        cwd: join(home, '.playfork', 'starbreaker-lab'),
        encoding: 'utf8',
      })
    assert.match(
      git('show', 'combined:loadout.js'),
      /drones: true[\s\S]*fireDelay: 480[\s\S]*barrier: true/,
    )
    assert.equal(git('show', '-s', '--format=%P', 'combined').trim().split(' ').length, 2)
  } else {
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
    await p.waitForSelector('#accept')
    assert.ok(await p.locator('#accept').isDisabled())
    await p.click('#play')
    await p.click('#accept')
    await p.getByText('Branches merged').waitFor()
    const git = (...args) =>
      execFileSync('git', args, { cwd: join(home, '.playfork', 'honey-hop'), encoding: 'utf8' })
    assert.match(
      git('show', 'combined:tuning.js'),
      /rainbow: true[\s\S]*lift: 305[\s\S]*shield: true/,
    )
    assert.match(
      git('show', 'main:tuning.js'),
      /rainbow: false[\s\S]*lift: 360[\s\S]*shield: false/,
    )
  }
  assert.deepEqual(errors, [])
  console.log('Browser workflow passed')
} finally {
  await browser?.close()
  if (server.exitCode === null) {
    const exit = once(server, 'exit')
    server.kill('SIGINT')
    await exit
  }
  rmSync(home, { recursive: true, force: true })
}
