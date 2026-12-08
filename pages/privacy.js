import Head from "next/head";

// Linked from the login page and from the Google OAuth consent screen (Google's verification of the
// youtube.readonly scope requires it, including the YouTube API Services disclosures below).
const UPDATED = "December 9, 2026";

const A = ({ href, children }) => (
  <a href={href} className="text-white underline underline-offset-4 hover:text-spotify" target="_blank" rel="noreferrer">
    {children}
  </a>
);

const Section = ({ title, children }) => (
  <section className="mt-8">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    <div className="mt-2 space-y-3">{children}</div>
  </section>
);

export default function Privacy() {
  return (
    <>
      <Head>
        <title>Musify — privacy policy</title>
      </Head>
      <main className="min-h-[100dvh] bg-base px-6 py-12 text-gray-300">
        <article className="mx-auto max-w-2xl text-sm leading-relaxed sm:text-[1rem]">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/login" className="text-xs text-gray-500 hover:text-white">
            ← Musify
          </a>
          <h1 className="mt-4 text-3xl font-bold text-white">Privacy policy</h1>
          <p className="mt-2 text-xs text-gray-500">Last updated {UPDATED}</p>

          <p className="mt-6">
            Musify is a personal portfolio project: a music player for Spotify and YouTube Music. It has no
            database, no ads and no analytics, and it does not sell or share your data.
          </p>

          <Section title="What Musify accesses">
            <p>
              <strong className="text-white">With Google (YouTube Music):</strong> your name, email address and
              profile picture, to show who is signed in, and read-only access to your YouTube account (the{" "}
              <code>youtube.readonly</code> permission). It is used only to list your playlists and liked videos
              and to play them. Musify cannot change anything in your YouTube account.
            </p>
            <p>
              <strong className="text-white">With Spotify:</strong> your profile, playlists, liked songs, top
              artists and tracks, and playback control, to show your library and play it.
            </p>
            <p>Without an account, Musify accesses nothing about you.</p>
          </Section>

          <Section title="How it is stored">
            <p>
              Sign-in tokens are kept in an encrypted cookie in your browser, so you stay signed in. Musify&apos;s
              server uses them only to pass your requests on to Google or Spotify and keeps no copy. Your
              library is never stored on the server.
            </p>
            <p>
              Settings and where you left off (volume, lyrics size, the last playlist, videos you marked as
              wrong) are kept in your browser&apos;s local storage. Clearing your browser data removes them.
            </p>
          </Section>

          <Section title="Other services">
            <p>
              To show lyrics, music videos and artist details, the title and artist of the song playing are sent to{" "}
              <A href="https://lrclib.net">LRCLIB</A>, YouTube, Deezer and Wikipedia. Nothing that identifies you is
              sent with them.
            </p>
          </Section>

          <Section title="YouTube API Services">
            <p>
              Musify uses YouTube API Services. By using its YouTube features you agree to the{" "}
              <A href="https://www.youtube.com/t/terms">YouTube Terms of Service</A>. Google&apos;s handling of your
              data is described in the <A href="https://policies.google.com/privacy">Google Privacy Policy</A>.
            </p>
            <p>
              Musify&apos;s use of information received from Google APIs adheres to the{" "}
              <A href="https://developers.google.com/terms/api-services-user-data-policy">
                Google API Services User Data Policy
              </A>
              , including the Limited Use requirements.
            </p>
          </Section>

          <Section title="Removing access">
            <p>
              Sign out from the menu under your name. To revoke Musify&apos;s access entirely, remove it in your{" "}
              <A href="https://myaccount.google.com/permissions">Google account permissions</A> or your{" "}
              <A href="https://www.spotify.com/account/apps/">Spotify account&apos;s apps</A>.
            </p>
          </Section>

          <Section title="Contact">
            <p>
              Questions or requests: open an issue on <A href="https://github.com/Saniou/Music-App/issues">GitHub</A>.
            </p>
          </Section>
        </article>
      </main>
    </>
  );
}
