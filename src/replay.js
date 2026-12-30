export function metric(line) {
  if (!line.startsWith('Playfork ') || line.length > 360) return
  try {
    const fields = Object.entries(JSON.parse(line.slice(9)))
    if (
      fields.length < 1 ||
      fields.length > 6 ||
      fields.some(([k, v]) => !/^\w[\w ]{0,17}$/.test(k) || !Number.isFinite(v))
    )
      return
    return Object.fromEntries(fields)
  } catch {}
}

export async function send(page, event) {
  const { op, key, x, y } = event
  if (key) return page.keyboard[op](key)
  const size = page.viewportSize()
  await page.mouse.move(x * (size.width - 1), y * (size.height - 1))
  if (op === 'press') await page.mouse.down()
  if (op === 'release') await page.mouse.up()
}

export async function record(page, events, duration) {
  const cdp = await page.context().newCDPSession(page)
  const frames = [],
    stats = []
  let start = 0,
    bytes = 0,
    overflow = false
  const elapsed = () => Math.max(0, Math.round(performance.now() - start))
  const report = (msg) => {
    const values = metric(msg.text())
    if (start && values && stats.length < 300) stats.push({ at: elapsed(), values })
  }
  page.on('console', report)
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    const at = elapsed()
    if (!start || (frames.length && at - frames.at(-1).at < 36)) return
    if (bytes + data.length > 24_000_000) {
      overflow = true
      return
    }
    bytes += data.length
    frames.push({ at, data })
  })
  try {
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 86 })
    const initial = (await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64')
    frames.push({ at: 0, data: initial })
    start = performance.now()
    for (const event of events) {
      const remaining = event.at - elapsed()
      if (remaining > 0) await page.waitForTimeout(remaining)
      await send(page, event)
    }
    await page.waitForTimeout(Math.max(1, duration - elapsed()))
    if (overflow) throw Error('Recording is too large. Try a shorter take.')
    if (frames.length < 2)
      throw Error('No moving frames from the preview. Check WebGPU or open the game directly.')
    return { frames, stats, duration }
  } finally {
    page.off('console', report)
    await cdp.send('Page.stopScreencast').catch(() => {})
    await cdp.detach().catch(() => {})
  }
}
