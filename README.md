# Spawn Load Lab

How much sooner could the next game preview move if the browser reused the parts of the page it already had?

I built a local loader and tested it with saved, signed-out pages from [Spawn](https://spawn.co). The simplest change worth testing is to let muted autoplay begin without waiting for a poster to finish downloading. In eight alternating pairs on Leccy Life London, that changed the median from **864 to 654 ms** with the page and video held constant.

This is an independent experiment. I have no access to Spawn's internal code or traffic. The clock measures the first video frame submitted for composition in Chromium. Playing a game, accepting input and rendering at a stable frame rate are separate problems.

## Try it

With Node 22 or newer, run `npm test` from the project root. No npm install is needed. This tests the decoder and recomputes the published results from the [recorded measurements](evidence/).

To build and verify a fresh set of pages, add Python 3.12 and Brotli.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 -m unittest
npm run demo
```

The demo generates its own inputs offline. Python builds a shared pack and patches. JavaScript reconstructs all 13 pages and compares every byte against the full responses, then checks the repeat visits. One page deliberately shares almost nothing. Its patch can be larger than the full page.

For a side-by-side **synthetic replay**, install FFmpeg with libx264 and libaom-av1, then run `npm run replay` and open the printed loopback URL in Chromium. Click **Switch games**, change samples, then go back. Reload the tab to clear the session. The test pattern is generated locally. Its timings will differ from the historical runs.

## Results on saved public samples

The test starts after OFFPULSE loads. Both lanes start together and each response is paced at 125,000 bytes per second. Five pairs per game were run in fresh page sessions, alternating lane invocation order. The baseline loads HTML, then a JPEG, then H.264. The prototype loads a patch and starts AV1 immediately. All 15 pairs favored the prototype in this setup.

| Next game | Baseline median | Prototype median | Median paired saving |
| --- | ---: | ---: | ---: |
| [Leccy Life London](https://www.spawn.co/@wifi/leccy-life-london) | 1,924 ms | 677 ms | 1,271 ms |
| [Breakaway Flight Lab](https://www.spawn.co/@rainbowsix/breakaway-flight-lab) | 1,944 ms | 646 ms | 1,298 ms |
| [earth (modded)](https://www.spawn.co/@spawn/earth-modded) | 2,161 ms | 790 ms | 1,371 ms |

Each saving is computed within a pair before taking the median. The [separate screen recording log](evidence/record-fast.json) has a London run of 2,027 → 734 ms. Those two clocks explain the 1.3 second example. They are excluded from the table.

| Change | Observed result | Important limit |
| --- | --- | --- |
| Ship a map of reusable spans inside the first page | Two setup requests became one | The seed still costs 286 bytes more than plain HTML, plus decoder code |
| Send just the changes on a switch | 1,451,227 → 124,112 bytes across 12 held-out pages | Warm HTML bodies only, excluding setup, headers and media |
| Share an in-flight request | Three readers, one 11,037-byte patch | Identical page and session only |
| Keep recently decoded pages | Zero additional HTML bytes on returning to London | 60 second lifetime, 2 MiB page budget, 461,997-byte shared pack held separately |
| Serve AVIF posters and AV1 previews with fallbacks | Smaller files in the sampled encodes | Device support, decode cost and visual quality vary |
| Skip the poster wait on autoplay | 210 ms lower median in the separate London control | A blank area can remain until playback begins |

[Raw pairs](evidence/measure-fast.json) · [Ranges](evidence/fast-report.json) · [Page sizes](evidence/pages.json) · [Cache trace](evidence/returns.json) · [Poster control](evidence/controls.json) · [Methods](METHODS.md)

## Where I would start at Spawn

1. Trace a real switch from click to first preview and first accepted input. Check if HTML is even on the critical path. A client-side route may already reuse the page shell.
2. If the preview waits for the poster, test starting video immediately while keeping a lightweight placeholder. Respect reduced motion, data saver and autoplay restrictions. Track abandonment, stalls and wasted bytes alongside first frame.
3. Compare against ordinary browser caching, immutable shared bundles and overlapping requests. Test the custom patch format only if duplicate HTML still dominates. Include cold visits and low-end phones.

The baseline deliberately serializes downloads. A production client that starts fetching video earlier can see a much smaller benefit. These numbers cannot predict live performance or conversion.

## Source map

- [shellpack.py](shellpack.py) and [seed.py](seed.py) find shared bytes offline and build the response bodies.
- [runtime.js](runtime.js) checks the pack and reconstructed bytes. [boost.js](boost.js) handles a single build session, coalescing, eviction and fallback.
- [replay.py](replay.py), [race.js](race.js) and [trial.cjs](trial.cjs) serve and measure paired previews locally.
- [controls.cjs](controls.cjs) and [returns.cjs](returns.cjs) isolate poster, concurrency and return behavior.

Only use audited, immutable public fixtures. Never share user-specific responses, tokens or cookies. Instantiate a new session on build or identity changes. Treat the returned bytes as read-only. The replay compares them without executing captured code.

[MIT](LICENSE) covers the original code and documentation. This project is independent of Spawn. No third-party pages, game footage, fonts or logos are bundled.
