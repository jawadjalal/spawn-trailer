// Turn opt-in, annotated literal lines into controls, without importing game code.
import { field } from './advice.js'
const valid = /^(true|false|-?(?:0|[1-9]\d*)(?:\.\d+)?)$/
const annotation = /^\s*\/\/\s*@playfork\s+(.+)$/

export function controls(source) {
  const lines = source.split('\n'),
    specs = []
  for (let i = 0; i < lines.length - 1; i++) {
    const match = lines[i].trimEnd().match(annotation)
    if (!match) continue
    const current = field(lines[i + 1])
    if (!current || !valid.test(current.value)) continue
    const [title, ...parts] = match[1].split('|').map((s) => s.trim())
    const choices = parts.map((option) => {
      const index = option.indexOf('=')
      if (index < 1) return { value: '', label: '' }
      return { value: option.slice(0, index).trim(), label: option.slice(index + 1).trim() }
    })
    if (
      !title ||
      choices.length < 2 ||
      new Set(choices.map((c) => c.value)).size !== choices.length ||
      choices.some((o) => !valid.test(o.value) || !o.label) ||
      !choices.some((o) => o.value === current.value)
    )
      continue
    if (specs.some((s) => s.key === current.key)) throw Error('Duplicate control ' + current.key)
    specs.push({ ...current, title, choices, line: i + 1 })
  }
  return specs
}
export function tune(source, values) {
  const specs = controls(source)
  if (
    !values ||
    typeof values !== 'object' ||
    Array.isArray(values) ||
    Object.keys(values).some((k) => !specs.some((s) => s.key === k))
  )
    throw Error('Unknown control')
  const changes = [],
    lines = source.split('\n')
  for (const spec of specs) {
    if (!Object.hasOwn(values, spec.key)) continue
    if (!['string', 'boolean', 'number'].includes(typeof values[spec.key]))
      throw Error('Expected a literal.')
    const option = spec.choices.find((o) => o.value === String(values[spec.key]))
    if (!option) throw Error('Unsupported value for ' + spec.title)
    if (option.value === spec.value) continue
    lines[spec.line] = lines[spec.line].replace(
      /([:=]\s*)(?:true|false|-?\d+(?:\.\d+)?)(\s*[,;]?\s*)$/,
      (_, lead, end) => lead + option.value + end,
    )
    changes.push(option.label)
  }
  return { text: lines.join('\n'), changes }
}
export function describeControls(current, base) {
  return current
    .filter((c) => base.find((b) => b.key === c.key)?.value !== c.value)
    .map((c) => c.choices.find((o) => o.value === c.value).label)
}
