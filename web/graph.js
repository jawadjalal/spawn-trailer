// Collapse linear stretches while preserving every ref, fork and merge.
// A missing parent marks the edge of the history window, never a made-up link.
export function layout(history, focus) {
  const nodes = new Map(history.map((n) => [n.sha, { ...n, children: [], edges: [] }]))
  for (const n of nodes.values()) for (const sha of n.parents) nodes.get(sha)?.children.push(n)
  const visible = (n) =>
    n.refs.length || n.parents.length !== 1 || n.children.length !== 1 || !nodes.has(n.parents[0])
  const rows = [],
    columns = []
  function place(n) {
    if (n.column !== undefined) return n.column
    for (const sha of n.parents) {
      let from = nodes.get(sha),
        count = 1
      while (from && !visible(from)) {
        count++
        from = nodes.get(from.parents[0])
      }
      if (from) n.edges.push({ from, count })
    }
    const column = Math.max(-1, ...n.edges.map((e) => place(e.from))) + 1
    n.column = column
    ;(columns[column] ??= []).push(n)
    return column
  }
  for (const n of nodes.values()) if (visible(n)) place(n)
  for (const group of columns) {
    group.sort((a, b) => rank(a) - rank(b))
    function rank(n) {
      return n.refs.includes('main')
        ? -1
        : Math.min(3, ...n.refs.map((r) => (focus.indexOf(r) === -1 ? 3 : focus.indexOf(r))))
    }
    group.forEach((n, i) => {
      n.y = 54 * (i - (group.length - 1) / 2)
      rows.push(n)
    })
  }
  return { rows, lanes: Math.max(...columns.map((g) => g.length)), columns: columns.length }
}
export function graph(el, info, pending, select, fork) {
  const focus = [info.left.name, info.right.name]
  const history = info.history.slice()
  if (pending)
    history.push({
      sha: 'preview',
      refs: ['Merge preview'],
      parents: [info.left.sha, info.right.sha],
      pending: true,
    })
  const { rows, columns, lanes } = layout(history, focus)
  el.className = 'tree'
  // Keep short forks visible as a whole on phones. Larger histories
  // scroll within the tree while the rest of the editor stays in place.
  const available = el.clientWidth - 4
  const compact = available < 760
  const step = compact ? Math.max(102, Math.min(168, Math.floor(available / columns))) : 245
  const inset = compact ? step / 2 : 132
  el.classList.toggle('compactTree', compact)
  el.style.setProperty('--node-width', step - 20 + 'px')
  const width = Math.max(available, columns * step + (compact ? 0 : 35)),
    height = lanes * 54 + 28
  const scene = document.createElement('div')
  scene.style.cssText = 'position:relative;width:' + width + 'px;height:' + height + 'px'
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', width)
  svg.setAttribute('height', height)
  svg.setAttribute('aria-hidden', 'true')
  scene.append(svg)
  for (const n of rows) {
    n.x = columns === 1 ? width / 2 : inset + (n.column * (width - 2 * inset)) / (columns - 1)
    n.cy = n.y + height / 2
    n.color =
      n.pending || n.parents.length > 1
        ? 'var(--good)'
        : n.refs.includes('main')
          ? 'var(--body)'
          : n.refs.includes(focus[0])
            ? 'var(--left)'
            : n.refs.includes(focus[1])
              ? 'var(--right)'
              : 'var(--gray)'
    for (const { from, count } of n.edges) {
      const path = document.createElementNS(ns, 'path')
      const m = (n.x + from.x) / 2
      path.setAttribute(
        'd',
        `M${from.x},${from.cy} C${m + 34},${from.cy} ${m - 34},${n.cy} ${n.x},${n.cy}`,
      )
      path.setAttribute('stroke', n.edges.length > 1 ? from.color : n.color)
      if (n.pending) path.setAttribute('stroke-dasharray', '7 7')
      else path.setAttribute('pathLength', '1')
      svg.append(path)
      if (count > 1) {
        const badge = document.createElement('small')
        badge.style.cssText = 'left:' + m + 'px;top:' + (n.cy + from.cy) / 2 + 'px'
        badge.textContent = '+' + count
        badge.title = count + ' commits along this path'
        scene.append(badge)
      }
    }
    const chip = document.createElement('button')
    chip.className = 'commit'
    chip.style.cssText = 'left:' + n.x + 'px;top:' + n.cy + 'px;--lane:' + n.color
    const label = document.createElement('b')
    label.textContent = n.refs.length
      ? n.refs[0] + (n.refs.length > 1 ? ' +' + (n.refs.length - 1) : '')
      : n.sha.slice(0, 7)
    if (compact && n.pending) label.textContent = 'Preview'
    const pin = document.createElement('i')
    pin.dataset.lucide =
      n.parents.length > 1
        ? 'git-merge'
        : n.refs.includes('main')
          ? 'git-commit-horizontal'
          : 'git-branch'
    chip.append(pin, label)
    chip.title = n.refs.join(', ') + ' · ' + n.sha.slice(0, 9)
    if (n.truncated || n.parents.some((p) => !history.some((h) => h.sha === p)))
      chip.title += ' · earlier history omitted'
    if (n.pending || !n.refs.length) {
      chip.disabled = true
    } else
      chip.onclick = () => {
        scene.querySelector('.refMenu')?.remove()
        const menu = document.createElement('div')
        menu.className = 'refMenu' + (fork ? ' canFork' : '')
        const margin = fork ? 129 : 111
        menu.style.left = Math.max(margin, Math.min(n.x, width - margin)) + 'px'
        menu.style.top = n.cy + 'px'
        for (const ref of n.refs) {
          const name = document.createElement('strong')
          name.textContent = ref
          name.title = ref
          menu.append(name)
          for (const [i, side] of ['Left', 'Right'].entries()) {
            const button = document.createElement('button')
            button.textContent = side
            button.onclick = () => select(...(i ? [focus[0], ref] : [ref, focus[1]]))
            menu.append(button)
          }
          if (fork) {
            const button = document.createElement('button')
            button.textContent = 'Fork'
            button.title = 'New branch from ' + ref
            button.onclick = () => {
              menu.remove()
              fork(ref)
            }
            menu.append(button)
          }
        }
        scene.append(menu)
        menu.querySelector('button').focus()
        menu.onfocusout = (e) => {
          if (!menu.contains(e.relatedTarget)) menu.remove()
        }
        menu.onkeydown = (e) => {
          if (e.key === 'Escape') {
            chip.focus()
            menu.remove()
          }
        }
      }
    scene.append(chip)
  }
  el.replaceChildren(scene)
  const target = rows.find((n) => n.pending) || rows.find((n) => n.refs.includes(focus[1]))
  if (target) {
    el.scrollLeft = target.x - el.clientWidth / 2
    el.scrollTop = target.cy - el.clientHeight / 2
  }
}
// Draw only actual parent relationships in the recent commit window.
// Reserve a lane until its parent appears, sharing the lane at a join.
export function recent(history, focus, limit = 6) {
  const rows = history.slice(-limit).reverse()
  const waiting = [],
    points = new Map()
  for (const node of rows) {
    let lane = waiting.indexOf(node.sha)
    if (lane < 0) lane = waiting.indexOf(null)
    if (lane < 0) lane = waiting.length
    waiting[lane] = null
    points.set(node.sha, { lane, node })
    for (const parent of node.parents) {
      if (!rows.some((n) => n.sha === parent) || waiting.includes(parent)) continue
      const free = waiting[lane] === null ? lane : waiting.indexOf(null)
      waiting[free < 0 ? waiting.length : free] = parent
    }
  }
  const edges = []
  const pins = rows.map((node, i) => {
    const lane = points.get(node.sha).lane
    const x = 9 + lane * 13,
      y = 24 + i * 50
    const color = node.refs.includes('main')
      ? 'var(--body)'
      : node.parents.length > 1
        ? 'var(--good)'
        : node.refs.includes(focus[0])
          ? 'var(--left)'
          : node.refs.includes(focus[1])
            ? 'var(--right)'
            : 'var(--gray)'
    for (const p of node.parents) {
      if (!points.has(p)) continue
      const h = 24 + rows.findIndex((n) => n.sha === p) * 50
      const u = 9 + points.get(p).lane * 13
      const curve = node.parents.length > 1 ? y : h - 50
      edges.push(
        `<path stroke="${color}" d="M${x} ${y} V${curve} C${x} ${curve + 32} ${u} ${curve + 18} ${u} ${curve + 50} V${h}"/>`,
      )
    }
    return `<circle cx="${x}" cy="${y}" r="4" stroke="${color}" fill="var(--rail)"/>`
  })
  return `<svg aria-hidden="true" width="${18 + 13 * Math.max(0, waiting.length - 1)}" height="${50 * rows.length}" fill="none" stroke-width="1.8">${edges.join('')}${pins.join('')}</svg>`
}
