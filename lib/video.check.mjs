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
