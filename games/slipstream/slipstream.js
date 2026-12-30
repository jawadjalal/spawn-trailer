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
  function text(str, a, b, size, color = white, align = 'left') {
    c.font = 'italic 900 ' + size + 'px sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(str, a, b)
  }
  function palm(a, d, i) {
    const [u] = world(a, 0, d),
      h = 6 + sin(i) * 1.5,
      lean = sin(i * 6.6)
    const tip = [u + lean, h, d]
    face('#211535', [u - 0.21, 0, d], [u + 0.21, 0, d], [tip[0] + 0.1, h, d], [tip[0] - 0.1, h, d])
    face('#62314d', [u, 0, d], [u + 0.21, 0, d], [tip[0] + 0.1, h, d], tip)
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
      face('#19173e', tip, leaf(0.45, lift - 0.35, -0.68), end, mid)
      face(j % 2 ? '#35234c' : '#4d295c', tip, mid, end, leaf(0.45, lift - 0.35, 0.68))
    }
  }
  function fade(y, end, ...stops) {
    const g = c.createLinearGradient(0, y, 0, end)
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color))
    return g
  }
  function glow(u, v, r, color) {
    const g = c.createRadialGradient(u, v, 0, u, v, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    rect(g, u - r, v - r, 2 * r, 2 * r)
  }
  function coastSky() {
    const sun = 950 - 265 * slope(z),
      h = horizon
    rect(fade(0, h, '#262257', '#6540a4', '#df6599', '#ff996e', '#ffe296'), 0, 0, 1280, h)
    glow(sun, h - 70, 290, '#ff9838ee')
    c.fillStyle = fade(h - 184, h, '#fffde8', '#fff99a', '#ffb748')
    c.beginPath()
    c.arc(sun, h - 69, 93, 0, 2 * PI)
    c.fill()
    for (let j = 1; j < 6; j++) rect('#ff976e', sun - 95, h - 79 + j * 15, 190, j + 1)
    for (let j = 1; j <= 25; j++) {
      const u = ((j * 1537 + 300 - slope(z) * 350) % 1700) - 210,
        y = 36 + ((j * 89) % 156)
      poly('#ffbeb43d', [
        [u, y],
        [u + 55, y - 4],
        [u + 116, y - 3],
        [u + 146, y - 10],
        [u + 210, y - 3],
        [u + 300, y],
      ])
      rect('#ffeeb570', u + 10, y + 4, 87, 1)
    }
    for (let j = 0; j < 3; j++) {
      const ridge = [[0, h + 1]]
      for (let a = 0; a <= 1280; a += 16) {
        const u = a + slope(z) * (230 + 80 * j)
        const height =
          abs(790 - u) * 0.105 +
          50 -
          12 * j +
          sin(u / 100 + j) * 25 +
          cos(u / 44 - j) * 13 +
          sin(u / 14) * 4
        ridge.push([a, h - height])
      }
      ridge.push([1280, h + 1])
      poly(['#b15b8c98', '#834586a3', '#563780bc'][j], ridge)
    }
    // Distant buildings, rooftop antennas and lit windows move at a slower parallax.
    for (let j = -12; j < 66; j++) {
      const a = 30 * j - slope(z) * 345,
        w = 14 + 9 * (1 + sin(j * 16)),
        height = (1 + cos(j * 0.19)) * 32 + abs(sin(7 * j)) * 44 + 5
      const top = h - height
      rect('#352e66', a, top, w, height)
      rect('#764988', a + w - 5, top, 5, height)
      if (j % 3 === 0) {
        rect('#443877', a + 4, top - 9, 9, 10)
        rect('#473c78', a + 7, top - 26, 2, 22)
        rect('#fff5ba', a + 7, top - 27, 2, 2)
      }
      for (let k = 1; k < height / 8; k++)
        if (sin(j * 5 + k) > 0) rect('#ffbb91', a + 4, top + k * 8, w * 0.32, 2)
    }
    rect(fade(h, h + 120, '#ed85a0', '#773c9f', '#283374'), 0, h, 1280, 800)
    for (let j = 0; j < 120; j++) {
      const a = (j * 157) % 1280,
        y = h + ((j * 37) % 126)
      rect(abs(a - sun) < 125 ? '#ffd298' : '#ffb1c87a', a + 9 * sin(j + time), y, 15 + (j % 67), 2)
    }
  }
  function course() {
    coastSky()
    const asphalt = fade(
      horizon,
      horizon + 490,
      '#b27187',
      '#544366',
      '#332d50',
      '#262540',
      '#17172c',
    )
    const start = 4 - (z % 2)
    for (let i = 112; i >= 0; i--) {
      const d = start + 2 * i,
        f = d + 2,
        k = Math.round((z + d - 6) / 2)
      const strip = (a, b, y, color, top = y) =>
        face(color, world(a, y, d), world(b, top, d), world(b, top, f), world(a, y, f))
      strip(-6.8, 6.8, 0, asphalt)
      for (const s of [-1, 1]) {
        if (k % 4 < 2) strip(s * 1.78, s * 1.88, 0, '#e5edff')
        strip(s * 4.81, s * 4.87, 0, '#ffc974')
        strip(s * 5, s * 5.38, 0, k % 2 ? white : red)
        strip(s * 5.38, s * 6.8, 0, '#372744')
        strip(s * 6.6, s * 6.6, 0, k % 4 === 1 ? '#ff6992' : '#291b42', 0.48)
        strip(s * 6.6, s * 6.8, 0.48, '#ffb484')
        if (k % 9 === 0 && d > 6) palm(s * 7, d, k + s)
      }
      if (k % 65 === 43 || k === 450) {
        for (const s of [-1, 1])
          face(
            dark,
            world(s * 5.7, 0, d),
            world(s * 6.2, 0, d),
            world(s * 6.2, 6, d),
            world(s * 5.7, 6, d),
          )
        face(
          '#282144',
          world(-6.25, 4, d),
          world(6.25, 4, d),
          world(6.25, 6, d),
          world(-6.25, 6, d),
        )
        const [a, b] = project(world(0, 4.45, d))
        text(k === 450 ? 'FINISH' : '››   COAST   ‹‹', a, b, (1.1 * focal) / d, white, 'center')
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
      '#a96392',
      [-0.79, 1.27, -0.56],
      [0.77, 1.27, -0.56],
      [0.73, 1.39, -0.27],
      [-0.73, 1.39, -0.27],
    )
    box(0, 1.41, 0.5, 1.54, 0.045, 1.5, yellow, '#ffc01a', yellow)
    // Faceted tail, inset lamp bar, vents and diffuser.
    const rear = (color, d, pts) => panel(color, ...pts.map(([u, h]) => [u, h, d]))
    rear('#f59013', -1.96, [
      [-1.14, 0.78],
      [-1.08, 0.96],
      [1.08, 0.96],
      [1.14, 0.78],
      [1.07, 0.31],
      [0.91, 0.21],
      [-0.91, 0.21],
      [-1.07, 0.31],
    ])
    rear('#fff394', -1.97, [
      [-1.08, 0.96],
      [1.08, 0.96],
      [1.11, 0.92],
      [-1.11, 0.92],
    ])
    rear('#20142c', -1.98, [
      [-1.12, 0.83],
      [1.12, 0.83],
      [1.02, 0.48],
      [-1.02, 0.48],
    ])
    rear('#100f21', -2, [
      [-1.07, 0.31],
      [-0.86, 0.46],
      [0.86, 0.46],
      [1.07, 0.31],
      [0.88, 0.14],
      [-0.88, 0.14],
    ])
    for (const n of [-2, -1, 0, 1, 2])
      box(0.16 * n, 0.12, -2.025, 0.035, 0.18, 0.08, dark, '#52415a', dark)
    box(0, 0.535, -2, 0.47, 0.21, 0.05, dark, '#0a0a1d', dark)
    box(0, 0.65, -2, 0.16, 0.03, 0.08, white, yellow, yellow)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const u = 0.46 + j * 0.2
        rear('#e41443', -2.01, [
          [s * u, 0.79],
          [s * (u + 0.175), 0.79],
          [s * (u + 0.115), 0.56],
          [s * (u - 0.06), 0.56],
        ])
        rear('#fff4cd', -2.02, [
          [s * u, 0.754],
          [s * (u + 0.146), 0.754],
          [s * (u + 0.128), 0.71],
          [s * (u - 0.018), 0.71],
        ])
      }
      for (let j = 0; j < 4; j++)
        box(s * 0.292, 0.535 + j * 0.07, -2, 0.12, 0.027, 0.06, dark, '#524055', dark)
      panel(
        '#352944',
        [s * 0.13, 1.46, -0.24],
        [s * 0.27, 1.46, -0.24],
        [s * 0.27, 1.46, 1.2],
        [s * 0.13, 1.46, 1.2],
      )
      panel(
        '#332039',
        [s * 0.13, 0.96, -1.96],
        [s * 0.27, 0.96, -1.96],
        [s * 0.27, 0.96, -1.4],
        [s * 0.13, 0.96, -1.4],
      )
      box(s * 1.15, 1, -0.15, 0.29, 0.12, 0.24, yellow, '#ffae0f', dark)
      box(s * 0.62, 0.23, -2.02, 0.29, 0.14, 0.18, dark, kit.nitro ? '#1fffff' : '#505374', dark)
      if (kit.nitro) {
        const jet = (w, d) => [s * 0.62 + w, 0.3, -2.13 - d]
        const l = (running ? 1.21 : 0.65) + 0.14 * sin(time * 41)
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
    for (const s of [-1, 1]) {
      const [u, y] = project(rotate([s * 0.72, 0.67, -2.03]))
      glow(u, y, 77, '#ff193066')
      if (kit.nitro) {
        const [a, b] = project(rotate([s * 0.62, 0.32, -2.27]))
        glow(a, b, 83, '#00ecff9c')
      }
    }
  }
  function draw() {
    horizon = 300
    focal = 848 - speed * 0.48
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
    rect(fade(0, 145, '#0a082caa', '#1b163800'), 0, 0, 1280, 145)
    for (let j = 0; j < 3; j++) {
      const u = 37 + 19 * j
      poly(j === 0 ? white : yellow, [
        [u, 73],
        [u + 14, 39],
        [u + 27, 39],
        [u + 13, 73],
      ])
    }
    text('SLIPSTREAM', 113, 73, 43)
    text(String(Math.round(speed)).padStart(3, '0'), 1138, 83, 70, white, 'right')
    text('KM/H', 1151, 81, 30, yellow)
    if (z >= finish) {
      rect('#151432cc', 419, 335, 442, 90)
      text('FINISH  ' + elapsed.toFixed(2) + 's', 640, 397, 49, yellow, 'center')
    } else if (running) {
      text('◎ ' + rings, 42, 747, flash ? 68 : 55, flash ? white : yellow)
      text(Math.round(finish - z) + ' M', 1237, 747, 43, white, 'right')
      rect('#ffffff48', 40, 773, 1200, 5)
      rect(yellow, 40, 773, (1200 * z) / finish, 5)
    }
  }
  return { update, draw }
}
