import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/store/player";
import { currentPosition } from "@/lib/playback";

// public/yt.html relays to the YouTube embed. YouTube blocks most music videos on IP origins, so
// the dev host 127.0.0.1 (needed by Spotify's redirect) loads the relay from localhost instead.
const relayOrigin = () => location.origin.replace("//127.0.0.1", "//localhost");

// The playing song's music video as a muted, full-bleed background; Spotify keeps the sound.
// It follows play/pause/seek, appears only once YouTube actually plays (no title card or error
// screen flashes), fades out on pause (hiding YouTube's pause card), and tries the next search result when a video can't be embedded.
export default function MusicVideo({ className = "" }) {
  const track = usePlayer((s) => s.track);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const seekAt = usePlayer((s) => s.seekAt);
  const on = usePlayer((s) => s.videoOn);
  const artist = track?.artists?.[0]?.name ?? "";
  const q = track && artist ? `artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(track.name)}` : "";

  const [found, setFound] = useState({ q: null, ids: [], start: 0 });
  const [pick, setPick] = useState({ q: null, i: 0, shown: false });
  const frame = useRef(null);

  useEffect(() => {
    if (!on || !q) return;
    let alive = true;
    fetch(`/api/video?${q}`)
      .then((r) => r.json())
      // Start where the song is now; it's re-synced once the video actually plays.
      .then((d) => alive && setFound({ q, ids: d.ids ?? [], start: Math.floor(currentPosition(usePlayer.getState()) / 1000) }))
      .catch(() => alive && setFound({ q, ids: [], start: 0 }));
    return () => {
      alive = false;
    };
  }, [on, q]);

  const i = pick.q === q ? pick.i : 0;
  const shown = pick.q === q && pick.shown;
  const id = found.q === q ? found.ids[i] : null;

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
      if (d.event === "onError") setPick({ q, i: i + 1, shown: false }); // 101/150: embedding blocked
      if (d.info?.playerState === 1 && !shown) {
        send("seekTo", [currentPosition(usePlayer.getState()) / 1000, true]); // catch up on load time
        setPick({ q, i, shown: true });
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [id, q, i, shown]);

  // Mirror Spotify: play/pause, and jump when the user seeks.
  useEffect(() => {
    send(isPlaying ? "playVideo" : "pauseVideo");
  }, [isPlaying, id]);
  useEffect(() => {
    if (seekAt) send("seekTo", [currentPosition(usePlayer.getState()) / 1000, true]);
  }, [seekAt]);

  if (!on || !id) return null;
  const src = `${relayOrigin()}/yt.html#${id}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&loop=1&playlist=${id}&modestbranding=1&playsinline=1&rel=0&enablejsapi=1&start=${found.start}`;

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-[1500ms] ${shown && isPlaying ? "" : "!opacity-0"} ${className}`}
    >
      {/* 16:9 scaled to cover the screen, plus a little extra to crop YouTube's edge chrome. */}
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
