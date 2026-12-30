# Playfork

**Play your merge conflicts.** An unofficial, local Git tool for [Spawn](https://www.spawn.co/) game makers. Independent of Spawn. MIT licensed.

Mia adds two wingmen. Leo adds a shield. They both change the gun. Keep both upgrades and fly the same route with each cannon before picking one.

![Playfork testing rapid fire and heavy blasts on the same flight, then saving the merged ship](docs/playfork.gif)

## Fly it now

Install Node.js 22+ with npm and a recent Git. In this folder run

```sh
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The first start installs locked dependencies. **Starbreaker** is included. This mode runs the original game loop in your browser and creates a persistent Git repo in `~/.playfork/starbreaker-lab`. No account, model download or API key required.

1. Press **Space** to launch both ships. Steer with **WASD** or arrows. Hold **Shift** for slow motion. Your ship fires automatically. Stay alive through three waves and the carrier.
2. Click **Run same inputs**. Pause and drag the timeline to a near miss. Watch the hull and shield counters.
3. Click **Merge branches → Test both merges**. Both ships now have drones and a shield. Only the cannon differs.
4. Pick a cannon. **Replay inputs** or fly the merged build yourself. **Accept merge** saves that exact commit under a fresh name. Compare it with main.

Use **New branch** to try your own setup. Or run `npm start -- --honey` for a second game with shared tap controls, Honey Hop.

## Open a real Spawn game

Start from a trusted, full Spawn 7 Git clone you have permission to edit. Install the [official CLI](https://www.spawn.co/docs/make-a-game-by-yourself) separately. Sign in with `spawn login` and run `spawn preview --check` in the game clone. Use a WebGPU-capable Chrome or Chromium on the same machine as Playfork.

From this folder run

```sh
npm start -- /absolute/path/to/my-game
```

The **Spawn preview** indicator means Playfork uses the CLI for this clone. Each preview has a separate, temporary checkout. Your game files may go to Spawn for compilation. Local branches and merges stay on your computer. Playfork has no push or publish action. It never uses Savi.

| Action | What happens |
| --- | --- |
| New branch | Start a local branch from any committed version. Copy its folder path with the folder icon, edit there and commit. Games with annotated controls also support edits directly in Playfork. |
| Compare branches | Pick two branch names. See a picture and what changed since the common ancestor. Refresh after committing. Uncommitted edits stay in your worktree. |
| Play side by side | Allow two pop-ups for private CLI play windows. Each receives its own input. Placement depends on your browser. |
| Run same inputs | Playfork sends the same timed controls to fresh preview sessions, then shows both recordings on one timeline. |
| Merge branches | Git combines independent edits. Choose a side for each clash. For one clash, **Test both merges** builds and plays both possible outcomes. |
| Preview merge | Playfork creates a two-parent commit without moving a branch. Spawn candidates must pass the CLI compile check. You can revise the choices and play again. |
| Accept merge | A new local branch points to the reviewed commit. Saving stops if a parent moved or the name is taken. Main and both input branches stay put. |

**Try Starbreaker in Spawn.** Start from a fresh Spawn 7 board game you control. In a separate branch, copy the three files in [games/starbreaker](games/starbreaker) to the root alongside your own world configuration. Use the board component as the entry point. Commit those files, check the preview and start Playfork on that clone. Create both variants from the *same* committed game. The repository includes only original game source. Obtain the engine, world configuration and starter from Spawn.

## Work with a friend

Start from clones with shared history. Spawn rejected a non-main ref in our test, so Playfork uses ordinary Git bundles.

1. Compare the branch you want to share. Open **Exchange branches** with the two arrows in the header. Save the branch as a `.bundle` file.
2. Review the commits and any private content before sending the file yourself. A bundle includes committed history outside main, including earlier versions of files.
3. Your friend opens the same menu, selects the trusted file, names a new branch and picks **Import and compare**. The importer verifies the bundle and shared ancestry. It accepts a single branch up to 16 MiB and never replaces a branch.

For larger games you can also use Git directly. On the sender's machine run `git bundle create ../night.bundle main..night`. In the recipient's clone run

```sh
git bundle verify ../night.bundle
git fetch ../night.bundle refs/heads/night:refs/heads/friend/night
```

If Git reports missing prerequisites, sync the base history first. Review unfamiliar code outside Playfork before running it. Importing in the app immediately starts comparison previews.

## Share the moment a bug happens

**Record inputs** captures up to eight seconds of keystrokes and pointer actions on its focused pad. Click the pad to start, enter your sequence, then select **Keep take**. The pad records controls without a live game view. The sequence is stored in this browser by game title. Choose **Exchange inputs** inside that dialog to save or load a small JSON file. **Reset to preset** restores the Starbreaker flight, or a Space press for other games.

Replay a saved take from a terminal after installing dependencies.

```sh
npm run --silent playtest -- /path/to/my-game friend/night playfork-inputs.json
```

The command checks the committed version, starts a private Spawn preview, plays the inputs and prints the commit, duration, frame count and last metrics as JSON. Omit the file for the preset. An error exits nonzero. A successful run confirms the preview ran. Assess gameplay separately.

- Inputs support Space, arrow keys, letters, digits, left Shift and normalized pointer coordinates. Imported files are limited to 32 KB, 360 events and 12 seconds.
- Native captures run sequentially to reduce GPU contention. The timeline aligns elapsed time. Frame scheduling, random worlds and input latency can change the result. Repeat each test before drawing conclusions.
- To show counters, log a line such as `console.log('Playfork ' + JSON.stringify({ Score: 100, Hull: 3 }))` when values change. Playfork reads up to six numeric fields per report. Reports and captured frames may arrive a little apart.
- Set `PLAYFORK_CHROME` to your browser executable if detection fails. Linux hosts without a GPU device default to software WebGPU for capture. Override with `PLAYFORK_SOFTWARE_GPU=0` or `1`. If automatic pictures fail, add a playtest image manually. Open the CLI window directly if capture is unsupported.

## Give a mechanic a name

Playfork reads optional annotations from a regular root-level `loadout.js` without executing that file on the server. Put each comment directly above a numeric or boolean field. Give every option a player-facing label. Keep unrelated fields on separate lines with space between them so Git can merge them independently.

```js
export const loadout = {
  // @playfork Main cannon | 150=Rapid fire | 245=Single shot | 480=Heavy blasts
  fireDelay: 245,

  // @playfork Barrier | true=A shield absorbs two hits | false=No shield
  barrier: false,
}
```

Use the values in your game code. Playfork turns those labels into branch controls, comparison notes and conflict choices. See the [working example](games/starbreaker/loadout.js).

For other games, include a line like `Player: You can jump again in midair` in the commit message. Playfork recognizes several common mechanics and falls back to commit subjects. Use the pencil to refine a note for this comparison in your browser. Unrecognized code clashes show the actual competing snippets.

## What makes the suggestion

The [local classifier](src/advice.js) learns from twelve synthetic, hand-labeled examples. It favors smaller tuning changes, retaining features and avoiding unfinished edits. It gives a short reason or abstains on ties. It does not see the playtest results. Judge the feel yourself.

Optionally set `PLAYFORK_MODEL` to an already installed local Ollama model. Playfork sends up to 2,500 characters each from the base and both sides of a conflict to `127.0.0.1:11434`. A failed request falls back to the classifier.

## Boundaries and cleanup

- Use trusted clones only. Game previews execute code. Keep credentials in the official CLI store or environment. Playfork binds to loopback and checks the origin of requests. It disables Git hooks for its own Git operations.
- Each server handles one game, one active merge review and up to three private preview rooms. Stop with Ctrl+C. Use `PORT=3100 npm start` for a different port.
- Branch folders under `~/.playfork/trees` persist. List them with `git worktree list`. After saving work, remove a retired folder with `git worktree remove <path>`.
- Binary, add/add and delete/edit conflicts use whole-file choices. Handle complex renames, submodules and symlinks in Git. Git command output is capped at 16 MiB.
- To adopt a result, update your clean local main and use `git merge --ff-only combined` if it can fast-forward. Replace `combined` with your chosen name. If main moved, compare and replay the new combination first. Shipping is a separate decision.

## Development

```sh
npm test
npm run check
PLAYFORK_CHROME=/usr/bin/chromium npm run browser
```

The browser suite needs installed dependencies and Chrome or Chromium. Tests use temporary repos. See the [verification record](docs/verification.md) for the real Spawn run, how the footage was made and what's untested.

[MIT](LICENSE) · [Spawn agent guide](https://www.spawn.co/llms-full.txt) · [Usage](https://www.spawn.co/usage) · [Terms](https://www.spawn.co/terms-of-service)

DM Sans and Space Grotesk via Fontsource, Lucide, Playwright Core and pngjs retain their respective licenses.
