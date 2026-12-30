# Playfork

**Play your merge conflicts.** An unofficial, local Git tool for [Spawn](https://www.spawn.co/) game makers. Independent of Spawn. MIT licensed.

Two people tune the same car. Mia gives it a rear wing and caps it at 160 km/h. Leo adds nitro and pushes it to 250. **Race both builds, then try both speed limits with both upgrades installed.** Save the one that feels right.

![Slipstream in Playfork, from split branches to a playable merge](docs/playfork.gif)

## Race it now

With Node.js 22+, npm and a recent Git, run

```sh
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). First start installs the locked dependencies and makes a persistent local repo at `~/.playfork/slipstream`. The included game uses the same racing code as our Spawn test, with a local canvas in place of the Spawn runtime. No sign-in, key or model download.

1. Press **Space** to race both cars. Steer with **A/D**, arrows or a drag. Grab rings and avoid the shoulders. Hold **Shift** to slow down.
2. Choose **Run same inputs** and scrub to a gate. Look at the distance, speed and rings for each car.
3. Open **Merge → Test both merges**. Both cars have the wing and nitro. Only the speed limit differs.
4. Choose a setup, play the result and **Accept merge**. A new branch keeps that exact commit. Compare it with main.

### See where two versions diverge

Follow the lines from the shared commit to **A** and **B**. Select the commit above the games to open it in History. Use the moon or sun to switch themes. Playfork remembers your choice in this browser.

**Gameplay changes** lines up both versions against their common base. A car that went from 190 to 160 km/h shows −30, while the other shows +60. Select the amber conflict count to isolate settings where the two authors made different choices. On a wider screen, **Keep A** and **Keep B** identify the only side that changed a setting. Use **Resolve** to jump to a choice. **Merge** also checks Git conflicts in code and files that have no gameplay labels.

**Highlight differences** dims matching pixels in both pictures. Try it before the race to spot the wing and exhaust. The comparison runs in your browser and filters out small variations. Animation and camera motion can still light up.

**Run same inputs** plots the counters both games report. Pick a counter and drag across the plot to pause both versions at once. The gap shows how far apart the readings are at that instant. Leave a review with the controls attached so a teammate can replay the same moment.

[Design references and how to read the comparison](docs/design.md)

### Find a branch

Open the command menu with **Ctrl K** or **⌘ K** to switch branches or start an action. Type **/** to search by branch or latest author. Select a contributor to filter, then select again to clear. Choose where a branch plays with **Left** or **Right**. The swap icon flips the pair. Drag the **Overlay comparison** slider to compare the same view across two builds. Switch to the overlay before running a playtest to scrub both versions together.

Want only the wing? Next to the branch under **Gameplay changes**, use the arrow to **Copy settings**. Select the wing and **Fork and compare**. You get a new branch based on the other car with only that setting transferred. This works for compatible annotated settings. Use Merge for code and file changes.

Use **Recent commits** to jump to a change. In **History**, **Fork** gives any listed commit a new branch and worktree. You can experiment with yesterday’s handling while keeping today’s progress.

Follow the lines from left to right. Select a branch to put it on the **Left** or **Right**, or **Fork** it. A dotted join shows what you're about to merge. It becomes solid when the new branch exists. Each join comes from actual Git parent IDs.

The graph groups branches sharing a commit and condenses straight stretches into commit counts. It loads up to 160 recent commits plus all local branch tips. Older tips may appear detached. Hover over a node for its ID. Scroll for more history. The branch selectors also work on small screens.

Try `npm start -- --starbreaker` for a space shooter or `npm start -- --honey` for a one-button game.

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

### Run Slipstream on Spawn

Use a fresh **unpublished** game you control. Our test started with Spawn's 3D starter. Keep the platform configuration and agent instructions in the private clone. In an isolated branch, replace the starter gameplay components with the three original files in [games/slipstream](games/slipstream). Set `world.yml` to `tools: []` and use this `you.yml`

```yaml
you:
  per: player
  board: {}
```

Remove unused starter scripts and entities from that branch. Commit the baseline and run `spawn preview --check`. Start Playfork on that clone, then create both branches from the same baseline. **Rear wing** and **Nitro** are independent. Pick a different top speed on each branch to make a clash.

Slipstream projects a 3D road, scenery and car mesh into a canvas texture with a chase camera. It uses its own driving model. The Spawn adapter handles input, timing and display. See [the private playtest results](docs/verification.md).

**Try Starbreaker in Spawn.** Start from a fresh Spawn 7 board game you control. In a separate branch, copy the three files in [games/starbreaker](games/starbreaker) to the root alongside your own world configuration. Use the board component as the entry point. Commit those files, check the preview and start Playfork on that clone. Create both variants from the *same* committed game. The repository includes only original game source. Obtain the engine, world configuration and starter from Spawn.

## Work with a friend

Start from two full clones with shared Git history. Independently created samples can have different roots. Spawn rejected a non-main ref in our test. Playfork exchanges standard Git bundles and supports two ways to share.

### Shared playtests

Choose a trusted folder **outside the repo** that both collaborators can read and write. A mounted share or synced folder works if it preserves the files. Start each clone with its own local paths.

```sh
PLAYFORK_TEAM=/path/to/team-folder npm start -- /path/to/game
```

1. Create a branch and commit your edits. In **Team**, select that branch and **Share to team folder**. This copies its history outside main. Check the whole history for private files first.
2. In the other clone, open **Team → Incoming branches → Review**. Check the sender and commit. Import trusted code only. Pick a fresh name. Playfork checks the snapshot against the advertised commit and your local history.
3. Compare your branch with theirs and **Run same inputs**. Pause at the moment you want to discuss. Use the comment icon by a branch under **Gameplay changes**. Leave a note, approve or request changes. You can uncheck the controls attachment.
4. Open **Reviews** in the first clone. Select **Replay** to run those inputs on the compared versions and pause at the saved time. If you see **Compare**, load that revision first. A review follows its commit even if your teammate renames the branch.

The shared folder holds Git bundles, author names, reviews and optional input events. It has no account service, signed identities or permissions of its own. Anyone with write access can change its contents. Trust the people and the storage. Playfork checks for new items every 15 seconds while visible. Reopen Reviews for the latest list. Network and sync delays vary. Approvals are advisory.

Without `PLAYFORK_TEAM`, reviews stay in the repository’s Git directory under `playfork/`. The team folder uses `playfork-v1/<root commit>/` so related clones can find one another. No screenshots or input recordings are shared automatically.

### Exchange a file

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

The [local classifier](src/advice.js) learns from twelve synthetic, hand-labeled examples. It favors smaller tuning changes, retaining features and avoiding unfinished edits. The explanation comes from short templates for recognized mechanics. The model abstains on ties. It does not see the playtest results. Judge the feel yourself.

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

The browser suite needs installed dependencies and Chrome or Chromium. It includes a two-clone test for importing a branch, reproducing a review at 3.80 seconds, saving a two-parent merge and forking history. Tests use temporary repos. See the [verification record](docs/verification.md) for the real Spawn run, how the footage was made and what's untested.

[MIT](LICENSE) · [Spawn agent guide](https://www.spawn.co/llms-full.txt) · [Usage](https://www.spawn.co/usage) · [Terms](https://www.spawn.co/terms-of-service)

DM Sans and Space Grotesk via Fontsource, Lucide, Playwright Core and pngjs retain their respective licenses.
