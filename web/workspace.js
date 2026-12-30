import { inspection } from '/inspect.js'
import { graph, recent } from '/graph.js'
import { reviewTake, reproduce, pauseReplay } from '/replay.js'
const $ = (s) => document.querySelector(s)
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const icons = () => lucide.createIcons()
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const who = () => localStorage.getItem('playfork:identity') || 'You'
const fallback = 'Playfork'
const when = (t) => {
  const n = Math.max(0, Math.floor((Date.now() - t) / 60000))
  return !t
    ? ''
    : n < 1
      ? 'now'
      : n < 60
        ? n + 'm'
        : n < 1440
          ? Math.floor(n / 60) + 'h'
          : Math.floor(n / 1440) + 'd'
}
export function avatar(name) {
  const tone = [...name].reduce((a, c) => a + c.codePointAt(0), 0) % 5
  return (
    '<span class="initial tone' +
    tone +
    '" aria-hidden="true">' +
    esc(name.trim().slice(0, 1).toUpperCase()) +
    '</span>'
  )
}
export function workspace({ api, compare, modal, toast, busy, branchDialog, info }) {
  const nodes = info.history.slice().reverse()
  const refs = info.branches
    .map((name) => ({ ...nodes.find((n) => n.refs.includes(name)), name }))
    .sort((a, b) =>
      a.name === 'main'
        ? -1
        : b.name === 'main'
          ? 1
          : b.time - a.time || a.name.localeCompare(b.name),
    )
  const authors = [
    ...new Set(
      nodes
        .map((n) => n.author)
        .filter((n) => n && n !== fallback && !(info.spawn && n === 'Spawn')),
    ),
  ].sort()
  const pair = [info.left, info.right]
  const select = (a, b) => {
    document.body.classList.remove('open')
    compare(a, b).catch((e) => toast(e.message))
  }
  const back = () => select(...pair.map((s) => s.name))
  function choose(ref, side) {
    select(...(side ? [info.left.name, ref] : [ref, info.right.name]))
  }
  const rail = $('#rail')
  $('#faces').innerHTML = authors.slice(0, 3).map(avatar).join('') || icon('users')
  rail.innerHTML = `<section class="railTop"><div class="railLabel">Branches<span class="railTools"><button class="icon" id="reload" aria-label="Refresh branches" title="Refresh branches">${icon('refresh-cw')}</button><button id="addBranch" class="icon" aria-label="New branch" title="New branch">${icon('plus')}</button></span></div>
    <label class="find">${icon('search')}<input id="query" type="search" autocomplete="off" placeholder="Find branch…" aria-label="Find branch"><kbd>/</kbd></label>
    <div id="branches"></div></section>
    <section class="contrib"><div class="railLabel">Contributors <small>${authors.length}</small></div>
    <div id="authors">${authors.map((name, i) => `<button data-author="${i}">${avatar(name)}<span>${esc(name)}</span><small>${refs.filter((r) => r.author === name).length || ''}</small></button>`).join('')}</div></section>
    <section class="activity"><button class="railLabel" id="allHistory">Recent commits ${icon('arrow-up-right')}</button>
    <div class="timeline">${recent(
      info.history,
      pair.map((s) => s.name),
    )}<div>${nodes
      .slice(0, 6)
      .map(
        (n, i) =>
          `<button data-recent="${i}" title="${esc(n.subject || n.sha)}"><span>${esc(n.subject || n.sha.slice(0, 7))}</span><small>${esc(n.author || fallback)} · ${when(n.time)}</small></button>`,
      )
      .join('')}</div></div></section>`
  for (const head of rail.querySelectorAll('.railLabel:not(button)')) {
    const label = document.createElement('button')
    label.className = 'disclosure'
    label.setAttribute('aria-expanded', 'true')
    label.innerHTML = icon('chevron-down') + esc(head.firstChild.textContent)
    head.firstChild.replaceWith(label)
    label.onclick = () =>
      label.setAttribute('aria-expanded', !head.parentElement.classList.toggle('folded'))
  }
  const search = $('#query')
  let filter = null
  function render() {
    const shown = refs.filter(
      (r) =>
        (!filter || r.author === filter) &&
        [r.name, r.author].join(' ').toLowerCase().includes(search.value.toLowerCase()),
    )
    $('#branches').innerHTML =
      shown
        .map((r) => {
          const i = pair.findIndex((s) => s.name === r.name)
          return `<div class="branchLine ${i < 0 ? '' : 'chosen side' + i}"><button class="railBranch" data-idx="${refs.indexOf(r)}" title="${esc(r.name)} · ${r.sha.slice(0, 7)}">
      ${icon(r.parents.length > 1 ? 'git-merge' : 'git-branch')}<span>${esc(r.name)}</span>${r.name === 'main' ? icon('lock-keyhole') : ''}${i >= 0 ? '<b class="letter">' + (i ? 'B' : 'A') + '</b>' : ''}</button></div>`
        })
        .join('') || '<p class="muted">No matching branches</p>'
    for (const b of rail.querySelectorAll('.railBranch'))
      b.onclick = () => {
        const r = refs[b.dataset.idx]
        const old = $('.place'),
          same = old?.previousElementSibling === b
        old?.remove()
        if (same) return
        const panel = document.createElement('div')
        panel.className = 'place'
        panel.innerHTML = `<div class="by">${avatar(r.author || fallback)}${esc(r.author || fallback)}<code>${r.sha.slice(0, 7)}</code></div><div><button>Left</button><button>Right</button><button>Fork</button></div>`
        b.after(panel)
        panel.querySelectorAll('button').forEach(
          (el, i) =>
            (el.onclick = () => {
              panel.remove()
              if (i === 2) {
                document.body.classList.remove('open')
                branchDialog(r.name)
              } else choose(r.name, i)
            }),
        )
      }
    icons()
  }
  search.oninput = render
  $('#addBranch').onclick = () => {
    document.body.classList.remove('open')
    branchDialog()
  }
  $('#reload').onclick = back
  const narrow = () => matchMedia('(max-width:970px)').matches
  const collapsed = localStorage.getItem('playfork:collapsed') === 'true'
  document.body.classList.toggle('compact', collapsed)
  const tabs = $('#tabs')
  // Keep navigation reachable when the desktop sidebar is collapsed,
  // and above the games on touch layouts.
  function placeTabs() {
    const container = narrow() || document.body.classList.contains('compact') ? $('.topbar') : rail
    if (container && tabs.parentElement !== container) container.prepend(tabs)
  }
  placeTabs()
  window.onresize = placeTabs
  $('#drawer').onclick = () => {
    if (narrow()) document.body.classList.toggle('open')
    else localStorage.setItem('playfork:collapsed', document.body.classList.toggle('compact'))
    placeTabs()
  }
  document.onpointerdown = (e) => {
    if (!e.target.closest('#rail,#drawer')) document.body.classList.remove('open')
    if (!e.target.closest('.branchLine')) $('.place')?.remove()
  }
  for (const btn of rail.querySelectorAll('[data-author]'))
    btn.onclick = () => {
      const name = authors[btn.dataset.author]
      filter = name === filter ? null : name
      for (const b of rail.querySelectorAll('[data-author]'))
        b.classList.toggle('active', b === btn && !!filter)
      render()
    }
  render()
  const pane = $('#pane'),
    work = $('#compareView')
  const show = (tab) => {
    document.body.classList.remove('open')
    for (const el of tabs.children) el.classList.toggle('active', el.id === tab)
    if (tab !== 'compareTab') pauseReplay()
    work.hidden = tab !== 'compareTab'
    pane.hidden = !work.hidden
    $('#topActions').hidden = work.hidden
    pane.innerHTML = ''
    if (tab === 'historyTab') history()
    if (tab === 'reviewsTab') feedback()
  }
  for (const b of tabs.children) b.onclick = () => show(b.id)
  $('#allHistory').onclick = () => {
    document.body.classList.remove('open')
    show('historyTab')
  }
  for (const b of rail.querySelectorAll('[data-recent]'))
    b.onclick = () => {
      $('#allHistory').click()
      const row = pane.querySelector('[data-fork="' + b.dataset.recent + '"]').closest('.event')
      row.classList.add('selected')
      row.scrollIntoView({ block: 'nearest' })
    }
  function history() {
    pane.innerHTML = `<div class="sectionTitle"><h2>Branch history</h2><span>${refs.length} branches</span></div><div id="graph"></div>
    <div class="sectionTitle"><h2>Commits</h2><span>Latest ${nodes.length}</span></div><div class="list">
    ${nodes.map((n, i) => `<div class="event">${avatar(n.author || fallback)}<div class="grow"><strong>${esc(n.subject || n.sha.slice(0, 8))}</strong><small>${esc(n.author || fallback)} · ${when(n.time)} ${n.refs.map((s) => esc(s)).join(' · ')}</small></div><code>${n.sha.slice(0, 7)}</code><button data-fork="${i}">${icon('git-branch')}Fork</button></div>`).join('')}</div>`
    graph($('#graph'), info, false, select, branchDialog)
    for (const b of pane.querySelectorAll('[data-fork]'))
      b.onclick = () => {
        const node = nodes[b.dataset.fork]
        modal(
          'Fork commit',
          `<form id="forkForm"><p>${esc(node.subject || node.sha)}</p><label>New branch<input id="forkName" required autofocus maxlength="75"></label><button id="forkGo" class="primary">Create branch</button></form>`,
        )
        $('#forkForm').onsubmit = (e) => {
          e.preventDefault()
          busy($('#forkGo'), async () => {
            const name = $('#forkName').value
            await api('forkRevision', { sha: node.sha, name })
            $('dialog').close()
            choose(name, 1)
          })
        }
      }
    icons()
  }
  // No shared background process. Poll just this folder while Compare is open.
  const incomingRows = (items) => {
    const seen = new Set(refs.map((r) => r.sha))
    return items.filter((r) => {
      if (r.kind !== 'branch' || seen.has(r.sha)) return false
      seen.add(r.sha)
      return true
    })
  }
  function badges(items) {
    if (!tabs.isConnected) return
    const incoming = incomingRows(items)
    const reviewers = items.map((r) => r.author)
    const people = [...new Set([...authors, ...reviewers])]
    $('#faces').innerHTML = people.slice(0, 3).map(avatar).join('') || icon('users')
    $('#people').classList.toggle('notice', incoming.length > 0)
    $('#people').title = incoming.length ? incoming.length + ' incoming' : 'Collaborators'
    const comments = items.filter((r) => r.kind !== 'branch')
    $('#reviewsTab').querySelector('small')?.remove()
    if (comments.length)
      $('#reviewsTab').insertAdjacentHTML('beforeend', '<small>' + comments.length + '</small>')
    for (const [sideIndex, side] of pair.entries()) {
      const matches = comments.filter((r) => r.sha === side.sha)
      const row = document.querySelectorAll('.branchMeta')[sideIndex]
      row.querySelector('.verdict')?.remove()
      if (!matches.length) continue
      const last = matches[0]
      const label = {
        approve: 'Approved',
        changes: 'Changes requested',
        comment: matches.length + ' review' + (matches.length === 1 ? '' : 's'),
      }[last.kind]
      const btn = document.createElement('button')
      btn.className = 'verdict ' + last.kind
      btn.textContent = label
      btn.title = last.author + ' · ' + last.text
      btn.onclick = () => show('reviewsTab')
      row.querySelector('code').after(btn)
    }
    icons()
  }
  async function poll() {
    if (!tabs.isConnected) return
    if (!document.hidden)
      try {
        const { items } = await api('people')
        badges(items)
      } catch {
        /* The reviews tab reports folder errors. */
      }
    if (info.shared && tabs.isConnected) setTimeout(poll, 15000)
  }
  poll()
  function reviewForm(index = 1) {
    pauseReplay()
    const take = reviewTake()
    modal(
      'Review a branch',
      `<form id="reviewForm">
      <label>Branch<select id="subject">${pair.map((s, i) => `<option value="${i}" ${index === i ? 'selected' : ''}>${esc(s.name)} · ${s.sha.slice(0, 7)}</option>`).join('')}</select></label>
      <label>Your name<input id="reviewer" value="${esc(who())}" maxlength="36" required></label>
      <label>Verdict<select id="verdict"><option value="comment">Comment</option><option value="approve">Approve</option><option value="changes">Request changes</option></select></label>
      <label>Playtest note<input id="comment" required maxlength="600" autofocus placeholder="How does it feel to play?"></label>
      ${take ? `<label class="toggle"><input id="attach" type="checkbox" checked>Include controls at ${(take.time / 1000).toFixed(2)}s</label>` : ''}
      <button id="write" class="primary">${info.shared ? 'Share review' : 'Save review locally'}</button></form>`,
    )
    $('#reviewForm').onsubmit = (e) => {
      e.preventDefault()
      const side = pair[Number($('#subject').value)]
      const record = {
        kind: $('#verdict').value,
        author: $('#reviewer').value,
        branch: side.name,
        sha: side.sha,
        text: $('#comment').value,
        take: $('#attach')?.checked ? take : undefined,
      }
      busy($('#write'), async () => {
        await api('submit', { record })
        localStorage.setItem('playfork:identity', record.author)
        $('dialog').close()
        show('reviewsTab')
      })
    }
  }
  async function feedback() {
    pane.innerHTML = `<div class="sectionTitle"><h2>Reviews</h2><button id="reviewAdd">${icon('plus')}Review branch</button></div><div id="feedbackList" class="list"></div>`
    $('#reviewAdd').onclick = () => reviewForm()
    icons()
    const target = $('#feedbackList')
    try {
      const { items, shared } = await api('people')
      badges(items)
      const comments = items.filter((a) => a.kind !== 'branch')
      target.innerHTML =
        comments
          .map((r, i) => {
            const index = pair.findIndex((s) => s.sha === r.sha),
              ref = refs.find((s) => s.sha === r.sha)
            return `<div class="event reviewNote">${avatar(r.author)}<div class="grow"><strong>${esc(r.author)}</strong> ${{ comment: 'commented on', approve: 'approved', changes: 'requested changes to' }[r.kind]} <b>${esc(r.branch)}</b> <code>${r.sha.slice(0, 7)}</code>
        <p>${esc(r.text)}</p><small>${new Date(r.at).toLocaleString()} · ${ref ? 'Current on ' + esc(ref.name) : 'Earlier revision'}</small></div>
        ${index !== -1 && r.take ? `<button data-replay="${i}">${icon('play')}Replay ${(r.take.time / 1000).toFixed(2)}s</button>` : ref && index === -1 ? `<button data-view="${refs.indexOf(ref)}">Compare</button>` : ''}</div>`
          })
          .join('') ||
        '<div class="empty">' +
          icon('message-square') +
          '<h3>No reviews yet</h3><p>Pause a replay to attach the controls and timestamp to a review.</p></div>'
      if (!target.isConnected) return
      target.insertAdjacentHTML(
        'afterend',
        `<p class="muted">${shared ? 'Shared with the team folder' : 'Saved in this repository'}</p>`,
      )
      for (const b of target.querySelectorAll('[data-view]'))
        b.onclick = () => choose(refs[b.dataset.view].name, 1)
      for (const b of target.querySelectorAll('[data-replay]'))
        b.onclick = () => {
          show('compareTab')
          if (!$('#run')) return toast('Input replay is unavailable for this game.')
          reproduce(comments[b.dataset.replay].take)
        }
      icons()
    } catch (e) {
      target.textContent = e.message
    }
  }
  $('#people').classList.remove('notice')
  $('#people').onclick = () => teamDialog()
  async function teamDialog() {
    modal(
      'Collaborators',
      `<div class="stack"><div id="incoming"></div><button id="bundleOpen">${icon('arrow-right-left')}Exchange Git bundles</button></div>`,
    )
    $('#bundleOpen').onclick = () => {
      $('dialog').close()
      $('#exchange').click()
    }
    const el = $('#incoming')
    el.textContent = 'Looking for branches…'
    try {
      const { items, shared, invalid } = await api('people')
      if (!el.isConnected) return
      const people = [...new Set([...authors, ...items.map((x) => x.author)])]
      const incoming = incomingRows(items)
      el.innerHTML = `<div class="peopleList">${people.map((name, i) => `<div class="by">${avatar(name)}${esc(name)}<small>${refs.filter((x) => x.author === name).length} local ${refs.filter((x) => x.author === name).length === 1 ? 'branch' : 'branches'}</small></div>`).join('')}</div>
      ${
        shared
          ? `<h3>Share a snapshot</h3><p>The team folder receives every commit outside main. Check for private files first.</p><form id="shareForm"><label>Your name<input id="owner" value="${esc(who())}" required maxlength="36"></label>
      <label>Branch<select id="sendRef">${refs.map((r, i) => (r.name === 'main' ? '' : `<option value="${i}">${esc(r.name)}</option>`)).join('')}</select></label>
      <button id="sendSnapshot" class="primary" ${refs.every((r) => r.name === 'main') ? 'disabled' : ''}>Share to team folder</button></form>
      <h3>Incoming branches</h3>${incoming.map((r, i) => `<div class="incoming"><span>${esc(r.branch)}<small>${esc(r.author)} · ${r.sha.slice(0, 7)}</small></span><button data-incoming="${i}">Review</button></div>`).join('') || '<p>All shared branches are here.</p>'}`
          : `<p>Use Git bundles to exchange branches, or start both clones with <code>PLAYFORK_TEAM</code> set to the same trusted folder for shared reviews and playtests.</p>`
      }
      ${invalid ? '<p>Skipped unreadable items.</p>' : ''}`
      if (!shared) return
      $('#shareForm').onsubmit = (e) => {
        e.preventDefault()
        const chosen = refs[Number($('#sendRef').value)],
          author = $('#owner').value
        busy($('#sendSnapshot'), async () => {
          await api('submit', {
            record: { kind: 'branch', branch: chosen.name, sha: chosen.sha, author },
          })
          localStorage.setItem('playfork:identity', author)
          $('dialog').close()
          toast('Snapshot shared with the team folder')
        })
      }
      for (const b of el.querySelectorAll('[data-incoming]'))
        b.onclick = () => {
          const item = incoming[b.dataset.incoming]
          modal(
            'Review ' + esc(item.branch),
            `<form id="receiveForm"><p>Open only trusted game code. This starts a private preview.</p><label>New local branch<input id="receiveName" maxlength="90" value="team/${esc(item.branch.slice(0, 60))}-${item.sha.slice(0, 7)}" required></label><button id="receive" class="primary">Import and compare</button></form>`,
          )
          $('#receiveForm').onsubmit = (e) => {
            e.preventDefault()
            const name = $('#receiveName').value
            busy($('#receive'), async () => {
              await api('receive', { name, id: item.id, sha: item.sha })
              $('dialog').close()
              select(info.left.name === 'main' ? info.right.name : info.left.name, name)
            })
          }
        }
    } catch (err) {
      el.textContent = err.message
    }
  }
  // Transfer selected annotated values only. Unrelated files on the source
  // stay there. The new worktree starts at the recipient's reviewed commit.
  for (const [i, source] of pair.entries()) {
    const receiver = pair[1 - i]
    const transferable = []
    for (const spec of source.controls) {
      const other = receiver.controls.find((r) => r.key === spec.key)
      const option = other?.choices.find((c) => c.value === spec.value)
      if (option && other.value !== spec.value) {
        transferable.push({
          key: spec.key,
          value: spec.value,
          label: option.label,
          previous: other.choices.find((c) => c.value === other.value)?.label,
        })
      }
    }
    if (!transferable.length) continue
    const btn = document.createElement('button')
    btn.className = 'icon'
    btn.id = 'pick' + i
    btn.type = 'button'
    btn.title = 'Copy settings to a fork of ' + receiver.name
    btn.setAttribute('aria-label', btn.title)
    btn.innerHTML = icon(i ? 'arrow-left-to-line' : 'arrow-right-to-line')
    document.querySelector('[data-review="' + i + '"]').before(btn)
    btn.onclick = () => {
      modal(
        'Copy settings',
        `<form id="copyControls">
        <p>Start from <strong>${esc(receiver.name)}</strong>. Copy selected settings from <strong>${esc(source.name)}</strong> to a new branch.</p>
        ${transferable.map((item, j) => `<label class="toggle pick"><input type="checkbox" data-setting="${j}"><span>${esc(item.label)}<small>Replaces ${esc(item.previous)}</small></span></label>`).join('')}
        <label>Your name<input id="picker" maxlength="24" value="${esc(who().slice(0, 24))}" required></label>
        <label>New branch<input id="copyName" maxlength="75" required placeholder="try-a-change"></label>
        <button id="copyGo" class="primary" disabled>Fork and compare</button>
      </form>`,
      )
      const form = $('#copyControls')
      const selected = () =>
        [...form.querySelectorAll('[data-setting]:checked')].map(
          (b) => transferable[b.dataset.setting],
        )
      form.onchange = () => ($('#copyGo').disabled = !selected().length)
      form.onsubmit = (e) => {
        e.preventDefault()
        const author = $('#picker').value,
          name = $('#copyName').value
        const values = Object.fromEntries(selected().map((s) => [s.key, s.value]))
        busy($('#copyGo'), async () => {
          await api('branch', {
            left: receiver.name,
            sha: receiver.sha,
            name,
            edit: { values, author },
          })
          $('dialog').close()
          select(receiver.name, name)
        })
      }
    }
  }
  for (const b of document.querySelectorAll('[data-review]'))
    b.onclick = () => reviewForm(Number(b.dataset.review))
  $('#switchSides').onclick = () => select(info.right.name, info.left.name)
  inspection(work, toast)
  $('#conflicts')?.addEventListener('click', (e) => {
    const filtered = work.classList.toggle('conflictsOnly')
    e.currentTarget.setAttribute('aria-pressed', filtered)
  })
  $('#commands').onclick = () => {
    const actions = [
      ['Compare branches', 'compareTab'],
      ['View history', 'historyTab'],
      ['Open reviews', 'reviewsTab'],
      ['New branch', 'branch'],
      ['Merge branches', 'merge'],
      ['Collaborators', 'people'],
      ['Exchange branches', 'exchange'],
      ['Swap sides', 'switchSides'],
      ['Highlight visual differences', 'inspect'],
      ['Overlay versions', 'viewMode'],
      ['Run same inputs', 'run'],
      ['Record inputs', 'record'],
      ['Refresh branches', 'reload'],
      ['Toggle sidebar', 'drawer'],
      [$('#theme').title, 'theme'],
    ].filter(([, id]) => $('#' + id) && !$('#' + id).disabled)
    const entries = actions.map(([label, id]) => ({
      label,
      action: () => {
        if (['switchSides', 'viewMode', 'run', 'record', 'inspect'].includes(id)) show('compareTab')
        $('#' + id).click()
      },
    }))
    for (const r of refs)
      for (const side of [0, 1])
        entries.push({
          label: 'Compare on ' + (side ? 'right' : 'left') + ' · ' + r.name,
          action: () => choose(r.name, side),
        })
    modal(
      'Commands',
      '<input id="commandInput" autofocus autocomplete="off" placeholder="Find a command or branch…" aria-label="Find command"><div id="results"></div>',
    )
    const input = $('#commandInput'),
      list = $('#results')
    let index = 0,
      matches = []
    function highlight() {
      for (const [i, b] of [...list.children].entries()) b.classList.toggle('current', i === index)
      list.children[index]?.scrollIntoView({ block: 'nearest' })
    }
    function run(i) {
      if (matches[i]) {
        $('dialog').close()
        matches[i].action()
      }
    }
    input.oninput = () => {
      matches = entries.filter((e) =>
        e.label.toLowerCase().includes(input.value.trim().toLowerCase()),
      )
      index = 0
      list.innerHTML =
        matches.map((e) => '<button>' + esc(e.label) + '</button>').join('') || '<p>No matches</p>'
      for (const [i, b] of [...list.children].entries()) b.onclick = () => run(i)
      highlight()
    }
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        run(index)
      }
      if (['ArrowDown', 'ArrowUp'].includes(e.key) && matches.length) {
        e.preventDefault()
        index = (index + matches.length + (e.key === 'ArrowDown' ? 1 : -1)) % matches.length
        highlight()
      }
    }
    input.oninput()
  }
  document.onkeydown = (e) => {
    if ($('dialog').open || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      $('#commands').click()
      return
    }
    if (e.key === '/') {
      e.preventDefault()
      if (narrow()) document.body.classList.add('open')
      else document.body.classList.remove('compact')
      placeTabs()
      const group = search.closest('.railTop')
      if (group.classList.contains('folded')) group.querySelector('.disclosure').click()
      search.focus()
    }
    if (e.key === 'Escape') document.body.classList.remove('open')
  }
}
