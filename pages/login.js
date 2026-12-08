import { useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { signIn } from "next-auth/react";
import { getServerSession } from "next-auth/next";
import { FaSpotify } from "react-icons/fa";
import { SiYoutubemusic } from "react-icons/si";
import { FiAlertCircle, FiFilm, FiLock, FiMaximize2, FiMic } from "react-icons/fi";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { canonicalRedirect } from "@/lib/auth";
import { DISC_FINISH } from "@/lib/playback";

// NextAuth sends failed sign-ins here with ?error=<code>.
const ERRORS = {
  AccessDenied:
    "Access wasn’t granted. While this app is in testing, your account has to be on its list: User Management in the Spotify dashboard, or Test users on Google’s OAuth consent screen.",
  OAuthCallback: "Spotify sign-in didn’t complete. Please try again.",
  // NextAuth reports Spotify's access_denied (Cancel on the consent screen, or an account not yet
  // allowed in Development Mode) as a generic callback error.
  Callback:
    "Spotify sign-in was cancelled or refused. If you didn’t press Cancel: while this app is in Development Mode, your account must be added under User Management in the Spotify dashboard.",
  OAuthSignin: "Couldn’t start Spotify sign-in. Please try again.",
};

const FEATURES = [
  [FiMic, "Synced lyrics"],
  [FiFilm, "Music videos"],
  [FiMaximize2, "Ambient mode"],
];

// A phrase that lights up white gold like a sung lyric line (.sing in globals.css), then ebbs.
// dim: its resting colour, so it blends into the text around it until it's sung.
const Sing = ({ children, dur, delay, dim }) => (
  <span className="karaoke-word sing" style={{ "--dur": `${dur}s`, "--delay": `${delay}s`, "--dim": dim }}>
    {children}
  </span>
);
// Stage lights over the backdrop: [left %, colour, sway from/to, sway s, glow s, delay s]. Fixed
// "random" values so server and client render the same.
const SPOTLIGHTS = [
  [8, "rgba(29,185,84,0.9)", -24, 10, 13, 7, 0],
  [27, "rgba(139,92,246,0.9)", 18, -14, 16, 9, -5],
  [50, "rgba(243,200,107,0.8)", -10, 16, 11, 6, -2],
  [72, "rgba(236,72,153,0.85)", 20, -18, 14, 8, -9],
  [91, "rgba(34,211,238,0.85)", -16, 22, 18, 10, -4],
];
const CARD_DIM = "rgba(255,255,255,0.3)";
const TEXT_DIM = "#9ca3af"; // gray-400

// The player's cover + CD, frozen: a lyric card standing in for the album art. Nothing moves but the
// sung words (CSS only), so the page paints at once and costs next to nothing.
const Showcase = () => (
  <div aria-hidden className="relative mr-[22%] h-56 w-56 shrink-0 sm:h-72 sm:w-72 lg:h-80 lg:w-80">
    {/* Spin on the inner layer: the outer one owns the slide-out translate. */}
    <div className="absolute inset-[4%] translate-x-[28%] rounded-full shadow-2xl ring-1 ring-black/30">
      <div className="h-full w-full animate-spin-slow rounded-full motion-reduce:animate-none" style={{ background: DISC_FINISH.light }} />
      <div className="absolute left-1/2 top-1/2 h-[11%] w-[11%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-base ring-1 ring-black/30" />
    </div>
    <div className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#1d3a2a] via-[#141417] to-[#2b1f38] p-6 shadow-[0_40px_120px_rgba(0,0,0,0.6)] ring-1 ring-white/10 sm:p-7">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
        <span className="flex h-3 items-end gap-[3px]">
          {[60, 100, 40, 80].map((h) => (
            <span key={h} className="w-[3px] rounded-full bg-spotify" style={{ height: `${h}%` }} />
          ))}
        </span>
        Now playing
      </div>
      <div className="space-y-2 font-bold leading-snug">
        <p className="text-sm text-white/30 sm:text-[1rem]">
          and the <Sing dur={10} delay={3.4} dim={CARD_DIM}>night goes on</Sing>
        </p>
        <p className="text-lg sm:text-2xl">
          <Sing dur={6} delay={0.4} dim="rgba(255,255,255,0.45)">every word in time</Sing>
        </p>
        <p className="text-sm text-white/30 sm:text-[1rem]">
          with the <Sing dur={11} delay={6.1} dim={CARD_DIM}>music</Sing> behind it
        </p>
      </div>
    </div>
  </div>
);

const BUTTON =
  "flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full py-3.5 pl-5 pr-6 font-semibold transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-base";

// google: whether Google sign-in is configured (GOOGLE_CLIENT_ID), from getServerSideProps.
const Login = ({ google }) => {
  const router = useRouter();
  // Shown once: read from the URL NextAuth redirected to, then dropped from it, so a refresh or a
  // later visit doesn't bring an old error back.
  const [error, setError] = useState(() => router.query.error);
  useEffect(() => {
    if (router.query.error) router.replace("/login", undefined, { shallow: true });
  }, [router]);

  return (
    <>
      <Head>
        <title>Musify — sign in</title>
      </Head>
      <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-base px-6 py-12 text-white">
        {/* Static colour glows, the same mood the player's backdrop takes from a cover. */}
        <div aria-hidden className="pointer-events-none absolute -left-[15%] -top-[20%] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(circle,rgba(29,185,84,0.16),transparent_60%)]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-[25%] -right-[10%] h-[65vmax] w-[65vmax] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.14),transparent_60%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {SPOTLIGHTS.map(([left, c, from, to, sway, glow, delay]) => (
            <span
              key={left}
              className="spotlight"
              style={{ left: `${left}%`, "--c": c, "--from": `${from}deg`, "--to": `${to}deg`, "--sway": `${sway}s`, "--glow": `${glow}s`, "--delay": `${delay}s` }}
            />
          ))}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.55)_100%)]" />

        <div className="relative flex w-full max-w-5xl flex-col items-center gap-12 lg:flex-row lg:justify-between lg:gap-16">
          <Showcase />

          <div className="flex w-full max-w-md flex-col items-center text-center lg:items-start lg:text-left">
            {/* pb/px: room for the script's descenders and slant. */}
            <h1 className="px-1 pb-2 font-script text-6xl font-bold leading-none sm:text-7xl">Musify</h1>
            <p className="mt-4 text-xl font-semibold leading-snug sm:text-2xl">
              Your music, <Sing dur={12} delay={1.2} dim="#fff">played your way.</Sing>
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-[1rem]">
              Lyrics that follow <Sing dur={9} delay={2.2} dim={TEXT_DIM}>every word</Sing>, the song&apos;s{" "}
              <Sing dur={10.5} delay={4.6} dim={TEXT_DIM}>music video</Sing> behind the player, and a{" "}
              <Sing dur={8} delay={7.3} dim={TEXT_DIM}>full-screen mode</Sing> for the big screen.
            </p>

            <ul className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
              {FEATURES.map(([Icon, label]) => (
                <li key={label} className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs text-gray-300 ring-1 ring-white/10">
                  <Icon className="h-3.5 w-3.5 text-gray-400" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
              <button
                onClick={() => {
                  setError(null);
                  signIn("spotify", { callbackUrl: "/" });
                }}
                className={`${BUTTON} bg-white text-black shadow-[0_10px_40px_rgba(29,185,84,0.25)] focus-visible:ring-spotify`}
              >
                <FaSpotify className="h-5 w-5 text-spotify" aria-hidden />
                Continue with Spotify
              </button>
              {/* Without Google sign-in configured, straight into guest mode (a full page load: the store
                  must start fresh there). */}
              {google ? (
                <button
                  onClick={() => {
                    setError(null);
                    signIn("google", { callbackUrl: "/youtube" });
                  }}
                  className={`${BUTTON} bg-white/10 text-white ring-1 ring-white/15 backdrop-blur hover:bg-white/15 focus-visible:ring-white`}
                >
                  <SiYoutubemusic className="h-5 w-5 text-[#ff0033]" aria-hidden />
                  Continue with YouTube Music
                </button>
              ) : (
                // eslint-disable-next-line @next/next/no-html-link-for-pages
                <a href="/youtube" className={`${BUTTON} bg-white/10 text-white ring-1 ring-white/15 backdrop-blur hover:bg-white/15 focus-visible:ring-white`}>
                  <SiYoutubemusic className="h-5 w-5 text-[#ff0033]" aria-hidden />
                  YouTube Music
                </a>
              )}
            </div>
            {google && (
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a href="/youtube" className="mt-3 text-sm text-gray-400 underline-offset-4 transition-colors hover:text-white hover:underline">
                or listen without an account
              </a>
            )}

            <p className="mt-5 flex items-start gap-2 text-left text-xs leading-relaxed text-gray-500">
              <FiLock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold text-gray-300">Spotify needs Premium</span> to play music in other
                apps. YouTube Music works with any account, or none.
              </span>
            </p>

            {error && (
              <p role="alert" className="mt-6 flex items-start gap-2 rounded-xl bg-white/5 px-4 py-3 text-left text-sm text-gray-300 ring-1 ring-white/10">
                <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                {ERRORS[error] ?? "Sign-in failed. Please try again."}
              </p>
            )}
          </div>
        </div>

        <p className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] text-center text-[11px] text-gray-600">
          Not affiliated with Spotify or YouTube.
        </p>
      </main>
    </>
  );
};

export async function getServerSideProps(context) {
  const elsewhere = canonicalRedirect(context);
  if (elsewhere) return elsewhere;
  // Already signed in: nothing to do here.
  const session = await getServerSession(context.req, context.res, authOptions);
  if (session) return { redirect: { destination: "/", permanent: false } };
  return { props: { google: !!process.env.GOOGLE_CLIENT_ID } };
}

export default Login;
