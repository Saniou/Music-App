import { useEffect, useId, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";

// A hidden bar's way back. With a mouse: a liquid drop on the screen edge (Drop). On touch screens,
// where nothing hovers: a grabber, and a swipe in from that edge pulls the bar back (Swipe).
const EdgeDrop = (props) => {
  const [touch] = useState(() => matchMedia("(hover: none)").matches);
  return touch ? <Swipe {...props} /> : <Drop {...props} />;
};

const ZONE = 80; // px from the edge a swipe has to start in (clear of iOS's home-indicator strip)
const PULL = 40; // px the finger travels before the bar comes back

const Swipe = ({ side, label, onClick }) => {
  const open = useRef(onClick);
  useEffect(() => {
    open.current = onClick;
  });
  useEffect(() => {
    const dir = side === "top" ? 1 : -1; // the way into the screen
    let startY = null;
    const onStart = (e) => {
      const y = e.touches[0].clientY;
      startY = (side === "top" ? y < ZONE : y > innerHeight - ZONE) ? y : null;
    };
    const onMove = (e) => {
      if (startY === null) return;
      const pulled = (e.touches[0].clientY - startY) * dir;
      if (pulled <= 0) return;
      e.preventDefault(); // the pull is ours: no pull-to-refresh or page bounce
      if (pulled > PULL) {
        startY = null;
        open.current();
      }
    };
    addEventListener("touchstart", onStart, { passive: true });
    addEventListener("touchmove", onMove, { passive: false });
    return () => {
      removeEventListener("touchstart", onStart);
      removeEventListener("touchmove", onMove);
    };
  }, [side]);

  // The grabber hints at the swipe; tapping it works too.
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`absolute left-1/2 z-30 flex h-10 w-28 -translate-x-1/2 justify-center ${
        side === "top" ? "top-[env(safe-area-inset-top)] items-start pt-2" : "bottom-[env(safe-area-inset-bottom)] items-end pb-2"
      }`}
    >
      <span className="h-1 w-10 rounded-full bg-white/40" />
    </button>
  );
};

// As the cursor nears, a drop swells out of a sliver on the edge and turns into a button; as it
// leaves, the drop sinks back and melts into the edge. The "goo" filter (blur, then a hard alpha
// threshold) merges the drop and the sliver into one shape.
const REACH = 220; // px from the edge's anchor at which the drop starts to form

const Drop = ({ side, label, Icon, onClick }) => {
  const id = useId();
  const ref = useRef(null);
  const near = useMotionValue(0);
  const t = useSpring(near, { stiffness: 170, damping: 14 }); // underdamped: a little wobble, like liquid
  const out = side === "top" ? 1 : -1;
  const dropY = useTransform(t, [0, 1], [0, 42]);
  const r = useTransform(t, [0, 1], [8, 22]);
  const puddle = useTransform(t, [0, 1], [44, 30]); // the sliver gives up what the drop takes
  const opacity = useTransform(t, [0, 1], [0.3, 0.95]);
  const buttonY = useTransform(dropY, (y) => y * out);
  const iconOpacity = useTransform(t, [0.55, 0.9], [0, 1]);

  useEffect(() => {
    const onMove = (e) => {
      const box = ref.current.getBoundingClientRect();
      const edgeY = side === "top" ? box.top : box.bottom;
      near.set(Math.max(0, 1 - Math.hypot(e.clientX - (box.left + box.width / 2), e.clientY - edgeY) / REACH));
    };
    const away = () => near.set(0);
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", away);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", away);
    };
  }, [side, near]);

  return (
    <div ref={ref} className={`pointer-events-none absolute left-1/2 z-30 h-24 w-40 -translate-x-1/2 ${side === "top" ? "top-0" : "bottom-0"}`}>
      <svg viewBox="0 0 160 96" className={`h-full w-full ${side === "top" ? "" : "-scale-y-100"}`} aria-hidden>
        <filter id={id}>
          <feGaussianBlur stdDeviation="6" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
        <motion.g filter={`url(#${id})`} fill="white" style={{ opacity }}>
          <motion.ellipse cx="80" cy="0" rx={puddle} ry="8" />
          <motion.circle cx="80" cy={dropY} r={r} />
        </motion.g>
      </svg>
      {/* Keyboard: focusing pulls the drop out fully. */}
      <motion.button
        onClick={onClick}
        onFocus={() => near.set(1)}
        onBlur={() => near.set(0)}
        aria-label={label}
        title={label}
        style={{ x: "-50%", y: buttonY }}
        className={`pointer-events-auto absolute left-1/2 grid h-11 w-11 place-items-center rounded-full text-black focus:outline-none ${
          side === "top" ? "-top-[22px]" : "-bottom-[22px]"
        }`}
      >
        <motion.span style={{ opacity: iconOpacity }}>
          <Icon className="h-4 w-4" />
        </motion.span>
      </motion.button>
    </div>
  );
};

export default EdgeDrop;
