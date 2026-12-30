import { flight } from "./flight.js"
import { tuning } from "./tuning.js"

const screen = new OffscreenCanvas(960, 600)
const game = flight(screen.getContext("2d"), tuning)
export const textures = { meadow: {source: screen} }
export const shader = `
fn post(c: vec3f, uv: vec2f) -> vec4f {
  return vec4f(meadow(uv).rgb, 1.);
}`
export const schema = { flap: "button" }
export const starts = { flap: ["Space","ArrowUp"] }
let last = false
export function step(t, dt) {
  if (!me || me !== t.player) return
  if (t.board.flap.pressed || (pointer.down && !last)) game.hop()
  last = pointer.down
  game.tick(dt)
}
on("frame", () => {
  const width = Math.round(600 * canvas.width / Math.max(1,canvas.height))
  if (width > 0 && screen.width !== width) screen.width = width
  game.draw()
})
