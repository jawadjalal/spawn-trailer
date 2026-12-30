// Run one recorded input sequence on a committed Spawn branch, without a UI.
import { readFileSync } from 'node:fs'
import { repository } from '../src/git.js'
import { check, room, withPreview } from '../src/spawn.js'
import { preset, parseTake } from '../src/take.js'
import { record } from '../src/replay.js'

async function run([dir, branch, file]) {
  if (!dir || !branch) throw Error('Usage: npm run playtest -- GAME_FOLDER BRANCH [INPUT_FILE]')
  const repo = repository(dir)
  if (!repo.spawn) throw Error('Use a trusted Spawn game clone with the CLI installed.')
  const sha = repo.head(branch)
  const take = file ? parseTake(readFileSync(file, 'utf8')) : preset(repo.title)
  await check(repo, sha)
  const play = room(repo, sha)
  try {
    const url = await play.ready
    const result = await withPreview(url, (p) => record(p, take.events, take.duration))
    const { frames, stats, duration } = result
    if (!frames.some((f) => f.data !== frames.at(-1).data)) throw Error('Preview stayed still.')
    console.log(
      JSON.stringify({
        branch,
        sha,
        duration,
        frames: frames.length,
        metrics: stats.at(-1)?.values || null,
      }),
    )
  } finally {
    play.close()
  }
}
run(process.argv.slice(2)).catch((e) => {
  console.error(e.message.replace(/sak_\S+|https?:\/\/\S+/g, '[private]').slice(0, 500))
  process.exitCode = 1
})
