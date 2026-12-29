const { chromium } = require('playwright'),
  { spawn } = require('node:child_process'),
  fs = require('node:fs'),
  z = require('node:zlib')
const assert = require('node:assert/strict')
async function main() {
  const root = process.argv[2]
  const server = spawn(process.env.PYTHON || 'python3', ['replay.py', root], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let browser
  try {
    const port = await new Promise((yes, no) => {
      server.stdout.once('data', (s) => yes(+s))
      server.once('exit', () => no(Error('server stopped')))
    })
    browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
    const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await p.goto('http://127.0.0.1:' + port + '/?mode=fast')
    await p.waitForFunction(() => window.race && !document.querySelector('button').disabled)
    await p.evaluate(() => window.ready)
    const result = await p.evaluate(async () => {
      const { session, read } = await import('/runtime.js'),
        { fastSession } = await import('/boost.js')
      const trips = ['offpulse', 'leccy-life-london', 'breakaway-flight-lab', 'leccy-life-london']
      const a = session(),
        b = fastSession()
      const results = []
      for (const game of trips) {
        async function visit(get) {
          performance.clearResourceTimings()
          const t = performance.now(),
            { body, mode } = await get(game),
            ms = performance.now() - t
          const entries = performance
            .getEntriesByType('resource')
            .filter((e) => e.initiatorType === 'fetch')
          return {
            body,
            mode,
            ms,
            requests: entries.length,
            wire: entries.reduce((n, e) => n + e.encodedBodySize, 0),
          }
        }
        const { body: aa, ...old } = await visit(a),
          { body: bb, ...change } = await visit(b)
        if (aa.length !== bb.length || !aa.every((v, i) => v === bb[i])) throw Error('mismatch')
        results.push({ game, old, change, verified: true })
      }
      return { results, cache: b.stats() }
    })
    const [a, b, c, last] = result.results
    assert.equal(a.old.requests, 2)
    assert.equal(a.change.requests, 1)
    assert.equal(a.change.wire, fs.statSync(root + '/offpulse.seed.br').size)
    assert.equal(last.old.wire, b.old.wire)
    assert.equal(last.change.mode, 'memory')
    assert.equal(last.change.requests, 0)
    assert.equal(last.change.wire, 0)
    assert.equal(c.change.mode, 'reuse')
    result.boostScriptBrotli = z.brotliCompressSync(fs.readFileSync('boost.js')).length
    console.log(result.results.map((r) => [r.game, r.old.wire, r.change.wire, r.change.mode]))
    console.log('extra script', result.boostScriptBrotli)
    fs.writeFileSync('returns.json', JSON.stringify(result, null, 2) + '\n')
  } finally {
    server.kill()
    await browser?.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
