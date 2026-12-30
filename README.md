# Playfork

**Git for games.** An unofficial local tool for people building on [Spawn](https://www.spawn.co/). Independent of Spawn, with no affiliation or endorsement.

One person adds a rainbow trail. Another adds a shield. Both tune the jump. Tap once to feel the difference, pick the jump you like, and play the combination before you keep it.

![Honey Hop running side by side in Playfork, then merging the trail and shield](docs/playfork.gif)

## Play in a minute

You'll need Node.js 22 or newer, npm and Git. From the Playfork folder run

```sh
npm start
```

Open **[127.0.0.1:3000](http://127.0.0.1:3000)**. The first run installs the locked dependencies. No Spawn account, API key or paid model is needed for Honey Hop.

1. Tap **Play both**. Press Space or tap either game to flap. Aim for the stars and avoid the thorns. One tap goes to both games.
2. Click **Merge branches**. Try the high jump and the gentle hop. Each choice lets you play that branch.
3. Click **Preview merge**. Collect stars, then let a thorn hit the bubble. Did you keep all three hearts?
4. **Accept merge** saves a new local branch. Use **Compare with main** to play the original against it.

Try **New branch** to make your own combination. The sample is a real Git repository in `~/.playfork/honey-hop`. Keep it across restarts. Mia and Leo are example authors.

## Work on your own Spawn 7 game

Use a trusted, full Git clone you have permission to edit. Install [Spawn's CLI](https://www.spawn.co/docs/make-a-game-by-yourself) separately and sign in with `spawn login` or use the CLI's supported environment credentials. Run `spawn preview --check` inside the clone once to verify the setup. Use a WebGPU-capable Chrome or Chromium on the same computer as Playfork.

From the Playfork folder, pass the **game clone** as the argument.

```sh
npm start -- /absolute/path/to/my-game
```

| Action | What happens |
| --- | --- |
| New branch | Git creates a branch at a committed revision and checks it out in its own folder. Click the folder icon to copy its path. Edit there with your usual tools and commit. |
| Compare | Select any two local branches. Refresh after committing. Playfork reads committed snapshots and describes changes since their common ancestor. Uncommitted edits stay in your folder. |
| Play side by side | Playfork starts private CLI previews in detached worktrees. Allow two pop-ups or open each separately. Each window takes its own input. The browser decides the final placement. |
| Merge branches | Git combines independent edits. Choose a side for each overlapping section. You can inspect the conflicting text when there is no plain label. |
| Preview merge | The server creates a two-parent commit without advancing a branch. A Spawn clone must pass `spawn preview --check`. Play the candidate and change your choices if needed. |
| Accept merge | A fresh branch points at the reviewed commit. If a parent has moved or the name is taken, saving stops. Neither input branch moves. |

Honey Hop has an instant renderer for synchronized taps and live pictures. It uses the same [game loop and artwork](honey/flight.js) as the [Spawn component](honey/board.js). The fast path checks the two source files and the shape of [tuning.js](honey/tuning.js). Change the source on a Spawn clone and the CLI preview takes over. Honey Hop's checkboxes belong to this game.

**Write notes for players.** Playfork recognizes some common tuning changes, including walk speed, jump height and gravity. A commit message can also include a line like `Player: You can jump again in midair`. Other changes fall back to commit subjects. The pencil edits a note in your browser for that comparison.

**Pictures.** Playfork asks a muted, local Chromium session to capture the private game. Set `PLAYFORK_CHROME` to the executable path if detection fails. If capture fails or returns a solid color, add a PNG, JPEG or WebP from your playtest. That picture stays in memory until you reload. A compile check cannot judge how a game looks or feels.

## Bring a friend's changes

Spawn rejected a non-main ref during testing with “only main is live here.” Both people can start from the same Git history and exchange just the new commits. No extra remote is required.

Your friend commits on a branch named `night`, then runs this inside their game clone.

```sh
git bundle create ../night.bundle main..night
```

After receiving the file, run these commands in your game clone.

```sh
git bundle verify ../night.bundle
git fetch ../night.bundle refs/heads/night:refs/heads/friend/night
```

Refresh Playfork. Pick **friend/night** on one side and your branch on the other. If verification lists missing prerequisites, both clones need the shared base commits first. Review incoming code before running it, just as you would a normal Git contribution.

## How the suggestion works

The default [local model](src/advice.js) is a tiny logistic classifier trained on twelve hand-labeled, synthetic examples. It favors smaller tuning changes, preserving features and avoiding unfinished work. It gives one reason and abstains on ties. It has no gameplay telemetry and makes no claim about which game is more fun.

For code-level conflicts, you can optionally set `PLAYFORK_MODEL` to a model already installed in a local Ollama instance. Playfork sends up to 2,500 characters per side and base to `127.0.0.1:11434` and accepts only an A/B answer and a reason. Errors fall back to the small classifier. Neither path contacts Savi.

## Keep control of your game

- Playfork binds to loopback, checks the request origin and has no push, publish, chat or account creation action. “Local only” describes the branches. The official CLI can send game files to Spawn for compilation and preview. Keep tokens in the CLI's credential store or environment.
- Only use trusted clones. Previewing runs game code. Git hooks are disabled for Playfork's own Git operations. Keep private credentials out of game files and commits.
- One server manages one game and one active merge review. Opening another review replaces the first. Stop with Ctrl+C. Branch folders in `~/.playfork/trees` persist. Use `git worktree list` and, after saving your work, `git worktree remove <path>` to retire one.
- This tool expects modern Git, normal text files and a shared ancestor. Concurrent additions, binary files and delete/edit clashes require a whole-file choice. Resolve complex renames, submodule and symlink conflicts in Git. Git command output is capped at 16 MiB.
- To bring a result into your local main, review it, update your clone and use `git merge --ff-only combined` on a clean main if it can fast-forward. If main has moved, compare and play the new combination first. Shipping remains a separate, deliberate decision.

## Verification and development

```sh
npm test
npm run check
PLAYFORK_CHROME=/usr/bin/chromium npm run browser
```

The tests use temporary Git histories, including a bundle from a second clone. The browser test needs installed dependencies and Chrome or Chromium. It creates a branch, switches conflict choices, plays, accepts, and checks that main stayed unchanged.

See [the verification record](docs/verification.md) for the real Spawn run and outstanding checks. The sample is original. Spawn's engine, starter files, client and assets are excluded. The app uses DM Sans and Space Grotesk via Fontsource, Lucide icons, Playwright Core and pngjs under their respective licenses.

[MIT](LICENSE) · [Spawn agent guide](https://www.spawn.co/llms-full.txt) · [Usage](https://www.spawn.co/usage) · [Terms](https://www.spawn.co/terms-of-service)
