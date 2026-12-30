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
let info,
  frames = [],
  playing = false,
  review,
  candidate,
  choices,
  toastTimer
function toast(msg) {
  clearTimeout(toastTimer)
  $('#toast').textContent = msg
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 4200)
}
async function api(action, args = {}) {
  const res = await fetch('/api', {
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
function avatar(i) {
  const [bg, hair, face] = i ? ['#c2eedd', '#21635d', '#ffcc96'] : ['#ffdbc5', '#852f50', '#ffb188']
  return `<svg width="29" height="29" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
  <rect fill="${bg}" width="16" height="16"/>
  <path fill="${hair}" d="${i ? 'M3 7V4H5V2H9V1H12V3H14V9H3Z' : 'M2 13V5H3V3H5V2H11V3H13V5H14V13Z'}"/>
  <path fill="${face}" d="M4 7H7V5H8V6H10V7H12V11H11V12H5V11H4Z"/>
  <path fill="#28182b" d="M5 8h1v2H5zm5 0h1v2h-1zM7 11h2v1H7z"/>
  <path fill="${i ? '#3378cc' : '#fa6051'}" d="M3 16v-2h2v-1h6v1h2v2z"/></svg>`
}
function menu(selected) {
  return info.branches
    .map(
      (n) => `<option value="${esc(n)}" ${n === selected ? 'selected' : ''}>${pretty(n)}</option>`,
    )
    .join('')
}
const stage = (i) => `<div class="stage" id="stage${i}"></div>`
function changes(items) {
  return items
    .map((text) => {
      const glyph = /rainbow/i.test(text)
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
  return `<article class="card side${i}"><div class="row">
    <label class="branch"><div class="badge">${icon('git-branch')}</div><span>${pretty(side.name)}</span>${icon('chevron-down')}
    <select aria-label="${i ? 'Right' : 'Left'} branch" id="version${i}">${menu(side.name)}</select></label>
    <div class="author">${avatar(side.author === 'Leo' ? 1 : side.author === 'Mia' ? 0 : i)}<span>${esc(side.author)}</span></div>
    ${!side.game ? button('note' + i, 'Edit playtest note', 'pencil', 'icon') : ''}
    ${side.path ? button('path' + i, 'Copy worktree path', 'folder', 'icon') : ''}
  </div>${stage(i)}<div class="notes">${changes(side.changes.length ? side.changes : ['Original gameplay'])}
  </div></article>`
}
function controls(both) {
  return `<div class="controls">${button('play', both ? 'Play both' : 'Play merge', 'play', 'primary')}${button('reset', 'Restart', 'rotate-ccw', 'icon')}</div>
  <div class="hint">Press <kbd>Space</kbd> or tap ${both ? 'either game' : 'the game'} to hop</div>`
}
function clear() {
  playing = false
  frames = []
  root.innerHTML = ''
  toast('')
}
let lastTime = 0
function loop(ms) {
  for (const f of frames) {
    if (playing || !f.started) {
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
  drawIcons()
}
function hop() {
  if (!frames.length) return
  const paused = !playing
  playing = true
  for (const f of frames) {
    f.started = true
    f.game.hop()
  }
  if (paused) updatePlay()
}
function setupControls() {
  on('play', () => {
    if (frames[0]?.started) {
      playing = !playing
      updatePlay()
    } else hop()
  })
  on('reset', () => {
    frames.forEach((f) => {
      f.game.reset()
      f.started = false
    })
    playing = false
    updatePlay()
  })
}
window.addEventListener('keydown', (e) => {
  if (
    e.code === 'Space' &&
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
      button('open' + i, 'Play in window', 'external-link', 'primary window')
    const launch = () => {
      pop(room.url, i)
      if (candidate?.sha === sha && $('#accept')) $('#accept').disabled = false
    }
    const btn = $('#open' + i)
    btn.onclick = launch
    el.onclick = (e) => {
      if (e.target !== btn && !btn.contains(e.target)) launch()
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
  if (!side.game) return native(el, side.sha, i)
  el.innerHTML = `<canvas width="960" height="600" aria-label="Play ${esc(side.name || 'merge')}"></canvas>${button('expand' + i, 'Full screen', 'maximize-2', 'icon')}`
  const game = flight(el.firstChild.getContext('2d'), side.game)
  frames.push({ game })
  game.draw()
  el.firstChild.onpointerdown = hop
  on('expand' + i, () => el.requestFullscreen())
}
const pair = () => ({ left: info.left.name, right: info.right.name })
async function compare(left, right) {
  const data = await api('compare', { left, right })
  if (review) await api('cancel', { id: review.id }).catch(() => {})
  info = data
  review = candidate = null
  for (const s of [info.left, info.right]) {
    const note = localStorage.getItem('playfork:' + info.base + ':' + s.sha)
    if (note) s.changes = [note]
  }
  clear()
  $('#title').innerHTML = icon('gamepad-2') + '<span>' + esc(info.title) + '</span>'
  const linked = info.left.game && info.right.game
  root.innerHTML = `<div class="toolbar"><h1>Compare branches</h1><div class="actions">${button('branch', 'New branch', 'plus')}${button('merge', 'Merge branches', 'git-merge', 'primary')}</div></div>
    <section class="pair">${card(info.left, 0)}${card(info.right, 1)}</section>
    ${linked ? controls(true) : '<div class="controls">' + button('windows', 'Play side by side', 'columns-2', 'primary') + button('refresh', 'Refresh', 'refresh-cw', 'icon') + '</div><div class="hint">Allow two preview windows in your browser.</div>'}`
  for (const [i, side] of [info.left, info.right].entries()) {
    mount(linked ? side : { ...side, game: null }, i)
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
  $('#merge').disabled = info.left.sha === info.right.sha
  on('branch', branchDialog)
  on('refresh', () => compare(...Object.values(pair())))
  on('windows', () => {
    for (let i = 0; i < 2; i++) {
      const url = $('#stage' + i).dataset.url
      if (!url) return toast('Wait for both previews to load.')
      pop(url, i)
    }
  })
  on('merge', () =>
    busy(
      $('#merge'),
      async () => {
        review = await api('plan', pair())
        choices = review.conflicts.map((c) => c.advice?.pick ?? null)
        renderReview()
        if (!review.conflicts.length) await build()
      },
      'Checking…',
    ),
  )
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
function branchDialog() {
  const from = info.branches.includes('main') ? 'main' : info.left.name
  modal(
    'New branch',
    `<form id="create">
    <label>Start from<select id="from">${menu(from)}</select></label>
    <label>Branch name<input id="name" placeholder="moon-flight" required pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\-\\/]*" maxlength="75" autofocus></label>
    <div class="stack" id="tune"></div>
    <p id="error"></p>
    ${button('createBtn', 'Create branch', 'git-branch', 'primary')}
  </form>`,
  )
  async function config() {
    $('#createBtn').disabled = true
    const n = $('#from').value,
      side = (await api('compare', { left: n, right: n })).left
    if ($('#from')?.value !== n) return
    $('#createBtn').disabled = false
    const t = side.game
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
  $('#from').onchange = config
  config()
  $('#create').onsubmit = (e) => {
    e.preventDefault()
    const name = $('#name').value,
      left = $('#from').value
    const edit = $('#lift')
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
function option(c, i) {
  const side = i ? info.right : info.left,
    selected = choices[c.id] === i
  return `<button class="option side${i} ${selected ? 'selected' : ''}" aria-pressed="${selected}" id="choice${c.id}-${i}">
  <div class="badge">${icon(selected ? 'check' : 'git-branch')}</div><span>${esc(c.labels[i])}<small>${pretty(side.name)} · ${esc(side.author)}</small></span></button>`
}
function renderReview() {
  clear()
  const c = review.conflicts
  const reviewing = c.length && choices[0] === 1 ? info.right : info.left
  root.innerHTML =
    button('back', 'Compare branches', 'arrow-left', 'plain back') +
    `
    <div class="toolbar"><h1>${candidate ? 'Play the merge' : c.length ? 'Resolve ' + c.length + ' clash' + (c.length > 1 ? 'es' : '') : 'Merge branches'}</h1></div>
    <div class="review">
      <div><article class="card"><div class="row"><div class="badge">${icon(candidate ? 'git-merge' : 'git-branch')}</div><h3>${candidate ? 'Merged preview' : pretty(reviewing.name)}</h3></div>
      ${stage(0)}
      <div class="notes">${changes(candidate?.game ? [candidate.game.rainbow ? 'Leaves a rainbow trail' : '', candidate.game.shield ? 'Blocks the first hit with a bubble' : ''].filter(Boolean) : candidate ? [...new Set([...info.left.changes, ...info.right.changes])] : reviewing.changes)}</div></article>
      ${(candidate || reviewing).game ? controls(false) : ''}</div>
      <section class="panel">
      ${c
        .map(
          (
            clash,
          ) => `<div class="choices"><h3>${esc(clash.title)}</h3>${option(clash, 0)}${option(clash, 1)}
        ${clash.advice ? `<div class="advice"><strong>${icon('sparkles')}${esc(clash.advice.model)} pick · ${esc(clash.labels[clash.advice.pick].slice(0, 32))}</strong>${esc(clash.advice.reason)}</div>` : ''}</div>`,
        )
        .join('<hr>')}
      ${
        candidate
          ? `<label>Save to a new branch<input id="mergedName" value="${unused()}"></label>${button('accept', 'Accept merge', 'check', 'primary')}`
          : button('preview', 'Preview merge', 'play', 'primary')
      }
      </section></div>`
  if (candidate && !candidate.game) $('#accept').disabled = true
  mount(candidate || reviewing, 0)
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
  on('accept', () =>
    busy($('#accept'), async () => {
      const name = $('#mergedName').value
      await api('accept', { id: review.id, sha: candidate.sha, name })
      review = null
      clear()
      root.innerHTML = `<div class="success"><h1>Branches merged</h1><article class="card"><div class="row"><div class="badge">${icon('git-merge')}</div><h3>${pretty(name)}</h3></div>${stage(0)}
    <div class="notes">${changes(['Saved locally. Main is unchanged.'])}</div></article><div class="controls">${button('again', 'Compare with main', 'columns-2', 'primary')}</div></div>`
      mount(candidate, 0)
      drawIcons()
      on('again', () => compare(info.branches.includes('main') ? 'main' : info.left.name, name))
    }),
  )
  drawIcons()
}
function unused() {
  let n = 'combined',
    i = 1
  while (info.branches.includes(n)) n = 'combined-' + ++i
  return n
}
async function build() {
  await busy(
    $('#preview'),
    async () => {
      candidate = await api('build', { id: review.id, choices })
      renderReview()
    },
    'Compiling…',
  )
}
on('home', () => compare())
on('help', () =>
  modal(
    'Playfork',
    `<div class="stack">
  <p>Unofficial local workspace for Spawn games. Each branch has its own copy. Main stays untouched.</p>
  <h3>Bring a friend’s branch</h3><p>Fetch it into this game clone as a local branch, then reload. Pick either branch name to swap versions.</p>
  <h3>Merge locally</h3><p>Choose a side for each clash. Preview the result and save it under a fresh name. No remote pushes.</p>
  <p>Suggestions use a small local model. You always make the final call.</p></div>`,
  ),
)
compare().catch((e) => toast(e.message))
