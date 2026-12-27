import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Tier } from "../data/prompts.ts";
import { TIERS } from "../lib/scoring.ts";

const BTN =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[3px] px-5 py-3 transition active:scale-[.97] disabled:opacity-40 disabled:active:scale-100";
export const BTN_PRIMARY = `btn btn-go shine ${BTN} text-xl hover:brightness-110`;
export const BTN_GHOST = `btn btn-alt ${BTN} text-lg`;
export const CARD = "panel rounded-3xl bg-[#0c1626]/90 p-5";

// Every tier has an icon + name too, so colour is never the only cue.
export const TIER_STYLE: Record<Tier, string> = {
  miss: "bg-slate-700/60 text-slate-200 ring-slate-400/40",
  plankton: "bg-zinc-100/15 text-zinc-100 ring-zinc-200/40",
  "too-clever": "bg-amber-900/50 text-amber-200 ring-amber-600/50",
  schooler: "bg-emerald-500/20 text-emerald-200 ring-emerald-400/50",
  rare: "bg-sky-500/20 text-sky-200 ring-sky-400/50",
  "deep-cut": "bg-violet-500/25 text-violet-200 ring-violet-400/60",
  "one-in-a-krillion": "bg-yellow-400/25 text-yellow-100 ring-yellow-300/70 shadow-[0_0_24px_rgba(250,204,21,.35)]",
};

// Drawn for this game, so they look the same on every phone (emoji stay in the text people share).
const ICON: Record<Tier, ReactNode> = {
  miss: <path d="M3 8h9a3 3 0 1 0-3-3M3 13h14a3 3 0 1 1-3 3M3 18h6" />,
  plankton: <><path d="M4 9h9c4 0 6 1.5 7 3-1 1.5-3 3-7 3H4z" /><path d="M8 9v6" /></>,
  "too-clever": <><circle cx="6" cy="12" r="2" fill="currentColor" /><path d="M11 7a7 7 0 0 1 0 10M15 4.5a11 11 0 0 1 0 15M19 2.5a15 15 0 0 1 0 19" /></>,
  schooler: <path d="M4 4l12 12M20 4L8 16M13 19l6-6M11 19l-6-6M17 17l3 3M7 17l-3 3" />,
  rare: <><circle cx="12" cy="12" r="7" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
  "deep-cut": <path d="M12 2l2.3 6.2L20 5l-2.800 5.7L23 13l-6 1.6L18 21l-5-3.6L9 22l-.8-6L2 16l4.5-4L3 6.5l6 1.7z" fill="currentColor" fillOpacity=".3" />,
  "one-in-a-krillion": <><path d="M12 2l9 5v10l-9 5-9-5V7z" /><path d="M9.5 8l6.5 4-6.5 4z" fill="currentColor" /></>,
};
const TINT: Record<Tier, string> = { miss: "text-slate-300", plankton: "text-zinc-100", "too-clever": "text-amber-300", schooler: "text-emerald-300", rare: "text-sky-300", "deep-cut": "text-violet-300", "one-in-a-krillion": "text-yellow-300" };
export const TierIcon = ({ tier, tint }: { tier: Tier; tint?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`inline-block size-[1.1em] shrink-0 align-[-0.15em] ${tint ? TINT[tier] : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {ICON[tier]}
  </svg>
);

export function TierBadge({ tier, big }: { tier: Tier; big?: boolean }) {
  const t = TIERS[tier];
  return (
    <span
      className={`inline-flex -skew-x-9 items-center gap-1.5 rounded-[3px] font-black ring-1 ${TIER_STYLE[tier]} ${
        big ? "tag px-4 py-1 text-3xl min-[430px]:text-4xl sm:text-5xl" : "px-2.5 py-0.5 text-xs whitespace-nowrap"
      }`}
    >
      <TierIcon tier={tier} />
      {t.label}
    </span>
  );
}

const CHIP: Record<string, string> = {
  "K-pop": "bg-linear-to-r from-bm/20 to-ae/20 text-pink-100 ring-pink-300/40",
};
export const Chip = ({ category }: { category: string }) => (
  <span className={`inline-block -skew-x-9 rounded-[3px] px-3 py-1 text-xs font-bold tracking-wider uppercase ring-1 ${CHIP[category] ?? "bg-ice/10 text-sky-100 ring-ice/40"}`}>
    {category}
  </span>
);

/** A little line drawing, for buttons and headings. */
export const Icon = ({ d, className = "size-5" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`inline-block shrink-0 align-[-0.15em] ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

/** Every screen change morphs instead of cutting (View Transitions: Chrome, Safari 18+); elsewhere it just changes. */
export const smooth = (change: () => void) => {
  if (!("startViewTransition" in document) || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  document.startViewTransition(() => flushSync(change)).ready.catch(() => undefined); // skipped (a quick second tap, a hidden tab): the change still happens
};

/** Full-screen effects live on <body>: an animated (transformed) parent would otherwise trap position:fixed inside it. */
export const Overlay = ({ children }: { children: ReactNode }) => createPortal(children, document.body);

/**
 * Big title text that shrinks only when one of its words is wider than the room it has (never grows). The look asks for a narrow font
 * (index.css --font-arena) that not every phone has, and in a wide one "VICTORY!" ran off the screen. `room`: how wide it may be, if not its parent's width.
 */
export function Fit({ children, room }: { children: ReactNode; room?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = "";
      const full = parseFloat(getComputedStyle(el).fontSize);
      for (let i = 0, size = full; i < 3 && el.scrollWidth > el.clientWidth + 1; i++) {
        size = Math.max(full * 0.45, size * (el.clientWidth / el.scrollWidth) * 0.97);
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    document.fonts?.ready.then(fit, () => undefined);
    // Only a change of width: shrinking the text changes the parent's height, and refitting on that would never stop.
    let width = el.parentElement?.clientWidth;
    const watch = new ResizeObserver(() => { const w = el.parentElement?.clientWidth; if (w !== width) (width = w), fit(); });
    if (el.parentElement) watch.observe(el.parentElement);
    return () => watch.disconnect();
  }, [children]);
  return <span ref={ref} className="fit" style={room ? { maxWidth: room } : undefined}>{children}</span>;
}
