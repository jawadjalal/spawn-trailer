#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readPage } from "./src/page.mjs";
import { lines, plan } from "./src/plan.mjs";
import { measure, readSong, render, sheet } from "./src/video.mjs";

const HELP = `spawn-trailer: a trailer for a game, cut from clips its players already recorded

  spawn-trailer <page on spawn.co, or a folder of clips> [options]
  spawn-trailer again <folder>      render once more, after you changed trailer.json

  --song file      a song. Its beat and its drop are found for you
  --drop ms        where the song drops, if it was found wrong
  --bpm number     how fast the song is, if it was found wrong
  --title text     the name at the end
  --words "a|b"    up to three short lines before the drop. --words "" for none
  --line text      the small line under the name
  --skip c2,c5     clips to leave out
  --font file      a .ttf or .otf
  --out folder     where everything goes`;

const say = (s) => console.error(s);
const HERE = dirname(fileURLToPath(import.meta.url));

async function download(url, to) {
  if (existsSync(to)) return;
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  writeFileSync(to, Buffer.from(await r.arrayBuffer()));
}

function film(folder, t) {
  say(`making the film: ${t.shots.length} shots`);
  const ids = new Set(t.shots.flatMap((s) => [s, ...(s.tiles ?? [])]).map((s) => s.source)), clips = t.clips.filter((c) => ids.has(c.id)).map((c) => { const m = measure(c.file); return { id: c.id, file: c.file, audio: m.audio, db: m.db }; });
  const to = join(folder, "trailer.mp4"), done = render(t.shots, clips, { song: t.song, bpm: t.bpm, font: t.font, line: t.line, to });
  say(`${to}\n${done.seconds.toFixed(1)} seconds, and the drop is at ${done.drop.toFixed(1)}`);
}

async function main() {
  const { values: o, positionals: [from, more] } = parseArgs({ allowPositionals: true, options: Object.fromEntries([...["song", "drop", "bpm", "title", "words", "line", "skip", "font", "out"].map((k) => [k, { type: "string" }]), ["help", { type: "boolean" }]]) });
  if (o.help || !from) { console.log(HELP); return from || o.help ? 0 : 2; }
  if (from === "again") { if (!more) throw new Error("again needs the folder"); film(resolve(more), JSON.parse(readFileSync(join(more, "trailer.json"), "utf8"))); return 0; }
  for (const k of ["drop", "bpm"]) if (o[k] !== undefined && !(Number(o[k]) > 0)) throw new Error(`--${k} takes a number`);

  const web = /^https?:\/\//.test(from);
  if (web && !/^https:\/\/(www\.)?spawn\.co\/@/.test(from)) throw new Error("only pages on spawn.co are understood. For any other game, give a folder of clips");
  const folder = resolve(o.out ?? `trailer-${basename(from).replace(/[^\w-]/g, "") || "game"}`), media = join(folder, "clips");
  mkdirSync(media, { recursive: true });
  let page = {}, files;
  if (web) {
    say(`reading ${from}`);
    const r = await fetch(from); if (!r.ok) throw new Error(`the page answered ${r.status}`);
    page = readPage(await r.text());
    say(`${page.clips.length} player clips`);
    if (!page.clips.length) throw new Error("no player clips on that page right now. Record a few yourself, and give their folder");
    files = await Promise.all(page.clips.map(async (u) => { const to = join(media, `${createHash("sha256").update(u).digest("hex").slice(0, 12)}.mp4`); await download(u, to); return to; }));
  } else files = readdirSync(from).filter((f) => /\.(mp4|mov|webm|mkv|m4v)$/i.test(f)).sort().map((f) => resolve(from, f));

  say("looking for the moments");
  const skip = new Set((o.skip ?? "").split(",").filter(Boolean));
  const clips = files.map((file, i) => ({ id: `c${i + 1}`, file, ...measure(file) })).filter((c) => c.rows && c.w > c.h && c.ms > 4000);
  if (clips.length) sheet(clips, join(folder, "clips.jpg"));
  const cast = clips.filter((c) => !skip.has(c.id));
  if (cast.length < 2) throw new Error(`${cast.length} wide clip${cast.length === 1 ? "" : "s"} to cut from, and a trailer needs two at least. Record some, and give their folder`);

  let song = null;
  if (o.song) {
    const heard = readSong(o.song);
    song = { file: resolve(o.song), db: heard.db, bpm: Number(o.bpm ?? heard.bpm), drop: Number(o.drop ?? heard.drop) };
    say(`the song runs at ${song.bpm} and drops at ${(song.drop / 1000).toFixed(1)} s`);
  }
  const bpm = song?.bpm ?? Number(o.bpm ?? 125), title = o.title ?? page.title ?? "";
  const words = o.words !== undefined ? o.words.split("|").map((s) => s.trim()).filter(Boolean).slice(0, 3) : lines(page.headline);
  const shots = plan(cast, { bpm, words, title });
  const t = { from, title, line: o.line ?? (web ? "play it on spawn.co" : ""), bpm, song, font: resolve(o.font ?? join(HERE, "font/DelaGothicOne-Regular.ttf")), clips: cast.map(({ id, file, ms }) => ({ id, file, ms })), shots };
  writeFileSync(join(folder, "trailer.json"), `${JSON.stringify(t, null, 1)}\n`);
  film(folder, t);
  say(`Look at ${join(folder, "clips.jpg")} and watch the film before you post it. To change a shot, edit trailer.json and run: spawn-trailer again ${folder}`);
  return 0;
}
main().then((c) => process.exit(c), (e) => { say(e.message); process.exit(1); });
