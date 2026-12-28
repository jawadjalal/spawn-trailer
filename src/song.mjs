// Finds the beat of a song and where it drops, from its sound alone.
export const RATE = 11025;
const HOP = 110; // about 10 ms
const HOP_MS = (HOP / RATE) * 1000;
const mean = (a) => { let s = 0; for (const v of a) s += v; return a.length ? s / a.length : 0; };

const energy = (pcm) => {
  const out = new Float64Array(Math.floor(pcm.length / HOP));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = i * HOP; j < (i + 1) * HOP; j++) s += pcm[j] * pcm[j]; out[i] = Math.log10(s / HOP + 1); }
  return out;
};
/** How suddenly it gets louder. Drums stand out in it. */
const onsets = (e) => e.map((v, i) => Math.max(0, v - (e[i - 1] ?? v)));

/** `full` is the whole sound and `low` only the bass, both as samples at RATE. */
export function listen(full, low) {
  const a = onsets(energy(full)), b = onsets(energy(low)), on = a.map((v, i) => v + 2 * b[i]);
  const avg = mean(on), x = on.map((v) => v - avg);
  // Every speed is tried on the whole song: a grid that is a little off drifts away from the drums within a minute.
  const fit = (bpm) => {
    const step = 60000 / bpm / HOP_MS, bins = 24, sum = new Float64Array(bins), n = new Float64Array(bins);
    for (let i = 0; i < x.length; i++) { const k = Math.floor(((i / step) % 1) * bins); sum[k] += x[i]; n[k]++; }
    let best = 0, at = 0;
    for (let k = 0; k < bins; k++) { const v = (sum[k] + sum[(k + 1) % bins]) / (n[k] + n[(k + 1) % bins] || 1); if (v > best) { best = v; at = k; } }
    // Most songs that people cut to sit near 125. Without this, half and double speed win as often as the right one.
    return { bpm, v: best * Math.exp(-0.5 * (Math.log2(bpm / 125) / 0.6) ** 2), first: ((at + 1) / bins) * step * HOP_MS };
  };
  let top = { v: -1 };
  for (let bpm = 70; bpm <= 190; bpm += 0.1) { const f = fit(bpm); if (f.v > top.v) top = f; }
  for (let bpm = top.bpm - 0.1; bpm <= top.bpm + 0.1; bpm += 0.01) { const f = fit(bpm); if (f.v > top.v) top = f; }
  const beat = 60000 / top.bpm, first = top.first % beat;
  // The drop is the beat with the most bass after it, against what was in front of it.
  const power = energy(low), loud = (from, to) => mean(power.subarray(Math.max(0, Math.round(from / HOP_MS)), Math.round(to / HOP_MS)));
  const end = power.length * HOP_MS;
  let drop = { t: first, v: -Infinity };
  for (let t = first + 8 * beat; t < end - 32 * beat; t += beat) {
// A break of dead silence counts no more than a quiet one, and an early drop beats an equal one later.
    const rise = Math.min(1, loud(t, t + 16 * beat) - loud(t - 4 * beat, t - 30)) + Math.min(1, loud(t, t + beat) - loud(t - beat, t - 30));
    const v = rise + 0.5 * loud(t, t + 24 * beat) - t / 60000;
    if (v > drop.v) drop = { t, v };
  }
  return { bpm: Math.round(top.bpm * 100) / 100, drop: Math.round(drop.t) };
}
