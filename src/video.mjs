// Everything that ffmpeg does.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listen, RATE } from "./song.mjs";
import { before } from "./plan.mjs";

const FPS = 30;
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 29 });
  if (r.error?.code === "ENOENT") throw new Error(`${cmd} isn't installed. Get ffmpeg from https://ffmpeg.org`);
  if (r.status !== 0) throw new Error(`${cmd}: ${String(r.stderr).trim().slice(-900)}`);
  return r.stdout;
};
const samples = (file, rate, filter) => {
  const b = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(rate), ...(filter ? ["-af", filter] : []), "-f", "s16le", "-"], { maxBuffer: 1 << 29 }).stdout;
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1)));
};
const db = (pcm) => { let s = 0; for (const v of pcm) s += (v / 32768) ** 2; return pcm.length ? 10 * Math.log10(s / pcm.length + 1e-10) : -100; };

/** Ten times a second: how much of the picture changed, how much is in it, how much of it isn't bare, and how loud it is. */
export function measure(file) {
  const W = 64, H = 36, size = W * H, info = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file]));
  const seen = info.streams.find((s) => s.codec_type === "video"), audio = info.streams.some((s) => s.codec_type === "audio");
  if (!seen) return null;
  const pics = run("ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `fps=10,scale=${W}:${H}`, "-pix_fmt", "gray", "-f", "rawvideo", "-"]);
  const pcm = audio ? samples(file, 8000) : new Int16Array(0), rows = [];
  for (let n = 0; (n + 1) * size <= pics.length; n++) {
    const now = pics.subarray(n * size, (n + 1) * size), was = n ? pics.subarray((n - 1) * size, n * size) : now;
    let full = 0, changed = 0, sum = 0, squares = 0;
    for (let i = 0; i < size; i++) { if (Math.abs(now[i] - was[i]) > 12) changed++; sum += now[i]; squares += now[i] ** 2; if ((i % W < W - 1 && Math.abs(now[i] - now[i + 1]) > 4) || (i < size - W && Math.abs(now[i] - now[i + W]) > 4)) full++; }
    rows.push({ t: n * 100, move: changed / size, full: full / size, detail: Math.sqrt(Math.max(0, squares / size - (sum / size) ** 2)), loud: Math.max(-60, db(pcm.subarray(n * 800, (n + 1) * 800))) });
  }
  return { ms: Math.round(Number(info.format.duration) * 1000), w: seen.width, h: seen.height, audio, db: db(pcm), rows };
}

export const readSong = (file) => ({ ...listen(samples(file, RATE), samples(file, RATE, "lowpass=f=150")), db: db(samples(file, 8000)) });

/** One picture with a row for each clip and a column for each second. */
export function sheet(clips, to) {
  const n = Math.min(30, Math.ceil(Math.max(...clips.map((c) => c.ms)) / 1000));
  run("ffmpeg", ["-v", "error", "-y", ...clips.flatMap((c) => ["-i", c.file]), "-filter_complex", `${clips.map((_, i) => `[${i}:v]fps=1,scale=160:90,setsar=1,tpad=stop_mode=add:stop_duration=${n},trim=end_frame=${n},tile=${n}x1[r${i}]`).join(";")};${clips.length > 1 ? `${clips.map((_, i) => `[r${i}]`).join("")}vstack=inputs=${clips.length}` : "[r0]null"}`, "-frames:v", "1", to]);
}

