const fs = require('fs'),
  { spawn } = require('child_process'),
  { chromium } = require('playwright')
const [root, action = 'probe', out = '.', variant = 'combined'] = process.argv.slice(2)
const server = spawn(
  process.env.PYTHON || 'python3',
  ['replay.py', root, action === 'audit' ? '0' : '125000'],
  { stdio: ['ignore', 'pipe', 'inherit'] },
)
async function main() {
  let browser
  try {
    const port = await new Promise((yes, no) => {
      server.stdout.once('data', (s) => yes(+s))
      server.once('exit', () => no(Error('origin failed')))
    })
    browser = await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--disable-background-timer-throttling'],
    })
    const size = { width: 1440, height: 810 }
    const page = await browser.newPage({
      viewport: size,
      ...(action === 'record' ? { recordVideo: { dir: out, size } } : {}),
    })
    page.on('pageerror', (e) => console.error(e))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    await page.goto('http://127.0.0.1:' + port + '/?mode=' + variant)
    await page.waitForFunction(() => window.race && !document.querySelector('button').disabled)
    await page.evaluate(() => window.ready)
    const reports = []
    if (action === 'audit') {
      const info = JSON.parse(fs.readFileSync(root + '/pack.json'))
      const data = await page.evaluate(async (names) => {
        const { session, read } = await import('/runtime.js')
        const get = session(),
          audit = []
        for (const name of names) {
          const [{ body, mode }, original] = await Promise.all([get(name), read(name)])
          if (
            mode !== 'reuse' ||
            body.length !== original.length ||
            !body.every((v, i) => v === original[i])
          )
            throw Error(name)
          audit.push({ name, mode, equal: true })
        }
        return audit
      }, Object.keys(info.pages))
      console.log(data.length, 'exact reconstructions')
      fs.writeFileSync(out + '/audit.json', JSON.stringify(data, null, 2) + '\n')
    } else
      for (
        let n = 0;
        n < (action === 'measure' ? (['combined', 'fast'].includes(variant) ? 5 : 3) : 1);
        n++
      )
        for (const id of ['measure', 'record'].includes(action) ? ['m05', 'm08', 'm14'] : ['m05']) {
          // Begin each measured switch with only OFFPULSE warmed. Never pool cache hits.
          if (variant === 'fast' && action === 'measure' && reports.length) {
            await page.reload()
            await page.waitForFunction(
              () => window.race && !document.querySelector('button').disabled,
            )
            await page.evaluate(() => window.ready)
          }
          await page.selectOption('select', id)
          const task = page.evaluate((reverse) => window.race(reverse), !!(n % 2))
          if (action === 'probe') {
            await page.waitForTimeout(970)
            await page.screenshot({ path: out + '/during.png' })
          }
          const result = await task
          if (variant === 'fast' && action === 'measure' && result.rows[1].mode !== 'reuse')
            throw Error('unexpected cache state')
          reports.push(result)
          console.log(
            id,
            result.rows.map((r) => [r.mode, r.html, r.poster, r.first]),
          )
          if (action === 'probe') await page.screenshot({ path: out + '/end.png' })
          if (action === 'record') await page.waitForTimeout(2090)
          await page.evaluate(() => {
            for (const v of document.querySelectorAll('video')) {
              v.pause()
              v.removeAttribute('src')
              v.load()
            }
          })
          await page.waitForTimeout(150)
          fs.writeFileSync(
            out + '/' + action + '-' + variant + '.json',
            JSON.stringify(reports, null, 2) + '\n',
          )
        }
    await page.close()
    if (page.video()) console.log(await page.video().path())
  } finally {
    await browser?.close()
    server.kill()
  }
}
const watchdog = setTimeout(() => {
  server.kill()
  process.exit(2)
}, 150000)
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => clearTimeout(watchdog))
