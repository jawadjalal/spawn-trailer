// Compare displayed frames, including paused replays and native CLI stills.
// Threshold RGB noise and drop isolated pixels to avoid outlining JPEG grain.
export function differentPixels(a, b, width, height) {
  const size = width * height
  const raw = new Uint8Array(size),
    mask = new Uint8Array(size)
  let count = 0
  for (let i = 0; i < size; i++) {
    const p = i * 4
    raw[i] =
      Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 80
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (!raw[i]) continue
      const neighbors =
        (x > 0 && raw[i - 1]) +
        (x + 1 < width && raw[i + 1]) +
        (raw[i - width] || 0) +
        (raw[i + width] || 0)
      if (neighbors >= 2) {
        mask[i] = 1
        count++
      }
    }
  return { mask, count }
}

export function inspection(view, toast) {
  const stages = [...view.querySelectorAll('.stage')]
  const toggle = view.querySelector('#inspect')
  const overlay = view.querySelector('#viewMode')
  const slider = view.querySelector('#wipeRange')
  const status = view.querySelector('#pixelCount')
  const width = 560,
    height = 350
  const layers = stages.map(() =>
    Object.assign(document.createElement('canvas'), { width, height, className: 'mask' }),
  )
  const buffer = Object.assign(document.createElement('canvas'), { width, height })
  const ctx = buffer.getContext('2d', { willReadFrequently: true })
  function picture(stage) {
    const el = stage.querySelector('canvas:not(.mask):not([hidden]),img:not([hidden])')
    if (!el || (el.tagName === 'IMG' && !el.naturalWidth)) return
    const w = el.naturalWidth || el.width,
      h = el.naturalHeight || el.height
    const scale = Math.min(width / w, height / h)
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(el, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale)
    return ctx.getImageData(0, 0, width, height).data
  }
  let active = false,
    previous = -Infinity,
    request
  function stop() {
    cancelAnimationFrame(request)
    active = false
    status.textContent = ''
    toggle.setAttribute('aria-pressed', 'false')
    layers.forEach((layer) => layer.remove())
  }
  function tick(now) {
    if (!view.isConnected || !active) return stop()
    if (now - previous > 100 && !view.hidden) {
      previous = now
      const [a, b] = stages.map(picture)
      if (a && b) {
        const { mask, count } = differentPixels(a, b, width, height)
        status.textContent = ((100 * count) / mask.length).toFixed(1) + '% different'
        const cover = ctx.createImageData(width, height)
        for (let i = 0; i < mask.length; i++) {
          const p = i * 4
          if (!mask[i]) {
            cover.data[p] = 12
            cover.data[p + 1] = 12
            cover.data[p + 2] = 13
            cover.data[p + 3] = 182
          } else if (!mask[i - 1] || !mask[i + 1] || !mask[i - width] || !mask[i + width]) {
            cover.data.set([255, 245, 189, 225], p)
          }
        }
        for (const layer of layers) layer.getContext('2d').putImageData(cover, 0, 0)
      }
    }
    request = requestAnimationFrame(tick)
  }
  function wipe(on) {
    view.classList.toggle('wipe', on)
    overlay.setAttribute('aria-pressed', on)
    slider.hidden = !on
  }
  overlay.onclick = () => {
    stop()
    wipe(!view.classList.contains('wipe'))
  }
  slider.oninput = () => view.style.setProperty('--cut', slider.value + '%')
  toggle.onclick = () => {
    if (active) return stop()
    if (!stages.every(picture)) return toast('Wait for both game pictures to load.')
    wipe(false)
    active = true
    previous = -Infinity
    toggle.setAttribute('aria-pressed', 'true')
    stages.forEach((stage, i) => stage.append(layers[i]))
    tick(performance.now())
  }
}
