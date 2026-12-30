// Only local CLI rooms are eligible. Replaying a take sends game controls,
// never arbitrary JavaScript, navigation, clipboard or browser shortcuts.
const keys = /^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z]|Digit[0-9]|ShiftLeft)$/
export function validateTake(events, duration) {
  if (
    !Number.isInteger(duration) ||
    duration < 500 ||
    duration > 12000 ||
    !Array.isArray(events) ||
    !events.length ||
    events.length > 360
  )
    throw Error('Record between 0.5 and 12 seconds of input.')
  let previous = 0
  return events.map(({ at, key, op, x, y }) => {
    if (!Number.isInteger(at) || at < previous || at > duration) throw Error('Invalid input time.')
    previous = at
    if (['down', 'up'].includes(op) && typeof key === 'string' && keys.test(key))
      return { at, op, key }
    if (
      ['press', 'move', 'release'].includes(op) &&
      [x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    )
      return { at, op, x, y }
    throw Error('Unsupported input.')
  })
}

const starter = {
  duration: 6000,
  events: [
    { at: 0, key: 'Space', op: 'down' },
    { at: 110, key: 'Space', op: 'up' },
    { at: 1120, key: 'ArrowUp', op: 'down' },
    { at: 1370, key: 'ArrowUp', op: 'up' },
    { at: 2750, key: 'ArrowDown', op: 'down' },
    { at: 3200, key: 'ArrowDown', op: 'up' },
    { at: 4580, key: 'ArrowUp', op: 'down' },
    { at: 4810, key: 'ArrowUp', op: 'up' },
  ],
}
const tap = {
  duration: 5000,
  events: [
    { at: 0, key: 'Space', op: 'down' },
    { at: 120, key: 'Space', op: 'up' },
  ],
}

export function preset(title) {
  return title === 'Starbreaker' ? starter : tap
}
export function parseTake(json) {
  if (typeof json !== 'string' || json.length > 32000)
    throw Error('Choose an input file under 32 KB.')
  const { events, duration } = JSON.parse(json)
  return { events: validateTake(events, duration), duration }
}
