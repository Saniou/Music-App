# Musify

A Spotify player with its own look. A CD-style player, a timeline of album covers, synced
karaoke lyrics, and the song's music video playing behind it all.

> [!IMPORTANT]
> **Musify works only with Spotify Premium.** Playback runs on Spotify's Web Playback SDK and the
> player controls, and Spotify allows both only for Premium accounts. A free account can sign in and
> browse playlists, artists and stats, but no music will play.

![Player with the music video playing behind it](docs/screenshots/player-video.webp)

**Stack:** Next.js 16 (pages router) · NextAuth (Spotify) · Zustand · Tailwind CSS · Framer Motion

## Features

- **Music video background.** The current song's music video plays muted behind the player, synced
  with Spotify's play, pause and seek. Turn it on or off with the header button or `V`. The choice is
  remembered. Wrong clip? The thumbs-down button or `N` skips to the next one, and that clip stays
  skipped for the song (after the last one it starts over from the first).
- **Synced lyrics.** Lines follow the song, with optional word-by-word karaoke fill and romaji for
  Japanese lyrics.
- **Ambient mode.** A full-screen view for a second screen or a TV: big cover, karaoke lyrics, the
  video behind them, and controls that hide while you watch.
- **Timeline.** Every track in the playlist as a strip of covers, with search inside the playlist.
- **Artist pages.** Popular tracks, albums, related artists and a Wikipedia summary, from Deezer and
  Wikipedia, so they use no Spotify quota.
- **Your top.** Spotify's top artists and tracks for 4 weeks, 6 months or all time, plus your own
  listening week.
- **Library.** All your playlists. Ones you don't own play too (marked *play-only*).
- **Extras.** Queue, Spotify search, device picker, sleep timer, a pop-out mini player, share cards,
  song notifications and keyboard shortcuts. The header turns into a menu on phones.

## Screenshots

![Sign-in page with a spinning CD, sung phrases and coloured spotlights](docs/screenshots/login.webp)

| Lyrics | Ambient mode |
| --- | --- |
| ![Player with synced lyrics](docs/screenshots/player-lyrics.webp) | ![Ambient mode with karaoke lyrics over the music video](docs/screenshots/ambient.webp) |

| Artist page | Fans also like |
| --- | --- |
| ![Artist page with popular tracks](docs/screenshots/artist.webp) | ![Related artists and Wikipedia summary](docs/screenshots/artist-related.webp) |

| Your top | Library |
| --- | --- |
| ![Your top artists drawer](docs/screenshots/your-top.webp) | ![Library with playlists](docs/screenshots/library.webp) |

![Track timeline with cover tooltips](docs/screenshots/timeline.webp)

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` `→` | Previous / next song |
| `Shift` + `←` `→` | Back / forward 10 seconds |
| `↑` `↓` | Volume up / down |
| `M` | Mute / unmute |
| `L` | Lyrics |
| `F` | Ambient mode (full screen) |
| `V` | Music video background |
| `N` | Wrong music video: try another |
| `/` | Search this playlist |
| `?` | All shortcuts |
| `Esc` | Close what's open |

## Run locally

You need Node 20.9+ and a Spotify app from the
[Spotify developer dashboard](https://developer.spotify.com/dashboard). To actually play music you
need a Spotify Premium account (see the note at the top).

1. In the Spotify app's settings, add this Redirect URI:
   `http://127.0.0.1:3000/api/auth/callback/spotify`
   (Spotify doesn't accept `localhost` for http redirects, so the IP is used.)
2. Copy `.env.example` to `.env.local` and fill it in. Generate `NEXTAUTH_SECRET` with
   `openssl rand -base64 32`.
3. Install and start:

   ```bash
   npm install
   npm run dev      # development, with hot reload
   # or the production build:
   npm run build
   npm start
   ```

4. Open http://localhost:3000. It forwards you to http://127.0.0.1:3000, the address sign-in works on.

Run `npm run lint` and `npm run check` (small logic self-checks) before a deploy. Both should pass.

## Deploy (Vercel)

1. Import the repo in Vercel. It detects Next.js and the build command from `package.json`, so
   there's nothing else to configure.
2. Go to Project → Settings → Environment Variables and add these for Production:

   | Name | Value |
   | --- | --- |
   | `SPOTIFY_CLIENT_ID` | from the Spotify dashboard |
   | `SPOTIFY_CLIENT_SECRET` | from the Spotify dashboard |
   | `NEXTAUTH_SECRET` | a new random secret (not the local one) |
   | `NEXTAUTH_URL` | the site's address, e.g. `https://your-app.vercel.app` |

3. In the Spotify dashboard, add the production Redirect URI:
   `https://your-app.vercel.app/api/auth/callback/spotify`
4. While the Spotify app is in Development Mode, only users added under **User Management** in the
   dashboard can sign in.

Sign-in works only on the host that `NEXTAUTH_URL` names. Visits to other addresses of the same
deployment are forwarded there.

## Notes

- **Music videos** are found through YouTube's public search page, so no API key is needed. Only
  videos whose title names the song and the artist are used. Live recordings, covers and reactions
  are skipped. If no video fits, or its owner blocks embedding, the album cover stays.
- **Windows:** `npm run dev`, `npm run build` and `npm start` run through `scripts/next.cjs`, which
  starts Next from the project path as Windows spells it. Without it, a terminal opened at `d:\…`
  instead of `D:\…` loads React twice and every page fails with "Invalid hook call". Run one Next
  server at a time: dev and start share `.next`.
