import { play as race } from '/race.js'
import { play } from '/space.js'
import { preset, parseTake } from '/take.js'
const $ = (s) => document.querySelector(s)
let snapshot = null,
  playAgain = null,
  pause = null
export const pauseReplay = () => pause?.()
export const reviewTake = () => snapshot?.()
export const reproduce = (take) => playAgain?.(take)
let tape,
  stop = () => {},
  storeKey
export function stopReplay() {
  snapshot = pause = null
  stop()
  stop = () => {}
}
export const replayBar = () => `<div class="takes">
<button class="primary" id="run"><i data-lucide="play"></i>Run same inputs</button>
<button id="record"><i data-lucide="circle-dot"></i>Record inputs</button>
</div><div id="scrub"></div>`

// In the account-free game we can simulate the same input file locally.
async function simulate(kit, { events, duration }) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 450
  canvas.getContext('2d').scale(720 / 1280, 450 / 800)
  const frames = [],
    stats = [],
    held = new Set()
  let at = 0
  const flight = (kit.type === 'slipstream' ? race : play)(canvas, kit, (values) =>
    stats.push({ at, values }),
  )
  let cursor = 0,
    pos = null
  for (let tick = 0; tick <= duration * 0.06; tick++) {
    at = Math.round((tick * 1000) / 60)
    let launch = false
    while (events[cursor]?.at <= at) {
      const e = events[cursor++]
      if (e.key) {
        if (e.op === 'down') held.add(e.key)
        else held.delete(e.key)
        if (e.op === 'down' && e.key === 'Space') launch = true
      } else {
        if (e.op === 'press') launch = true
        if (e.op !== 'move' || pos) pos = e.op === 'release' ? null : [e.x, e.y]
      }
    }
    const pressed = (a, b) => Number(held.has(a) || held.has(b))
    flight.update(held.has('ShiftLeft') ? 1 / 180 : 1 / 60, {
      launch,
      aim: pos,
      dx: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
      dy: pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'),
    })
    if (tick % 45 === 0) await new Promise((r) => setTimeout(r, 0))
    if (tick % 3 === 0) {
      flight.draw()
      frames.push({ at, data: canvas.toDataURL('image/jpeg', 0.83).split(',')[1] })
    }
  }
  return { frames, stats, duration }
}

// Both lines use the same magnitude and time axes. Draw steps between
// samples so we don't invent values the game never reported.
function traces(tracks, duration, range, stages) {
  if (tracks.length !== 2) return
  const names = tracks.map((t) => new Set(t.stats.flatMap((record) => Object.keys(record.values))))
  const metrics = [...names[0]].filter((key) => names[1].has(key))
  if (!metrics.length) return
  const chart = document.createElement('div')
  chart.className = 'chart'
  chart.innerHTML = `<div class="chartLabel"><select id="metric" aria-label="Compare recorded metric"></select><output id="gap"></output></div>
    <div class="plot"><svg viewBox="0 0 1000 66" preserveAspectRatio="none" aria-hidden="true"><path/><path/></svg><i></i></div>
    <div class="series"><span class="side0"></span><span class="side1"></span></div>`
  $('#scrub').prepend(chart)
  const menu = $('#metric'),
    plot = chart.querySelector('.plot'),
    cursor = plot.querySelector('i')
  for (const key of metrics) menu.add(new Option(key, key))
  const labels = stages.map(
    (stage, i) =>
      stage.closest('article')?.querySelector('.branch span,h3')?.textContent ||
      ['Left', 'Right'][i],
  )
  const series = [...chart.querySelectorAll('.series span')]
  let samples
  function draw() {
    samples = tracks.map((t) =>
      t.stats
        .filter((s) => s.at <= duration && Number.isFinite(s.values[menu.value]))
        .map((s) => [s.at, s.values[menu.value]]),
    )
    const values = samples.flatMap((line) => line.map(([, v]) => v))
    const min = Math.min(...values, 0),
      max = Math.max(...values, 0)
    samples.forEach((line, i) => {
      const path = plot.querySelectorAll('path')[i]
      const steps = line.map(([t, v], j) => {
        const x = (t / duration) * 1000,
          y = 62 - (58 * (v - min)) / (max - min || 1)
        return j ? 'H' + x + 'V' + y : 'M' + x + ' ' + y
      })
      path.setAttribute('d', steps.length ? steps.join(' ') + 'H1000' : '')
    })
    update(Number(range.value))
  }
  function update(time) {
    cursor.style.left = (100 * time) / duration + '%'
    const current = samples.map((line, i) => {
      const value = line.findLast(([t]) => t <= time)?.[1]
      series[i].textContent = labels[i] + '  ' + (value ?? '—')
      return value
    })
    const gap = current[1] - current[0]
    $('#gap').textContent = Number.isFinite(gap)
      ? gap
        ? 'Gap ' + Number(Math.abs(gap).toFixed(2))
        : 'Even'
      : ''
  }
  function seek(e) {
    const box = plot.getBoundingClientRect()
    range.value = Math.round((((e.clientX - box.left) / box.width) * duration) / 10) * 10
    range.oninput()
  }
  plot.onpointerdown = (e) => {
    plot.setPointerCapture(e.pointerId)
    seek(e)
  }
  plot.onpointermove = (e) => {
    if (plot.hasPointerCapture(e.pointerId)) seek(e)
  }
  menu.onchange = draw
  draw()
  return update
}

