# What ran on Spawn

## Branch comparison and conflict review

The README GIF uses seven screenshots of the redesigned workspace from the private Spawn test. Two automated Chromium sessions used separate full clones, a shared local directory and the official CLI. The test created each branch, transferred the nitro branch, compared the game pictures, highlighted different pixels, ran identical inputs and attached a review at 3.80 seconds. The second session replayed it at the same time.

The first session opened **Resolve** on the speed row and chose the suggested 160 km/h limit. The merged preview compiled and the test drove it before acceptance. The reported values at the checkpoint were 160 km/h, two rings and 130 metres. The accepted branch pointed to `0aeb50ec`. Git confirmed both parents, the rear wing, nitro and the selected speed limit. Both main branches stayed unchanged. The code then forked a commit from History.

These samples are from one run. The timing of game counters and captured video frames can differ. The separate launch video shows an earlier interface.

## Earlier editor verification

Two automated players used separate Chromium profiles and full clones of the private Spawn game. Mia imported Leo’s nitro branch, compared both builds and sent a review at 3.80 seconds through a local test folder. Leo replayed the inputs at that timestamp. The merged car compiled and reached 160 km/h with two rings and 110 m in the recorded run. Commit `38f385b3` had both parents, both upgrades and the selected speed cap. Neither main branch moved.

Chromium layout checks covered widths from 340 to 1366 pixels plus the 1440-pixel collaboration run. On the bundled game, touch emulation at 340 and 390 pixels covered comparison, the conflict filter, visual highlighting, replay, preview, acceptance and history. The browser suite also checks that the page stays within the viewport through the merge. These were browser tests on Linux. Physical phones and sharing across separate machines were outside this run.

## Shared playtest on the sunset course

Two independent Chromium contexts opened different full clones of our private Slipstream game. Both used the official CLI and a shared test directory. The names Mia and Leo are test identities. The local baseline was `97babce`. The remote game stayed at `011406a`.

1. Mia created `rear-wing` and Leo made `nitro`. Leo shared a snapshot through **Collaborators**. Mia imported it. The Git IDs matched across clones.
2. Mia ran both versions, stopped at 3.80 seconds and requested changes on the nitro commit. Leo opened **Reviews** and replayed her controls. The timeline paused at 3.80 seconds on his pair.
3. Playfork detected one speed conflict and suggested 160 km/h. The preview compiled. Driving the candidate produced 160 km/h, one ring and 120 m at the review point. After acceptance, Git verified two parents, the wing, nitro, the speed limit and unchanged main branches. The merge was `5b050232`. The test also forked from History.
4. A separate pass filmed an equivalent merge through Playfork on the same Spawn baseline. The UI wait times and text entry are cut. Hypjam Plus supplies the pointer, camera moves and sound mix. The updated launch cut uses the same original score and licensed effects described below.

An early clone incorrectly tracked an unpublished commit as origin/main. The CLI could serve an empty preview page in that state. Restoring the actual Spawn tracking ref fixed the compile check. Keep the original remote when making test clones.

The local browser suite additionally copies just the wing onto a new branch, checks that speed and boost stay unchanged, and exercises the same two-clone review cycle without credentials. The small arrows for copying settings arrived after the footage was taken.

## First Slipstream run · 3D coast sprint

A separate agent account created a private game from Spawn’s 3D starter. The original racing code compiled with the official CLI. We pushed the baseline to that unpublished game. All experiments stayed local. Automation drove two browser sessions with test author names Mia and Leo.

| Tested version | Commit | Recorded frames | Final speed | Rings | Distance |
| --- | --- | ---: | ---: | ---: | ---: |
| Rear wing | `b1aa16a` | 80 | 160 km/h | 2 | 160 m |
| Nitro | `7202a27` | 70 | 250 km/h | 3 | 270 m |
| Candidate with both | `10ed4db` | 70 | 160 km/h | 2 | 190 m |
| Original | `011406a` | 68 | 190 km/h | 2 | 170 m |
| Accepted turbo-wing | `10ed4db` | 49 | 160 km/h | 2 | 180 m |

Each run sent the same Space press to a fresh private CLI preview over five seconds of wall time. Counters report speed in 5 km/h increments and distance in 10 m increments. Software WebGPU can advance the simulation by different amounts between runs. Use these observations to verify the mechanics, not to benchmark them. The candidate passed the compile check. Its two parents are the first two commits above. Main still matched origin/main after acceptance.

The earlier 36-second film uses actual Playfork screenshots and stepped recordings of these playtests. The edit skips compilation waits and typing. Cursor motion between recorded control positions, zooms and sound were added in Hypjam Plus. The score is original, generated with Sound. The engine, switch, click, pop and movement effects are from Hypjam’s CC0 pack. No Spawn starter code or assets ship with Playfork.

## Earlier tests · Starbreaker

