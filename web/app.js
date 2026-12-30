import { workspace, avatar } from '/workspace.js'
import { play as race } from '/race.js'
import { graph } from '/graph.js'
import { play as shooter } from '/space.js'
import { bindReplay, replayBar, stopReplay } from '/replay.js'
const steering = new Set()
function appearance(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  const toggle = document.getElementById('theme')
  toggle.title = dark ? 'Use light theme' : 'Use dark theme'
  toggle.setAttribute('aria-label', toggle.title)
  toggle.innerHTML = '<i data-lucide="' + (dark ? 'sun' : 'moon') + '"></i>'
  lucide.createIcons()
  toggle.onclick = () => {
    localStorage.setItem('playfork:theme', dark ? 'light' : 'dark')
    appearance(!dark)
  }
}
appearance(localStorage.getItem('playfork:theme') === 'dark')
function steer(e) {
  if (e.type === 'keyup') steering.delete(e.code)
  if (!frames[0]?.space || $('dialog').open || $('#time') || $('#compareView')?.hidden) return
  const keys = [
    'ArrowUp',
    'ArrowDown',
    'ArrowRight',
    'ArrowLeft',
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ShiftLeft',
  ]
  if (!keys.includes(e.code) || ['INPUT', 'SELECT'].includes(e.target.tagName)) return
  e.preventDefault()
  if (e.type === 'keydown') steering.add(e.code)
  else steering.delete(e.code)
}
window.addEventListener('keydown', steer)
window.addEventListener('keyup', steer)
window.addEventListener('blur', () => steering.clear())
function spaceGame(canvas, kit) {
  const start = kit.type === 'slipstream' ? race : shooter
  let game = start(canvas, kit),
    launch = false,
    aim = null
  const pressed = (a, b) => Number(steering.has(a) || steering.has(b))
  canvas.onpointermove = (e) => {
    if (!e.buttons) return
    const box = canvas.getBoundingClientRect()
    aim = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  }
  canvas.onpointerup = canvas.onpointercancel = () => (aim = null)
  return {
    reset() {
      game = start(canvas, kit)
      launch = false
      aim = null
    },
    draw: () => game.draw(),
    hop: () => {
      launch = true
    },
    tick(dt) {
      game.update(steering.has('ShiftLeft') ? dt / 3 : dt, {
        launch,
        aim,
        dx: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
        dy: pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'),
      })
      launch = false
    },
  }
}
import { flight } from '/flight.js'
const $ = (s) => document.querySelector(s)
const root = $('main'),
  dialog = $('dialog')
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const pretty = (s) => esc(s.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase()))
const button = (id, label, glyph, cls = '') =>
  `<button id="${id}" class="${cls}" aria-label="${esc(label)}">${icon(glyph)}${cls === 'icon' ? '' : esc(label)}</button>`
const drawIcons = () => lucide.createIcons()
const on = (id, fn) => {
  const el = $('#' + id)
  if (el) el.onclick = fn
}
let compareVersion = 0
let info,
  frames = [],
  playing = false,
  review,
  candidate,
  choices,
  toastTimer
