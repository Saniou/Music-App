# Musify

A Spotify player with its own look: CD-style now playing, a track timeline, synced lyrics, an
ambient full-screen mode and the song's music video playing behind it all.

Next.js 16 (pages router) · NextAuth (Spotify) · Zustand · Tailwind · Framer Motion.

## Run locally

Needs Node 20.9+ and a Spotify app from the [dashboard](https://developer.spotify.com/dashboard).
Listening in the browser needs Spotify Premium.

1. In the Spotify app's settings add the Redirect URI
   `http://127.0.0.1:3000/api/auth/callback/spotify`
   (Spotify doesn't accept `localhost` for http redirects, hence the IP.)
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

`npm run lint` and `npm run check` (small logic self-checks) should both pass before a deploy.

## Deploy (Vercel)

1. Import the repo in Vercel. The framework (Next.js) and the build command are detected from
   `package.json`; nothing else to configure.
2. Project → Settings → Environment Variables, for Production:

   | Name | Value |
   | --- | --- |
   | `SPOTIFY_CLIENT_ID` | from the Spotify dashboard |
   | `SPOTIFY_CLIENT_SECRET` | from the Spotify dashboard |
   | `NEXTAUTH_SECRET` | a new random secret (not the local one) |
   | `NEXTAUTH_URL` | the site's address, e.g. `https://your-app.vercel.app` |

3. In the Spotify dashboard add the production Redirect URI:
   `https://your-app.vercel.app/api/auth/callback/spotify`
4. While the Spotify app is in Development Mode, only users added under **User Management** in the
   dashboard can sign in.

Sign-in only works on the host `NEXTAUTH_URL` names; visits to other aliases of the deployment are
forwarded there.

## Notes

- **Music videos** are found by searching YouTube's public results page (no API key), muted, and
  synced to Spotify's playback. Videos whose owners block embedding are skipped; if nothing fits, the
  album cover stays. Toggle with the header button or `V`.
- **Windows:** `npm run dev/build/start` go through `scripts/next.cjs`, which runs Next from the
  canonical spelling of the project path. A terminal opened at `d:\…` instead of `D:\…` otherwise
  loads React twice and every page fails with "Invalid hook call".
