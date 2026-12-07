// Finds a song's music video on YouTube: up to 5 video ids, best match first (the player skips ids
// whose owners block embedding). Only videos whose title names the song, and whose title or channel
// names the artist, count — better no video than a wrong one. Reactions, covers, live cuts and dubs are
// out unless the artist posted them; the artist's original upload goes first.
// ponytail: scrapes the public search page's ytInitialData (no key, no quota); if YouTube changes its
// markup this returns [] and the app falls back to the cover. Upgrade path: YouTube Data API v3.
const norm = (s) =>
  s.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// "Song (feat. X) - Remastered 2011" → "song"
const songName = (title) => norm(title.replace(/\s*[([].*?[)\]]/g, "").split(" - ")[0]) || norm(title);
const JUNK = /\b(reaction|react|reacts|cover|live|karaoke|instrumental|tutorial|lesson|drum|guitar|bass|vocal|playthrough|nightcore|slowed|sped up|reverse|8d|tour|concert|festival|fest|dub|ai music|amv|mash ?up|fan made)\b/;
const OFFICIAL = /\b(official|music video|mv|pv|visuali[sz]er)\b/;

export function pickVideos(results, artist, title) {
  const song = songName(title);
  const who = norm(artist);
  return results
    .map((r) => {
      const nt = norm(r.title);
      const own = norm(r.channel).includes(who);
      // "@ Venue" is how concert footage is titled; the song's own words ("Live", "Tour") don't count.
      const clean = !r.title.includes("@") && !JUNK.test(nt.replace(song, ""));
      // Order: the artist's own original upload, then the artist's own live/orchestral cuts, then
      // others' official cuts (fan edits call themselves "Music Video" too), then the rest.
      const score = own ? (clean ? 3 : 2) : OFFICIAL.test(nt) ? 1 : 0;
      // Junk only passes from the artist's own channel: their live video yes, a fan's phone clip no.
      const ok = nt.includes(song) && (own || nt.includes(who)) && (clean || own);
      return { id: r.id, score, ok };
    })
    .filter((r) => r.ok)
    .sort((a, b) => b.score - a.score) // stable: YouTube's order otherwise
    .map((r) => r.id)
    .slice(0, 5);
}

function searchResults(html) {
  const json = html.match(/var ytInitialData = (\{.*?\});<\/script>/s)?.[1];
  if (!json) return [];
  const out = [];
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    const v = o.videoRenderer;
    if (v?.videoId) out.push({ id: v.videoId, title: v.title?.runs?.map((r) => r.text).join("") ?? "", channel: v.ownerText?.runs?.[0]?.text ?? "" });
    else for (const k in o) walk(o[k]);
  };
  walk(JSON.parse(json));
  return out;
}

export default async function handler(req, res) {
  const clip = (v) => (typeof v === "string" ? v.slice(0, 200).trim() : "");
  const artist = clip(req.query.artist);
  const title = clip(req.query.title);
  if (!artist || !title) return res.status(400).json({ error: "artist and title required" });
  try {
    const html = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${title} official music video`)}`, {
      // SOCS: skip the EU cookie-consent interstitial, which a server in an EU region would otherwise get.
      headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en", Cookie: "SOCS=CAI" },
      signal: AbortSignal.timeout(8000),
    }).then((r) => r.text());
    const ids = pickVideos(searchResults(html), artist, title);
    res.setHeader("Cache-Control", ids.length ? "public, s-maxage=604800" : "public, s-maxage=3600");
    return res.json({ ids });
  } catch {
    return res.status(502).json({ ids: [] });
  }
}
