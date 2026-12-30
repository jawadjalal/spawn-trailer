// Compare the choices at both tips to the same Git merge base. Labels come
// from the game's author. The editor never needs to display field names.
export function settingsDiff(base, left, right) {
  const maps = [base, left, right].map((specs) => new Map(specs.map((s) => [s.key, s])))
  const keys = new Set([...maps[1].keys(), ...maps[2].keys(), ...maps[0].keys()])
  const rows = []
  for (const key of keys) {
    const specs = maps.map((map) => map.get(key))
    const [original, a, b] = specs.map((s) => s?.value)
    const [before, ...values] = specs.map((s) => s?.choices.find((c) => c.value === s.value)?.label)
    const changed = [a !== original, b !== original]
    if (!changed.some(Boolean)) continue
    const kind = a === b ? 'shared' : changed.every(Boolean) ? 'conflict' : 'independent'
    // Compute unit deltas only when the label itself displays that number.
    // A game's internal value might be a timer whose label says "Rapid fire".
    const numeric = [before, ...values].map((v) => v?.match(/^(-?\d+(?:\.\d+)?)\s*([^\d]*)$/))
    const comparable = numeric.every((n) => n && n[2] === numeric[0][2])
    const deltas = comparable
      ? numeric.slice(1).map((n) => Number((Number(n[1]) - Number(numeric[0][1])).toFixed(3)))
      : []
    rows.push({
      key,
      title: (specs[0] || specs[1] || specs[2]).title,
      kind,
      before,
      values,
      changed,
      deltas,
    })
  }
  const rank = { conflict: 0, independent: 1, shared: 2 }
  return rows.sort((a, b) => rank[a.kind] - rank[b.kind])
}

// Honey Hop predates loadout annotations and has its own validated tuning format.
export function flightSettings(game) {
  if (!game || game.type) return []
  const choice = (key, title, label) => ({
    key,
    title,
    value: String(game[key]),
    choices: [{ value: String(game[key]), label }],
  })
  return [
    choice(
      'lift',
      'Jump height',
      { 305: 'Gentle hop', 360: 'Classic hop', 485: 'High jump' }[game.lift] ||
        'Jump strength ' + game.lift,
    ),
    choice('shield', 'Shield', game.shield ? 'Blocks the first hit' : 'No shield'),
    choice('rainbow', 'Trail', game.rainbow ? 'Leaves a rainbow trail' : 'No trail'),
  ]
}
