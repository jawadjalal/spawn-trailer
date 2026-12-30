// Slipstream • coast sprint. Units are metres, seconds and km/h.
// Perspective camera looking down +Z. Scenery is painted back to front
// in road slices, with a separate rotating, depth-sorted vehicle mesh.
export function play(screen, kit, onMetrics) {
  const c = screen.getContext('2d')
  const { sin, cos, max, min, abs, PI } = Math
  const clamp = (x, a, b) => max(a, min(x, b))
  const dark = '#101538',
    red = '#ff305d',
    yellow = '#ffdc24',
    white = '#fffbee'
  const route = (z) => 13 * sin(z / 49) + 17 * sin(z / 84)
  const slope = (z) => (13 / 49) * cos(z / 49) + (17 / 84) * cos(z / 84)
  const finish = 900
  let time = 0,
    x = 0,
    v = 0,
    z = 0,
    speed = 0,
    elapsed = 0,
    rings = 0,
    flash = 0,
    running = false,
    report = ''
  const tokens = Array.from({ length: 23 }, (_, i) => ({
    z: 32 + 38 * i,
    x: [0, 0, 2, -2, 0, 2, 2, -2][i % 8],
    got: false,
  }))
  function update(dt, { launch, dx, aim }) {
    time += dt
    if (launch && z < finish) running = true
    if (!running) return
    elapsed += dt
    const input = aim ? clamp((aim[0] - 0.5) * 4, -1, 1) : dx
    const grip = kit.wing ? 12 : 5
    v += (input * 6 - v) * min(1, grip * dt)
    x = clamp(x + v * dt, -5.4, 5.4)
    speed = clamp(speed + dt * (abs(x) > 4.6 ? -92 : kit.nitro ? 105 : 49), 20, kit.topSpeed)
    z += (speed * dt) / 3.6
    flash = max(0, flash - dt)
    for (const t of tokens) {
      if (!t.got && t.z < z && t.z > z - 3 && abs(x - t.x) < 1.35) {
        rings++
        flash = 0.38
        t.got = true
      }
    }
    if (z >= finish) running = false
    const data = {
      Speed: Math.round(speed / 5) * 5,
      Rings: rings,
      Metres: Math.floor(min(z, finish) / 10) * 10,
    }
    const next = JSON.stringify(data)
    if (next !== report) {
      if (onMetrics) onMetrics(data)
      else console.log('Playfork ' + next)
      report = next
    }
  }
  let focal, horizon
  const project = ([a, b, d]) => [640 + (a * focal) / d, horizon + ((2.65 - b) * focal) / d]
  const world = (a, b, d) => [a + route(z + d - 7) - route(z) - slope(z) * (d - 7) - x, b, d]
  function poly(color, pts) {
    c.fillStyle = color
    c.beginPath()
    for (const p of pts) c.lineTo(p[0], p[1])
    c.closePath()
    c.fill()
  }
  const face = (color, ...pts) => poly(color, pts.map(project))
  const rect = (color, a, b, w, h) => {
    c.fillStyle = color
    c.fillRect(a, b, w, h)
  }
  function gradient(top, bottom, end) {
    const g = c.createLinearGradient(0, 0, 0, end)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    return g
  }
  function text(str, a, b, size, color = white, align = 'left') {
    c.font = 'italic 900 ' + size + 'px sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(str, a, b)
  }
  function palm(a, d, i) {
    const [u] = world(a, 0, d),
      h = 5 + sin(i) * 1.5,
      lean = sin(i * 6.6)
    const tip = [u + lean, h, d]
    face('#613450', [u - 0.21, 0, d], [u + 0.21, 0, d], [tip[0] + 0.1, h, d], [tip[0] - 0.1, h, d])
    face('#eb8257', [u, 0, d], [u + 0.21, 0, d], [tip[0] + 0.1, h, d], tip)
    for (let j = 0; j < 8; j++) {
      const r = i + (j * PI) / 4,
        l = 2.4 + cos(i + j),
        lift = 0.85 + sin(i * 9 + j * 5)
      const leaf = (s, y, off) => [
        tip[0] + l * cos(r) * s - off * sin(r),
        h + y,
        d + l * sin(r) * s + off * cos(r),
      ]
      const end = leaf(1, lift - 1.45, 0),
        mid = leaf(0.48, lift, 0)
      face('#007e74', tip, leaf(0.45, lift - 0.35, -0.68), end, mid)
      face(j % 2 ? '#20cb7c' : '#84eb63', tip, mid, end, leaf(0.45, lift - 0.35, 0.68))
    }
  }
  function course() {
    rect(gradient('#1687ff', '#85edff', horizon * 0.89), 0, 0, 1280, horizon)
    c.fillStyle = '#fff5b6'
    c.beginPath()
    c.arc(942, horizon - 112, 89, 0, PI * 2)
    c.fill()
    for (let j = 0; j < 13; j++) {
      const a = ((j * 239 + 1800 - slope(z) * 370) % 1800) - 220,
        b = ((j * 63) % 146) + 30
      rect('#ffffffbe', a, b, 85 + j * 7, 6)
      rect('#ffffffbe', a + 34, b - 8, 50, 9)
    }
    rect(gradient('#097bd8', '#19e6db', horizon + 110), 0, horizon, 1280, 800)
    for (let i = -6; i <= 7; i++) {
      const a = 640 + i * 189 - slope(z) * 510,
        h = horizon + 18 + sin(i) * 9
      const peak = [a + sin(i) * 63, h - 80 - 63 * cos(i * 2)]
      poly('#4487d6', [[a - 147, h], peak, [a + 143, h]])
      poly('#82d7ec', [peak, [a + 143, h], [a + 50, h]])
      rect('#bdfbfd', a - 85, h + 5, 146, 3)
    }
    const start = 4 - (z % 2)
    for (let i = 112; i >= 0; i--) {
      const d = start + 2 * i,
        f = d + 2,
        k = Math.round((z + d - 6) / 2)
      const strip = (a, b, y, color, top = y) =>
        face(color, world(a, y, d), world(b, top, d), world(b, top, f), world(a, y, f))
      strip(-6.8, 6.8, 0, k % 2 ? '#4c5274' : '#515779')
      for (const s of [-1, 1]) {
        if (k % 4 < 2) strip(s * 1.78, s * 1.88, 0, '#e5edff')
        strip(s * 5, s * 5.38, 0, k % 2 ? white : red)
        strip(s * 5.38, s * 6.8, 0, '#ffcd87')
        strip(s * 6.6, s * 6.6, 0, k % 3 ? white : '#435394', 0.48)
        strip(s * 6.6, s * 6.8, 0.48, '#faffff')
        if (k % 9 === 0 && d > 6) palm(s * 7, d, k + s)
      }
      if (k % 50 === 18 || k === 450) {
        for (const s of [-1, 1])
          face(
            dark,
            world(s * 5.7, 0, d),
            world(s * 6.2, 0, d),
            world(s * 6.2, 6, d),
            world(s * 5.7, 6, d),
          )
        face(red, world(-6.25, 4, d), world(6.25, 4, d), world(6.25, 6, d), world(-6.25, 6, d))
        const [a, b] = project(world(0, 4.45, d))
        text(k === 450 ? 'FINISH' : '››   COAST   ‹‹', a, b, (1.5 * focal) / d, white, 'center')
      }
      const t = tokens.find((t) => !t.got && t.z - z + 7 >= d && t.z - z + 7 < f)
      if (t) {
        const depth = t.z - z + 7
        const point = (r, j) =>
          world(
            t.x + r * cos((j * PI) / 8),
            1.25 + r * sin((j * PI) / 8) + 0.14 * sin(time * 4),
            depth,
          )
        for (let j = 0; j < 16; j++)
          face(
            j < 8 ? '#fff386' : '#ffac0a',
            point(0.95, j),
            point(0.95, j + 1),
            point(0.67, j + 1),
            point(0.67, j),
          )
      }
    }
  }
  function vehicle() {
    const yaw = v * 0.026,
      mesh = []
    const rotate = ([a, b, d]) => [
      a * cos(yaw) + d * sin(yaw),
      b + (0.015 * sin(time * 22) * speed) / 200,
      7 + d * cos(yaw) - a * sin(yaw),
    ]
    function panel(color, ...pts) {
      const verts = pts.map(rotate)
      mesh.push({ color, verts, depth: verts.reduce((sum, p) => sum + p[2], 0) / verts.length })
    }
    function box(a, b, d, w, h, len, top, back, side) {
      const p = (s, y, t) => [a + (s * w) / 2, b + y * h, d + (t * len) / 2]
      panel(top, p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1))
      for (const s of [-1, 1]) panel(side, p(s, 0, -1), p(s, 0, 1), p(s, 1, 1), p(s, 1, -1))
      panel(back, p(-1, 0, -1), p(1, 0, -1), p(1, 1, -1), p(-1, 1, -1))
    }
    face(
      '#11153399',
      ...[
        [-1.35, 0.01, -2.1],
        [1.36, 0.01, -2.1],
        [1.75, 0.01, 1.3],
        [-1, 0.01, 2.1],
      ].map(rotate),
    )
    for (const s of [-1, 1])
      for (const d of [-1.38, 1.45])
        box(s * 0.97, 0.01, d, 0.4, 0.64, 0.74, dark, '#101125', '#252844')
    box(0, 0.26, 0, 2.25, 0.61, 3.88, yellow, '#ff920e', '#faad09')
    box(0, 0.86, 0.18, 2.16, 0.09, 3.12, '#ffec4b', '#ffbf18', '#ffb913')
    for (const s of [-1, 1]) {
      panel(
        '#fea80d',
        [s * 1.08, 0.93, -1.32],
        [s * 0.77, 1.42, -0.21],
        [s * 0.77, 1.42, 1.22],
        [s * 1.08, 0.93, 1.63],
      )
      panel(
        dark,
        [s * 1.03, 0.98, -1.13],
        [s * 0.78, 1.38, -0.16],
        [s * 0.78, 1.38, 1.14],
        [s * 1.03, 0.98, 1.52],
      )
    }
    panel(
      dark,
      [-0.99, 0.94, -1.42],
      [0.99, 0.94, -1.42],
      [0.75, 1.42, -0.23],
      [-0.75, 1.42, -0.23],
    )
    panel(
      '#275080',
      [-0.79, 1.27, -0.56],
      [0.77, 1.27, -0.56],
      [0.73, 1.39, -0.27],
      [-0.73, 1.39, -0.27],
    )
    box(0, 1.41, 0.5, 1.54, 0.045, 1.5, yellow, '#ffc01a', yellow)
    box(0, 0.47, -1.952, 2.18, 0.32, 0.055, dark, dark, dark)
    box(0, 0.23, -1.95, 1.64, 0.14, 0.09, dark, dark, dark)
    box(0, 0.48, -2, 0.54, 0.2, 0.04, white, white, white)
    for (const s of [-1, 1]) {
      box(s * 0.7, 0.57, -2, 0.63, 0.135, 0.06, red, '#ff134a', red)
      box(s * 0.7, 0.62, -2.04, 0.51, 0.038, 0.02, white, '#ffcca8', white)
      box(s * 1.15, 1, -0.15, 0.29, 0.12, 0.24, yellow, '#ffae0f', dark)
      box(s * 0.62, 0.23, -2.02, 0.29, 0.14, 0.18, dark, kit.nitro ? '#1fffff' : '#505374', dark)
      if (kit.nitro) {
        const jet = (w, d) => [s * 0.62 + w, 0.3, -2.13 - d]
        const l = (running ? 1.12 : 0.52) + 0.14 * sin(time * 41)
        panel(
          '#00dfffaa',
          jet(-0.15, 0),
          jet(0.15, 0),
          jet(0.08, l * 0.85),
          jet(0, l),
          jet(-0.1, l * 0.67),
        )
        panel('#d3ffff', jet(-0.09, 0.01), jet(0.09, 0.01), jet(0.01, l * 0.65))
      }
      if (kit.wing) {
        box(s * 0.78, 0.86, -1.69, 0.09, 0.59, 0.23, dark, dark, dark)
        box(s * 1.37, 1.32, -1.72, 0.09, 0.34, 0.73, red, '#b31c57', red)
      }
    }
    if (kit.wing) box(0, 1.39, -1.7, 2.74, 0.13, 0.58, '#ff4072', '#ba1249', red)
    mesh.sort((a, b) => b.depth - a.depth).forEach((m) => face(m.color, ...m.verts))
  }
  function draw() {
    horizon = 266
    focal = 909 - speed * 0.48
    course()
    vehicle()
    if (speed > 145)
      for (let j = 0; j < 28; j++) {
        const r = 420 + ((time * 970 + j * 59) % 360),
          a = j * 2.4
        if (abs(cos(a)) > 0.73) {
          const p = (d, o) => [640 + cos(a) * d, horizon + sin(a) * d + o]
          poly('#ffffff75', [p(r, 0), p(r + 116, 0), p(r + 116, 5)])
        }
      }
    poly(dark, [
      [0, 24],
      [415, 24],
      [393, 106],
      [0, 106],
    ])
    text('SLIP', 24, 82, 53)
    text('STREAM', 147, 82, 53, yellow)
    poly(dark, [
      [1050, 24],
      [1280, 24],
      [1280, 106],
      [1028, 106],
    ])
    text(String(Math.round(speed)).padStart(3, '0'), 1060, 86, 57)
    text('KM/H', 1186, 84, 27, yellow)
    rect(dark, 0, 0, 1280, 10)
    rect(yellow, 0, 0, 1280 * min(1, z / finish), 10)
    if (!running) {
      poly(dark, [
        [393, 601],
        [906, 601],
        [889, 674],
        [376, 674],
      ])
      text(
        z >= finish ? 'FINISH  ' + elapsed.toFixed(2) + 's' : 'TAP TO RACE',
        640,
        653,
        48,
        yellow,
        'center',
      )
    } else {
      text('◎ ' + rings, 32, 752, flash ? 73 : 58, flash ? white : yellow)
      text(Math.round(finish - z) + ' M', 1244, 752, 46, white, 'right')
    }
  }
  return { update, draw }
}
