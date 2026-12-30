import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const home = mkdtempSync(join(tmpdir(), 'playfork-browser-'))
const port = process.env.TEST_PORT || '3417'
const coast = process.argv.includes('--coast')
const star = process.argv.includes('--starbreaker')
const server = spawn(
  process.execPath,
  coast
    ? ['src/server.js']
    : star
      ? ['src/server.js', '--starbreaker']
      : ['src/server.js', '--honey'],
  {
    env: { ...process.env, HOME: home, PORT: port },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
)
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
  if (coast) {
    await p.setViewportSize({ width: 1280, height: 930 })
    await p.reload()
    await p.waitForSelector('.difference')
    assert.equal(await p.locator('.difference.conflict').count(), 2)
    assert.equal(await p.locator('[data-resolve]').count(), 1)
    assert.deepEqual(await p.locator('.outcome').allTextContents(), ['Resolve', 'Keep A', 'Keep B'])
    await p.click('#theme')
    assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark')
    await p.reload()
    await p.waitForSelector('#baseLink')
    assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark')
    await p.click('#theme')
    await p.click('#baseLink')
    await p.waitForSelector('.event.selected')
    await p.click('#compareTab')
    assert.equal(await p.locator('.difference.edited').count(), 4)
    await p.click('#conflicts')
    assert.equal(await p.locator('.difference:visible').count(), 2)
    assert.equal(await p.locator('.outcome:visible').count(), 1)
    await p.click('#conflicts')
    await p.keyboard.press('Control+k')
    await p.fill('#commandInput', 'highlight')
    await p.keyboard.press('Enter')
    await p.waitForSelector('.mask')
    assert.match(await p.innerText('#pixelCount'), /different/)
    await p.click('#inspect')
    await p.click('#drawer')
    assert.ok(await p.isHidden('#rail'))
    await p.click('#drawer')
    await p.locator('.railBranch').filter({ hasText: 'nitro' }).click()
    await p.getByRole('button', { name: 'Fork', exact: true }).click()
    assert.equal(await p.locator('#from').inputValue(), 'nitro')
    await p.click('#close')
    await p.locator('.railBranch').filter({ hasText: 'main' }).click()
    await p.getByRole('button', { name: 'Left', exact: true }).click()
    await p.waitForFunction(() => document.querySelector('#version0')?.value === 'main')
    await p.locator('.railBranch').filter({ hasText: 'rear-wing' }).click()
    await p.getByRole('button', { name: 'Left', exact: true }).click()
    await p.waitForFunction(() => document.querySelector('#version0')?.value === 'rear-wing')
    await p.click('#play')
    await p.keyboard.down('ArrowRight')
    await p.waitForTimeout(250)
    await p.keyboard.up('ArrowRight')
    await p.click('#reset')
    await p.click('#run')
    await p.waitForSelector('#time')
    await p.locator('#time').fill('4800')
    assert.match(await p.locator('.readout').first().innerText(), /160/)
    assert.match(await p.locator('.readout').last().innerText(), /250/)
    await p.waitForSelector('.plot')
    assert.equal(await p.innerText('#gap'), 'Gap 90')
    await p.selectOption('#metric', 'Metres')
    await p.click('.plot')
    assert.ok(Math.abs(Number(await p.inputValue('#time')) - 2500) < 50)
    await p.click('#inspect')
    await p.waitForSelector('.mask')
    await p.click('[data-resolve]')
    await p.waitForSelector('.advice')
    assert.equal(await p.locator('.tree > div > svg > path[stroke-dasharray]').count(), 2)
    await p.click('#preview')
    await p.waitForSelector('#accept')
    assert.ok(await p.locator('#accept').isDisabled())
    await p.click('#play')
    await p.fill('#mergedName', 'turbo-wing')
    await p.click('#accept')
    await p.waitForSelector('#again')
    assert.equal(await p.locator('.tree > div > svg > path[stroke-dasharray]').count(), 0)
    assert.equal(await p.locator('.tree > div > svg > path').count(), 4)
    await p.click('#again')
    await p.waitForFunction(() => document.querySelector('#version1')?.value === 'turbo-wing')
    await p.click('#pick1')
    await p.fill('#copyName', 'just-the-wing')
    await p.check('[data-setting="0"]')
    await p.click('#copyGo')
    await p.waitForFunction(() => document.querySelector('#version1')?.value === 'just-the-wing')
    const note = await p.locator('.changeList.side1').innerText()
    assert.match(note, /Rear wing/)
    assert.doesNotMatch(note, /Nitro|160 km/)
    // Opening the merge changes main's flex alignment. Test the page
    // itself on a touch viewport, not just the widths of the two games.
    const phone = await browser.newPage({
      viewport: { width: 340, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    phone.on('pageerror', (e) => errors.push(e.message))
    const fitsPhone = async () => {
      assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 340)
    }
    await phone.goto(url)
    await phone.waitForSelector('.difference.conflict')
    await phone.tap('#merge')
    await phone.waitForSelector('.advice')
    await fitsPhone()
    assert.match(await phone.innerText('.hint'), /Drag to steer/)
    await phone.tap('#preview')
    await phone.waitForSelector('#accept')
    assert.ok(await phone.isDisabled('#accept'))
    await fitsPhone()
    await phone.tap('#play')
    await phone.fill('#mergedName', 'phone-merge')
    await phone.tap('#accept')
    await phone.waitForSelector('#again')
    await fitsPhone()
    await phone.tap('#again')
    await phone.waitForFunction(() => document.querySelector('#version1')?.value === 'phone-merge')
    await phone.tap('#historyTab')
    await phone.waitForSelector('.tree')
    await fitsPhone()
    await phone.close()
  } else if (star) {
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