/** One line, as wide as it fits, in white on black: once for each word, with the words so far, and the same again as the solid side of the letters. */
function letters(text, font, dir, name, { w, h, tall = 0.62, small }) {
  const esc = (p) => p.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
  const draw = (note, size, x, y, more = "") => `drawtext=fontfile='${esc(font)}':textfile='${esc(note)}':expansion=none:fontsize=${size}:fontcolor=white:x=${x}:y=${y}${more}`;
  const said = text.split(/\s+/).map((_, i, all) => { const note = join(dir, `${name}-${i}.txt`); writeFileSync(note, all.slice(0, i + 1).join(" ")); return note; });
  // Written once at 100 to see how much room the line takes, then at the size that fits.
  const pw = Math.max(1200, text.length * 160), ph = 300, pic = run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=black:s=${pw}x${ph}`, "-vf", `${draw(said.at(-1), 100, 100, 100)},format=gray`, "-frames:v", "1", "-f", "rawvideo", "-"]);
  let l = pw, r = 0, t = ph, b = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (pic[y * pw + x] > 100) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r <= l) throw new Error(`the font has no letters for "${text}"`);
  const size = Math.floor(100 * Math.min((w * 0.88) / (r - l), (h * tall) / (b - t)));
  // A long line comes out thin on a wide screen, so it is pulled taller until it holds the frame.
  const high = ((b - t) * size) / 100, pull = Math.max(1, Math.min(2.9, (h * 0.48) / high)), wide = Math.ceil(h / pull / 2) * 2;
  const left = Math.round(w / 2 - ((l + r) / 2 - 100) * (size / 100)), top = Math.round(wide / 2 - ((t + b) / 2 - 100) * (size / 100)), deep = Math.round(w / 64);
  const line = small ? `,drawtext=fontfile='${esc(font)}':text='${small.replace(/[^\w .@/-]/g, "")}':fontsize=${Math.round(h * 0.05)}:fontcolor=white:x=(w-text_w)/2:y=${Math.round(h / 2 + (high * pull) / 2 + h * 0.08)}` : "";
  const picture = (to, what, more = "") => { run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=black:s=${w}x${wide}`, "-vf", `${what},scale=${w}:${h}:flags=lanczos${more}`, "-frames:v", "1", to]); return to; };
  return said.map((note, i) => ({
    face: picture(join(dir, `${name}-${i}.png`), draw(note, size, left, top), i === said.length - 1 ? line : ""),
    side: picture(join(dir, `${name}-${i}-side.png`), Array.from({ length: deep }, (_, k) => draw(note, size, left + k + 1, `${top}+${((k + 1) / pull).toFixed(2)}`)).join(",")),
  }));
}

