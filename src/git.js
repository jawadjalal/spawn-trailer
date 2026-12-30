import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  existsSync,
  cpSync,
  rmSync,
  statSync,
} from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { controls, describeControls, tune } from './loadout.js'
import { settingsDiff, flightSettings } from './differences.js'
import { playerChanges } from './changes.js'
import { field, recommend } from './advice.js'

const coast = fileURLToPath(new URL('../games/slipstream', import.meta.url))
export function slipstream(path, home) {
  if (existsSync(join(path, '.git'))) return path
  mkdirSync(path, { recursive: true })
  git(path, 'init', '-b', 'main')
  cpSync(coast, path, { recursive: true })
  git(path, 'add', '--', 'loadout.js', 'board.js', 'slipstream.js')
  git(path, 'commit', '-m', 'Race the coast')
  const r = repository(path, home)
  r.branch('main', 'rear-wing', { values: { wing: true, topSpeed: 160 }, author: 'Mia' })
  r.branch('main', 'nitro', { values: { nitro: true, topSpeed: 250 }, author: 'Leo' })
  return path
}

const star = fileURLToPath(new URL('../games/starbreaker', import.meta.url))
export function starbreaker(path, home) {
  if (existsSync(join(path, '.git'))) return path
  mkdirSync(path, { recursive: true })
  git(path, 'init', '-b', 'main')
  cpSync(star, path, { recursive: true })
  git(path, 'add', '--', 'loadout.js', 'board.js', 'starbreaker.js')
  git(path, 'commit', '-m', 'Launch the interceptor')
  const r = repository(path, home)
  r.branch('main', 'wingmen', { values: { drones: true, fireDelay: 150 }, author: 'Mia' })
  r.branch('main', 'ion-shield', { values: { barrier: true, fireDelay: 480 }, author: 'Leo' })
  return path
}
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
    : existsSync(join(dir, 'slipstream.js'))
      ? 'Slipstream'
      : existsSync(join(dir, 'starbreaker.js'))
        ? 'Starbreaker'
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
  function options(sha) {
    if (!g('ls-tree', sha, '--', 'loadout.js').startsWith('100644 blob')) return []
    return controls(read(dir, sha, 'loadout.js'))
  }
  function preview(sha) {
    if (spawn) return null
    const specs = options(sha)
    if (specs.length) {
      const kit = Object.fromEntries(specs.map((s) => [s.key, JSON.parse(s.value)]))
      const race = title === 'Slipstream'
      const sampleDir = race ? coast : star
      if (
        ['board.js', race ? 'slipstream.js' : 'starbreaker.js'].every((file) => {
          const source = read(dir, sha, file)
          if (source === readFileSync(join(sampleDir, file), 'utf8')) return true
          // v1 has the same physics and loadout. Only render with the bundled engine.
          return (
            file === 'slipstream.js' &&
            createHash('sha256').update(source).digest('hex') ===
              '8161fe08bd1be2c58fac3bc6cb03596c18262aeb6c9f1bbfd66cd79a2e551d9d'
          )
        }) &&
        tune(readFileSync(join(sampleDir, 'loadout.js'), 'utf8'), kit).text ===
          read(dir, sha, 'loadout.js')
      )
        return { type: race ? 'slipstream' : 'starbreaker', ...kit }
      return null
    }

    // Never run a clone's JS as Node code. The fast renderer requires exact source matches.
    try {
      for (const file of ['flight.js', 'board.js']) {
        const stored = read(dir, sha, file)
        const current = readFileSync(join(honey, file), 'utf8')
        if (
          stored !== current &&
          !(
            file === 'board.js' &&
            stored ===
              current
                .replace('-> vec3f', '-> vec4f')
                .replace('return meadow(uv).rgb', 'return vec4f(meadow(uv).rgb, 1.)')
          )
        )
          return null
      }
      return tuning(read(dir, sha, 'tuning.js'))
    } catch {
      return null
    }
  }
  function describe(name, sha, base, baseline, original) {
    const game = preview(sha)
    const specs = options(sha)
    let changes = describeControls(specs, baseline),
      extra = []
    if (game && original && !game.type) changes = notes(game, original)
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
        ...(specs.length ? [':(exclude)loadout.js'] : []),
      )
      const descriptions = playerChanges(diff, messages)
      extra = descriptions.filter((label) => !changes.includes(label))
      // A map, sprite or sound can change without any source diff. Keep
      // those commit subjects, skipping commits already covered by settings.
      if (!descriptions.length) {
        const paths = specs.length ? ['.', ':(exclude)loadout.js'] : ['.']
        if (diff.trim() || g('diff', '--name-only', base, sha, '--', ...paths))
          extra = g('log', '--no-merges', '-3', '--format=%s', base + '..' + sha, '--', ...paths)
            .split('\n')
            .filter((subject) => subject && !changes.includes(subject))
      }
    }
    return {
      name,
      sha,
      game,
      controls: specs,
      author: g('show', '-s', '--format=%an', sha),
      extra,
      changes: [...changes, ...extra],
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
    let change
    if (edit?.values) {
      if (!options(sha).length) throw Error('This version does not have editable controls.')
      change = { file: 'loadout.js', ...tune(read(dir, sha, 'loadout.js'), edit.values) }
    } else if (edit) {
      const old = preview(sha)
      if (
        !old ||
        old.type ||
        !Number.isInteger(edit.lift) ||
        edit.lift < 220 ||
        edit.lift > 550 ||
        ['rainbow', 'shield'].some((k) => k in edit && typeof edit[k] !== 'boolean')
      )
        throw Error('Invalid flight settings.')
      const next = { ...old, ...edit }
      const text = defaults.replace(
        /(lift|rainbow|shield): (true|false|\d+),/g,
        (_, key) => key + ': ' + (key === 'lift' ? next.lift : !!next[key]) + ',',
      )
      change = { file: 'tuning.js', text, changes: notes(next, old) }
    }
    mkdirSync(resolve(dest, '..'), { recursive: true })
    g('worktree', 'add', '-b', name, dest, sha)
    if (change?.changes.length) {
      const author =
        String(edit.author || 'You')
          .replace(/[^a-zA-Z0-9 _-]/g, '')
          .slice(0, 24)
          .trim() || 'You'
      writeFileSync(join(dest, change.file), change.text)
      git(
        dest,
        'commit',
        '--author=' + author + ' <player@playfork.invalid>',
        '-m',
        change.changes.join(' · '),
        '--',
        change.file,
      )
    }
    return dest
  }
  // Only local branches. No remote URLs, absolute paths or commit bodies.
  // Keep long histories bounded, but include every branch tip, even when old.
  function history() {
    const tips = new Map()
    for (const row of g(
      'for-each-ref',
      '--format=%(objectname) %(refname:lstrip=2)',
      'refs/heads',
    ).split('\n')) {
      const [sha, ref] = row.split(' ')
      if (!tips.has(sha)) tips.set(sha, [])
      tips.get(sha).push(ref)
    }
    const details = new Map()
    for (const row of g(
      'log',
      '--topo-order',
      '--max-count=160',
      '--branches',
      '--format=%H%x00%an%x00%ct%x00%s',
    ).split('\n')) {
      const [sha, author, when, subject] = row.split('\0')
      if (sha && author)
        details.set(sha, {
          author: author.slice(0, 60),
          time: Number(when) * 1000,
          subject: subject?.slice(0, 180),
        })
    }
    const nodes = new Map()
    for (const line of g('rev-list', '--parents', '--topo-order', '--max-count=160', '--branches')
      .split('\n')
      .reverse()) {
      const [sha, ...parents] = line.split(' ')
      nodes.set(sha, { ...details.get(sha), sha, parents, refs: tips.get(sha) || [] })
    }
    for (const [sha, refs] of tips)
      if (!nodes.has(sha)) nodes.set(sha, { sha, refs, parents: [], truncated: true })
    return [...nodes.values()]
  }
  function compare(left, right) {
    const a = head(left),
      b = head(right),
      base = g('merge-base', a, b)
    // An ancestor compared with its descendant is also a useful baseline.
    const baseline = options(base),
      original = preview(base)
    const first = describe(left, a, base, baseline, original),
      second = describe(right, b, base, baseline, original)
    const specs = (side) => (side.controls.length ? side.controls : flightSettings(side.game))
    return {
      left: first,
      right: second,
      differences: settingsDiff(
        baseline.length ? baseline : flightSettings(original),
        specs(first),
        specs(second),
      ),
      base,
      branches: list(),
      history: history(),
      title,
      spawn,
    }
  }
  // Bundles contain committed game history since main. Only a fresh local
  // ref may be created on import, regardless of the file's advertised name.
  const bundleLimit = 16 * 1024 * 1024
  function temporaryBundle(use) {
    const temp = mkdtempSync(join(tmpdir(), 'playfork-bundle-'))
    try {
      return use(join(temp, 'changes.bundle'))
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }
  function pack(name, sha) {
    if (name === 'main' || head(name) !== sha)
      throw Error('Choose a current branch other than main.')
    const base = head('main')
    g('merge-base', base, sha)
    if (!g('rev-list', '-1', base + '..' + sha))
      throw Error('There are no commits outside main to share.')
    return temporaryBundle((path) => {
      g('bundle', 'create', path, '^' + base, 'refs/heads/' + name)
      if (statSync(path).size > bundleLimit) throw Error('Bundle exceeds 16 MiB. Use Git directly.')
      if (!g('bundle', 'list-heads', path).startsWith(sha + ' '))
        throw Error('Branch changed. Refresh first.')
      return readFileSync(path).toString('base64')
    })
  }
  function unpack(name, data, expected) {
    fresh(name)
    const base = head('main')
    if (typeof data !== 'string' || data.length > Math.ceil(bundleLimit / 3) * 4)
      throw Error('Choose a Git bundle up to 16 MiB.')
    const bytes = Buffer.from(data, 'base64')
    if (bytes.length > bundleLimit || bytes.toString('base64') !== data)
      throw Error('Invalid bundle.')
    return temporaryBundle((path) => {
      writeFileSync(path, bytes, { mode: 0o600 })
      const advertised = g('bundle', 'list-heads', path)
      const headLine = advertised.match(/^([a-f0-9]{40}|[a-f0-9]{64}) refs\/heads\/[^\s]+$/)
      if (!headLine) throw Error('Choose a bundle containing one branch.')
      const sha = headLine[1]
      if (expected && sha !== expected) throw Error('The shared file does not match this revision.')
      try {
        g('bundle', 'verify', path)
      } catch {
        throw Error(
          'Bundle verification failed. Check that both clones have the same base commits.',
        )
      }
      g('bundle', 'unbundle', path)
      if (g('cat-file', '-t', sha) !== 'commit') throw Error('Expected a game commit.')
      try {
        g('merge-base', base, sha)
      } catch {
        throw Error('This branch has no shared history with main.')
      }
      g('branch', '--no-track', name, sha)
      return sha
    })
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
  function plan(left, right, compared) {
    const a = head(left),
      b = head(right)
    if (compared && (compared[0] !== a || compared[1] !== b))
      throw Error('A branch changed since comparison. Refresh and play the latest builds.')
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
        const specs = file === 'loadout.js' ? options(g('merge-base', a, b)) : []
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
          const spec = simple && specs.find((s) => s.key === key)
          if (spec)
            labels.forEach(
              (v, i) => (labels[i] = spec.choices.find((o) => o.value === v)?.label || v),
            )
          if (labels[0] === labels[1])
            labels.forEach((v, i) => (labels[i] = v + ' (' + (i ? right : left) + ')'))
          conflicts.push({
            id,
            file,
            labels,
            title: spec ? spec.title : key === 'lift' ? 'Jump height' : simple ? key : file,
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
      // Return the exact playtested commit when picking one of two trials again.
      const trials = new Map()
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
        candidate =
          trials.get(tree) ||
          g('commit-tree', tree, '-p', a, '-p', b, '-m', 'Combine ' + left + ' and ' + right)
        trials.set(tree, candidate)
        return {
          sha: candidate,
          game: preview(candidate),
          changes: describeControls(options(candidate), options(g('merge-base', a, b))),
        }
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
  const gitDir = resolve(dir, g('rev-parse', '--git-common-dir'))
  const rootCommit = () =>
    g('rev-list', '--first-parent', '--max-parents=0', 'HEAD').split('\n').at(-1)
  function forkRevision(sha, name) {
    if (!history().some((h) => h.sha === sha)) throw Error('Choose a revision from local history.')
    fresh(name)
    const dest = folder(name)
    mkdirSync(resolve(dest, '..'), { recursive: true })
    g('worktree', 'add', '-b', name, dest, sha)
    return dest
  }
  return {
    gitDir,
    get rootCommit() {
      return rootCommit()
    },
    forkRevision,
    list,
    spawn,
    title,
    head,
    preview,
    branch,
    compare,
    checkout,
    plan,
    pack,
    unpack,
  }
}
