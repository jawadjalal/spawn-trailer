// Pair a cold preview with and without its poster. Keep HTML, codec and route fixed.
// A second test counts actual requests from three consumers asking for the same page.
const { chromium } = require('playwright'),
  { spawn } = require('node:child_process'),
  fs = require('node:fs')
const assert = require('node:assert/strict')
async function main() {
  const server = spawn(process.env.PYTHON || 'python3', ['replay.py', process.argv[2], '125000'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let browser
  try {
    const port = await new Promise((yes, no) => {
      server.stdout.once('data', (s) => yes(+s))
      server.once('exit', () => no(Error('server stopped')))
    })
    browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await page.goto('http://127.0.0.1:' + port)
    await page.waitForFunction(() => window.race && !document.querySelector('button').disabled)
    await page.evaluate(() => window.ready)
    const paths = []
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.endsWith('london.patch')) paths.push(r.url())
    })
    const batch = await page.evaluate(async () => {
      const { session, read } = await import('/runtime.js'),
        load = session()
      await load('offpulse')
      const slug = 'leccy-life-london',
        expected = await read(slug)
      const copies = await Promise.all([load(slug), load(slug), load(slug)])
      if (
        !copies.every(
          (x) =>
            x.mode === 'reuse' &&
            x.body.length === expected.length &&
            x.body.every((c, i) => c === expected[i]),
        )
      )
        throw Error('mismatch')
      const entry = performance
        .getEntriesByName(new URL('/' + slug + '.patch', location.href).href)
        .at(-1)
      return { callers: copies.length, verified: true, wire: entry.encodedBodySize }
    })
    batch.requests = paths.length
    assert.equal(batch.requests, 1)
    assert.equal(batch.wire, fs.statSync(process.argv[2] + '/leccy-life-london.patch.br').size)
    const data = {
      browser: browser.version(),
      batch,
      video: 'm05-45.mp4',
      poster: 'm05.avif',
      bytesPerSecond: 125000,
      pairs: [],
    }
    console.log(batch)
    await page.evaluate(async () => {
      const { session } = await import('/runtime.js')
      const load = session()
      await load('offpulse')
      const v = document.querySelector('video')
      v.muted = true
      v.hidden = false
      const img = document.querySelector('.media img')
      window.preview = async (withPoster, tag) => {
        const begin = performance.now()
        const r = await load('leccy-life-london')
        if (r.mode !== 'reuse') throw Error(r.mode)
        const html = Math.round(performance.now() - begin)
        if (withPoster) {
          img.src = '/m05.avif?' + tag
          await img.decode()
          img.hidden = false
        }
        const ready = Math.round(performance.now() - begin)
        const wait = new Promise((ok, no) => {
          const timeout = setTimeout(() => no(Error('frame timeout')), 5000)
          v.requestVideoFrameCallback(() => {
            clearTimeout(timeout)
            ok(Math.round(performance.now() - begin))
          })
        })
        v.src = '/m05-45.mp4?' + tag
        const [first] = await Promise.all([wait, v.play()])
        v.pause()
        v.removeAttribute('src')
        v.load()
        img.hidden = true
        img.removeAttribute('src')
        return { html, ready, first }
      }
    })
    for (let i = 0; i < 8; i++) {
      const pair = {}
      for (const name of i % 2 ? ['direct', 'poster'] : ['poster', 'direct']) {
        pair[name] = await page.evaluate(
          ([name, tag]) => window.preview(name === 'poster', tag),
          [name, i + '-' + name],
        )
        await page.waitForTimeout(140)
      }
      assert.ok(pair.poster.ready >= pair.poster.html)
      assert.ok(pair.direct.ready >= pair.direct.html)
      data.pairs.push(pair)
      console.log(i, pair.poster.first, pair.direct.first)
    }
    const median = (arr) => {
      arr.sort((a, b) => a - b)
      return (arr[3] + arr[4]) / 2
    }
    data.medians = {
      poster: median(data.pairs.map((r) => r.poster.first)),
      direct: median(data.pairs.map((r) => r.direct.first)),
    }
    console.log(data.medians)
    fs.writeFileSync('controls.json', JSON.stringify(data, null, 2) + '\n')
  } finally {
    server.kill()
    await browser?.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
