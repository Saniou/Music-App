// Run: npm run check — the music-video matcher must reject unrelated and junk results.
import assert from "node:assert/strict";
import { pickVideos } from "../pages/api/video.js";

const r = (id, title, channel = "") => ({ id, title, channel });
const results = [
  r("bmth", "Bring Me The Horizon - Kingslayer", "BMTH"),
  r("react", "Abbie Falls - Victim (Reaction)", "Gimme Breakdowns"),
  r("live", "ABBIE FALLS - Victim live", "Fan"),
  r("gig", "Abbie Falls — Victim @ Tavara-Asema, Tampere 7.2.2026", "Fan"),
  r("rev", "ABBIE FALLS - Victim (Official Music Video) - IN REVERSE", "IN REVERSE"),
  r("lyric", "Abbie Falls - Victim | Lyrics", "Fan"),
  r("ok", "ABBIE FALLS  - Victim (Official Music Video)", "Out Of Line Music"),
  r("other", "ABBIE FALLS - Violence (Official Music Video)", "Out Of Line Music"),
];
// Official cuts first, then the rest in YouTube's order.
assert.deepEqual(pickVideos(results, "Abbie Falls", "Victim"), ["ok", "lyric"]);
// "Tour" in the song's own name isn't junk.
// ...but other junk words still do.
const uzi = [r("x", "Lil Uzi Vert - XO Tour Llif3 (Official Music Video)"), r("i", "Lil Uzi Vert - XO Tour Llif3 (Official Instrumental)")];
assert.deepEqual(pickVideos(uzi, "Lil Uzi Vert", "XO Tour Llif3"), ["x"]);
// feat./remaster suffixes on Spotify titles; artist only in the channel name; accents.
assert.deepEqual(pickVideos([r("a", "Save Me (Official Video)", "Thousand Below")], "Thousand Below", "Save Me - feat. Lø Spirit"), ["a"]);
assert.deepEqual(pickVideos([r("b", "Beyoncé - Halo")], "Beyonce", "Halo - Remastered 2011"), ["b"]);
// "Live" in the song's own name isn't junk.
assert.deepEqual(pickVideos([r("c", "Dayseeker - The Living Dead Live Forever")], "Dayseeker", "The Living Dead Live Forever"), ["c"]);
assert.deepEqual(pickVideos(results, "Abbie Falls", "Nonexistent"), []);
// The artist's own upload beats fan videos titled "Music Video"; mash-ups are out.
const arch = [
  r("fan", "Astartes Architects - Animals [Warhammer 40 000 Music Video]", "Kenty Krips"),
  r("mash", "Architects / Slipknot - Animals | MUSIC VIDEO | [MASH UP]", "Core Inside Studio"),
  r("orch", 'Architects - "Animals" (Orchestral Version) - Live at Abbey Road', "Architects and Epitaph Records"),
  r("pal", 'Architects - "Animals" (Live at Alexandra Palace)', "Architects and Epitaph Records"),
  r("phone", "Architects: Animals [Live 4K] (Hannover, Germany - June 16, 2025)", "Erynn Halvorson"),
  r("real", 'Architects - "Animals"', "Epitaph Records and Architects"),
];
// Original first, then the band's own live cuts; a fan's live clip stays out.
assert.deepEqual(pickVideos(arch, "Architects", "Animals"), ["real", "orch", "pal", "fan"]);
console.log("video.check: ok");

// Guest mode: a YouTube Music song row becomes a player track.
const { toTrack, videoTrack } = await import("./ytm.js");
const link = (text, pageType) => ({ text, navigationEndpoint: { browseEndpoint: { browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } } } } });
const row = {
  musicResponsiveListItemRenderer: {
    playlistItemData: { videoId: "abc" },
    thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: "https://x.googleusercontent.com/c=w120-h120-l90-rj" }] } } },
    flexColumns: [
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Break Free" }] } } },
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [link("Of Mice & Men", "MUSIC_PAGE_TYPE_ARTIST"), { text: " & " }, link("Guest", "MUSIC_PAGE_TYPE_ARTIST"), { text: " • " }, link("Restoring Force", "MUSIC_PAGE_TYPE_ALBUM"), { text: " • " }, { text: "3:30" }] } } },
    ],
  },
};
const t = toTrack(row.musicResponsiveListItemRenderer);
assert.equal(t.uri, "yt:abc");
assert.deepEqual(t.artists.map((a) => a.name), ["Of Mice & Men", "Guest"]);
assert.equal(t.album.name, "Restoring Force");
assert.equal(t.durationMs, 210000);
assert.equal(t.album.images[0].url, "https://x.googleusercontent.com/c=w544-h544-l90-rj");
// Album page rows carry no artist or cover: they come from the album.
const bare = { playlistItemData: { videoId: "n1" }, flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Nihilist" }] } } }], fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: { runs: [{ text: "2:52" }] } } }] };
const n = toTrack(bare, { name: "AOGHAU", artists: [{ name: "Architects" }], images: [{ url: "c" }] });
assert.deepEqual([n.artists[0].name, n.album.name, n.album.images[0].url, n.durationMs], ["Architects", "AOGHAU", "c", 172000]);
// Liked / playlist videos from the Data API: "Artist - Topic" songs, and "Artist - Song (Official Video)".
assert.deepEqual([videoTrack("a", "Animals", "Architects - Topic").name, videoTrack("a", "Animals", "Architects - Topic").artists[0].name], ["Animals", "Architects"]);
const v = videoTrack("b", 'Architects - "Animals" (Official Video)', "Epitaph Records");
assert.deepEqual([v.name, v.artists[0].name], ["Animals", "Architects"]);
console.log("ytm parse: ok");
