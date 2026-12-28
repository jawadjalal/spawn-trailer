/** What a game's page on spawn.co says about it, and the clips its players kept. */
export function readPage(html) {
  const plain = html.replaceAll('\\"', '"');
  const text = (key) => {
    const m = new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`).exec(plain);
    try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
  };
  const unescape = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  const title = /property="og:title" content="([^"]*)"/.exec(html)?.[1];
  // The full size has no `-phone` in its name. The turned ones are upright.
  const clips = (html.match(/https:\/\/spawnfile\.io\/[\w/-]*moment-films\/[\w-]+\.mp4/g) ?? [])
    .filter((u) => !u.includes("-turned"))
    .map((u) => u.replace(/-phone\.mp4$/, ".mp4"));
  return { title: title ? unescape(title).replace(/ on Spawn$/, "") : null, headline: text("headline"), clips: [...new Set(clips)] };
}
