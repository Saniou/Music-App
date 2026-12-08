import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/store/player";
import { currentPosition } from "@/lib/playback";

// public/yt.html relays to the YouTube embed. YouTube blocks most music videos on IP origins, so
// the dev host 127.0.0.1 (needed by Spotify's redirect) loads the relay from localhost instead.
const relayOrigin = () => location.origin.replace("//127.0.0.1", "//localhost");

// The playing song's music video as a muted, full-bleed background; Spotify keeps the sound.
// It follows play/pause/seek, appears only once YouTube actually plays (no title card or error
// screen flashes), fades out on pause (hiding YouTube's pause card), and tries the next search result when a video can't be embedded
// or the user marked it wrong (rejectVideo in the store).
// Guest mode (YouTube, no Spotify): the same video is the player itself, with sound. It reports
// its time and state to the store (ytReport), and falls back to the song's own YouTube Music upload
// (the track id) when no music video plays.
export default function MusicVideo({ className = "" }) {
  const yt = usePlayer((s) => s.source === "youtube");
  const volume = usePlayer((s) => s.volume);
  const track = usePlayer((s) => s.track);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const seekAt = usePlayer((s) => s.seekAt);
  const on = usePlayer((s) => s.videoOn) || yt;
  const artist = track?.artists?.[0]?.name ?? "";
  const q = track && artist ? `artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(track.name)}` : "";

  const [found, setFound] = useState({ q: null, ids: [], start: 0 });
  const [pick, setPick] = useState({ q: null, i: 0, shownId: null });
  const frame = useRef(null);

  useEffect(() => {
    if (!on || !q) return;
    let alive = true;
    fetch(`/api/video?${q}`)
      .then((r) => r.json())
      // Start where the song is now; it's re-synced once the video actually plays.
      .then((d) => d.ids ?? [], () => [])
      .then((ids) => {
        if (!alive) return;
        if (yt) ids = [...new Set([...ids, track.id])]; // the song's own upload: always there, always in sync
        setFound({ q, ids, start: Math.floor(currentPosition(usePlayer.getState()) / 1000) });
      });
    return () => {
      alive = false;
    };
  }, [on, q, yt, track?.id]);

  const i = pick.q === q ? pick.i : 0;
  const bad = usePlayer((s) => s.badVideos[track?.id]);
  // Marking the shown video wrong drops it from the list, so the same index lands on the next one.
  const id = found.q === q ? found.ids.filter((x) => !bad?.includes(x))[i] : null;
  const shown = pick.q === q && pick.shownId != null && pick.shownId === id;

  // Every video marked wrong: go round again from the first instead of showing none. Only when there
  // are marks to clear, so videos that merely can't be embedded don't loop forever.
  const exhausted = found.q === q && found.ids.length > 0 && !id && bad?.length > 0;
  useEffect(() => {
    if (!exhausted) return;
    usePlayer.getState().clearBadVideos(track.id);
    setPick({ q, i: 0, shownId: null }); // eslint-disable-line react-hooks/set-state-in-effect -- one reset, then `exhausted` is false
  }, [exhausted, q, track?.id]);

  // Guest mode: nothing on YouTube would play (every candidate refused embedding): skip the song.
  const unplayable = yt && found.q === q && !id && !exhausted;
  useEffect(() => {
    if (!unplayable) return;
    usePlayer.setState({ notice: "YouTube won’t play this song here. Skipped to the next one." });
    usePlayer.getState().next();
  }, [unplayable]);

  // Tell the "wrong video" button what's on screen.
  useEffect(() => {
    if (shown && id && track?.id) usePlayer.setState({ shownVideo: { trackId: track.id, id } });
  }, [shown, id, track?.id]);

  const send = (func, args = []) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), relayOrigin());

  // YouTube reports state and errors (the relay tells it we're listening).
  useEffect(() => {
    if (!id) return;
    const onMsg = (e) => {
      if (e.origin !== relayOrigin() || e.source !== frame.current?.contentWindow) return;
      let d;
      try {
        d = JSON.parse(e.data);
      } catch {
        return;
      }
      if (d.event === "onError") setPick({ q, i: i + 1, shownId: null }); // 101/150: embedding blocked
      if (yt && d.event === "infoDelivery" && d.info) usePlayer.getState().ytReport(d.info);
      if (d.info?.playerState === 1 && !shown) {
        // Background mode: catch up on load time. Guest mode: the video is the clock, nothing to catch up.
        if (!yt) send("seekTo", [currentPosition(usePlayer.getState()) / 1000, true]);
        // No captions over the video: YouTube turns them on from the viewer's settings or language, and
        // cc_load_policy=0 doesn't stop that; unloading the module does. Sent once per video, on first play,
        // since the module loads with playback ("cc" is its name in older players).
        send("unloadModule", ["captions"]);
        send("unloadModule", ["cc"]);
        setPick({ q, i, shownId: id });
      }
      // Ended: loop by hand (guest mode moves on to the next song instead, in ytReport). YouTube's own
      // loop needs playlist=<id>, which makes it draw previous/play/next buttons over the video.
      if (!yt && d.info?.playerState === 0) send("seekTo", [0, true]);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [id, q, i, shown, yt]);

  // Mirror Spotify: play/pause, and jump when the user seeks.
  useEffect(() => {
    send(isPlaying ? "playVideo" : "pauseVideo");
  }, [isPlaying, id]);
  useEffect(() => {
    if (seekAt) send("seekTo", [currentPosition(usePlayer.getState()) / 1000, true]);
  }, [seekAt]);
  // Guest mode: the app's volume slider drives the video's sound (re-sent once it plays: commands sent
  // before the player is ready are dropped).
  useEffect(() => {
    if (!yt) return;
    send("setVolume", [Math.round(volume * 100)]);
    send(volume > 0 ? "unMute" : "mute");
  }, [yt, volume, id, shown]);

  if (!on || !id) return null;
  const src = `${relayOrigin()}/yt.html#${id}?autoplay=1&mute=${yt ? 0 : 1}&controls=1&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&enablejsapi=1&start=${found.start}`;

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-[1500ms] ${shown && isPlaying ? "" : "!opacity-0"} ${className}`}
    >
      {/* 16:9 scaled to cover the screen, plus extra to crop YouTube's edge chrome. controls=1 on purpose:
          with controls=0 YouTube draws a play/pause button mid-screen; this bar sits at the bottom, out
          of frame, and hides itself (nothing ever hovers it). */}
      <iframe
        key={id}
        ref={frame}
        src={src}
        title=""
        tabIndex={-1}
        allow="autoplay; encrypted-media"
        className="absolute left-1/2 top-1/2 h-[64.7vw] min-h-[115%] w-[115vw] min-w-[204.4vh] -translate-x-1/2 -translate-y-1/2 border-0"
      />
    </div>
  );
}
