# Measurement notes

The numeric archive records one local experiment. All timing values are milliseconds. Fixture IDs m05, m08 and m14 stand for Leccy Life London, Breakaway Flight Lab and earth (modded). The signed-out source pages and media are excluded, so a fresh clone can check the calculations and run synthetic inputs. It cannot reproduce the original network bodies.

## Page transfer

The calibration pages were OFFPULSE, Aftershock and Windowlight. The encoder finds exact common spans of at least 512 bytes, indexes their contents and builds a patch from literals and copies. Both the original and the patch use Brotli quality 11. [pages.json](evidence/pages.json) includes the earlier OFFPULSE patch for reference. The current loader starts with the self-contained seed in [audit-fast.json](evidence/audit-fast.json). Only the other twelve pages count toward the warm total.

The original OFFPULSE page was 126,520 bytes compressed. The earlier split setup used 127,535 bytes. The new seed took 126,806 bytes. At measurement time the Brotli-compressed JS files added about 2 kB. Formatting and harness changes in this distribution can change that estimate. The game switch timer excludes startup. Cold visits can cost more.

Bounds checks and digests detect corrupt data. They do not authenticate an untrusted server. The experiment uses public fixtures with no personalization. Keep the server on loopback. In production, authorize immutable data explicitly and use secure transport. Prefer full responses when a patch is larger or a build changes.

## Playback

The harness checks both lanes reconstruct identical page bytes, never inserts that HTML into the DOM, and times the first requestVideoFrameCallback. Each browser video contains 90 frames over three seconds at 854 × 480 in the historical trials. No live game runtime runs. Loopback pacing applies per response and does not simulate round trips, radio startup, packet loss, CDN behavior or a shared connection. The main study used Chromium 156.0.8078.79. Five samples per title are too few for tail latency estimates.

| Mode | Baseline | Prototype | Archived pairs per title |
| --- | --- | --- | ---: |
| [fast](evidence/measure-fast.json) | Full HTML, JPEG, H.264 | Patch, no poster, AV1 | 5 |
| [html](evidence/measure-html.json) | Full HTML, JPEG, H.264 | Patch, JPEG, H.264 | 3 |
| [image](evidence/measure-image.json) | Full HTML, JPEG, H.264 | Patch, AVIF, H.264 | 3 |
| [combined](evidence/measure-combined.json) | Full HTML, JPEG, H.264 | Patch, AVIF, AV1 | 5 |
| [direct](evidence/measure-direct.json) | Full HTML, no poster, H.264 | Patch, no poster, AV1 | 3 |

Only fast uses the new single-response seed and page cache. It reloads the document between measured switches to exclude repeat hits. The separate poster control uses the older shared loader and the same AV1 stream on both sides. It alternates order for eight pairs. The median of the fourth and fifth ordered times gives each reported value. Caching, request coalescing, transcoding and the poster control are different experiments. Their savings do not add together.

## Run browser tests on generated fixtures

After completing the README setup, install FFmpeg, a local Chromium and Playwright for Node. Set CHROME to your Chromium executable if it differs from /usr/bin/chromium. Run from the repository root.

```sh
npm install --no-save --package-lock=false playwright
python3 demo.py --build
node trial.cjs out/pack probe out fast
node trial.cjs out/pack measure out fast
node controls.cjs out/pack
node returns.cjs out/pack
```

The first command may access the package registry. The demo and replay themselves work offline. The build writes to a fresh out/pack, and the trial saves data in out. The last two scripts write controls.json and returns.json at the root. None of these commands overwrite evidence/. The generated test pattern uses 640 × 360 video with a JPEG and an AVIF still. Its three menu options have different HTML payloads and the same stream, so any media differences between titles in the original archive do not apply.

The browser needs support for both codecs to compare AV1 against H.264. The UI reports the actual format chosen. The demo can fall back to H.264. A successful requestVideoFrameCallback indicates a frame submitted for composition, which can precede physical display.
