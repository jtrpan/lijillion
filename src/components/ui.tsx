import type { ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Tier } from "../data/prompts.ts";
import { TIERS } from "../lib/scoring.ts";

const BTN =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 font-bold transition active:scale-[.97] disabled:opacity-40 disabled:active:scale-100";
export const BTN_PRIMARY = `${BTN} shine bg-gradient-to-b from-sens to-[#9e0c22] text-white ring-1 ring-gold/50 shadow-[0_0_28px_rgba(227,24,55,.4)] hover:brightness-110`;
export const BTN_GHOST = `${BTN} bg-white/8 ring-1 ring-white/15 hover:bg-white/15`;
export const CARD = "rounded-3xl bg-[#0c1220]/90 p-5 ring-1 ring-white/10";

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

export function TierBadge({ tier, big }: { tier: Tier; big?: boolean }) {
  const t = TIERS[tier];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-black ring-1 ${TIER_STYLE[tier]} ${
        big ? "px-5 py-2 font-arena text-2xl font-normal min-[400px]:text-3xl sm:text-4xl" : "px-2.5 py-0.5 text-xs whitespace-nowrap"
      }`}
    >
      <span aria-hidden>{t.icon}</span>
      {t.label}
    </span>
  );
}

const CHIP: Record<string, string> = {
  BABYMONSTER: "bg-bm/20 text-pink-200 ring-bm/50",
  aespa: "bg-ae/20 text-violet-200 ring-ae/50",
  "K-pop": "bg-gradient-to-r from-bm/20 to-ae/20 text-pink-100 ring-pink-300/40",
};
export const Chip = ({ category }: { category: string }) => (
  <span className={`rounded-full px-3 py-1 text-xs font-bold tracking-wider uppercase ring-1 ${CHIP[category] ?? "bg-ice/10 text-sky-100 ring-ice/40"}`}>
    {category}
  </span>
);

/** Every screen change morphs instead of cutting (View Transitions: Chrome, Safari 18+); elsewhere it just changes. */
export const smooth = (change: () => void) => {
  if (!("startViewTransition" in document) || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  document.startViewTransition(() => flushSync(change)).ready.catch(() => undefined); // skipped (a quick second tap, a hidden tab): the change still happens
};

/** Full-screen effects live on <body>: an animated (transformed) parent would otherwise trap position:fixed inside it. */
export const Overlay = ({ children }: { children: ReactNode }) => createPortal(children, document.body);
