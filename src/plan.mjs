// Which second of which clip, and for how many beats.
const STEP = 100;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const between = (rows, from, to) => rows.filter((r) => r.t >= from && r.t < to);

/** 0 to 1 against the clip itself, so a quiet game counts as much as a loud one. */
const level = (rows, key) => {
  const all = rows.map((r) => r[key]).sort((a, b) => a - b), low = all[Math.floor(all.length * 0.1)] ?? 0, high = all[Math.floor(all.length * 0.95)] ?? 1;
  return (v) => Math.max(0, Math.min(1, (v - low) / (high - low || 1)));
};

/** The moment a clip was kept for. In Spawn's 18-second clips it sits near ten seconds. In any other clip it can be anywhere. */
export function momentOf(rows, ms) {
  const near = ms > 14000 && ms < 22000 ? between(rows, 8800, 11200) : between(rows, ms * 0.15, ms * 0.9);
  const move = level(rows, "move"), loud = level(rows, "loud");
  return near.reduce((best, r) => { const v = move(r.move) + loud(r.loud); return v > best.v ? { t: r.t, v } : best; }, { t: Math.min(10000, ms / 2), v: -1 }).t;
}

/** Lines short enough to fill the screen. Longer ones are dropped, because a trailer isn't read. */
export const lines = (text) => (text ?? "").split(/(?<=[.!?。])\s+/).map((s) => s.trim().replace(/[.。]$/, "")).filter((s) => s && s.length <= 24).slice(0, 2);

/**
 * A calm walk in, the best moment on the drop, the others behind it, a quick run, a long look, and the name.
 * clips: [{ id, ms, rows: [{ t, move, detail, loud }] }], measured every 100 ms.
 */
export function plan(clips, { bpm = 125, words = [], title = "" } = {}) {
  if (!clips.length) throw new Error("there are no clips to cut");
  const beat = 60000 / bpm, used = new Map(clips.map((c) => [c.id, []])), shots = [];
  const ready = clips.map((c) => {
    const move = level(c.rows, "move"), loud = level(c.rows, "loud"), heat = (r) => move(r.move) + loud(r.loud), moment = momentOf(c.rows, c.ms);
    return { ...c, moment, heat, power: mean(between(c.rows, moment - 300, moment + 900).map(heat)) * (0.5 + mean(c.rows.map((r) => Math.min(1, r.move * 4)))) };
  }).sort((a, b) => b.power - a.power);
  const free = (c, from, to) => used.get(c.id).every(([a, b]) => to <= a || from >= b) && between(c.rows, from, to).every((r) => r.detail > 6);
  /** The best stretch nobody has used. `want` 1 looks for action and -1 for calm. Something has to move in either. */
  const add = (list, beats, want, more, from = 200, to = Infinity) => {
    let best = null;
    for (const c of list) for (let t = Math.max(200, from); t + beats * beat < Math.min(c.ms - 100, to); t += STEP) {
      if (!free(c, t, t + beats * beat)) continue;
      const rows = between(c.rows, t, t + beats * beat);
      const v = want * mean(rows.map(c.heat)) - (mean(rows.map((r) => r.move)) < 0.015 ? 2 : 0) - used.get(c.id).length * 0.15 - (shots.at(-1)?.source === c.id ? 0.6 : 0);
      if (!best || v > best.v) best = { c, t, v };
    }
    if (!best) return false;
    used.get(best.c.id).push([best.t, best.t + beats * beat]);
    shots.push({ source: best.c.id, from: Math.round(best.t), beats, ...more });
    return true;
  };
  const [star, ...others] = ready, run = 5, hold = 3;
  const inside = (c, t, beats) => Math.round(Math.max(200, Math.min(t, c.ms - 100 - beats * beat)));
  // The drop is set aside first, because the shot in front of it runs straight into the moment.
  const hit = inside(star, Math.max(star.moment - 60, run * beat + 200), hold), start = Math.max(0, Math.round(hit - run * beat));
  used.get(star.id).push([start, hit + hold * beat]);
  const rest = others.slice(0, 6).map((c) => ({ c, from: inside(c, c.moment - beat, hold) }));
  for (const { c, from } of rest) used.get(c.id).push([from, from + hold * beat]);

  const calm = others.length ? others : ready;
  for (const [beats, line] of words.length ? [[3], [2, words[0]], [4], [2, words[1]]] : [[5], [3], [3]]) {
    if (beats === 2 && !line) continue;
    const more = { part: line ? "words" : "walk in", ...(line && { words: line }) };
    if (!add(calm, beats, -1, more, 200, 9000)) add(ready, beats, -1, more);
  }
  shots.push({ source: star.id, from: start, beats: run, part: "run up" });
  shots.push({ source: star.id, from: hit, beats: hold, part: "drop" });
  for (const { c, from } of rest) shots.push({ source: c.id, from, beats: hold, part: "moment" });
  for (let n = 0; n < 6; n++) if (!add(ready, 1, 1, { part: "quick" })) break;
  for (let n = 0; n < 2; n++) if (!add(ready, 3, 1, { part: "action" })) break;
  // The name comes up inside the last shot, which goes on running in the letters.
  if (add(ready, 10, -1, { part: "last look" }, 9000) || add(ready, 10, -1, { part: "last look" }) || add(ready, 7, -1, { part: "last look" })) {
    const last = shots.at(-1);
    if (title) { const n = last.beats - 6 > 0 ? last.beats - 6 : 2; shots.push({ source: last.source, from: Math.round(last.from + n * beat), beats: last.beats - n, part: "name", words: title }); last.beats = n; }
  }
  return shots;
}

/** How many beats play in front of the drop. */
export const before = (shots) => shots.slice(0, Math.max(0, shots.findIndex((s) => s.part === "drop"))).reduce((n, s) => n + s.beats, 0);
