// YouTube Music for guest mode (pages/youtube.js), in the player's own shapes:
//   ?q=<text>      → { songs, artists, albums, playlists } (songs are player tracks, id = video id)
//   ?browse=<id>   → { name, images, tracks } for an artist (UC…), album (MPREb_…) or playlist (VL…)
// Signed in with Google (YouTube Data API, the user's token from the NextAuth session):
//   ?mine=playlists        → { playlists: [{ id, name, images, count }] }
//   ?mine=list&id=<id|LL>  → { name, images, tracks } (LL: liked videos, which include YouTube Music likes)
//   ?mine=mix              → { name, images, tracks }: YouTube Music radio from the latest likes
// ponytail: YouTube Music's internal web API (what music.youtube.com itself calls; no key, no quota).
// If it changes, this returns empty lists and the page says nothing was found. No official API exists.
// Playlists come back with their first page (~100 songs); continuations aren't followed.
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { bestThumb, findAll, images, isoMs, radioTrack, toItem, toTrack, videoTrack } from "@/lib/ytm";

const FILTERS = {
  songs: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  artists: "EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D",
  albums: "EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D",
  featured: "EgeKAQQoADgBagwQDhAKEAMQBRAJEAQ%3D",
  community: "EgeKAQQoAEABagoQAxAEEAoQCRAF",
};

const call = (endpoint, body) =>
  fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0", Origin: "https://music.youtube.com", Cookie: "SOCS=CAI" },
    body: JSON.stringify({ context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20241127.01.00", hl: "en" } }, ...body }),
    signal: AbortSignal.timeout(8000),
  }).then((r) => r.json());

const rows = (json) => findAll(json, "musicResponsiveListItemRenderer");
const unique = (list) => [...new Map(list.filter(Boolean).map((x) => [x.id, x])).values()];

async function search(q) {
  const [songs, artists, albums, featured, community] = await Promise.all(
    Object.values(FILTERS).map((params) => call("search", { query: q, params }).then(rows, () => []))
  );
  return {
    songs: unique(songs.map((r) => toTrack(r))).slice(0, 20),
    artists: unique(artists.map(toItem)).slice(0, 9),
    albums: unique(albums.map(toItem)).slice(0, 9),
    playlists: unique([...featured, ...community].map(toItem)).slice(0, 9),
  };
}

async function browse(id) {
  const json = await call("browse", { browseId: id });
  // Artist: its "Top songs" shelf links to the full list; open that, with the artist's name.
  const artist = findAll(json, "musicImmersiveHeaderRenderer")[0] ?? findAll(json, "musicVisualHeaderRenderer")[0];
  if (artist) {
    const name = artist.title?.runs?.[0]?.text ?? "";
    const all = findAll(json, "musicShelfRenderer")
      .map((s) => s.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ?? s.bottomEndpoint?.browseEndpoint?.browseId)
      .find(Boolean);
    const list = all ? await call("browse", { browseId: all }).catch(() => json) : json;
    return { name, images: images(artist.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails), tracks: unique(rows(list).map((r) => toTrack(r))) };
  }
  // Album or playlist.
  const head = findAll(json, "musicResponsiveHeaderRenderer")[0] ?? findAll(json, "musicDetailHeaderRenderer")[0] ?? {};
  const name = head.title?.runs?.[0]?.text ?? "";
  const cover = images(head.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? head.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails);
  const byline = (head.straplineTextOne?.runs ?? []).filter((run) => pageType(run) === "MUSIC_PAGE_TYPE_ARTIST").map((run) => ({ name: run.text }));
  const album = id.startsWith("MPRE") ? { name, images: cover, artists: byline } : {};
  return { name, images: cover, tracks: unique(rows(json).map((r) => toTrack(r, album))) };
}

const radio = (videoId) =>
  call("next", { videoId, playlistId: `RDAMVM${videoId}`, isAudioOnly: true })
    .then((json) => findAll(json, "playlistPanelVideoRenderer").map(radioTrack).filter(Boolean))
    .catch(() => []);

