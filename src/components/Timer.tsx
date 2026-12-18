import { useEffect, useState, type CSSProperties } from "react";

export function useNow(everyMs: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

const C = 2 * Math.PI * 26;

/** Ring + big number. Red and pulsing under 5 seconds. */
export function Timer({ left, total }: { left: number; total: number }) {
  const secs = Math.ceil(left / 1000);
  const danger = left < 5000;
  // The ring drains as one CSS animation over the whole shot (smooth at 60/120 fps), started where the clock was when it mounted.
  const [elapsed] = useState(() => total - left);
  return (
    <div role="timer" aria-label={`${secs} seconds left`} className={`relative size-20 shrink-0 sm:size-24 ${danger ? "animate-pulse" : ""}`}>
      <svg viewBox="0 0 60 60" className="size-full -rotate-90" aria-hidden>
        <circle cx="30" cy="30" r="26" fill="none" stroke="#ffffff1a" strokeWidth="5" />
        <circle
          cx="30"
          cy="30"
          r="26"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          stroke={danger ? "#f87171" : "#f2c14e"}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - left / total)}
          className="ring-drain"
          style={{ "--c": C, animationDuration: `${total}ms`, animationDelay: `${-elapsed}ms`, transition: "stroke .3s", filter: `drop-shadow(0 0 4px ${danger ? "#f87171" : "#f2c14e"})` } as CSSProperties}
        />
      </svg>
      <span aria-hidden className={`absolute inset-0 grid place-items-center leading-none ${danger ? "text-red-300" : ""}`}>
        <span className="text-center">
          <span className="block text-3xl font-black tabular-nums">{secs}</span>
          <span className="text-[10px] font-bold tracking-widest uppercase opacity-70">sec</span>
        </span>
      </span>
    </div>
  );
}