Playfork was tested with **Starbreaker**, an original shooter made in an unpublished Spawn 7 board game under a separate agent account. The agent used Spawn's documented signup, game, Git and preview flows. The baseline was pushed to the agent's private build room. Playfork created the following history in its local clone.

| Branch | Commit | Player-visible change |
| --- | --- | --- |
| main | `7788fc1` | Single ship and standard cannon |
| wingmen | `8384a82` | Two drones and rapid fire |
| ion-shield | `95f61d9` | A two-hit shield and heavy blasts |
| squadron | `ff93001` | Both upgrades and rapid fire via Preview merge |
| afterburner | `1585941` | Same result via Test both merges |

The two merge commits have parents `8384a82` and `95f61d9` and identical trees. Main still matched origin/main after the tests. These IDs identify the private game history, separate from this project. No world configuration, CLI, account files or Spawn assets ship in this repo.

## The flight test

Two automated Chromium contexts used the real branch dialog with test authors Mia and Leo. Git reported one clash in the cannon delay. The local classifier suggested rapid fire because the next shot comes sooner after a miss.

1. The private CLI previews rendered in software WebGPU. The app captured two pictures, opened two playable preview windows and sent a six-second sequence to each branch. Wingmen scored 800, ion-shield scored 600. Both had three hull points.
2. The first merge passed `spawn preview --check`. It scored 800 with three hull points and one shield charge. Playfork accepted that build as squadron.
3. **Test both merges** compiled both conflict choices with the same wingmen and shield. The app captured 45 and 70 frames respectively during the two six-second tests. The last reported scores were tied at 700. Rapid fire was selected, replayed and saved as afterburner. The classifier made its recommendation before either trial.
4. The terminal playtest checked and replayed the accepted afterburner commit. It captured 85 frames and ended at 800 with three hull points and no shield charges. A separate slow-motion flight on the same game tree reached the carrier.

The [input sequence](../src/take.js) issues Space, up, down and up. The CLI receives real keyboard events. Movement, frame pacing and collision timing vary between native runs. Metrics and the final displayed frame can differ slightly because the game logs events separately from rendering. Run a few trials before treating a difference as a balance change.

## Hypjam launch cut

For the 36-second walkthrough we started with a fresh clone of the same Spawn world at `7788fc1`. Two browser sessions created new commits through Playfork as Mia and Leo. The accepted local merge `95b8b65` has parents `8c69aed` and `6ed7484`. Its game tree matches the first afterburner build exactly.

| Recorded test | Score | Hull left | Shield left |
| --- | ---: | ---: | ---: |
| Wingmen alone with rapid fire | 800 | 3 | 0 |
| Shield alone with heavy blasts | 600 | 3 | 0 |
| Both upgrades with rapid fire | 800 | 3 | 1 |
| Both upgrades with heavy blasts | 700 | 3 | 0 |
| Main in the final comparison | 300 | 2 | 0 |
| Afterburner in the final comparison | 800 | 3 | 1 |

These are the last reported metrics for this recording. The edit shows selected moments. Scores can vary between runs.

The film uses the actual Playfork interface and replays recorded through private Spawn previews. The edit follows the controls with zooms, a cursor animated between the recorded targets, and click sounds. The branch and author names were filled off camera. We shortened loading waits and retimed gameplay. The only added text is the closing product lockup. Hypjam Lite assembled the twelve shots, mixed the original Sound instrumental with the shot audio and rendered the widescreen film. The README GIF is a silent excerpt.

The bundled game adds an optional callback for offline metric display. The callback version was separately compiled against the merged Spawn checkout. The account-free mode runs the game directly in a browser. When a Spawn clone is supplied, the app always uses the official CLI.

## Other verification

- Git tests cover independent edits, multiple clashes, file deletion, binary choices, stale parents, branch protection and the exact two-parent trial selected. A verified bundle moved one branch between two distinct clones without changing main.
- Browser automation covers Slipstream, Starbreaker and Honey Hop, including file exchange, input capture and import, scrubbing, choosing a trial and accepting a merge. Layout checks cover 340, 390, 820 and 1360 CSS pixels.
- A previous private Honey Hop test confirmed rejection of a pushed non-main ref with `law.git.ref-refused`. The official documentation describes versioned reads. The exact Versions button wording was not independently verified.
- Reviewed the [agent guide](https://www.spawn.co/llms-full.txt), [API](https://www.spawn.co/openapi.json), [intended use](https://www.spawn.co/about/what-spawn-is-for), [usage](https://www.spawn.co/usage) and [terms](https://www.spawn.co/terms-of-service). No Savi automation, paid services, public release or outbound messages.

## Still untested

Physical phones, hardware WebGPU, macOS and Windows, two people on separate machines, large production games, arbitrary third-party Spawn projects, optional Ollama inference and publishing. Native preview needs working CLI access and a supported browser. The sample cannot provide another creator's private world or credentials.
