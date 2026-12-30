import { play } from './starbreaker.js'
import { loadout } from './loadout.js'

const cockpit = new OffscreenCanvas(1280, 800)
const flight = play(cockpit, loadout)
export const schema = {
  slow: 'button',
  fire: 'button',
  up: 'button',
  down: 'button',
  left: 'button',
  right: 'button',
}
export const starts = {
  slow: 'ShiftLeft',
  fire: ['Space', 'PadA'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
}
export const detailRange = [1, 1]
export const textures = { cockpitImage: { source: cockpit } }
export const shader = `
fn post(c: vec3f, uv: vec2f) -> vec3f {
  return cockpitImage(uv).rgb;
}`
let pressed = false
export function step(t, dt) {
  if (!me || t.player !== me) return
  const p = t.board
  const tap = pointer.down && !pressed
  pressed = pointer.down
  flight.update(p.slow.held ? dt / 3 : dt, {
    launch: tap || p.fire.pressed,
    dx: Number(p.right.held) - Number(p.left.held),
    dy: Number(p.down.held) - Number(p.up.held),
    aim: pressed ? [pointer.x / canvas.width, pointer.y / canvas.height] : null,
  })
}
on('frame', () => flight.draw())
