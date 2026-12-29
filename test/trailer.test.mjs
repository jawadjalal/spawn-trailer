import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readPage } from "../src/page.mjs";
import { before, lines, momentOf, plan, WALL } from "../src/plan.mjs";
import { listen, RATE } from "../src/song.mjs";

const clip = (id, peak, ms = 18000) => ({ id, ms, rows: Array.from({ length: ms / 100 }, (_, i) => ({ t: i * 100, move: 0.1 + (Math.abs(i * 100 - peak) < 500 ? 0.6 : 0), detail: 40, loud: Math.abs(i * 100 - peak) < 500 ? -10 : -30 })) });

test("a page gives its name, its line and the full-size clips, without the upright ones", () => {
  const url = "https://spawnfile.io/dev/moment-films/";
  const page = readPage(`<meta property="og:title" content="Bell &amp; Sea on Spawn"/><i>\\"headline\\":\\"A BELL RINGS. THE SEA LISTENS.\\"</i>${url}aa-phone.mp4 ${url}aa-phone.mp4 ${url}bb-turned-phone.mp4 ${url}cc.mp4`);
  assert.deepEqual(page, { title: "Bell & Sea", headline: "A BELL RINGS. THE SEA LISTENS.", clips: [`${url}aa.mp4`, `${url}cc.mp4`] });
  assert.deepEqual(readPage("<html></html>"), { title: null, headline: null, clips: [] });
});

test("lines that are too long to fill a screen are left out", () => {
  assert.deepEqual(lines("A BELL RINGS. THE SEA LISTENS."), ["A BELL RINGS", "THE SEA LISTENS"]);
  assert.deepEqual(lines("You mine a dying star with copper instruments."), []);
  assert.deepEqual(lines(null), []);
});

test("the moment is where the clip gets loud and busy", () => {
  assert.ok(Math.abs(momentOf(clip("a", 10000).rows, 18000) - 10000) <= 500);
  assert.ok(Math.abs(momentOf(clip("a", 3000, 9000).rows, 9000) - 3000) <= 500);
});

test("the run up goes straight into the moment on the drop, and no footage is seen twice", () => {
  for (const n of [2, 3, 7]) for (const words of [[], ["ONE"], ["ONE", "TWO", "THREE"]]) {
    const bpm = 130, beat = 60000 / bpm, clips = Array.from({ length: n }, (_, i) => clip(`c${i}`, 10000 + i * 100)), shots = plan(clips, { bpm, words, title: "GAME" });
    const at = shots.findIndex((s) => s.part === "drop"), up = shots[at - 1];
    assert.equal(up.source, shots[at].source);
    assert.ok(Math.abs(up.from + up.beats * beat - shots[at].from) <= 1);
    assert.ok(before(shots) >= 5);
    assert.equal(shots.at(-1).words, "GAME");
    for (const s of shots) { assert.ok(s.from >= 0); assert.ok(s.from + s.beats * beat <= 18000); }
    for (const [i, a] of shots.entries()) for (const b of shots.slice(i + 1)) if (a.source === b.source) assert.ok(a.from + a.beats * beat <= b.from + 2 || b.from + b.beats * beat <= a.from + 2, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
  }
  assert.throws(() => plan([]), /no clips/);
});

test("three clips or more get a wall of nine, and the ninth plays on when the wall is gone", () => {
  const bpm = 125, beat = 60000 / bpm, of = (n) => plan(Array.from({ length: n }, (_, i) => clip(`c${i}`, 10000 + i * 100)), { bpm, title: "GAME" });
  assert.ok(!of(2).some((s) => s.tiles));
  for (const n of [3, 5, 7]) {
    const shots = of(n), at = shots.findIndex((s) => s.tiles), wall = shots[at], next = shots[at + 1];
    assert.equal(wall.beats, WALL); assert.equal(wall.tiles.length, 8);
    assert.equal(next.source, wall.source);
    assert.ok(Math.abs(wall.from + WALL * beat - next.from) <= 1);
    for (const t of wall.tiles) assert.ok(t.from >= 0 && t.from + WALL * beat <= 18000);
    assert.equal(new Set(wall.tiles.map((t) => `${t.source} ${t.from}`)).size, 8);
  }
});

test("the beat and the drop of a made-up song", () => {
  const bpm = 140, beat = (60 / bpm) * RATE, n = Math.round(beat * 96), full = new Int16Array(n), low = new Int16Array(n);
  for (let b = 0; b < 96; b++) for (let i = 0; i < RATE * 0.12; i++) { const at = Math.round(b * beat) + i; if (at < n) { const v = Math.sin((i / RATE) * 2 * Math.PI * 60) * Math.exp(-i / 500) * (b < 32 ? 1500 : 20000); full[at] = v; low[at] = v; } }
  const heard = listen(full, low);
  assert.ok(Math.abs(heard.bpm - bpm) < 0.3, String(heard.bpm));
  assert.ok(Math.abs(heard.drop - (32 * 60000) / bpm) < 60, String(heard.drop));
});

test("a folder of clips becomes a film, and a changed plan becomes another", { skip: spawnSync("ffmpeg", ["-version"]).error && "ffmpeg isn't installed" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "spawn-trailer-test-")), cli = join(import.meta.dirname, "../cli.mjs"), out = join(dir, "out");
  try {
    for (const [i, hz] of [300, 500, 700].entries()) assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=18", "-f", "lavfi", "-i", `sine=${hz}:d=18`, "-pix_fmt", "yuv420p", join(dir, `${i}.mp4`)]).status, 0);
    const made = spawnSync(process.execPath, [cli, dir, "--title", "It's 100% fun: go", "--line", "play it", "--out", out], { encoding: "utf8" });
    assert.equal(made.status, 0, made.stderr);
    for (const f of ["trailer.mp4", "trailer.json", "clips.jpg"]) assert.ok(existsSync(join(out, f)), f);
    const t = JSON.parse(readFileSync(join(out, "trailer.json"), "utf8")), long = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(out, "trailer.mp4")], { encoding: "utf8" }).stdout);
    assert.ok(Math.abs(long - (t.shots.reduce((n, s) => n + s.beats, 0) * 60) / t.bpm) < 0.1);
    const heard = spawnSync("ffmpeg", ["-i", join(out, "trailer.mp4"), "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    assert.ok(Math.abs(Number(heard.slice(heard.lastIndexOf("Summary:")).match(/I:\s+(-?[\d.]+) LUFS/)[1]) + 14) < 1.5);
    assert.equal(spawnSync(process.execPath, [cli, "again", out]).status, 0);
    assert.match(spawnSync(process.execPath, [cli, dir, "--skip", "c1,c2", "--out", out], { encoding: "utf8" }).stderr, /needs two/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
