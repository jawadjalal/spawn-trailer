import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, cpSync } from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { playerChanges } from './changes.js'
import { field, recommend } from './advice.js'

const honey = fileURLToPath(new URL('../honey', import.meta.url))
const git = (cwd, ...args) => {
  try {
    return execFileSync(
      'git',
      [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'user.name=Playfork',
        '-c',
        'user.email=local@playfork.invalid',
        ...args,
      ],
      {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 20000,
        maxBuffer: 16 * 1024 * 1024,
      },
    )
  } catch (e) {
    if (e.status === 1 && args[0] === 'merge' && git(cwd, 'ls-files', '-u')) return
    if (e.status > 0 && e.status <= 127 && args[0] === 'merge-file') return e.stdout
    throw new Error(e.stderr?.trim() || 'Git could not complete this operation.')
  }
}
const checkName = (name) => {
  if (
    typeof name !== 'string' ||
    !/^([a-zA-Z0-9][\w.-]*)(\/[\w.-]+)*$/.test(name) ||
    name.length > 90 ||
    name === 'HEAD'
  )
    throw Error('Use letters, numbers, dashes or slashes for the branch name.')
  return name
}
export function sample(path) {
  if (existsSync(join(path, '.git'))) return path
  mkdirSync(path, { recursive: true })
  git(path, 'init', '-b', 'main')
  cpSync(honey, path, { recursive: true })
  git(path, 'add', '--', 'flight.js', 'board.js', 'tuning.js')
  git(path, 'commit', '-m', 'Fly through flowers and collect stars')
  seed(path)
  return path
}
export function seed(path) {
  const project = repository(path)
  project.branch('main', 'rainbow-trail', { rainbow: true, lift: 485, author: 'Mia' })
  project.branch('main', 'bubble-shield', { shield: true, lift: 305, author: 'Leo' })
}
const read = (cwd, ref, file) => git(cwd, 'show', ref + ':' + file)
const defaults = readFileSync(join(honey, 'tuning.js'), 'utf8')
function tuning(raw) {
  const fields = Object.fromEntries(
    [...raw.matchAll(/^  (lift|rainbow|shield|speed|gravity): (true|false|\d+),$/gm)].map((m) => [
      m[1],
      JSON.parse(m[2]),
    ]),
  )
  return raw.replace(/(lift|rainbow|shield): (true|false|\d+),/g, '$1:,') ===
    defaults.replace(/(lift|rainbow|shield): (true|false|\d+),/g, '$1:,')
    ? fields
    : null
}
export function notes(t, base) {
  const result = []
  if (t.rainbow !== base.rainbow)
    result.push(t.rainbow ? 'Leaves a rainbow trail' : 'Flies without a trail')
  if (t.shield !== base.shield)
    result.push(t.shield ? 'Blocks the first hit with a bubble' : 'Starts without a shield')
  if (t.lift !== base.lift)
    result.push(t.lift > base.lift ? 'Jumps higher with every tap' : 'Makes shorter, gentler hops')
  return result
}
export function repository(path, home = join(homedir(), '.playfork', 'trees')) {
  const dir = resolve(path),
    g = (...a) => git(dir, ...a).trimEnd()
  if (g('rev-parse', '--show-toplevel') !== dir) throw Error('Start at the root of a game clone.')
  const spawn = existsSync(join(dir, 'world.config.yaml'))
  const title = spawn
    ? readFileSync(join(dir, 'world.config.yaml'), 'utf8').match(
        /^name:\s*["']?([^"'\n]+)/m,
      )?.[1] || basename(dir)
    : 'Honey Hop'
  const head = (name) => g('rev-parse', '--verify', 'refs/heads/' + checkName(name) + '^{commit}')
  const list = () =>
    g('for-each-ref', '--sort=-committerdate', '--format=%(refname:lstrip=2)', 'refs/heads')
      .split('\n')
      .filter(Boolean)
  const folder = (name) =>
    join(
      home,
      g('rev-parse', '--absolute-git-dir')
        .replace(/[^A-Za-z0-9]/g, '_')
        .slice(-80),
      name.replaceAll('/', '+'),
    )
  function preview(sha) {
    // Never run a clone's JS as Node code. The fast renderer requires exact source matches.
    try {
      for (const file of ['flight.js', 'board.js'])
        if (read(dir, sha, file) !== readFileSync(join(honey, file), 'utf8')) return null
      return tuning(read(dir, sha, 'tuning.js'))
    } catch {
      return null
    }
  }
  function describe(name, base) {
    const sha = head(name),
      game = preview(sha)
    let changes = []
    const original = preview(base)
    if (game && original) changes = notes(game, original)
    else if (base !== sha) {
      const messages = g('log', '--no-merges', '-16', '--format=%B', base + '..' + sha)
      const diff = g(
        'diff',
        '--no-ext-diff',
        '--no-textconv',
        '-U0',
        base,
        sha,
        '--',
        '*.js',
        '*.ts',
        '*.yaml',
        '*.yml',
      )
      changes = playerChanges(diff, messages)
      if (!changes.length)
        changes = g('log', '--no-merges', '-3', '--format=%s', base + '..' + sha)
          .split('\n')
          .filter(Boolean)
    }
    return {
      name,
      sha,
      game,
      author: g('show', '-s', '--format=%an', sha),
      changes,
      path: existsSync(join(folder(name), '.git')) ? folder(name) : null,
    }
  }
  function fresh(name) {
    checkName(name)
    if (name === 'main' || list().includes(name))
      throw Error('That branch already exists. Pick a new name.')
    g('check-ref-format', '--branch', name)
  }
  function branch(from, name, edit) {
    fresh(name)
    const sha = head(from),
      dest = folder(name)
    const old = edit && preview(sha)
    if (
      edit &&
      (!old ||
        !Number.isInteger(edit.lift) ||
        edit.lift < 220 ||
        edit.lift > 550 ||
        ['rainbow', 'shield'].some((k) => k in edit && typeof edit[k] !== 'boolean'))
    )
      throw Error('Invalid flight settings.')
    mkdirSync(resolve(dest, '..'), { recursive: true })
    g('worktree', 'add', '-b', name, dest, sha)
    if (edit) {
      const next = { ...old, ...edit }
      const text = defaults.replace(
        /(lift|rainbow|shield): (true|false|\d+),/g,
        (_, key) => key + ': ' + (key === 'lift' ? next.lift : !!next[key]) + ',',
      )
      const change = notes(next, old)
      if (change.length) {
        writeFileSync(join(dest, 'tuning.js'), text)
        const author =
          String(edit.author || 'You')
            .replace(/[^a-zA-Z0-9 _-]/g, '')
            .slice(0, 24)
            .trim() || 'You'
        git(
          dest,
          'commit',
          '--author=' + author + ' <player@playfork.invalid>',
          '-m',
          change.join(' · '),
          '--',
          'tuning.js',
        )
      }
    }
    return dest
  }
  function compare(left, right) {
    const a = head(left),
      b = head(right),
      base = g('merge-base', a, b)
    // An ancestor compared with its descendant is also a useful baseline.
    return {
      left: describe(left, base),
      right: describe(right, base),
      base,
      branches: list(),
      title,
      spawn,
    }
  }
  function checkout(sha) {
    const temp = mkdtempSync(join(tmpdir(), 'playfork-'))
    try {
      g('worktree', 'add', '--detach', temp, sha)
    } catch (e) {
      throw Error('Could not prepare this revision. ' + e.message)
    }
    return { temp, close: () => g('worktree', 'remove', '--force', temp) }
  }
  function plan(left, right) {
    const a = head(left),
      b = head(right)
    if (a === b) throw Error('Both branches are identical. Commit a change first.')
    const staging = checkout(a),
      cwd = staging.temp
    try {
      git(cwd, 'merge', '--no-commit', '--no-ff', '--no-edit', b)
      const conflicts = [],
        files = new Map()
      const unmerged = git(cwd, 'ls-files', '-u', '-z').split('\0').filter(Boolean)
      for (const row of unmerged) {
        const [, mode, oid, index, file] = row.match(/^(\d+) (\w+) (\d)\t([\s\S]*)$/)
        if (!/^100(644|755)$/.test(mode)) throw Error('Resolve special files in Git first.')
        if (!files.has(file)) files.set(file, { stages: [] })
        files.get(file).stages[index - 1] = { mode, oid }
      }
      for (const [file, entry] of files) {
        const stages = entry.stages
        const sources = Array.from({ length: 3 }, (_, i) =>
          stages[i] ? git(cwd, 'cat-file', 'blob', stages[i].oid) : null,
        )
        const add = (parts) => {
          const id = conflicts.length
          const fields = parts.map(field),
            key = fields[1]?.key
          const simple = key && key === fields[2]?.key
          const labels = parts
            .slice(1)
            .map((v, i) =>
              v === null
                ? 'Remove file'
                : simple
                  ? key === 'lift' && ['305', '485'].includes(fields[i + 1].value)
                    ? +fields[i + 1].value > 360
                      ? 'High jump'
                      : 'Gentle hop'
                    : fields[i + 1].value
                  : v.trim().slice(0, 500) || 'Remove lines',
            )
          if (labels[0] === labels[1])
            labels.forEach((v, i) => (labels[i] = v + ' (' + (i ? right : left) + ')'))
          conflicts.push({
            id,
            file,
            labels,
            title: key === 'lift' ? 'Jump height' : simple ? key : file,
            sources: parts,
            advice: recommend(...parts),
          })
          return id
        }
        if (
          sources.some((x) => x === null || x.includes('\0') || x.includes('\ufffd')) ||
          new Set(stages.map((s) => s.mode)).size > 1
        ) {
          if (!stages[1] && !stages[2]) throw Error('Resolve the rename in Git first.')
          entry.whole = add(
            sources.map((s, i) =>
              s?.includes('\0') || s?.includes('\ufffd') ? 'File ' + stages[i].oid.slice(0, 7) : s,
            ),
          )
          continue
        }
        const paths = sources.map((s, i) => {
          const p = join(git(cwd, 'rev-parse', '--absolute-git-dir').trim(), 'side' + i)
          writeFileSync(p, s)
          return p
        })
        const merged = git(
          cwd,
          'merge-file',
          '-p',
          '--diff3',
          '--marker-size=23',
          '-L',
          'left',
          '-L',
          'base',
          '-L',
          'right',
          paths[1],
          paths[0],
          paths[2],
        )
        const markers =
          /^<{23} left\r?\n([\s\S]*?)^\|{23} base\r?\n([\s\S]*?)^={23}\r?\n([\s\S]*?)^>{23} right\r?\n?/gm
        entry.chunks = []
        let prev = 0
        for (const m of merged.matchAll(markers)) {
          entry.chunks.push(merged.slice(prev, m.index), add([m[2], m[1], m[3]]))
          prev = m.index + m[0].length
        }
        if (!prev) throw Error('Unrecognized conflict. Resolve in Git first.')
        entry.chunks.push(merged.slice(prev))
      }
      let candidate
      function build(choices) {
        candidate = null
        if (conflicts.some((c) => ![0, 1].includes(choices[c.id])))
          throw Error('Pick one version of every clash.')
        for (const [file, e] of files) {
          if (e.whole !== undefined) {
            const side = e.stages[1 + choices[e.whole]]
            if (side) git(cwd, 'update-index', '--add', '--cacheinfo', side.mode, side.oid, file)
            else git(cwd, 'update-index', '--force-remove', '--', file)
          } else {
            const text = e.chunks
              .map((v) => (typeof v === 'string' ? v : conflicts[v].sources[1 + choices[v]]))
              .join('')
            const p = join(git(cwd, 'rev-parse', '--absolute-git-dir').trim(), 'merged')
            writeFileSync(p, text)
            const oid = git(cwd, 'hash-object', '-w', p).trim()
            git(cwd, 'update-index', '--add', '--cacheinfo', e.stages[1].mode, oid, file)
          }
        }
        const tree = git(cwd, 'write-tree').trim()
        candidate = g(
          'commit-tree',
          tree,
          '-p',
          a,
          '-p',
          b,
          '-m',
          'Combine ' + left + ' and ' + right,
        )
        return { sha: candidate, game: preview(candidate) }
      }
      function accept(name, sha) {
        if (!candidate || sha !== candidate || a !== head(left) || b !== head(right))
          throw Error('Versions changed. Preview again before saving.')
        fresh(name)
        g('branch', '--no-track', name, candidate)
        candidate = null
      }
      return { conflicts, build, accept, close: staging.close }
    } catch (e) {
      staging.close()
      throw e
    }
  }
  return { list, spawn, title, head, preview, branch, compare, checkout, plan }
}