/** Sets the whole film to -14 LUFS, which is where the big sites play video, with room left at the top. The picture is copied. */
export function level14(from, to) {
  const heard = spawnSync("ffmpeg", ["-hide_banner", "-i", from, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 }).stderr, now = Number(heard.slice(heard.lastIndexOf("Summary:")).match(/I:\s+(-?[\d.]+) LUFS/)?.[1]);
  const gain = now > -60 ? Math.max(-12, Math.min(12, -14 - now)) : 0;
  run("ffmpeg", ["-v", "error", "-y", "-i", from, "-c:v", "copy", "-af", `volume=${gain.toFixed(1)}dB,alimiter=limit=0.8:level=0`, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", to]);
}

/** Makes the film. `song` is { file, bpm, drop, db } or nothing. */
export function render(shots, clips, { song, bpm, font, line, to, w = 1920, h = 1080 }) {
  const dir = mkdtempSync(join(tmpdir(), "game-trailer-")), beat = 60 / bpm, of = new Map(clips.map((c) => [c.id, c]));
  try {
    const inputs = [], graph = []; let count = 0, beats = 0, frame = 0;
    const input = (...args) => { inputs.push(...args); return count++; };
    const level = (c) => Math.max(-20, Math.min(14, (song ? -25 : -18) - c.db));
    /** Eight moments land round the edge, a quarter of a beat apart, each with the sound the game made. The ninth lands in the middle and the camera flies into it. */
    const wall = (s, i, n, frames) => {
      const secs = frames / FPS, step = beat / 4, gap = Math.round(w / 240), tw = 2 * Math.round((w / 3 - gap) / 2), th = 2 * Math.round((h / 3 - gap) / 2), off = secs - beat;
      const push = `(1+2*pow(clip((t-${off})/${beat}\\,0\\,1)\\,3))`, pop = (at) => `(1+0.35*exp(-max(t-${at}\\,0)*16))`;
      const size = (a, b, how = "bicubic") => `scale=w='2*trunc(${a}/2)':h='2*trunc(${b}/2)':eval=frame:flags=${how}`;
      graph.push(`color=0x07070a:s=${w}x${h}:r=${FPS},trim=end_frame=${frames},format=yuv420p[b${i}_0]`);
      const places = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
      s.tiles.forEach((tile, k) => {
        const c = of.get(tile.source); if (!c) throw new Error(`no clip is called ${tile.source}`);
        const at = k * step, m = input("-ss", String(tile.from / 1000), "-t", String(secs - at + 0.2), "-i", c.file), [x, y] = places[k];
        // Cut closer than the full picture, because a tile is small.
        graph.push(`[${m}:v]fps=${FPS},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}*0.7:${h}*0.7,scale=${tw}:${th},setsar=1,setpts=PTS-STARTPTS+${at}/TB,${size(`${tw}*${pop(at)}`, `${th}*${pop(at)}`)}[t${i}_${k}]`);
        graph.push(`[b${i}_${k}][t${i}_${k}]overlay=x='${((x + 0.5) * w) / 3}-overlay_w/2':y='${((y + 0.5) * h) / 3}-overlay_h/2':eval=frame:enable='gte(t,${at})'[b${i}_${k + 1}]`);
        const long = Math.min(beat, secs - at);
        graph.push(c.audio ? `[${m}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,atrim=end=${long},volume=${level(c).toFixed(1)}dB,afade=t=in:d=0.005,afade=t=out:st=${long * 0.4}:d=${long * 0.6},adelay=${Math.round(at * 1000)}:all=1[h${i}_${k}]` : `anullsrc=r=48000:cl=stereo,atrim=end=0.1[h${i}_${k}]`);
      });
      const at = 8 * step, grow = `(${1 / 3}*${push}*${pop(at)})`;
      graph.push(`[b${i}_8]${size(`${w}*${push}`, `${h}*${push}`, "fast_bilinear")},crop=${w}:${h},setsar=1[edge${i}]`);
      // The middle is scaled down from the whole picture and never up, so that it is sharp when it fills the screen.
      graph.push(`[${n}:v]fps=${FPS},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,setpts=PTS-STARTPTS,${size(`${w}*${grow}`, `${h}*${grow}`)}[mid${i}]`);
      graph.push(`[edge${i}][mid${i}]overlay=x='(W-overlay_w)/2':y='(H-overlay_h)/2':eval=frame:enable='gte(t,${at})',trim=end_frame=${frames},format=yuv420p[v${i}]`);
    };
    shots.forEach((s, i) => {
      const c = of.get(s.source); if (!c) throw new Error(`no clip is called ${s.source}`);
      // Lengths are counted in frames from the start of the film, so that the cuts never drift off the beat.
      beats += s.beats; const end = Math.round(beats * beat * FPS), frames = end - frame, secs = frames / FPS; frame = end;
      const n = input("-ss", String(s.from / 1000), "-t", String(secs + 0.2), "-i", c.file);
      const punch = { drop: 0.16, moment: 0.07, quick: 0.05 }[s.part] ?? 0;
      const zoom = (by, speed) => `scale=w='2*trunc(${w}*(1+${by}*exp(-t*${speed}))/2)':h='2*trunc(${h}*(1+${by}*exp(-t*${speed}))/2)':eval=frame,crop=${w}:${h},setsar=1`;
      let v = `[${n}:v]fps=${FPS},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${frames}`;
      if (punch) v += `,${zoom(punch, 9)}`;
      if (s.part === "drop") v += ",fade=t=in:st=0:d=0.16:color=white";
      if (s.words) {
        // The game goes on behind, held back in the dark. The letters have a side, and light only falls on the face. Each word lands by itself.
        const said = letters(s.words, font, dir, `w${i}`, { w, h, small: s.part === "name" ? line : null }), each = Math.max(1, Math.round(Math.min(beat / 2, (secs * 0.5) / said.length) * FPS));
        for (const kind of ["face", "side"]) {
          said.forEach((word, k) => {
            const last = k === said.length - 1, long = last ? frames - each * k : each, m = input("-loop", "1", "-framerate", String(FPS), "-t", String(long / FPS + 0.2), "-i", word[kind]);
            graph.push(`[${m}:v]fps=${FPS},trim=end_frame=${long},setpts=PTS-STARTPTS,${zoom(k ? 0.04 : 0.14, 13)},setsar=1,format=gbrp[${kind}${i}_${k}]`);
          });
          graph.push(`${said.map((_, k) => `[${kind}${i}_${k}]`).join("")}concat=n=${said.length}:v=1:a=0[${kind}${i}]`);
        }
        graph.push(
          `${v},split[f${i}][g${i}]`,
          `[g${i}]gblur=sigma=${w / 320},eq=brightness=-0.12:contrast=0.75:saturation=1.1,format=gbrp,vignette=PI/3.2[back${i}]`,
          `[f${i}]eq=contrast=1.25:saturation=1.9,split[d${i}][e${i}];[d${i}]curves=all='0/0.72 0.4/0.93 1/1',format=gbrp[bright${i}]`,
          `[e${i}]gblur=sigma=${w / 60},curves=all='0/0.03 0.5/0.17 1/0.32',format=gbrp[ink${i}]`,
          `[back${i}][ink${i}][side${i}]maskedmerge[solid${i}]`,
          `[solid${i}][bright${i}][face${i}]maskedmerge,format=yuv420p[v${i}]`,
        );
      } else if (s.tiles) wall(s, i, n, frames);
      else graph.push(`${v},format=yuv420p[v${i}]`);
      const gain = level(c), tail = Math.max(0, secs - 0.02);
      graph.push(c.audio ? `[${n}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,apad,atrim=end=${secs},volume=${gain.toFixed(1)}dB,afade=t=in:d=0.02,afade=t=out:st=${tail}:d=0.02[${s.tiles ? "n" : "a"}${i}]` : `anullsrc=r=48000:cl=stereo,atrim=end=${secs}[${s.tiles ? "n" : "a"}${i}]`);
      if (s.tiles) graph.push(`[n${i}]${s.tiles.map((_, k) => `[h${i}_${k}]`).join("")}amix=inputs=${s.tiles.length + 1}:normalize=0[a${i}]`);
    });
    const length = frame / FPS, hit = before(shots) * beat;
    graph.push(`${shots.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${shots.length}:v=1:a=1[v][game]`);
    if (song) {
      const from = song.drop / 1000 - hit, n = input("-ss", String(Math.max(0, from)), "-i", song.file), gain = (-15 - song.db).toFixed(1), gap = Math.min(beat / 2, 0.25);
      // Muffled until the drop, with a breath of nothing in front of it. That is what makes it land.
      graph.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS${from < 0 ? `,adelay=${Math.round(-from * 1000)}:all=1` : ""},apad,atrim=end=${length},volume=${gain}dB,lowpass=f=500:enable='lt(t,${hit})',volume=0:enable='between(t,${hit - gap},${hit - 0.02})'[song]`, "[game][song]amix=inputs=2:normalize=0[mix]");
    } else graph.push("[game]anull[mix]");
    graph.push(`[mix]afade=t=out:st=${Math.max(0, length - 1.4)}:d=1.4,alimiter=limit=0.88:level=0[a]`);
    run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "14M", "-bufsize", "28M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", String(length), join(dir, "film.mp4")]);
    level14(join(dir, "film.mp4"), to);
    return { seconds: length, drop: hit };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
