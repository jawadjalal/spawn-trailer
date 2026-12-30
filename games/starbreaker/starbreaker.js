// Starbreaker. A short score attack against a squadron and its carrier.
// Coordinates stay in a 1280 x 800 flight space for repeatable encounters.
export function play(screen, kit, onMetrics) {
  const c = screen.getContext('2d')
  const W = 1280,
    H = 800,
    { min, max, sin, cos, PI, hypot } = Math,
    TAU = 2 * PI
  const aqua = '#45faff',
    gold = '#ffbd46',
    red = '#ff4269',
    ink = '#091431'
  const clamp = (v, a, b) => min(b, max(a, v))
  let time = 0,
    run,
    state,
    ship,
    enemies,
    lasers,
    debris,
    rocks,
    kills,
    next,
    cooldown,
    shake,
    wave
  let lastReport = ''
  let seed = 84
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function drone(x, y, i, boss = false) {
    const hp = boss ? 54 : 2 + Math.floor(i / 7)
    return {
      x,
      y,
      at: y,
      phase: i * 0.81,
      hp,
      max: hp,
      flash: 0,
      shot: 0.45 + (i % 4) * 0.3,
      boss,
      i,
    }
  }
  function reset() {
    ship = { x: 252, y: 412, dx: 0, dy: 0, hp: 3, guard: kit.barrier ? 2 : 0, immune: 0 }
    enemies = [drone(804, 280, 0), drone(1020, 425, 1), drone(909, 603, 2), drone(1200, 294, 3)]
    run = kills = cooldown = shake = 0
    wave = 4
    next = 1.5
    lasers = []
    debris = []
    state = 'ready'
  }
  reset()
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      let a = rand() * TAU,
        r = rand() * 490
      debris.push({
        x,
        y,
        vx: r * cos(a) - 120,
        vy: r * sin(a),
        life: 0.21 + rand() * 0.47,
        color: i % 3 ? color : '#fff5c7',
      })
    }
  }
  function hit(x, y) {
    if (ship.immune > 0) return
    if (ship.guard > 0) ship.guard--
    else ship.hp--
    ship.immune = 1.1
    shake = 0.26
    burst(x, y, ship.guard ? gold : red, 35)
    if (ship.hp <= 0) {
      state = 'lost'
      burst(ship.x, ship.y, gold, 70)
    }
  }
  function fire() {
    const heavy = kit.fireDelay >= 400
    lasers.push({
      x: ship.x + 77,
      y: ship.y,
      vx: 1080,
      vy: 0,
      r: heavy ? 21 : 8,
      color: heavy ? gold : aqua,
      dmg: heavy ? 5 : 1,
    })
    if (kit.drones)
      for (const sign of [-1, 1]) {
        lasers.push({
          x: ship.x - 35,
          y: ship.y + sign * 92,
          vx: 1000,
          vy: sign * 12,
          r: 5,
          color: '#b1ffec',
          dmg: 1,
        })
      }
  }
  function update(dt, input) {
    dt = min(0.06, dt)
    time += dt
    if (state !== 'live') {
      if (!input.launch) return
      reset()
      state = 'live'
    }
    run += dt
    const ax = input.aim ? clamp((input.aim[0] * W - ship.x) * 7, -600, 600) : input.dx * 470
    const ay = input.aim ? clamp((input.aim[1] * H - ship.y) * 7, -600, 600) : input.dy * 480
    ship.dx += (ax - ship.dx) * min(1, dt * 15)
    ship.dy += (ay - ship.dy) * min(1, dt * 15)
    ship.x = clamp(ship.x + ship.dx * dt, 110, 820)
    ship.y = clamp(ship.y + ship.dy * dt, 126, 688)
    ship.immune = max(0, ship.immune - dt)
    shake = max(0, shake - dt)
    cooldown -= dt
    if (cooldown <= 0) {
      fire()
      cooldown += kit.fireDelay / 1000
    }
    if (run >= next && wave <= 18) {
      const boss = wave === 18
      enemies.push(drone(1370, boss ? 385 : 162 + ((wave * 193) % 476), wave, boss))
      wave++
      next += 0.79
    }
    for (const e of enemies) {
      e.flash = max(0, e.flash - dt)
      e.x -= dt * (e.boss ? max(0, (e.x - 1010) * 2) : 148 + e.i * 4)
      e.y = e.at + (e.boss ? 201 : 63) * sin(run * (e.boss ? 1.25 : 2.2) + e.phase)
      e.shot -= dt
      if (e.shot <= 0 && e.x > ship.x) {
        const a = Math.atan2(ship.y - e.y, ship.x - e.x)
        for (let j = e.boss ? -2 : 0; j <= (e.boss ? 2 : 0); j++) {
          lasers.push({
            x: e.x - 32,
            y: e.y,
            vx: 345 * cos(a + j * 0.28),
            vy: 345 * sin(a + j * 0.28),
            r: 12,
            color: red,
            hostile: true,
          })
        }
        e.shot = e.boss ? 0.72 : 2.6
      }
      if (hypot(e.x - ship.x, e.y - ship.y) < (e.boss ? 127 : 68)) {
        hit(ship.x + 30, ship.y)
        if (!e.boss) e.hp = 0
      }
    }
    for (const l of lasers) {
      l.x += l.vx * dt
      l.y += l.vy * dt
      if (l.hostile) {
        if (hypot(l.x - ship.x, l.y - ship.y) < (ship.guard ? 101 : 41)) {
          hit(l.x, l.y)
          l.dead = true
        }
      } else
        for (const e of enemies) {
          if (e.hp <= 0 || hypot(l.x - e.x, l.y - e.y) > (e.boss ? 92 : 46) + l.r) continue
          e.hp -= l.dmg
          e.flash = 0.09
          l.dead = true
          if (e.hp <= 0) {
            kills += e.boss ? 10 : 1
            burst(e.x, e.y, gold, e.boss ? 120 : 34)
            if (e.boss) {
              state = 'won'
              shake = 0.35
            }
          } else burst(l.x, l.y, l.color, 6)
          break
        }
    }
    enemies = enemies.filter((e) => e.hp > 0 && e.x > -150)
    lasers = lasers.filter((l) => !l.dead && l.x > -100 && l.x < W + 100 && l.y > 0 && l.y < H)
    for (const p of debris) {
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    debris = debris.filter((p) => p.life > 0)
    const report = JSON.stringify({ Score: kills * 100, Hull: ship.hp, Shield: ship.guard })
    if (report !== lastReport) {
      if (onMetrics) onMetrics(JSON.parse(report))
      else console.log('Playfork ' + report)
      lastReport = report
    }
  }
  function ellipse(g, x, y, a, b, color, angle = 0, stroke = '', weight = 2) {
    g.beginPath()
    g.ellipse(x, y, a, b, angle, 0, TAU)
    if (color) {
      g.fillStyle = color
      g.fill()
    }
    if (stroke) {
      g.lineWidth = weight
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  function shape(g, points, color, line = '', width = 3) {
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    g.closePath()
    g.fillStyle = color
    g.fill()
    if (line) {
      g.strokeStyle = line
      g.lineWidth = width
      g.stroke()
    }
  }
  function beam(g, x, y, a, b, color, width) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(a, b)
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
  }
  function glow(g, x, y, r, color) {
    const halo = g.createRadialGradient(x, y, 0, x, y, r)
    halo.addColorStop(0, color)
    halo.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = halo
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  function gradient(g, y, h, ...colors) {
    const grad = g.createLinearGradient(0, y, 0, y + h)
    colors.forEach((col, i) => grad.addColorStop(i / (colors.length - 1), col))
    return grad
  }
  // Cache the layered nebula, atmospheric rim and bands of the gas giant.
  const sky = new OffscreenCanvas(W, H)
  function galaxy(g) {
    g.fillStyle = gradient(g, 0, H, '#05082b', '#192668', '#47236d', '#0e1349')
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 190; i++) {
      const x = rand() * W,
        y = 600 - (390 * x) / W + (rand() - 0.5) * 200
      glow(g, x, y, 40 + rand() * 320, i % 2 ? '#3e44e337' : '#922bea24')
    }
    for (let i = 0; i < 1250; i++) {
      const x = rand() * W,
        y = rand() * H,
        r = rand() ** 4 * 2 + 0.4
      ellipse(g, x, y, r, r, i % 2 ? '#c4dfff99' : '#dfa7ffbb')
      if (i % 52 === 0) {
        glow(g, x, y, 23, '#96bfffaa')
        beam(g, x - 9, y, x + 9, y, '#ebfcff', 1.3)
        beam(g, x, y - 10, x, y + 10, '#fff', 2)
      }
    }
    g.save()
    g.translate(868, 168)
    g.rotate(-0.27)
    glow(g, 0, 0, 350, '#f267bcaa')
    for (let i = 0; i < 5; i++)
      ellipse(
        g,
        0,
        0,
        331 + i * 17,
        51 + i * 3,
        '',
        0,
        i % 2 ? '#ffc0968c' : '#f68dd7ca',
        i === 2 ? 14 : 4,
      )
    g.save()
    ellipse(
      g,
      0,
      0,
      210,
      210,
      gradient(g, -212, 426, '#ffe2a5', '#ff956d', '#e64a91', '#8b399e', '#402987'),
      0,
      '#ffffff',
      3,
    )
    g.clip()
    for (let j = 0; j < 85; j++) {
      const y = -196 + rand() * 397
      ellipse(g, 0, y - 48, 350, 56, '', 0.03, j % 2 ? '#fff6c316' : '#7c1c6920', rand() * 12)
    }
    const shade = g.createRadialGradient(-98, -137, 30, -60, -82, 252)
    shade.addColorStop(0, '#ffffba33')
    shade.addColorStop(0.6, '#531c6100')
    shade.addColorStop(1, '#271960c4')
    ellipse(g, 0, 0, 210, 210, shade)
    g.restore()
    for (let i = 0; i < 5; i++) {
      g.beginPath()
      g.ellipse(0, 0, 331 + i * 17, 51 + i * 3, 0, 0.84, 2.32)
      g.lineWidth = i === 2 ? 14 : 4
      g.strokeStyle = i % 2 ? '#ffc0968c' : '#feb3cecf'
      g.stroke()
    }
    g.restore()
    glow(g, 117, 697, 370, '#5083faaa')
    ellipse(
      g,
      100,
      1393,
      796,
      796,
      gradient(g, 596, 205, '#b5fffe', '#4b99df', '#3444a4', '#172457'),
      0,
      '#80dfff',
      4,
    )
    for (let i = 0; i < 360; i++) {
      let x = rand() * 730,
        y = 1400 - Math.sqrt(796 ** 2 - (x - 100) ** 2) + rand() * 220
      ellipse(g, x, y, rand() * 93, rand() * 6, '#86eeff22', 0.16)
    }
  }
  galaxy(sky.getContext('2d'))
  rocks = Array.from({ length: 21 }, (_, i) => ({
    x: rand() * 1550,
    y: i % 2 ? rand() * 102 : 692 + rand() * 144,
    size: 15 + rand() * 62,
  }))
  function asteroid(x, y, r) {
    c.save()
    c.translate(x, y)
    c.scale(r / 60, r / 60)
    shape(
      c,
      [-50, -28, -13, -52, 43, -31, 59, 11, 12, 57, -29, 43, -56, 7],
      '#241a4d',
      '#0e1132',
      5,
    )
    shape(c, [-50, -28, -13, -52, 43, -31, 10, -20, -29, 0], '#a665ad')
    shape(c, [-13, -52, 43, -31, 59, 11, 26, 0], '#50367f')
    shape(c, [-50, -28, -29, 0, -19, 34, -53, 9], '#553e8c')
    shape(c, [-29, 0, 10, -20, 30, 7, 0, 19], '#392764')
    c.restore()
  }
  function fighter(x, y, s, drone) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.rotate(ship.dy * 0.00038)
    const col = drone ? aqua : '#ff6237'
    const tail = 87 + sin(time * 39) * 16
    glow(c, -62, 0, 103, '#18ecff8c')
    shape(c, [-41, -15, -55 - tail, 0, -41, 15], '#49cdffab')
    shape(c, [-41, -8, -22 - tail, 0, -41, 8], '#d5ffff')
    for (const flip of [-1, 1]) {
      c.save()
      c.scale(1, flip)
      shape(c, [31, 8, -31, 55, -70, 55, -44, 10], '#94add3', ink, 5)
      shape(c, [-22, 32, -31, 55, -63, 53, -51, 32], col)
      shape(c, [23, 12, -31, 39, -41, 13], '#405782')
      shape(c, [-62, 33, -32, 30, -14, 36, -57, 42], '#effbff', ink, 3)
      c.restore()
    }
    shape(c, [-66, -19, 7, -23, 49, -13, 88, 0, 49, 13, 7, 23, -66, 19, -46, 0], '#f1faff', ink, 5)
    shape(c, [-58, 14, 84, 0, 36, 16, -20, 21], '#829bd0')
    shape(c, [88, 0, 37, -14, 46, 8], col)
    shape(c, [-24, 0, -6, -15, 18, -12, 41, 0, 7, 12, -6, 11], '#15325f', ink, 3)
    shape(c, [-9, -8, 7, -13, 27, -4, 4, 0], '#6cfaff')
    shape(c, [-74, -13, -28, -13, -18, 0, -28, 13, -74, 13], '#34436d', ink, 4)
    beam(c, -73, -8, -73, 8, '#a0ffff', 6)
    c.restore()
  }
  function alien(e) {
    c.save()
    c.translate(e.x, e.y)
    const s = e.boss ? 2.1 : 0.94
    c.scale(s, s)
    c.rotate(0.14 * sin(time * 2 + e.phase))
    glow(c, 0, 0, 97, '#ff25505c')
    for (const sign of [1, -1]) {
      c.save()
      c.scale(1, sign)
      shape(
        c,
        [0, 0, 52, 2, 65, 47, 37, 38, -18, 52, -58, 36, -18, 26, -10, 1],
        e.flash ? '#ffdc90' : '#ef3568',
        ink,
        5,
      )
      shape(c, [-46, 36, 22, 22, 34, 34, -11, 47], '#ff854e')
      shape(c, [64, 45, 44, 13, 20, 8, 28, 31], '#93305d')
      c.restore()
    }
    shape(c, [-44, 0, -13, -29, 30, -24, 42, 0, 30, 24, -13, 29], '#65215f', ink, 5)
    ellipse(c, -7, 0, 26, 23, ink, 0, '#ff5394', 4)
    ellipse(c, -12, 0, 13, 14, '#ffec7e')
    ellipse(c, -15, 0, 5, 11, '#9e203d')
    c.restore()
  }
  function text(t, x, y, size, color, align = 'left') {
    c.font = 'bold ' + size + 'px monospace'
    c.textAlign = align
    c.fillStyle = color
    c.fillText(t, x, y)
  }
  function draw() {
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.drawImage(sky, 0, 0)
    c.save()
    if (shake) c.translate(sin(time * 125) * shake * 30, cos(time * 95) * shake * 28)
    for (const r of rocks)
      asteroid(((r.x + 1550 - ((time * 1.9 * r.size) % 1550)) % 1550) - 132, r.y, r.size)
    for (let i = 0; i < 55; i++) {
      const x = ((i * 307 + 1360 - ((time * (225 + i * 5)) % 1360)) % 1360) - 30,
        y = (i * 179) % 793
      beam(c, x, y, x + ((i % 7) + 1) * 4, y, '#b6eaff81', 1.5)
    }
    for (const e of enemies) alien(e)
    const { x, y } = ship
    const dy = state === 'ready' ? 10 * sin(time * 3) : 0
    if (ship.guard) {
      glow(c, x, y + dy, 145, '#ffbd2e68')
      ellipse(c, x, y + dy, 111, 111, '#ffbc3422', 0, gold, 5)
      ellipse(c, x, y + dy, 103, 103, '', 0, '#ffef9a99', 2)
      for (let i = 0; i < 6; i++) {
        c.beginPath()
        c.arc(x, y + dy, 116, time * 1.4 + (i * PI) / 3, time * 1.4 + (i * PI) / 3 + 0.65)
        c.lineWidth = 9
        c.strokeStyle = '#fff6b1'
        c.stroke()
      }
    }
    if (kit.drones) for (const sign of [-1, 1]) fighter(x - 76, y + dy + sign * 92, 0.54, true)
    if (!ship.immune || Math.floor(time * 12) % 2) fighter(x, y + dy, 1, false)
    for (const l of lasers) {
      glow(c, l.x, l.y, 42 + l.r, l.color + '9f')
      if (l.hostile) ellipse(c, l.x, l.y, l.r, l.r, '#fff4a0', 0, red, 5)
      else {
        beam(c, l.x - 48, l.y, l.x, l.y, l.color, l.r * 2)
        beam(c, l.x - 40, l.y, l.x, l.y, '#ffffff', l.r)
      }
    }
    for (const p of debris)
      beam(c, p.x, p.y, p.x + p.vx * 0.046, p.y + p.vy * 0.046, p.color, 10 * p.life)
    c.restore()
    c.fillStyle = '#070f30be'
    c.fillRect(0, 0, W, 73)
    text('SCORE', 34, 48, 31, '#aecbff')
    text(String(kills * 100).padStart(5, '0'), 151, 49, 37, '#fff')
    text(
      wave > 18 ? 'BOSS' : 'WAVE ' + (1 + Math.floor(min(17, wave) / 6)) + ' / 3',
      W / 2,
      48,
      30,
      '#fff',
      'center',
    )
    for (let i = 0; i < 3; i++) {
      const px = 1076 + i * 57
      shape(c, [px, 23, px + 48, 23, px + 36, 51, px - 12, 51], i < ship.hp ? aqua : '#454771')
    }
    if (state !== 'live') {
      const title =
        state === 'ready'
          ? 'SPACE   /   TAP TO LAUNCH'
          : state === 'won'
            ? 'SECTOR CLEAR   /   REPLAY'
            : 'SHIP LOST   /   RETRY'
      c.fillStyle = ink
      c.fillRect(361, 689, 558, 69)
      text(title, 640, 737, 32, '#fff', 'center')
    }
  }
  return { update, draw }
}
