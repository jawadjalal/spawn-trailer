import { field } from './advice.js'

// Only describe parameters with an unambiguous direction. An unknown change
// can be described by its author using a "Player:" line in a commit message.
const effects = {
  jumpheight: ['Jumps higher', 'Makes shorter jumps'],
  jumpspeed: ['Jumps faster', 'Jumps more slowly'],
  gravity: ['Falls faster', 'Floats longer before landing'],
  playerspeed: ['Moves faster', 'Moves more slowly'],
  walkspeed: ['Walks faster', 'Walks more slowly'],
  movespeed: ['Moves faster', 'Moves more slowly'],
  enemyspeed: ['Enemies move faster', 'Enemies move more slowly'],
  maxhealth: ['Can take more damage', 'Can take less damage'],
  startinglives: ['Starts with more lives', 'Starts with fewer lives'],
  cooldown: ['Waits longer between uses', 'Can use it again sooner'],
  timelimit: ['Has more time to finish', 'Has less time to finish'],
  doublejump: ['Can jump again in midair', 'Can only jump from the ground'],
  shield: ['Starts with a shield', 'Starts without a shield'],
}
export function playerChanges(diff, messages) {
  const notes = messages
    .split('\n')
    .filter((m) => /^player:\s*\S/i.test(m))
    .map((m) => m.replace(/^player:\s*/i, ''))
  const found = new Map()
  let file = ''
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) file = line
    if (!['+', '-'].includes(line[0])) continue
    const item = field(line.slice(1))
    if (!item) continue
    const id = file + '\0' + item.key
    const effect = effects[item.key.toLowerCase().replace(/[_-]/g, '')]
    if (!effect) continue
    if (!found.has(id)) found.set(id, { effect, plus: [], minus: [] })
    found.get(id)[line[0] === '+' ? 'plus' : 'minus'].push(Number(JSON.parse(item.value)))
  }
  for (const { effect, plus, minus } of found.values()) {
    if (plus.length !== 1 || minus.length !== 1) continue
    const delta = Math.abs(plus[0]) - Math.abs(minus[0])
    if (delta) notes.push(effect[delta > 0 ? 0 : 1])
  }
  return [...new Set(notes)].slice(0, 5)
}
