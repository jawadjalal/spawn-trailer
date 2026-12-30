# What ran on Spawn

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

## Footage

The launch edits use real Playfork interactions, frames from the app's replay timeline and gameplay recorded from the official private previews. Native flight shots include the game's Shift slow-motion mode retimed in the edit. Captions, crops, cuts, click highlights, the end card and sound were added in post. Waiting for compilation and capture was cut. The edits are 30 seconds each, 30 fps, H.264/AAC, 1920 × 1080 and 1080 × 1920. The instrumental was generated for the video with Sound. Short effects were synthesized separately. The README GIF is a silent excerpt.

The bundled game adds an optional callback for offline metric display. The callback version was separately compiled against the merged Spawn checkout. The account-free mode runs the game directly in a browser. When a Spawn clone is supplied, the app always uses the official CLI.

## Other verification

- Git tests cover independent edits, multiple clashes, file deletion, binary choices, stale parents, branch protection and the exact two-parent trial selected. A verified bundle moved one branch between two distinct clones without changing main.
- Browser automation covers Starbreaker and Honey Hop, including file exchange, input capture and import, scrubbing, choosing a trial and accepting a merge. Layout checks cover 340, 390, 820 and 1360 CSS pixels.
- A previous private Honey Hop test confirmed rejection of a pushed non-main ref with `law.git.ref-refused`. The official documentation describes versioned reads. The exact Versions button wording was not independently verified.
- Reviewed the [agent guide](https://www.spawn.co/llms-full.txt), [API](https://www.spawn.co/openapi.json), [intended use](https://www.spawn.co/about/what-spawn-is-for), [usage](https://www.spawn.co/usage) and [terms](https://www.spawn.co/terms-of-service). No Savi automation, paid services, public release or outbound messages.

## Still untested

Physical phones, hardware WebGPU, macOS and Windows, two people on separate machines, large production games, arbitrary third-party Spawn projects, optional Ollama inference and publishing. Native preview needs working CLI access and a supported browser. The sample cannot provide another creator's private world or credentials.
