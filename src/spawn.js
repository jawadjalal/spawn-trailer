import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { existsSync } from 'node:fs'
const run = promisify(execFile)

export async function check(repo, sha) {
  const work = repo.checkout(sha)
  try {
    await run('spawn', ['preview', '--check'], { cwd: work.temp, timeout: 60000 })
  } catch (e) {
    throw Error(
      e.code === 'ENOENT'
        ? 'Install the Spawn CLI to check this game.'
        : (e.stderr || e.stdout || 'Spawn compile failed.').slice(-700),
    )
  } finally {
    work.close()
  }
}

export function room(repo, sha) {
  const work = repo.checkout(sha)
  const child = spawn('spawn', ['preview'], { cwd: work.temp, stdio: ['ignore', 'pipe', 'pipe'] })
  let closed = false
  function close() {
    if (closed) return
    closed = true
    child.kill('SIGINT')
    work.close()
  }
  const ready = new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer)
      reject(
        Error(
          'Could not start preview. Check spawn login and run spawn preview --check in the game clone.',
        ),
      )
    }
    const timer = setTimeout(fail, 60000)
    child.once('error', fail)
    child.once('exit', fail)
    let output = ''
    function log(data) {
      output = (output + data).slice(-8192)
      const url = output.match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+\/[^\s]*\s/)?.[0].trim()
      if (url) {
        clearTimeout(timer)
        resolve(url)
      }
    }
    child.stdout.on('data', log)
    child.stderr.on('data', log)
  })
  return { ready, close, child }
}
export async function withPreview(url, callback, width = 800) {
  const target = new URL(url)
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname))
    throw Error('Expected a private Spawn preview.')
  const executablePath =
    process.env.PLAYFORK_CHROME ||
    [
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find(existsSync)
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      ...(process.env.PLAYFORK_SOFTWARE_GPU === '1' ||
      (process.platform === 'linux' &&
        !existsSync('/dev/dri') &&
        process.env.PLAYFORK_SOFTWARE_GPU !== '0')
        ? [
            '--enable-unsafe-webgpu',
            '--use-angle=swiftshader',
            '--enable-features=Vulkan',
            '--use-vulkan=swiftshader',
          ]
        : []),
    ],
  })
  try {
    const page = await browser.newPage({ viewport: { width, height: Math.round((width * 5) / 8) } })
    await page.goto(url)
    await Promise.any(
      page
        .frames()
        .map((f) =>
          f.waitForFunction(() => globalThis.__core?.edges?.whole > 0, null, { timeout: 25000 }),
        ),
    )
    await page.waitForTimeout(400)
    return await callback(page)
  } finally {
    await browser.close()
  }
}
export async function snapshot(url) {
  return withPreview(url, async (page) => {
    const frame = await page.screenshot()
    const { data } = PNG.sync.read(frame)
    // A WebGPU adapter can report a draw even if the compositor is still blank.
    if (!data.some((v, i) => v !== data[i % 4])) return null
    return 'data:image/png;base64,' + frame.toString('base64')
  })
}