function toast(msg) {
  clearTimeout(toastTimer)
  if (dialog.open && msg) {
    const message = dialog.querySelector('.dialogError') || document.createElement('p')
    message.className = 'dialogError'
    message.setAttribute('role', 'alert')
    message.textContent = msg
    dialog.append(message)
    message.scrollIntoView({ block: 'nearest' })
    return
  }
  $('#toast').textContent = msg
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 4200)
}
async function api(action, args = {}) {
  const res = await fetch(action === 'unpack' ? '/import' : '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...args }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
async function busy(btn, fn, label = 'Working…') {
  const html = btn.innerHTML
  btn.disabled = true
  btn.textContent = label
  try {
    await fn()
  } catch (err) {
    toast(err.message)
  } finally {
    btn.disabled = false
    btn.innerHTML = html
  }
}
function menu(selected) {
  return info.branches
    .map((n) => `<option value="${esc(n)}" ${n === selected ? 'selected' : ''}>${esc(n)}</option>`)
    .join('')
}
const stage = (i) => `<div class="stage" id="stage${i}"></div>`
function changes(items) {
  return items
    .map((text) => {
      const glyph = /km\/h/.test(text)
        ? 'gauge'
        : /wing/i.test(text)
          ? 'feather'
          : /nitro/i.test(text)
            ? 'zap'
            : /drones/i.test(text)
              ? 'rocket'
              : /fire|blasts|shot/i.test(text)
                ? 'crosshair'
                : /rainbow/i.test(text)
                  ? 'rainbow'
                  : /hit|shield/.test(text)
                    ? 'shield-check'
                    : /higher/.test(text)
                      ? 'arrow-up-from-line'
                      : /hops/.test(text)
                        ? 'feather'
                        : 'sparkles'
      return `<div class="change">${icon(glyph)}${esc(text)}</div>`
    })
    .join('')
}
function card(side, i) {
  return `<article class="card side${i}">
    <div class="row">
      <label class="branch"><b class="letter">${i ? 'B' : 'A'}</b><span>${esc(side.name)}</span>${icon('chevron-down')}
      <select aria-label="${i ? 'Right' : 'Left'} branch" id="version${i}">${menu(side.name)}</select></label>
      <div class="author">${avatar(side.author)}<span>${esc(side.author)}</span></div>
      ${side.path ? button('path' + i, 'Copy worktree path', 'folder', 'icon') : ''}
    </div>
    ${stage(i)}
  </article>`
}
function rowIcon(key) {
  return (
    {
      wing: 'feather',
      nitro: 'zap',
      topSpeed: 'gauge',
      lift: 'arrow-up-from-line',
      rainbow: 'rainbow',
      shield: 'shield',
      fireDelay: 'crosshair',
      barrier: 'shield',
      drones: 'rocket',
    }[key] || 'sliders-horizontal'
  )
}
function summary(side, i) {
  const rows = info.differences
  const lines = rows
    .map((row) => {
      const value = row.values[i] ?? (row.before ? 'Removed' : 'Not present')
      const changed = row.changed[i]
      const delta = row.deltas[i]
      return `<div class="difference ${row.kind} ${changed ? 'edited' : 'original'}">
      <span class="attribute">${esc(row.title)}</span>
      <span class="result">${changed && row.before && row.deltas.length ? '<s>' + esc(row.before) + '</s> ' + icon('arrow-right') : ''}
      <span>${esc(value)}</span>${delta ? '<b>' + (delta > 0 ? '+' : '−') + Math.abs(delta) + '</b>' : ''}</span>
    </div>`
    })
    .join('')
  const extra = side.note ? [side.note] : rows.length ? (side.extra ?? []) : side.changes
  return `<section class="changeList side${i}">
   <div class="branchMeta"><b class="letter">${i ? 'B' : 'A'}</b><strong>${esc(side.name)}</strong><code>${side.sha.slice(0, 7)}</code>
    ${!side.game ? button('note' + i, 'Edit playtest note', 'pencil', 'icon') : ''}
    <button data-review="${i}" class="icon" aria-label="Review ${esc(side.name)}" title="Add review">${icon('message-square-plus')}</button></div>
   ${lines}${extra.length ? '<div class="notes">' + changes(extra) + '</div>' : !rows.length ? '<div class="notes muted">No player changes from the base</div>' : ''}
  </section>`
}
function changePane() {
  const rows = info.differences
  const conflicts = rows.filter((r) => r.kind === 'conflict').length
  const count = rows.filter((r) => r.kind !== 'shared').length
  const both = rows.length - count
  const heads = rows
    .map(
      (r) =>
        `<div class="field line ${r.kind}">${icon(rowIcon(r.key))}<span>${esc(r.title)}</span></div>`,
    )
    .join('')
  const outcome = rows
    .map((r, index) => {
      const side = r.changed[0] ? 0 : 1
      return `<div class="outcome line ${r.kind}">${
        r.kind === 'conflict'
          ? `<button data-resolve="${index}" title="Review ${esc(r.title)}">${icon('triangle-alert')}Resolve${icon('chevron-right')}</button>`
          : icon('check') +
            '<span>' +
            (r.kind === 'shared' ? 'Both' : 'Keep ' + (side ? 'B' : 'A')) +
            '</span>'
      }</div>`
    })
    .join('')
  return `<section class="delta">
  <div class="compareHeading"><h2>Gameplay changes</h2>${rows.length ? `<span class="tally" title="${count} different · ${both} shared">${rows.length}</span>` : ''}
  <span class="spacer"></span>${conflicts ? `<button id="conflicts" aria-pressed="false" title="Show only conflicting settings">${icon('triangle-alert')}${conflicts} conflict${conflicts === 1 ? '' : 's'}</button>` : ''}</div>
  <div class="summary ${rows.length ? '' : 'notesOnly'}">
   ${rows.length ? '<section class="labels"><div class="metaHead">Setting</div>' + heads + '</section>' : ''}
   ${summary(info.left, 0)}${summary(info.right, 1)}
   ${rows.length ? '<section class="outcomes"><div class="metaHead">Merge</div>' + outcome + '</section>' : ''}
  </div>
  </section>`
}
function controls(both) {
  return `<div class="controls">${button('play', both ? 'Play both' : 'Play merge', 'play', 'primary')}${button('reset', 'Restart', 'rotate-ccw', 'icon')}</div>
  <div class="hint">Press <kbd>Space</kbd> or tap ${both ? 'either game' : 'the game'} to hop</div>`
}
function clear() {
  stopReplay()
  steering.clear()
  playing = false
  frames = []
  root.innerHTML = ''
  $('#actionsSlot').replaceChildren()
  $('#rail').replaceChildren()
  document.body.classList.remove('open')
  document.onpointerdown = document.onkeydown = window.onresize = null
  $('#commands').onclick = null
  toast('')
}
let lastTime = 0
function loop(ms) {
  for (const f of frames) {
    if (
      !f.frozen &&
      !f.stage.classList.contains('in-replay') &&
      playing &&
      !dialog.open &&
      !$('#compareView')?.hidden
    ) {
      f.game.tick(Math.min((ms - lastTime) / 1000, 0.05))
      f.game.draw()
    }
  }
  lastTime = ms
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
function updatePlay() {
  const play = $('#play')
  if (!play) return
  play.innerHTML =
    icon(playing ? 'pause' : 'play') +
    (playing
      ? 'Pause'
      : frames[0]?.started
        ? 'Resume'
        : frames.length === 2
          ? 'Play both'
          : candidate
            ? 'Play merge'
            : 'Play branch')
  play.setAttribute('aria-label', play.textContent.trim())
  $('.showcase')?.classList.toggle('running', playing)
  drawIcons()
}
function hop() {
  if (!frames.length || $('#scrub')?.children.length) return
  if (candidate && $('#accept')) $('#accept').disabled = false
  const paused = !playing
  playing = true
  for (const f of frames) {
    f.started = true
    f.game.hop()
  }
  if (paused) updatePlay()
}
function setupControls() {
  if (frames[0]?.space && $('.hint')) {
    const driving = frames[0].space === 'slipstream'
    if (matchMedia('(pointer: coarse)').matches)
      $('.hint').textContent = driving
        ? 'Tap to race · Drag to steer'
        : 'Tap to launch · Drag to fly'
    else
      $('.hint').innerHTML = driving
        ? '<kbd>Space</kbd> Race <kbd>←</kbd><kbd>→</kbd> Steer <kbd>Shift</kbd> Slow motion'
        : '<kbd>Space</kbd> Launch <kbd>WASD</kbd> Fly <kbd>Shift</kbd> Slow motion'
  }
  on('play', () => {
    stopReplay()
    if (frames[0]?.started) {
      playing = !playing
      updatePlay()
    } else hop()
  })
  on('reset', () => {
    stopReplay()
    frames.forEach((f) => {
      f.game.reset()
      f.game.draw()
      f.started = false
    })
    playing = false
    updatePlay()
  })
}
window.addEventListener('keydown', (e) => {
  if (
    e.code === 'Space' &&
    !$('#compareView')?.hidden &&
    !dialog.open &&
    !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) &&
    frames.length
  ) {
    e.preventDefault()
    if (!e.repeat) hop()
  }
})
function pop(url, i) {
  const w = Math.floor(screen.availWidth / 2)
  window.open(
    url,
    '_blank',
    `popup,noopener,noreferrer,width=${w - 16},height=${Math.floor(screen.availHeight * 0.72)},left=${w * i},top=50`,
  )
}
const pictures = new Map()
async function native(el, sha, i) {
  el.innerHTML = '<p>Preparing private preview…</p>'
  try {
    const room = await api('play', { sha })
    if (!el.isConnected) return
    const picture = pictures.get(sha) || room.photo
    el.innerHTML =
      (picture ? `<img alt="Game preview" src="${picture}">` : '') +
      button('open' + i, 'Play in window', 'external-link', 'icon')
    const launch = () => {
      pop(room.url, i)
      if (candidate?.sha === sha && $('#accept')) $('#accept').disabled = false
    }
    const btn = $('#open' + i)
    btn.title = 'Play in window'
    btn.onclick = launch
    el.onclick = (e) => {
      if (!el.classList.contains('in-replay') && e.target !== btn && !btn.contains(e.target))
        launch()
    }
    el.dataset.url = room.url
    if (!picture) {
      const add = document.createElement('button')
      add.className = 'add-picture'
      add.innerHTML = icon('image-plus') + 'Add playtest picture'
      const upload = document.createElement('input')
      upload.type = 'file'
      upload.accept = 'image/png,image/jpeg,image/webp'
      add.onclick = (e) => {
        e.stopPropagation()
        upload.click()
      }
      upload.onchange = () => {
        const file = upload.files[0]
        if (!file) return
        if (
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
          file.size > 10_000_000
        )
          return toast('Pick a PNG, JPEG or WebP under 10 MB.')
        const img = document.createElement('img')
        const reader = new FileReader()
        reader.onload = () => {
          pictures.set(sha, reader.result)
          img.src = reader.result
          img.alt = 'Playtest picture'
          el.prepend(img)
          add.remove()
        }
        reader.readAsDataURL(file)
      }
      el.append(add)
    }
    drawIcons()
  } catch (err) {
    el.innerHTML = '<p>' + esc(err.message) + '</p>'
  }
}
function mount(side, i) {
  const el = $('#stage' + i)
  if (!side.game && !info.spawn) {
    el.innerHTML =
      '<p>Offline play supports the bundled game and its settings. Preview custom game code in a Spawn clone.</p>'
    return
  }
  if (!side.game) return native(el, side.sha, i)
  el.innerHTML = `<canvas width="960" height="600" aria-label="Play ${esc(side.name || 'merge')}"></canvas>${button('expand' + i, 'Full screen', 'maximize-2', 'icon')}`
  const space = side.game.type
  if (space) {
    el.firstChild.width = 1280
    el.firstChild.height = 800
  }
  const game = space
    ? spaceGame(el.firstChild, side.game)
    : flight(el.firstChild.getContext('2d'), side.game)
  frames.push({ game, space, stage: el })
  game.draw()
  el.firstChild.onpointerdown = hop
  on('expand' + i, () => el.requestFullscreen())
}
const pair = () => ({ left: info.left.name, right: info.right.name })
async function compare(left, right) {
  const seq = ++compareVersion
  const data = await api('compare', { left, right })
  if (seq !== compareVersion) return
  if (review) await api('cancel', { id: review.id }).catch(() => {})
  info = data
  review = candidate = null
  for (const s of [info.left, info.right]) {
    const note = localStorage.getItem('playfork:' + info.base + ':' + s.sha)
    if (note) {
      s.note = note
      s.changes = [note]
    }
  }
  clear()
  $('#title').innerHTML = '<span>' + esc(info.title) + '</span>' + icon('chevrons-up-down')
  const linked = info.left.game && info.right.game
  const canReplay = info.spawn || linked?.type
  document.body.className = 'comparing'
  document.title = info.title + ' · Playfork'

  const baseRef = info.history.find((n) => n.sha === info.base)?.refs[0]
  const label = baseRef || info.base.slice(0, 7)
  root.innerHTML = `<div class="topbar">
  <div id="tabs"><button id="compareTab" class="active">${icon('git-compare')}Compare</button><button id="historyTab">${icon('history')}History</button><button id="reviewsTab">${icon('message-square')}Reviews</button></div>
  <div id="topActions" class="actions">${button('branch', 'New branch', 'plus')}${button('merge', 'Merge', 'git-merge', 'primary')}</div></div>
  <div id="pane" hidden></div>
  <div id="compareView">
   <div class="showcase">
    <div class="lineage">
      <button id="baseLink" title="Show common ancestor in history">${icon('git-commit-horizontal')}<strong>${esc(label)}</strong>${baseRef ? '<code>' + info.base.slice(0, 7) + '</code>' : ''}</button>
      <svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
       <path class="trunk" d="M500 0V12" />
       <path class="forkA" d="M500 10 Q500 20 488 20 H259 Q246 20 246 33 V40" />
       <path class="forkB" d="M500 10 Q500 20 512 20 H741 Q754 20 754 33 V40" />
      </svg>
    </div>
    <section class="pair">${card(info.left, 0)}${card(info.right, 1)}</section>
    <input id="wipeRange" hidden aria-label="Wipe position" min="0" max="100" type="range" value="50">
    ${canReplay ? replayBar() : ''}
    ${linked ? controls(true) : '<div class="controls">' + button('windows', 'Play side by side', 'columns-2', 'primary') + button('refresh', 'Refresh', 'refresh-cw', 'icon') + '</div><div class="hint">Allow two private preview windows.</div>'}
   </div>
   ${changePane()}
  </div>`
  $('#actionsSlot').append($('#topActions'))
  $('.summary').style.setProperty('--rows', info.differences.length + 2)
  $('.summary').style.setProperty(
    '--filtered-rows',
    info.differences.filter((r) => r.kind === 'conflict').length + 1,
  )
  $('.controls').insertAdjacentHTML(
    'beforeend',
    `<span class="spacer"></span><output id="pixelCount"></output><button id="inspect" aria-pressed="false" title="Dim matching pixels in both versions" aria-label="Highlight visual differences">${icon('scan')}<span>Highlight differences</span></button>${button('switchSides', 'Swap sides', 'arrow-left-right', 'icon')}${button('viewMode', 'Overlay comparison', 'split-square-horizontal', 'icon')}`,
  )
  for (const b of root.querySelectorAll('button.icon')) b.title = b.getAttribute('aria-label')
  workspace({ api, compare, modal, toast, busy, branchDialog, info })
  $('#baseLink').onclick = () => {
    const target = info.history
      .slice()
      .reverse()
      .findIndex((commit) => commit.sha === info.base)
    $('#historyTab').click()
    const event = document.querySelector('[data-fork="' + target + '"]')?.closest('.event')
    event?.classList.add('selected')
    event?.scrollIntoView({ block: 'nearest' })
  }
  $('#commands kbd').textContent = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
  $('#status').innerHTML =
    '<span>' +
    icon(info.spawn ? 'gamepad-2' : 'hard-drive') +
    (info.spawn ? 'Spawn preview' : 'Local repository') +
    '</span><span>' +
    icon('git-branch') +
    info.branches.length +
    ' branches</span><span class="spacer"></span><span>' +
    icon('lock-keyhole') +
    'Main protected</span>'
  for (const [i, side] of [info.left, info.right].entries()) {
    mount(side, i)
    $('#version' + i).onchange = () =>
      compare($('#version0').value, $('#version1').value).catch((e) => toast(e.message))
    on('note' + i, () => {
      const key = 'playfork:' + info.base + ':' + side.sha
      modal(
        'What changed?',
        `<form id="describe"><label>What will players notice?<input id="sentence" maxlength="160" placeholder="You can jump again in midair" value="${esc(localStorage.getItem(key) || '')}"></label><p>Saved in this browser for this version. Clear to restore automatic notes.</p>${button('saveNote', 'Save note', 'check', 'primary')}</form>`,
      )
      $('#describe').onsubmit = (e) => {
        e.preventDefault()
        localStorage.setItem(key, $('#sentence').value.trim())
        dialog.close()
        compare(info.left.name, info.right.name)
      }
    })
    on('path' + i, async () => {
      await navigator.clipboard.writeText(side.path)
      toast('Copied ' + side.path)
    })
  }
  if (!linked && !info.spawn) $('#windows').remove()
  if (canReplay) {
    const group = $('.controls')
    const takes = $('.takes')
    group.querySelector('.spacer').before(...takes.children)
    takes.replaceWith(group)
    group.classList.add('combined')
    group.querySelector('#run').classList.remove('primary')
    group.querySelector('#run').innerHTML = icon('repeat-2') + 'Run same inputs'
  }
  bindReplay({ sides: [info.left, info.right], title: info.title, modal, toast, api, busy })
  $('#merge').disabled = info.left.sha === info.right.sha || (!info.spawn && !linked)
  on('branch', branchDialog)
  on('refresh', () => compare(...Object.values(pair())))
  on('windows', () => {
    if (!$('#stage0').dataset.url || !$('#stage1').dataset.url)
      return toast('Wait for both previews to load.')
    for (let i = 0; i < 2; i++) {
      const url = $('#stage' + i).dataset.url
      if (!url) return toast('Wait for both previews to load.')
      pop(url, i)
    }
  })
  for (const trigger of root.querySelectorAll('[data-resolve]')) {
    const row = info.differences[Number(trigger.dataset.resolve)]
    trigger.disabled = $('#merge').disabled
    trigger.onclick = () => {
      if (!$('#merge').disabled) startMerge(row)
    }
  }
  on('merge', () => startMerge())
  function startMerge(row) {
    busy(
      $('#merge'),
      async () => {
        const trigger = $('#merge')
        const plan = await api('plan', { ...pair(), shas: [info.left.sha, info.right.sha] })
        if (!trigger.isConnected) {
          await api('cancel', { id: plan.id }).catch(() => {})
          return
        }
        review = plan
        choices = review.conflicts.map((c) => c.advice?.pick ?? null)
        renderReview()
        if (row) {
          const matches = plan.conflicts.filter((c) => c.title === row.title)
          if (matches.length === 1) {
            const option = $('#choice' + matches[0].id + '-0')
            option?.closest('.choices')?.scrollIntoView({ block: 'nearest' })
            option?.focus({ preventScroll: true })
          }
        }
        if (!review.conflicts.length) await build()
      },
      'Checking…',
    )
  }
  setupControls()
  drawIcons()
}
function modal(title, html) {
  dialog.innerHTML =
    `<div class="row"><h2>${title}</h2>${button('close', 'Close', 'x', 'icon')}</div>` + html
  on('close', () => dialog.close())
  drawIcons()
  dialog.showModal()
}
function branchDialog(source) {
  const from = info.branches.includes(source)
    ? source
    : info.branches.includes('main')
      ? 'main'
      : info.left.name
  modal(
    'New branch',
    `<form id="create">
    <label>Start from<select id="from">${menu(from)}</select></label>
    <label>Branch name<input id="name" placeholder="try-something" required pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\-\\/]*" maxlength="75" autofocus></label>
    <div class="stack" id="tune"></div>
    <p id="error"></p>
    ${button('createBtn', 'Create branch', 'git-branch', 'primary')}
  </form>`,
  )
  async function configureControls() {
    $('#tune').replaceChildren()
    $('#error').textContent = ''
    $('#createBtn').disabled = true
    const n = $('#from').value,
      side = (await api('compare', { left: n, right: n })).left
    if ($('#from')?.value !== n) return
    $('#createBtn').disabled = false
    const t = side.game
    if (side.controls?.length) {
      $('#tune').innerHTML =
        '<label>Your name<input id="author" maxlength="24" value="You"></label>' +
        side.controls
          .map((spec) => {
            const bool =
              spec.choices.length === 2 &&
              spec.choices.every((o) => ['true', 'false'].includes(o.value))
            if (bool)
              return `<label class="toggle"><input type="checkbox" data-field="${esc(spec.key)}" ${spec.value === 'true' ? 'checked' : ''}>${esc(spec.title)}</label>`
            return `<label>${esc(spec.title)}<select data-field="${esc(spec.key)}">${spec.choices.map((o) => `<option value="${esc(o.value)}" ${o.value === spec.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`
          })
          .join('')
      return
    }
    $('#tune').innerHTML = t
      ? `<label>Your name<input id="author" maxlength="24" value="You"></label>
    <label class="toggle"><input id="rainbow" type="checkbox" ${t.rainbow ? 'checked' : ''}>Rainbow trail</label>
    <label class="toggle"><input id="shield" type="checkbox" ${t.shield ? 'checked' : ''}>Bubble shield</label>
    <label>Jump height<select id="lift">${[
      [305, 'Gentle hop'],
      [360, 'Classic'],
      [485, 'High jump'],
    ]
      .map(([v, k]) => `<option value="${v}" ${v === t.lift ? 'selected' : ''}>${k}</option>`)
      .join('')}</select></label>`
      : '<p>Edit in a separate folder. Commit your changes there, then refresh here to play.</p>'
  }
  function config() {
    configureControls()
      .then(() => {
        if ($('#author')) $('#author').value = localStorage.getItem('playfork:identity') || 'You'
      })
      .catch((error) => {
        if ($('#error')) $('#error').textContent = error.message
      })
  }
  $('#from').onchange = config
  config()
  $('#create').onsubmit = (e) => {
    e.preventDefault()
    const name = $('#name').value,
      left = $('#from').value
    const fields = Array.from(document.querySelectorAll('#tune [data-field]'))
    const edit = fields.length
      ? {
          author: $('#author').value,
          values: Object.fromEntries(
            fields.map((f) => [f.dataset.field, f.type === 'checkbox' ? f.checked : f.value]),
          ),
        }
      : $('#lift')
        ? {
            author: $('#author').value,
            rainbow: $('#rainbow').checked,
            shield: $('#shield').checked,
            lift: +$('#lift').value,
          }
        : null
    busy($('#createBtn'), async () => {
      try {
        const { path } = await api('branch', { name, left, edit })
        if (edit?.author) localStorage.setItem('playfork:identity', edit.author)
        dialog.close()
        await compare(
          info.left.name === left && info.right.name !== left ? info.right.name : info.left.name,
          name,
        )
        if (!edit)
          modal(
            'Branch ready',
            `<div class="stack"><p>Edit and commit inside this folder. Use the commit subject to describe what a player will notice.</p><code>${esc(path)}</code></div>`,
          )
      } catch (err) {
        $('#error').textContent = err.message
      }
    })
  }
}
function baseSetting(title) {
  const matching = info.differences.filter((r) => r.kind === 'conflict' && r.title === title)
  return matching.length === 1 && matching[0].before
    ? '<div class="before">' +
        icon('git-commit-horizontal') +
        'Original · ' +
        esc(matching[0].before) +
        '</div>'
    : ''
}
function option(c, i) {
  const side = i ? info.right : info.left,
    selected = choices[c.id] === i
  return `<button class="option side${i} ${selected ? 'selected' : ''}" aria-pressed="${selected}" id="choice${c.id}-${i}">
  <div class="badge">${icon(selected ? 'check' : 'git-branch')}</div><span>${esc(c.labels[i])}<small>${pretty(side.name)} · ${esc(side.author)}</small></span></button>`
}
function showGraph(pending = false) {
  graph(
    $('#graph'),
    info,
    pending,
    (left, right) => compare(left, right).catch((e) => toast(e.message)),
    pending ? null : branchDialog,
  )
}
function renderReview() {
  clear()
  document.body.className = 'merging'
  const c = review.conflicts
  const reviewing = c.length && choices[0] === 1 ? info.right : info.left
  const canReplay = info.spawn || reviewing.game?.type
  const mergedNotes = candidate?.changes?.length ? candidate.changes : null
  root.innerHTML =
    button('back', 'Compare branches', 'arrow-left', 'plain back') +
    `
    <div class="toolbar"><h1>${candidate ? 'Play the merge' : c.length ? 'Resolve ' + c.length + ' conflict' + (c.length > 1 ? 's' : '') : 'Merge branches'}</h1></div>
    <div id="graph"></div><div class="review">
      <div><article class="card"><div class="row"><div class="badge">${icon(candidate ? 'git-merge' : 'git-branch')}</div><h3>${candidate ? 'Merged preview' : pretty(reviewing.name)}</h3></div>
      ${stage(0)}
      <div class="notes">${changes(mergedNotes || (candidate?.game ? [candidate.game.rainbow ? 'Leaves a rainbow trail' : '', candidate.game.shield ? 'Blocks the first hit with a bubble' : ''].filter(Boolean) : candidate ? [...new Set([...info.left.changes, ...info.right.changes])] : reviewing.changes))}</div></article>
      ${canReplay && candidate ? replayBar() : ''}
      ${(candidate || reviewing).game ? controls(false) : ''}</div>
      <section class="panel">
      ${c
        .map(
          (
            clash,
          ) => `<div class="choices"><h3>${esc(clash.title)}</h3>${baseSetting(clash.title)}${option(clash, 0)}${option(clash, 1)}
        ${clash.advice ? `<div class="advice"><strong>${icon('sparkles')}${esc(clash.advice.model)} pick · ${esc(clash.labels[clash.advice.pick].slice(0, 32))}</strong>${esc(clash.advice.reason)}</div>` : ''}</div>`,
        )
        .join('<hr>')}
      ${
        candidate
          ? `<label>Save to a new branch<input id="mergedName" value="${unused()}"></label>${button('accept', 'Accept merge', 'check', 'primary')}`
          : button('preview', 'Preview merge', 'play', 'primary')
      }
      ${canReplay && !candidate && c.length === 1 ? button('duel', 'Test both merges', 'split') : ''}
      </section></div>`
  showGraph(true)
  if (candidate) $('#accept').disabled = true
  mount(candidate || reviewing, 0)
  if (candidate && $('#run')) $('#run').innerHTML = icon('repeat-2') + 'Replay inputs'
  if (candidate) bindReplay({ sides: [candidate], title: info.title, modal, toast, api, busy })
  setupControls()
  if (!candidate && $('#play')) $('#play').innerHTML = icon('play') + 'Play branch'
  for (const clash of c)
    for (const i of [0, 1])
      on('choice' + clash.id + '-' + i, () => {
        if (i === choices[clash.id]) return
        choices[clash.id] = i
        candidate = null
        renderReview()
      })
  on('back', () => compare(info.left.name, info.right.name))
  if (!candidate) $('#preview').disabled = choices.includes(null)
  on('preview', build)
  on('duel', trial)
  on('accept', () =>
    busy($('#accept'), async () => {
      const name = $('#mergedName').value
      await api('accept', { id: review.id, sha: candidate.sha, name })
      review = null
      info = await api('compare', { left: info.left.name, right: name })
      clear()
      root.innerHTML = `<div id="graph"></div><div class="success"><h1>Branches merged</h1><article class="card"><div class="row"><div class="badge">${icon('git-merge')}</div><h3>${pretty(name)}</h3></div>${stage(0)}
    <div class="notes">${changes(['Saved locally. Main is unchanged.'])}</div></article><div class="controls">${button('again', 'Compare with main', 'columns-2', 'primary')}</div></div>`
      showGraph()
      mount(candidate, 0)
      drawIcons()
      on('again', () => compare(info.branches.includes('main') ? 'main' : info.left.name, name))
    }),
  )
  drawIcons()
}
// Hold every independent edit fixed and vary only the contested change.
async function trial() {
  const active = review
  const clash = active.conflicts[0]
  const btn = $('#duel')
  $('#preview').disabled = true
  try {
    await busy(
      btn,
      async () => {
        const sides = []
        for (const i of [0, 1]) {
          if (!btn.isConnected) return
          sides.push(await api('build', { id: active.id, choices: [i] }))
        }
        if (!btn.isConnected) return
        clear()
        root.innerHTML =
          button('back', 'Resolve clash', 'arrow-left', 'plain back') +
          `<div class="toolbar"><h1>Test both merges</h1><h3>${esc(clash.title)}</h3></div>
   <section class="pair">${sides
     .map(
       (side, i) => `<article class="card side${i}">
     <div class="row"><div class="badge">${icon('git-merge')}</div><h3>${esc(clash.labels[i])}</h3></div>
     ${stage(i)}
     <div class="notes">${changes(side.changes.filter((n) => n !== clash.labels[i]))}
     ${button('keep' + i, 'Choose ' + clash.labels[i].slice(0, 32), 'check')}</div>
   </article>`,
     )
     .join('')}</section>${replayBar()}`
        bindReplay({ sides, title: info.title, modal, toast, api, busy })
        on('back', renderReview)
        sides.forEach((side, i) =>
          on('keep' + i, () =>
            busy(
              $('#keep' + i),
              async () => {
                const picked = await api('build', { id: active.id, choices: [i] })
                if (!$('#keep' + i) || review !== active) return
                if (picked.sha !== side.sha) throw Error('Trial changed. Test again.')
                choices = [i]
                candidate = picked
                renderReview()
              },
              'Checking…',
            ),
          ),
        )
        drawIcons()
        const run = $('#run')
        run.disabled = true
        await Promise.all(sides.map(mount))
        if (!run.isConnected) return
        run.disabled = false
        run.click()
      },
      'Building both merges…',
    )
  } finally {
    if (btn.isConnected) $('#preview').disabled = choices.includes(null)
  }
}
function unused() {
  let n = 'combined',
    i = 1
  while (info.branches.includes(n)) n = 'combined-' + ++i
  return n
}
async function build() {
  const button = $('#preview')
  const duel = $('#duel')
  if (duel) duel.disabled = true
  await busy(
    button,
    async () => {
      const result = await api('build', { id: review.id, choices })
      // A choice or navigation made while compiling invalidates this view.
      if (!button.isConnected) return
      candidate = result
      renderReview()
    },
    'Compiling…',
  )
  if (duel?.isConnected) duel.disabled = false
}
on('exchange', () => {
  if (!info) return
  if (!info.branches.includes('main')) return toast('File exchange requires a local main branch.')
  const branches = [info.left, info.right].filter(
    (item, i, arr) => item.name !== 'main' && (!i || arr[0].name !== item.name),
  )
  modal(
    'Exchange branches',
    `<div class="stack">
  <p>Download commits outside main as a Git bundle. Check the history for private files before sharing.</p>
  ${branches.map((side, i) => button('download' + i, 'Save ' + side.name + '.bundle', 'download')).join('')}
  <hr><h3>Bring in a branch</h3>
  <label>Bundle from a trusted collaborator<input type="file" id="bundle" accept=".bundle"></label>
  <label>New local branch<input id="alias" maxlength="75" placeholder="friend/flight"></label>
  <p>Only open trusted game code. Compare starts the game preview.</p>
  <p id="error"></p>
  ${button('import', 'Import and compare', 'arrow-right', 'primary')}
 </div>`,
  )
  async function exchange(id, fn) {
    const error = $('#error')
    error.textContent = ''
    await busy($('#' + id), async () => {
      try {
        await fn()
      } catch (e) {
        error.textContent = e.message
      }
    })
  }
  branches.forEach(({ name, sha }, i) =>
    on('download' + i, () =>
      exchange('download' + i, async () => {
        const { bundle } = await api('pack', { name, sha })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(
          new Blob([Uint8Array.from(atob(bundle), (ch) => ch.charCodeAt(0))]),
        )
        link.download = name.replaceAll('/', '-') + '.bundle'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 10000)
      }),
    ),
  )
  on('import', () =>
    exchange('import', async () => {
      const file = $('#bundle').files[0],
        name = $('#alias').value.trim()
      if (!file || !name) throw Error('Choose a file and enter a branch name.')
      if (file.size > 16 * 1024 * 1024) throw Error('Choose a bundle up to 16 MiB.')
      const bundle = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(Error('Could not open this file.'))
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(file)
      })
      await api('unpack', { name, bundle })
      dialog.close()
      await compare(info.left.name, name)
    }),
  )
})
on('home', () => compare())
on('help', () =>
  modal(
    'Playfork',
    `<div class="stack">
  <p>Pick a branch in the sidebar to play it on either side or fork it. History shows each commit. Dotted lines show a proposed merge.</p>
  <p>Unofficial local workspace for Spawn games. Each branch has its own copy. Main stays untouched.</p>
  <h3>Bring a friend’s branch</h3><p>Open Exchange for a Git bundle, or Collaborators for team snapshots. Both people need the same base history. Pick either branch name to switch versions.</p>
  <h3>Merge locally</h3><p>Choose a side for each clash. Preview the result and save it under a fresh name. No remote pushes.</p>
  <p>Suggestions use a small local model. You always make the final call.</p></div>`,
  ),
)
compare().catch((e) => toast(e.message))