function timeline(tracks, stages, saved, seek) {
  const box = $('#scrub')
  const duration = saved.duration
  box.innerHTML = `<div class="transport"><button class="icon" id="transport" aria-label="Play or pause"><i data-lucide="pause"></i></button>
  <output id="elapsed"></output><input aria-label="Playtest time" type="range" id="time" min="0" max="${duration}" step="10" value="0">
  <output>${(duration / 1000).toFixed(1)}s</output><button class="icon" id="closeTake" aria-label="Close replay"><i data-lucide="x"></i></button></div><div class="keys" id="keys"></div>`
  const originals = stages.map((stage) =>
    Array.from(stage.children).filter((el) => !el.classList.contains('mask')),
  )
  const images = stages.map((s, i) => {
    const image = new Image()
    image.alt = 'Recorded playtest'
    for (const el of originals[i]) el.hidden = true
    s.append(image)
    s.classList.add('in-replay')
    return image
  })
  const statuses = stages.map((s) => {
    const span = document.createElement('div')
    span.className = 'readout'
    s.after(span)
    return span
  })
  const range = $('#time'),
    button = $('#transport')
  const graph = traces(tracks, duration, range, stages)
  let current = 0,
    active = true,
    ref = performance.now(),
    request
  function render() {
    tracks.forEach(({ frames, stats }, i) => {
      const f = frames.findLast((frame) => frame.at <= current) || frames[0]
      if (images[i].dataset.frame !== String(f.at)) {
        images[i].src = 'data:image/jpeg;base64,' + f.data
        images[i].dataset.frame = f.at
      }
      const data = stats.findLast((stat) => stat.at <= current)
      statuses[i].textContent = data
        ? Object.entries(data.values)
            .map(([k, v]) => k + ' ' + v)
            .join('   ·   ')
        : ''
    })
    graph?.(current)
    range.value = current
    $('#elapsed').textContent = (current / 1000).toFixed(2) + 's'
    const keys = saved.events.filter((e) => e.at <= current && ['press', 'down'].includes(e.op))
    $('#keys').textContent =
      keys.map((e) => e.key?.replace('Arrow', '') || 'Tap').join('   →   ') || 'Ready'
  }
  function toggle(next) {
    active = next
    if (active && current >= duration) current = 0
    ref = performance.now() - current
    button.innerHTML = '<i data-lucide="' + (active ? 'pause' : 'play') + '"></i>'
    lucide.createIcons()
  }
  function tick(t) {
    if (active) {
      current = Math.min(duration, Math.max(0, t - ref))
      render()
      if (current >= duration) toggle(false)
    }
    request = requestAnimationFrame(tick)
  }
  pause = () => toggle(false)
  snapshot = () => ({ ...saved, time: Math.round(current) })
  if (seek !== undefined) {
    current = seek
    toggle(false)
    render()
  }
  button.onclick = () => toggle(!active)
  range.oninput = () => {
    current = +range.value
    toggle(false)
    render()
  }
  stop = () => {
    cancelAnimationFrame(request)
    stages.forEach((s, i) => {
      s.classList.remove('in-replay')
      images[i].remove()
      statuses[i].remove()
      originals[i].forEach((el) => (el.hidden = false))
    })
    box.replaceChildren()
  }
  $('#closeTake').onclick = stopReplay
  lucide.createIcons()
  request = requestAnimationFrame(tick)
}

