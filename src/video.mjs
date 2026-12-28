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

/** Ten times a second: how much of the picture changed, how much is in it, and how loud it is. */
export function measure(file) {
  const W = 64, H = 36, size = W * H, info = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file]));
  const seen = info.streams.find((s) => s.codec_type === "video"), audio = info.streams.some((s) => s.codec_type === "audio");
  if (!seen) return null;
  const pics = run("ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `fps=10,scale=${W}:${H}`, "-pix_fmt", "gray", "-f", "rawvideo", "-"]);
  const pcm = audio ? samples(file, 8000) : new Int16Array(0), rows = [];
  for (let n = 0; (n + 1) * size <= pics.length; n++) {
    const now = pics.subarray(n * size, (n + 1) * size), was = n ? pics.subarray((n - 1) * size, n * size) : now;
    let changed = 0, sum = 0, squares = 0;
    for (let i = 0; i < size; i++) { if (Math.abs(now[i] - was[i]) > 12) changed++; sum += now[i]; squares += now[i] ** 2; }
    rows.push({ t: n * 100, move: changed / size, detail: Math.sqrt(Math.max(0, squares / size - (sum / size) ** 2)), loud: Math.max(-60, db(pcm.subarray(n * 800, (n + 1) * 800))) });
  }
  return { ms: Math.round(Number(info.format.duration) * 1000), w: seen.width, h: seen.height, audio, db: db(pcm), rows };
}

export const readSong = (file) => ({ ...listen(samples(file, RATE), samples(file, RATE, "lowpass=f=150")), db: db(samples(file, 8000)) });

/** One picture with a row for each clip and a column for each second. */
export function sheet(clips, to) {
  const n = Math.min(30, Math.ceil(Math.max(...clips.map((c) => c.ms)) / 1000));
  run("ffmpeg", ["-v", "error", "-y", ...clips.flatMap((c) => ["-i", c.file]), "-filter_complex", `${clips.map((_, i) => `[${i}:v]fps=1,scale=160:90,setsar=1,tpad=stop_mode=add:stop_duration=${n},trim=end_frame=${n},tile=${n}x1[r${i}]`).join(";")};${clips.length > 1 ? `${clips.map((_, i) => `[r${i}]`).join("")}vstack=inputs=${clips.length}` : "[r0]null"}`, "-frames:v", "1", to]);
}

/** White letters on black, one line, as wide as they fit. */
function letters(text, font, dir, name, { w, h, tall = 0.62, small }) {
  const note = join(dir, `${name}.txt`), png = join(dir, `${name}.png`); writeFileSync(note, text);
  const esc = (p) => p.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'"), draw = (size, y) => `drawtext=fontfile='${esc(font)}':textfile='${esc(note)}':expansion=none:fontsize=${size}:fontcolor=white:x=(w-text_w)/2:y=${y}`;
  // Written once at 100 to see how much room the word takes, then at the size that fits.
  const pw = Math.max(1200, text.length * 160), ph = 300, pic = run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=black:s=${pw}x${ph}`, "-vf", `${draw(100, 100)},format=gray`, "-frames:v", "1", "-f", "rawvideo", "-"]);
  let l = pw, r = 0, t = ph, b = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (pic[y * pw + x] > 100) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r <= l) throw new Error(`the font has no letters for "${text}"`);
  const size = Math.floor(100 * Math.min((w * 0.94) / (r - l), (h * tall) / (b - t))), middle = ((t + b) / 2 - 100) * (size / 100);
  // A long line comes out thin on a wide screen, so it is pulled taller until it holds the frame.
  const high = ((b - t) * size) / 100, pull = Math.max(1, Math.min(2.6, (h * 0.4) / high)), wide = Math.ceil(h / pull / 2) * 2;
  const line = small ? `,drawtext=fontfile='${esc(font)}':text='${small.replace(/[^\w .@/-]/g, "")}':fontsize=${Math.round(h * 0.05)}:fontcolor=white:x=(w-text_w)/2:y=${Math.round(h / 2 + (high * pull) / 2 + h * 0.08)}` : "";
  run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=black:s=${w}x${wide}`, "-vf", `${draw(size, Math.round(wide / 2 - middle))},scale=${w}:${h}:flags=lanczos${line}`, "-frames:v", "1", png]);
  return png;
}

/** Makes the film. `song` is { file, bpm, drop, db } or nothing. */
export function render(shots, clips, { song, bpm, font, line, to, w = 1920, h = 1080 }) {
  const dir = mkdtempSync(join(tmpdir(), "game-trailer-")), beat = 60 / bpm, of = new Map(clips.map((c) => [c.id, c]));
  try {
    const inputs = [], graph = []; let count = 0, beats = 0, frame = 0;
    const input = (...args) => { inputs.push(...args); return count++; };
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
        const m = input("-loop", "1", "-framerate", String(FPS), "-t", String(secs + 0.2), "-i", letters(s.words, font, dir, `w${i}`, { w, h, small: s.part === "name" ? line : null }));
        // The game goes on inside the letters. It is lifted a little, because a dark game would hide them.
        graph.push(`${v},eq=brightness=0.10:contrast=1.08:saturation=1.25,curves=all='0/0.30 0.5/0.78 1/1',format=gbrp[f${i}]`, `[${m}:v]fps=${FPS},trim=end_frame=${frames},setpts=PTS-STARTPTS,${zoom(s.part === "name" ? 0.5 : 0.28, 11)},setsar=1,format=gbrp[m${i}]`, `[f${i}][m${i}]blend=all_mode=multiply:shortest=1,format=yuv420p[v${i}]`);
      } else graph.push(`${v},format=yuv420p[v${i}]`);
      const gain = Math.max(-20, Math.min(14, (song ? -25 : -18) - c.db)), tail = Math.max(0, secs - 0.02);
      graph.push(c.audio ? `[${n}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,apad,atrim=end=${secs},volume=${gain.toFixed(1)}dB,afade=t=in:d=0.02,afade=t=out:st=${tail}:d=0.02[a${i}]` : `anullsrc=r=48000:cl=stereo,atrim=end=${secs}[a${i}]`);
    });
    const length = frame / FPS, hit = before(shots) * beat;
    graph.push(`${shots.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${shots.length}:v=1:a=1[v][game]`);
    if (song) {
      const from = song.drop / 1000 - hit, n = input("-ss", String(Math.max(0, from)), "-i", song.file), gain = (-15 - song.db).toFixed(1), gap = Math.min(beat / 2, 0.25);
      // Muffled until the drop, with a breath of nothing in front of it. That is what makes it land.
      graph.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS${from < 0 ? `,adelay=${Math.round(-from * 1000)}:all=1` : ""},apad,atrim=end=${length},volume=${gain}dB,lowpass=f=500:enable='lt(t,${hit})',volume=0:enable='between(t,${hit - gap},${hit - 0.02})'[song]`, "[game][song]amix=inputs=2:normalize=0[mix]");
    } else graph.push("[game]anull[mix]");
    graph.push(`[mix]afade=t=out:st=${Math.max(0, length - 1.4)}:d=1.4,alimiter=limit=0.88:level=0[a]`);
    run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "14M", "-bufsize", "28M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", String(length), "-movflags", "+faststart", to]);
    return { seconds: length, drop: hit };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
