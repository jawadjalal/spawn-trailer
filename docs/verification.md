# Verification record

This is a record of one run. The game commits below belong to the private test clone and are separate from this repository.

## Real game

Created Honey Hop in a new, unlinked Spawn agent account with the documented signup and game APIs. The world reported engine core 2. Replaced the board game logic with the original source in this project. The baseline landed in the unpublished build room. Spawn rejected an unchanged non-main ref with `law.git.ref-refused`. No publish request was made.

| Game branch | Short commit | Behavior |
| --- | --- | --- |
| main | `9cc78db` | Classic hop, three hearts |
| rainbow-dash | `be5ef3b` | Rainbow trail and higher jump |
| bubble-guard | `5e8a03d` | Bubble shield and gentler hop |
| combined | `af670f9` | Trail, shield and gentle hop |

Two Playwright browser contexts supplied the example authors. The branch edits, merge conflict, choices, compilation, preview and acceptance were real. Git recorded both parents. Main was still at the baseline afterward.

The Playfork recording shows the shared game renderer playing the merged candidate. The shield absorbs a thorn and the player reaches six stars with three hearts. Both video exports use original instrumental audio generated with Sound. The frames were captured from the app, cropped, captioned and timed for a 36-second edit.

## Separate checks

- Spawn's CLI compiled the baseline, the two sample branch variants and the combined game. A private preview of the combined commit received keyboard input. A second run with temporary logging registered 15 flaps and seven stars. The game drew a 960 × 600 surface with both features enabled. The temporary logs were removed.
- In this cloud setup, headless Chromium with software WebGPU returned a solid-color page screenshot for the local preview, even for the unchanged starter. The engine reported a draw and game logic ran. Final on-screen appearance in a native Spawn session remains unverified. The video uses the Playfork renderer.
- Changing game source in another local branch exercised the generic preview path. The app produced two distinct loopback URLs, opened two windows and saved a browser-local playtest note. The UI falls back to a manual picture if automatic capture fails.
- Tested the sample in Chromium at widths of 340, 390, 820 and 1360 CSS pixels. Verified same-file edits, multiple clashes, stale parents, branch protection, binary/deletion choices, local suggestions, plain-language summaries, gameplay and exchange by Git bundle.
- Reviewed the [agent guide](https://www.spawn.co/llms-full.txt), [API](https://www.spawn.co/openapi.json), [intended use](https://www.spawn.co/about/what-spawn-is-for), [usage](https://www.spawn.co/usage) and [terms](https://www.spawn.co/terms-of-service). The API describes versioned reads. The exact Versions button label was not independently verified.

## Unverified

Two human collaborators on separate machines, physical phones, hardware WebGPU, successful automatic screenshots of other Spawn games, arbitrary third-party game compatibility, the optional Ollama integration and publishing. No call to Savi, paid generation on Spawn, message or public post was made.