function capture(modal, toast, title) {
  modal(
    'Record inputs',
    `<div class="stack"><p>Click the pad, then play your controls for up to 8 seconds. Use arrows, Space, letters or a pointer. Only this pad records.</p>
    <button id="pad">Click to start</button><div class="actions"><button id="save" disabled>Keep take</button><button class="plain" id="default">Reset to preset</button></div>
   <details><summary>Exchange inputs</summary>
   <p>Downloads game controls and timing only.</p>
   <div class="actions"><button id="saveTake">Save JSON</button><button id="loadTake">Load JSON</button></div>
   <input type="file" hidden id="inputFile" accept=".json">
   <p id="takeError"></p></details></div>`,
  )
  const pad = $('#pad'),
    save = $('#save')
  const events = []
  let start,
    interval,
    drag = false
  const now = () => Math.round(performance.now() - start)
  function finish() {
    clearInterval(interval)
    if (!pad.isConnected) return
    if (!events.length) {
      pad.textContent = 'Try again'
      start = null
      return
    }
    pad.disabled = true
    const duration = Math.max(500, Math.min(8000, now()))
    tape = { duration, events }
    localStorage.setItem(storeKey, JSON.stringify(tape))
    $('dialog').close()
    toast('Saved ' + (duration / 1000).toFixed(1) + 's of controls for this game')
  }
  $('dialog').addEventListener('close', () => clearInterval(interval), { once: true })
  $('#default').onclick = () => {
    localStorage.removeItem(storeKey)
    tape = null
    $('dialog').close()
  }
  save.onclick = finish
  $('#saveTake').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(tape || preset(title))], { type: 'application/json' }),
    )
    a.download = 'playfork-inputs.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const fileInput = $('#inputFile'),
    error = $('#takeError')
  $('#loadTake').onclick = () => fileInput.click()
  fileInput.onchange = async () => {
    const file = fileInput.files[0]
    if (!file) return
    try {
      if (file.size > 32000) throw Error()
      const imported = parseTake(await file.text())
      if (!fileInput.isConnected) return
      localStorage.setItem(storeKey, JSON.stringify(imported))
      tape = imported
      $('dialog').close()
      toast('Inputs loaded. Run the playtest to compare.')
    } catch {
      error.textContent = 'Choose a valid Playfork recording under 32 KB.'
    }
  }
  function add(item) {
    if (!start || now() >= 8000 || events.length >= 350) return
    events.push({ at: Math.min(now(), 8000), ...item })
    save.disabled = false
  }
  pad.onclick = () => {
    if (start) return
    start = performance.now()
    interval = setInterval(() => {
      pad.textContent = (now() / 1000).toFixed(1) + 's   ·   ' + events.length + ' inputs'
      if (now() >= 8000) finish()
    }, 50)
  }
  pad.onkeydown = pad.onkeyup = (e) => {
    if (!start || !/^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z]|Digit[0-9]|ShiftLeft)$/.test(e.code))
      return
    e.preventDefault()
    if (!e.repeat) add({ key: e.code, op: e.type === 'keydown' ? 'down' : 'up' })
  }
  let lastMove = 0
  pad.onpointerdown =
    pad.onpointermove =
    pad.onpointerup =
      (e) => {
        if (!start) return
        if (e.type === 'pointerdown') {
          pad.setPointerCapture(e.pointerId)
          drag = true
        }
        if (!drag) return
        if (e.type === 'pointermove' && now() - lastMove < 40) return
        lastMove = now()
        const r = pad.getBoundingClientRect()
        const coord = (v) => +Math.min(1, Math.max(0, v)).toFixed(4)
        add({
          x: coord((e.clientX - r.left) / r.width),
          y: coord((e.clientY - r.top) / r.height),
          op: e.type === 'pointerdown' ? 'press' : e.type === 'pointerup' ? 'release' : 'move',
        })
        if (e.type === 'pointerup') drag = false
      }
}

export function bindReplay({ sides, title, modal, toast, api, busy }) {
  const run = $('#run')
  if (!run) return
  storeKey = 'playfork:controls:' + title
  const raw = localStorage.getItem(storeKey)
  try {
    tape = raw ? parseTake(raw) : null
  } catch {
    tape = null
    localStorage.removeItem(storeKey)
  }
  const stages = sides.map((_, i) => $('#stage' + i))
  $('#record').onclick = () => capture(modal, toast, title)
  run.onclick = () => playAgain()
  playAgain = (take) =>
    busy(
      run,
      async () => {
        stopReplay()
        const saved = take || tape || preset(title)
        const local = sides.every((s) => s.game?.type)
        if (!local && stages.some((s) => !s.dataset.url))
          return toast('Wait for the game previews to load.')
        await new Promise((resolve) => setTimeout(resolve, 25))
        const tracks = local
          ? await Promise.all(sides.map((s) => simulate(s.game, saved)))
          : (await api('run', { ...saved, shas: sides.map((s) => s.sha) })).tracks
        if (!run.isConnected) return
        timeline(tracks, stages, saved, take?.time)
        if ($('#accept')) $('#accept').disabled = false
      },
      'Running playtest…',
    )
}
