import { read, session } from './runtime.js'
const $ = (s) => document.querySelector(s)
const variant = new URL(location.href).searchParams.get('mode') || 'fast'
const videoFirst = variant === 'direct'
const routes = { m05: 'leccy-life-london', m08: 'breakaway-flight-lab', m14: 'earth-modded' }
const lanes = ['Baseline', 'Prototype'].map((name, index) => {
  const el = $('template').content.cloneNode(true).firstElementChild
  $('.split').append(el)
  const get = (s) => el.querySelector(s)
  get('b').textContent = name
  get('.step').textContent = index
    ? {
        fast: 'Shared code + AV1',
        html: 'Shared code + JPEG + H.264',
        direct: 'Shared code + AV1',
        image: 'Shared code + AVIF + H.264',
      }[variant] || 'Shared code + AVIF + AV1'
    : videoFirst
      ? 'Full HTML + H.264'
      : 'Full HTML + JPEG + H.264'
  return {
    el,
    video: get('video'),
    img: get('img'),
    state: get('.state'),
    clock: get('.clock'),
    bars: [...el.querySelectorAll('i')],
    index,
  }
})
const load = variant === 'fast' ? (await import('./boost.js')).fastSession() : session()
const seconds = (n) => (n / 1000).toFixed(2) + 's'
const button = $('button'),
  select = $('select')
const prepare = async () => {
  await document.fonts.ready
  const [a, b] = await Promise.all([read('offpulse'), load('offpulse')])
  if (
    !['seed', 'reuse'].includes(b.mode) ||
    a.length !== b.body.length ||
    !a.every((v, i) => v === b.body[i])
  )
    throw Error('seed mismatch')
  button.disabled = false
  button.textContent = 'Switch games ↗'
}
function reset({ video, img, state, clock, bars }) {
  video.pause()
  video.removeAttribute('src')
  video.load()
  video.hidden = true
  img.hidden = true
  img.removeAttribute('src')
  state.textContent = 'Ready'
  clock.textContent = seconds(0)
  bars.forEach((b) => (b.style.width = '0%'))
}
async function run(id, start, { video, img, state, index, el }, finish) {
  const token = '?lane=' + index + '&request=' + performance.now()
  const tick = () => Math.round(performance.now() - start)
  state.textContent = 'Loading page'
  const res = index ? await load(routes[id]) : { body: await read(routes[id]), mode: 'baseline' }
  const html = tick()
  const skipPoster = videoFirst || Boolean(index && variant === 'fast')
  const resource = performance
    .getEntriesByName(
      new URL(routes[id] + (res.mode === 'reuse' ? '.patch' : ''), location.href).href,
    )
    .at(-1)
  const kb = resource?.encodedBodySize
  const summary =
    res.mode === 'memory'
      ? '0 B HTML (cached)'
      : kb
        ? Math.round(kb / 1000) + ' kB ' + (res.mode === 'reuse' ? 'patch' : 'HTML')
        : ''
  const step = el.querySelector('.step')
  let posterType = ''

  state.textContent = 'Loading image'
  const formats = skipPoster ? [] : index && variant !== 'html' ? ['.avif', '.jpg'] : ['.jpg']
  for (const ext of formats) {
    img.src = id + ext + token
    try {
      await img.decode()
      posterType = ext === '.jpg' ? 'JPEG' : 'AVIF'
      break
    } catch (err) {
      if (ext === '.jpg') throw err
    }
  }
  img.hidden = skipPoster
  const poster = tick()
  state.textContent = 'Starting video'
  const av1 =
    index &&
    !['html', 'image'].includes(variant) &&
    video.canPlayType('video/mp4; codecs="av01.0.05M.08"')
  step.textContent = [summary, posterType, av1 ? 'AV1' : 'H.264'].filter(Boolean).join(' + ')
  video.muted = true
  video.hidden = false
  video.style.opacity = 0
  const frame = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error('frame timeout')), 12000)
    video.requestVideoFrameCallback(() => {
      const ready = tick()
      clearTimeout(t)
      finish({ html, poster, first: ready })
      video.style.opacity = 1
      state.textContent = 'First frame'
      resolve(ready)
    })
  })
  video.src = id + (av1 ? '-45' : '') + '.mp4' + token
  const [first] = await Promise.all([frame, video.play()])
  state.textContent = 'First frame'
  return { body: res.body, html, poster, first, mode: res.mode, format: av1 ? 'AV1' : 'H264' }
}
async function race(reverse = false) {
  if (button.disabled) throw Error('already running')
  button.disabled = select.disabled = true
  button.textContent = 'Loading…'
  $('strong').textContent = 'Time to first video frame'
  lanes.forEach((lane) => {
    reset(lane)
    lane.el.querySelector('.step').textContent = lane.index
      ? 'Reusing shared code'
      : 'Requesting full HTML'
  })
  const start = performance.now(),
    rows = []
  let ended = false
  const paint = () => {
    lanes.forEach(({ clock, bars }, i) => {
      const r = rows[i],
        now = performance.now() - start
      clock.textContent = seconds(r?.first ?? now)
      const vals = r ? [r.html, r.poster - r.html, r.first - r.poster] : [now, 0, 0]
      const limit = Math.max(2500, ...rows.filter(Boolean).map((x) => x.first), ended ? 0 : now)
      bars.forEach((b, n) => (b.style.width = (100 * vals[n]) / limit + '%'))
    })
    if (!ended) requestAnimationFrame(paint)
  }
  paint()
  try {
    await Promise.all(
      (reverse ? [1, 0] : [0, 1]).map(async (i) => {
        rows[i] = await run(select.value, start, lanes[i], (value) => {
          rows[i] = value
        })
      }),
    )
    const [a, b] = rows
    if (a.body.length !== b.body.length || !a.body.every((v, i) => v === b.body[i]))
      throw Error('body mismatch')
    $('strong').textContent =
      'First video frame  ·  ' +
      seconds(Math.abs(a.first - b.first)) +
      (a.first >= b.first ? ' earlier' : ' later')
    return { variant, id: select.value, verified: true, rows: rows.map(({ body, ...r }) => r) }
  } finally {
    ended = true
    paint()
    button.disabled = select.disabled = false
    button.textContent = 'Replay ↻'
  }
}
window.ready = prepare().catch((e) => {
  button.textContent = e.message
  throw e
})
window.race = race
button.onclick = () =>
  race().catch((e) => {
    $('strong').textContent = e.message
  })
