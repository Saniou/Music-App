import NextAuth from "next-auth";
import SpotifyProvider from "next-auth/providers/spotify";
import GoogleProvider from "next-auth/providers/google";
import { refreshSpotifyToken, scopes } from "@/lib/spotify";

// Google (YouTube Music mode): the same refresh-token grant, against Google's endpoint.
async function refreshGoogleToken(refreshToken) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw new Error(`Google token refresh failed (${res.status}): ${data?.error ?? "no token"}`);
  return data; // { access_token, expires_in }
}

async function refreshAccessToken(token) {
  try {
    const refreshedToken = await (token.provider === "google" ? refreshGoogleToken : refreshSpotifyToken)(token.refreshToken);

    return {
      ...token,
      accessToken: refreshedToken.access_token,
      accessTokenExpires: Date.now() + refreshedToken.expires_in * 1000,
      // Spotify may or may not return a new refresh token; fall back to the old one.
      refreshToken: refreshedToken.refresh_token ?? token.refreshToken,
      error: undefined,
    };
  } catch (error) {
    console.error(`Failed to refresh ${token.provider ?? "spotify"} access token`, error);
    return {
      ...token,
      error: "RefreshAccessTokenError",
    };
  }
}

export const authOptions = {
  providers: [
    SpotifyProvider({
      clientId: process.env.SPOTIFY_CLIENT_ID,
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
      authorization: {
        url: "https://accounts.spotify.com/authorize",
        // show_dialog forces Spotify to re-show consent so a login always
        // grants the current scope set (avoids stale tokens after scope changes).
        params: { scope: scopes, show_dialog: true },
      },
    }),
    // YouTube Music mode (pages/youtube.js): the user's playlists and likes through the YouTube Data
    // API. Only offered when configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).
    ...(process.env.GOOGLE_CLIENT_ID
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            authorization: {
              // offline + consent: Google only hands out a refresh token on a consent screen.
              params: { scope: "openid email profile https://www.googleapis.com/auth/youtube.readonly", access_type: "offline", prompt: "consent" },
            },
          }),
        ]
      : []),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, account, user }) {
      // Initial sign in.
      if (account && user) {
        return {
          ...token,
          accessToken: account.access_token,
          refreshToken: account.refresh_token,
          username: account.providerAccountId,
          accessTokenExpires: account.expires_at * 1000,
          scope: account.scope ?? null, // scopes the provider actually granted
          provider: account.provider, // "spotify" | "google"
        };
      }

      // Return the existing token while it is still valid.
      if (Date.now() < token.accessTokenExpires) {
        return token;
      }

      // Otherwise refresh it.
      return refreshAccessToken(token);
    },
    async session({ session, token }) {
      // Every field null rather than undefined: getServerSideProps can't serialize undefined, and
      // providers may leave name/email/image out (Spotify sends no email without that scope/account).
      session.user = {
        name: session.user?.name ?? null,
        email: session.user?.email ?? null,
        image: session.user?.image ?? null,
        // The refresh token stays in the encrypted JWT cookie; the browser never needs it.
        accessToken: token.accessToken ?? null,
        username: token.username ?? null,
        scope: token.scope ?? null,
        provider: token.provider ?? "spotify", // sessions from before Google sign-in existed are Spotify's
      };
      session.error = token.error ?? null;
      return session;
    },
  },
};

export default NextAuth(authOptions);
