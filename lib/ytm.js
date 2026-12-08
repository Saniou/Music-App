// YouTube Music / YouTube responses → the player's shapes (lib/playback normalizeTrack). No imports, so
// `npm run check` runs it in plain Node; pages/api/ytm.js does the fetching.

// Every renderer of a kind, anywhere in a response (YouTube nests them differently per page).
export const findAll = (o, key, out = []) => {
  if (!o || typeof o !== "object") return out;
  if (o[key]) out.push(o[key]);
  else for (const k in o) findAll(o[k], key, out);
  return out;
};
export const pageType = (run) => run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
const toMs = (s) => s.split(":").reduce((acc, n) => acc * 60 + Number(n), 0) * 1000;
const DURATION = /^\d+(:\d\d)+$/;
// Covers come as small squares; googleusercontent URLs serve any size. Others (i.ytimg.com) as they are.
export const images = (thumbs) => {
  const url = thumbs?.at(-1)?.url;
  if (!url) return [];
  if (!/=w\d+-h\d+/.test(url)) return [{ url, width: thumbs.at(-1).width, height: thumbs.at(-1).height }];
  return [544, 120].map((px) => ({ url: url.replace(/=w\d+-h\d+/, `=w${px}-h${px}`), width: px, height: px }));
};

// A linked artist run → { name, id }: the id is the artist's YouTube Music page (UC…), so artist links
// in the player open the artist page.
const artistOf = (run) => ({ name: run.text, id: run.navigationEndpoint?.browseEndpoint?.browseId ?? null });
const columns = (r) => (r.flexColumns ?? []).map((c) => c.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []);
const rowImages = (r) => images(r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);

// A song row (search, album, playlist, artist page) → player track. `album`: what an album page's rows
// leave out (artists, cover, name). null for rows that aren't playable songs.
export function toTrack(r, album = {}) {
  const [title, ...rest] = columns(r);
  const id = r.playlistItemData?.videoId ?? title?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
  if (!id || !title?.[0]) return null;
  const runs = rest.flat();
  let artists = runs.filter((run) => pageType(run) === "MUSIC_PAGE_TYPE_ARTIST").map(artistOf);
  // Unlinked artists: the first column's text before " • " (search), minus separators.
  if (!artists.length && rest[0]?.length) {
    const head = rest[0].findIndex((run) => run.text === " • ");
    artists = rest[0]
      .slice(0, head < 0 ? undefined : head)
      .filter((run) => !/^\s*(,|&|•)\s*$/.test(run.text) && !DURATION.test(run.text) && !/ (plays|views)$/.test(run.text))
      .map((run) => ({ name: run.text }));
  }
  const fixed = r.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text;
  const duration = (fixed?.runs?.[0]?.text ?? fixed?.simpleText) || runs.find((run) => DURATION.test(run.text))?.text;
  const own = rowImages(r);
  return {
    id,
    uri: `yt:${id}`,
    linkedUri: null,
    name: title[0].text,
    artists: artists.length ? artists : album.artists ?? [],
    album: {
      name: runs.find((run) => pageType(run) === "MUSIC_PAGE_TYPE_ALBUM")?.text ?? album.name ?? "",
      images: own.length ? own : album.images ?? [],
    },
    durationMs: duration && DURATION.test(duration) ? toMs(duration) : null,
    url: `https://music.youtube.com/watch?v=${id}`,
  };
}

// An artist / album / playlist row → { id: browseId, name, subtitle, images }.
export const toItem = (r) => {
  const [title, sub] = columns(r);
  const id = r.navigationEndpoint?.browseEndpoint?.browseId;
  return id && title?.[0] ? { id, name: title[0].text, subtitle: (sub ?? []).map((run) => run.text).join(""), images: rowImages(r) } : null;
};

// "Up next" radio for a song: what YouTube Music plays after it (related songs, ~50).
export const radioTrack = (v) => {
  const runs = v.longBylineText?.runs ?? [];
  const artists = runs.filter((run) => pageType(run) === "MUSIC_PAGE_TYPE_ARTIST").map(artistOf);
  const duration = v.lengthText?.runs?.[0]?.text;
  return v.videoId && {
    id: v.videoId,
    uri: `yt:${v.videoId}`,
    linkedUri: null,
    name: v.title?.runs?.[0]?.text ?? "",
    artists: artists.length ? artists : [{ name: runs[0]?.text ?? "" }],
    album: { name: runs.find((run) => pageType(run) === "MUSIC_PAGE_TYPE_ALBUM")?.text ?? "", images: images(v.thumbnail?.thumbnails) },
    durationMs: duration && DURATION.test(duration) ? toMs(duration) : null,
    url: `https://music.youtube.com/watch?v=${v.videoId}`,
  };
};
export const bestThumb = (t = {}) => t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default;
// "PT3M30S" → 210000
export const isoMs = (d = "") => {
  const [, h = 0, m = 0, sec = 0] = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? [];
  return (Number(h) * 3600 + Number(m) * 60 + Number(sec)) * 1000 || null;
};
// A plain YouTube video → player track. Songs from YouTube Music come from an "Artist - Topic"
// channel with the bare song title; other videos are usually titled "Artist - Song (Official Video)".
export function videoTrack(id, title, channel = "", thumb, durationMs = null) {
  let artist = channel.replace(/ - Topic$/, "").replace(/VEVO$/i, "").trim();
  let name = title;
  const split = !channel.endsWith(" - Topic") && title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (split) [, artist, name] = split;
  name = name.replace(/\s*[([][^)\]]*\b(official|lyrics?|audio|video|visuali[sz]er|hd|4k)\b[^)\]]*[)\]]/gi, "").replace(/^"(.+)"$/, "$1").trim() || title;
  return {
    id,
    uri: `yt:${id}`,
    linkedUri: null,
    name,
    artists: [{ name: artist }],
    album: { name: "", images: thumb?.url ? [{ url: thumb.url, width: thumb.width, height: thumb.height }] : [] },
    durationMs,
    url: `https://music.youtube.com/watch?v=${id}`,
  };
}

