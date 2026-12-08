import { forwardRef, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { useShallow } from "zustand/react/shallow";
import Image from "next/image";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { FiAlertCircle, FiBarChart2, FiChevronDown, FiChevronUp, FiList, FiLock, FiSearch, FiThumbsDown, FiVideo, FiVideoOff, FiX } from "react-icons/fi";
import Equalizer, { Loader } from "./equalizer";
import Lyrics from "./lyrics";
import MusicVideo from "./musicVideo";
import { BsPlayFill } from "react-icons/bs";
import { coverUrl, formatTime, matchesQuery } from "@/lib/playback";
import useSpotify from "@/hooks/useSpotify";
import usePlayback from "@/hooks/usePlayback";
import { playlistTotal, usePlayer, YT_CHART, YT_MINE } from "@/store/player";
import NowPlaying from "./nowPlaying";
import Timeline from "./timeline";
import TopBar from "./topBar";
import PlaylistMenu from "./playlistMenu";
import EdgeDrop from "./edgeDrop";

// Overlays that start closed load after the first paint, keeping them out of the initial bundle.
const Drawer = dynamic(() => import("./drawer"), { ssr: false });
const ArtistPage = dynamic(() => import("./artistPage"), { ssr: false });
const ShortcutsHelp = dynamic(() => import("./shortcutsHelp"), { ssr: false });
const Ambient = dynamic(() => import("./ambient"), { ssr: false });
const PipPlayer = dynamic(() => import("./pipPlayer"), { ssr: false });

// source "youtube": guest mode (pages/youtube.js), no Spotify account; the music video is the player.
const Experience = ({ source = "spotify" }) => {
  // Before anything renders or runs, so every child and effect sees the right source. Client-only:
  // pages/youtube.js doesn't server-render, and the store is a module singleton shared by requests.
  useState(() => source === "youtube" && usePlayer.setState({ source, userId: "youtube" }));
  const yt = source === "youtube";
  useSpotify(); // must run first: sets the access token the effects below rely on
  usePlayback();

  const { data: sessionData, status: authStatus } = useSession();
  const user = sessionData?.user;
  // YouTube Music mode, signed in with Google: the account's music. Otherwise a guest there.
  const googleUser = yt && user?.provider === "google";
  const token = !yt && user?.provider !== "google" ? user?.accessToken : null; // Spotify's
  const { playlist, tracks, activeIndex, status, track, isPlaying, contextUri } = usePlayer(
    useShallow((s) => ({
      playlist: s.playlist,
      tracks: s.tracks,
      activeIndex: s.activeIndex,
      status: s.status,
      track: s.track,
      isPlaying: s.isPlaying,
      contextUri: s.contextUri,
    }))
  );
  const { loadPlaylists, togglePlay, next, prev, playIndex, resumePlayback } = usePlayer.getState();
  const resume = usePlayer((s) => s.resume);
  // The server can't read the saved choice: render its default ("on") until hydrated.
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const videoOn = usePlayer((s) => s.videoOn) || !hydrated;
  // A video is on screen for this song and not already marked wrong.
  const videoOnScreen = usePlayer(
    (s) => (s.videoOn || s.source === "youtube") && !!s.track && s.shownVideo?.trackId === s.track.id && !s.badVideos[s.track?.id]?.includes(s.shownVideo.id)
  );
  const playingFrom = usePlayer((s) => s.playingFrom);
  const ambientOpen = usePlayer((s) => s.ambientOpen);
  // The full playlist object omits the count for playlists the user doesn't own; the library list has it.
  const total = usePlayer((s) => playlistTotal(s.playlists.find((p) => p.id === s.playlistId)) || playlistTotal(s.playlist));

  useEffect(() => {
    if (token) loadPlaylists(user.username);
  }, [token, user?.username, loadPlaylists]);
  // YouTube Music mode starts on the account's mix, or for a guest on the global chart.
  useEffect(() => {
    if (!yt || authStatus === "loading") return;
    const p = usePlayer.getState();
    if (googleUser) p.loadYouTubeLibrary();
    if (!p.playlistId) p.selectPlaylist(...(googleUser ? YT_MINE[0] : YT_CHART));
  }, [yt, authStatus, googleUser]);

  const searchRef = useRef(null);
  const playlistId = usePlayer((s) => s.playlistId);
  // The query belongs to the playlist it was typed in, so a new playlist starts unfiltered
  // without an effect resetting it.
  const [search, setSearch] = useState({ playlistId: null, query: "" });
  const query = search.playlistId === playlistId ? search.query : "";
  // Header and timeline can be tucked away (H toggles both); each comes back from its edge drop.
  const [hidden, setHidden] = useState({ header: false, footer: false });
  const hide = (part, value = true) => setHidden((h) => ({ ...h, [part]: value }));
  const setQuery = (q) => setSearch({ playlistId, query: q });
  // Keep each track's index in the full list: that is what playback and highlighting use.
  const visible = useMemo(
    () => tracks.map((track, index) => ({ track, index })).filter(({ track }) => matchesQuery(track, query)),
    [tracks, query]
  );

  useEffect(() => {
    const onKey = (e) => {
      // Focused controls handle their own keys; otherwise Space on a focused button would toggle twice.
      if (e.target.closest?.("button, input, textarea, select, a, [contenteditable]")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
      const p = usePlayer.getState();
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const handled = {
        "/": () => searchRef.current?.focus(),
        "?": () => p.toggleHelp(),
        l: () => p.toggleLyrics(),
        f: () => p.toggleAmbient(),
        v: () => p.toggleVideo(),
        n: () => p.rejectVideo(),
        h: () => setHidden((h) => (h.header && h.footer ? { header: false, footer: false } : { header: true, footer: true })),
        m: () => p.toggleMute(),
        " ": () => p.togglePlay(),
        ArrowRight: () => (e.shiftKey ? p.seekBy(10_000) : p.next()),
        ArrowLeft: () => (e.shiftKey ? p.seekBy(-10_000) : p.prev()),
        ArrowUp: () => p.nudgeVolume(0.1),
        ArrowDown: () => p.nudgeVolume(-0.1),
      }[key];
      if (!handled) return;
      e.preventDefault(); // no page scroll on Space / arrows
      handled();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A play-only playlist counts as playing only when Spotify plays from *it*; otherwise switching
  // between them would keep showing the previous playlist's track under the new title.
  const playingHere = !!track && (status !== "context" || contextUri === playlist?.uri);
  // Music the user started from an artist page or search: show it (with "Playing from") rather than
  // the play-only intro card, or the screen hides what's playing and the way back to the artist.
  const playingElsewhere = !!track && !!playingFrom;
  const view =
    status === "loading" || status === "idle"
      ? "status"
      : status === "context"
      ? playingHere || playingElsewhere
        ? "player"
        : "intro"
      : status === "ready" || track
      ? "player"
      : "status";

  // Show what Spotify is actually playing; before anything plays, the selected track.
  const shown = view === "player" ? track ?? tracks[activeIndex] ?? null : null;
  const backdrop = shown?.album?.images?.[0]?.url ?? (view === "intro" ? playlist?.images?.[0]?.url : null);
  // Desktop, while the music video plays: the cover and the lyrics step aside to the edges and turn
  // in towards the middle like panels around the viewer, and the timeline sinks lower, so the video
  // gets the centre of the screen. Transforms only, so it glides and costs no layout. The shift is
  // the side margin minus ~70px (the near edge looks wider in perspective) (row = 448 player + gap + lyrics panel; see usePanelSize in lyrics).
  const spread = view === "player" && videoOnScreen;

  return (
    // dvh: on phones the browser bars come and go; 100vh would push the timeline off screen.
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-base text-white">
      <BackdropGlow url={backdrop} />
      {/* Dimmed so the player stays readable over it. No blur: re-blurring a full-screen video every
          frame costs far more GPU than it adds. */}
      {/* Guest mode: the video is the player, full brightness and unobscured in the middle (YouTube's
          rules); ambient mode, when open, runs it instead, so there's never a second one playing. */}
      {view === "player" && !(yt && ambientOpen) && <MusicVideo className={yt ? "z-0" : "z-0 opacity-40"} />}

      {/* Phones: the title takes the space between the buttons. sm+: it floats dead center. */}
      {hidden.header && <EdgeDrop side="top" label="Show header" Icon={FiChevronDown} onClick={() => hide("header", false)} />}
      {hidden.footer && <EdgeDrop side="bottom" label="Show timeline" Icon={FiChevronUp} onClick={() => hide("footer", false)} />}
      {/* Hidden parts slide off screen but keep their space, so the player doesn't jump. inert: out of
          the tab order and the accessibility tree while gone. */}
      <header inert={hidden.header} className={`relative z-20 flex transition-[transform,opacity] duration-500 ease-out ${hidden.header ? "-translate-y-full opacity-0" : ""} items-center justify-between gap-3 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pb-5 sm:pt-[max(1.25rem,env(safe-area-inset-top))]`}>
        <PlaylistMenu />
        {/* px/py: room for script descenders and slant, which truncate would otherwise clip. */}
        <h1 className="pointer-events-none min-w-0 flex-1 truncate px-2 py-1 text-center font-script text-xl font-bold leading-normal sm:absolute sm:left-1/2 sm:max-w-[50vw] sm:-translate-x-1/2 sm:text-4xl">
          {playlist?.name ?? "Musify"}
        </h1>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Phones: these live at the top of the profile menu instead (see TopBar). */}
          <div className={`items-center gap-2 ${yt ? "flex" : "hidden sm:flex"}`}>
          {(yt ? [["search", FiSearch, "Search YouTube Music"]] : HEADER_ACTIONS).map(([view, Icon, label]) => (
            <button
              key={view}
              onClick={() => usePlayer.getState().openDrawer(view)}
              aria-label={label}
              title={label}
              className="rounded-full p-2 text-gray-300 transition-colors duration-200 hover:bg-white/10 hover:text-white"
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
          {!yt && (<button
            onClick={usePlayer.getState().toggleVideo}
            aria-pressed={videoOn}
            aria-label="Music video background"
            title={`Music video: ${videoOn ? "on" : "off"} (V)`}
            className={`rounded-full p-2 transition-colors duration-200 hover:bg-white/10 ${videoOn ? "text-white" : "text-gray-500 hover:text-white"}`}
          >
            {videoOn ? <FiVideo className="h-4 w-4" /> : <FiVideoOff className="h-4 w-4" />}
          </button>)}
          {videoOnScreen && (
            <button
              onClick={usePlayer.getState().rejectVideo}
              aria-label="Wrong music video, try another"
              title="Wrong video? Try another (N)"
              className="rounded-full p-2 text-gray-300 transition-colors duration-200 hover:bg-white/10 hover:text-white"
            >
              <FiThumbsDown className="h-4 w-4" />
            </button>
          )}
          </div>
          <button
            onClick={() => hide("header")}
            aria-label="Hide header (H hides all)"
            title="Hide header (H hides all)"
            className="rounded-full p-2 text-gray-300 transition-colors duration-200 hover:bg-white/10 hover:text-white"
          >
            <FiChevronUp className="h-4 w-4" />
          </button>
          {yt && !googleUser ? (
            // A full page load: the store holds guest-mode state.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/login"
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black transition-transform duration-200 hover:scale-105"
            >
              Sign in
            </a>
          ) : (
          <TopBar
            nav={yt ? [] : HEADER_ACTIONS.map(([view, Icon, label]) => ({ label, Icon, onClick: () => usePlayer.getState().openDrawer(view) }))}
            videoOn={yt ? null : videoOn}
            canRejectVideo={videoOnScreen}
          />
          )}
        </div>
      </header>
      <ArtistPage />
      <Drawer />
      <ShortcutsHelp />
      <Ambient />
      <PipPlayer />

      <Notice />

      <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4">
        {/* One fade between views; the player keeps one key so track changes don't remount it. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view === "intro" ? `intro-${playlist?.id}` : view}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-full justify-center"
          >
            {view === "player" ? (
              // Desktop: lyrics open beside the player; the panel animates its own width, which glides
              // the player aside (see Lyrics).
              <div className="flex w-full items-center justify-center lg:[perspective:1400px]">
                <div
                  className={`flex w-full max-w-md justify-center transition-transform duration-700 ease-out ${
                    spread ? "lg:[transform:translateX(calc(304px_-_33vw))_rotateY(24deg)] xl:[transform:translateX(calc(548px_-_50vw))_rotateY(28deg)]" : ""
                  }`}
                >
                  <NowPlaying
                    track={shown}
                    isPlaying={isPlaying}
                    onPlayPause={togglePlay}
                    onNext={next}
                    onPrev={prev}
                    // While Spotify plays, it owns the queue (shuffle/repeat), so skipping is always allowed.
                    hasNext={!!track || activeIndex < tracks.length - 1}
                    hasPrev={!!track || activeIndex > 0}
                    // Music from elsewhere: a way back to the selected playlist, where it was left off.
                    backTo={playingElsewhere && playlist?.name ? { label: playlist.name, onClick: resumePlayback } : null}
                  />
                </div>
                <div
                  className={`transition-transform duration-700 ease-out ${
                    spread ? "lg:[transform:translateX(calc(33vw_-_304px))_rotateY(-24deg)] xl:[transform:translateX(calc(50vw_-_548px))_rotateY(-28deg)]" : ""
                  }`}
                >
                  <Lyrics track={shown} />
                </div>
              </div>
            ) : view === "intro" ? (
              <PlayOnlyIntro
                playlist={playlist}
                // Not togglePlay: another playlist may be playing, and that would pause it.
                onPlay={resumePlayback}
                resumeTrack={resume && tracks.find((t) => t.uri === resume.uri)}
                resumeMs={resume?.positionMs}
              />
            ) : (
              <StatusMessage status={status} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer
        inert={hidden.footer}
        className={`relative z-10 transition-[transform,opacity] duration-700 ease-out ${hidden.footer ? "translate-y-full opacity-0" : spread ? "lg:translate-y-6" : ""} pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:pb-[max(2rem,env(safe-area-inset-bottom))]`}>
        {status === "context" && playingHere && (
          <PlayOnlyBadge found={tracks.length} total={total} />
        )}
        {(status === "ready" || (status === "context" && tracks.length > 0)) && (
          <>
            <button
              onClick={() => hide("footer")}
              aria-label="Hide timeline (H hides all)"
              title="Hide timeline (H hides all)"
              className="absolute right-4 top-2 rounded-full p-2 text-gray-300 transition-colors duration-200 hover:bg-white/10 hover:text-white sm:right-6"
            >
              <FiChevronDown className="h-4 w-4" />
            </button>
            <PlaylistSearch
              ref={searchRef}
              value={query}
              onChange={setQuery}
              count={visible.length}
              onSubmit={() => visible[0] && playIndex(visible[0].index)}
            />
            <Timeline items={visible} activeIndex={activeIndex} onSelect={playIndex} />
          </>
        )}
      </footer>
    </div>
  );
};

const noSubscribe = () => () => {};

const HEADER_ACTIONS = [
  ["search", FiSearch, "Search Spotify"],
  ["queue", FiList, "Queue"],
  ["stats", FiBarChart2, "Your top"],
];

const PLAY_ONLY_WHY =
  "Spotify only shares the track list of playlists you own or collaborate on. You can still play this one — the timeline fills with what played and the next ~20 tracks Spotify has queued.";
const PLAY_ONLY_TIP = "Want search and the full timeline? In Spotify, select all its songs → Add to playlist → New playlist.";

// Shown instead of an empty screen when a playlist isn't the user's.
const PlayOnlyIntro = ({ playlist, onPlay, resumeTrack, resumeMs }) => {
  const cover = coverUrl(playlist?.images, 448);
  // Spotify needs a moment before it reports the new context; say so instead of looking stuck.
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    if (!starting) return;
    const id = setTimeout(() => setStarting(false), 8000); // gave up: the notice explains why
    return () => clearTimeout(id);
  }, [starting]);
  return (
    <div className="flex max-w-sm flex-col items-center px-2 text-center">
      <div className="relative h-44 w-44 overflow-hidden rounded-2xl bg-elevated shadow-2xl ring-1 ring-white/10 sm:h-56 sm:w-56">
        {cover && <Image src={cover} alt="" fill sizes="224px" className="object-cover" />}
        <span className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white backdrop-blur" aria-hidden>
          <FiLock className="h-3.5 w-3.5" />
        </span>
      </div>
      <h2 className="mt-6 text-lg font-semibold">This playlist is play-only</h2>
      <p className="mt-2 text-sm leading-relaxed text-gray-400">{PLAY_ONLY_WHY}</p>
      <button
        onClick={() => {
          setStarting(true);
          onPlay();
        }}
        disabled={starting}
        className="mt-6 flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition-transform duration-200 hover:scale-105 disabled:scale-100 disabled:opacity-70"
      >
        {starting ? <Equalizer className="h-4 w-4" /> : <BsPlayFill className="h-5 w-5" />}
        {starting ? "Starting…" : resumeTrack ? "Continue" : "Play playlist"}
      </button>
      {resumeTrack && !starting && (
        <p className="mt-2 max-w-full truncate text-xs text-gray-400">
          from “{resumeTrack.name}” at {formatTime(resumeMs)}
        </p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-gray-500">{PLAY_ONLY_TIP}</p>
    </div>
  );
};

// While a play-only playlist plays: a reminder that the timeline only holds what has played so far.
const PlayOnlyBadge = ({ found, total }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  // Close on a press anywhere outside, or Esc.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative mx-auto mb-2 flex w-max max-w-[calc(100%-2rem)] flex-col items-center">
      <div className="flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs text-gray-400 ring-1 ring-white/10">
        <FiLock className="h-3 w-3 shrink-0" aria-hidden />
        <span className="truncate">
          Play-only · {total ? `${Math.min(found, total)} of ${total}` : found} found
        </span>
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="shrink-0 text-gray-300 underline decoration-white/30 underline-offset-2 hover:text-white"
        >
          Why?
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full z-30 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl bg-elevated p-3 text-left text-xs leading-relaxed text-gray-300 shadow-2xl ring-1 ring-white/10"
          >
            <p>{PLAY_ONLY_WHY}</p>
            <p className="mt-2 text-gray-500">{PLAY_ONLY_TIP}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Same pill as "Open in Spotify". Enter plays the first match, Esc clears, "/" focuses it from anywhere.
const PlaylistSearch = forwardRef(function PlaylistSearch({ value, onChange, onSubmit, count }, ref) {
  return (
    <div className="mx-auto mb-2 flex w-[calc(100%-2rem)] max-w-xs items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-sm text-gray-300 ring-1 ring-white/10 transition-colors duration-200 focus-within:bg-white/10 focus-within:ring-white/25">
      <FiSearch className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
      <input
        ref={ref}
        type="search"
        value={value}
        placeholder="Search this playlist"
        aria-label="Search this playlist"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit();
          else if (e.key === "Escape") {
            onChange("");
            e.currentTarget.blur();
          }
        }}
        className="min-w-0 flex-1 bg-transparent placeholder:text-gray-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <>
          <span className="shrink-0 text-xs tabular-nums text-gray-500">{count}</span>
          <button onClick={() => onChange("")} aria-label="Clear search" className="icon-btn shrink-0">
            <FiX className="h-4 w-4" />
          </button>
        </>
      ) : (
        <kbd className="hidden shrink-0 rounded border border-white/10 px-1.5 text-[10px] text-gray-500 sm:inline">/</kbd>
      )}
    </div>
  );
});

const Notice = () => {
  const notice = usePlayer((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => usePlayer.setState({ notice: null }), 6000);
    return () => clearTimeout(id);
  }, [notice]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(5rem+env(safe-area-inset-top))] z-40 flex justify-center px-4">
      {notice && (
        <p className="pointer-events-auto max-w-md animate-[toastIn_0.2s_cubic-bezier(0.22,1,0.36,1)] rounded-xl bg-elevated/90 px-4 py-3 text-sm text-gray-200 shadow-2xl ring-1 ring-white/10 backdrop-blur">
          {notice}
        </p>
      )}
    </div>
  );
};

const StatusMessage = ({ status }) => {
  const ytText = usePlayer((s) => (s.source === "youtube" ? s.statusText ?? (status === "empty" ? "Nothing here yet." : null) : null));
  if (status === "loading" || status === "idle") return <Loader text="Loading your music…" className="py-0" />;
  const messages = {
    empty:
      "No tracks here. Spotify only shares the tracks of playlists you own or collaborate on — pick one of yours from “Playlists”.",
    error:
      "Spotify wouldn’t return this playlist’s tracks. Sign out and sign in again to refresh permissions, then try another playlist.",
  };
  return (
    <div className="flex max-w-sm flex-col items-center gap-3 text-center text-gray-400">
      <FiAlertCircle className="h-7 w-7 text-gray-500" />
      <p className="text-sm">{ytText ?? messages[status] ?? "Something went wrong."}</p>
    </div>
  );
};

const BackdropGlow = ({ url }) => {
  if (!url) return null;
  return (
    <div
      key={url}
      className="pointer-events-none absolute inset-0 z-0 animate-[fadeIn_1.2s_ease] bg-cover bg-center opacity-20 blur-3xl saturate-150 cover-glow"
      style={{ backgroundImage: `url(${url})` }}
    />
  );
};

export default Experience;