// --- Signed in with Google: the official YouTube Data API ---
const gapi = async (token, path, params) => {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) {
    // Google's reason, e.g. accessNotConfigured (API not enabled) or insufficientPermissions (scope not granted).
    const reason = await r.json().then((b) => b.error?.errors?.[0]?.reason ?? b.error?.status, () => null);
    throw Object.assign(new Error(`YouTube API ${r.status}${reason ? `: ${reason}` : ""}`), { status: r.status, reason });
  }
  return r.json();
};
// ponytail: up to 200 songs per playlist (4 pages); longer ones are cut there.
async function myList(token, playlistId) {
  const items = [];
  let pageToken;
  for (let page = 0; page < 4; page++) {
    const body = await gapi(token, "playlistItems", { part: "snippet,contentDetails", playlistId, maxResults: 50, ...(pageToken && { pageToken }) });
    items.push(...(body.items ?? []).filter((i) => i.snippet?.videoOwnerChannelTitle)); // deleted / private videos have no owner
    if (!(pageToken = body.nextPageToken)) break;
  }
  // Durations only come with the videos themselves, 50 at a time.
  const ids = items.map((i) => i.contentDetails.videoId);
  const lengths = {};
  for (let i = 0; i < ids.length; i += 50) {
    const body = await gapi(token, "videos", { part: "contentDetails", id: ids.slice(i, i + 50).join(","), maxResults: 50 });
    for (const v of body.items ?? []) lengths[v.id] = isoMs(v.contentDetails?.duration);
  }
  return items.map((i) => videoTrack(i.contentDetails.videoId, i.snippet.title, i.snippet.videoOwnerChannelTitle, bestThumb(i.snippet.thumbnails), lengths[i.contentDetails.videoId]));
}

async function mine(token, what, id) {
  if (what === "playlists") {
    const body = await gapi(token, "playlists", { part: "snippet,contentDetails", mine: "true", maxResults: 50 });
    return {
      playlists: (body.items ?? []).map((p) => {
        const t = bestThumb(p.snippet.thumbnails);
        return { id: p.id, name: p.snippet.title, images: t ? [{ url: t.url, width: t.width, height: t.height }] : [], count: p.contentDetails?.itemCount ?? 0 };
      }),
    };
  }
  if (what === "list") {
    const tracks = await myList(token, id);
    return { name: id === "LL" ? "Liked music" : "", images: tracks[0]?.album.images ?? [], tracks };
  }
  // mix: radios from the 3 latest likes, interleaved, without the likes themselves.
  const likes = await gapi(token, "playlistItems", { part: "contentDetails", playlistId: "LL", maxResults: 20 });
  const liked = new Set((likes.items ?? []).map((i) => i.contentDetails.videoId));
  const radios = await Promise.all([...liked].slice(0, 3).map(radio));
  const tracks = [];
  for (let i = 0; i < 50; i++) for (const r of radios) if (r[i] && !liked.has(r[i].id)) tracks.push(r[i]);
  const list = unique(tracks).slice(0, 80);
  return { name: "Mix for you", images: list[0]?.album.images ?? [], tracks: list };
}

export default async function handler(req, res) {
  const clip = (v) => (typeof v === "string" ? v.slice(0, 120).trim() : "");
  const q = clip(req.query.q);
  const id = clip(req.query.browse);
  const what = clip(req.query.mine);
  if (what) {
    const session = await getServerSession(req, res, authOptions);
    const token = session?.user?.provider === "google" && session.user.accessToken;
    if (!token) return res.status(401).json({ error: "Sign in with Google" });
    const listId = clip(req.query.id);
    if (!["playlists", "list", "mix"].includes(what) || (what === "list" && !/^[\w-]+$/.test(listId))) return res.status(400).json({ error: "bad request" });
    res.setHeader("Cache-Control", "private, no-store");
    try {
      return res.json(await mine(token, what, listId));
    } catch (e) {
      console.warn("YouTube Data API:", e.message);
      return res.status(e.status === 401 || e.status === 403 ? e.status : 502).json({ error: e.message, reason: e.reason ?? null });
    }
  }
  if (!q && !/^(UC|MPRE|VL|FE)[\w-]+$/.test(id)) return res.status(400).json({ error: "q or browse required" });
  try {
    const body = q ? await search(q) : await browse(id);
    const found = q ? body.songs.length + body.artists.length + body.albums.length + body.playlists.length : body.tracks.length;
    res.setHeader("Cache-Control", found ? "public, s-maxage=86400" : "public, s-maxage=600");
    return res.json(body);
  } catch {
    return res.status(502).json(q ? { songs: [], artists: [], albums: [], playlists: [] } : { name: "", images: [], tracks: [] });
  }
}
