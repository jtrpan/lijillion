import { type CSSProperties, useEffect, useMemo, useState } from "react";
import type { Prompt, Tier } from "../data/prompts.ts";
import { loadLists } from "../lib/lists-browser.ts";
import { judge, key, liveCheck, MAX_POINTS, RANKS, rankFor, shareText, TIERS, total, validAnswers, type Outcome } from "../lib/scoring.ts";
import { Celebrate } from "./Celebrate.tsx";
import { CountUp } from "./Feedback.tsx";
import type { Run } from "./GameScreen.tsx";
import { BTN_GHOST, BTN_PRIMARY, Chip } from "./ui.tsx";

const ORDER: Tier[] = ["one-in-a-krillion", "deep-cut", "rare", "schooler", "too-clever", "plankton"];
/** Tier colour for points and labels (the icon and name are always there too, so colour is never the only cue). */
const TEXT: Record<Tier, string> = {
  miss: "text-slate-400",
  plankton: "text-zinc-200",
  "too-clever": "text-amber-300",
  schooler: "text-emerald-300",
  rare: "text-sky-300",
  "deep-cut": "text-violet-300",
  "one-in-a-krillion": "text-yellow-300",
};
const RING: Record<Tier, string> = {
  miss: "ring-slate-500/60 opacity-60",
  plankton: "ring-zinc-200/70",
  "too-clever": "ring-amber-400/80",
  schooler: "ring-emerald-400/80",
  rare: "ring-sky-400/90",
  "deep-cut": "ring-violet-400 shadow-[0_0_14px_rgba(167,139,250,.7)]",
  "one-in-a-krillion": "ring-yellow-300 shadow-[0_0_22px_rgba(250,204,21,.9)]",
};

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Plain-http / older browsers: the old-school way.
    const t = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
}

// ── Shot chart: the net from the front. Higher = rarer (Bar Down under the bar, the Michigan top cheese, misses off the post).
const BAND: Record<Exclude<Tier, "miss">, [y: number, x0: number, x1: number]> = {
  "one-in-a-krillion": [11, 90, 10], // top cheese, in the corners
  "deep-cut": [24, 26, 74], // off the crossbar
  rare: [38, 14, 86],
  schooler: [55, 22, 78],
  "too-clever": [71, 32, 68],
  plankton: [86, 38, 62],
};
const LINES = Object.entries(BAND).map(([t, [y]]) => [t as Tier, y] as const);
// The net fills x 20–280 of a 360-wide frame; the tier column (like Krillion's depth ruler) sits right of the post.
const W = 372;
const SHORT: Partial<Record<Tier, string>> = { "one-in-a-krillion": "MICHIGAN", plankton: "EMPTY NET" };
const left = (netX: number) => `${((20 + 2.6 * netX) / W) * 100}%`;
const LABEL: Record<Tier, string> = { miss: "#94a3b8", plankton: "#e4e4e7", "too-clever": "#fcd34d", schooler: "#6ee7b7", rare: "#7dd3fc", "deep-cut": "#c4b5fd", "one-in-a-krillion": "#fde047" };

function spots(outcomes: (Outcome | undefined)[]) {
  const by = new Map<Tier, number[]>();
  outcomes.forEach((o, i) => by.set(o?.tier ?? "miss", [...(by.get(o?.tier ?? "miss") ?? []), i]));
  const at: { x: number; y: number }[] = [];
  for (const [tier, idx] of by)
    idx.forEach((i, j) => {
      const n = idx.length;
      if (tier === "miss") at[i] = { x: j % 2 ? 100 : 0, y: 32 + 15 * Math.floor(j / 2) }; // rang off the posts, alternating sides
      else {
        const [y, a, b] = BAND[tier];
        at[i] = { x: n === 1 ? a : a + ((b - a) * j) / (n - 1), y: y + (n > 3 ? (j % 2) * 7 : 0) };
      }
    });
  return at;
}

function ShotChart({ outcomes }: { outcomes: (Outcome | undefined)[] }) {
  const at = spots(outcomes);
  const lit = outcomes.some((o) => o?.tier === "one-in-a-krillion");
  return (
    <figure className="relative mx-auto aspect-[93/50] w-full max-w-lg" aria-label={`Shot chart: ${outcomes.map((o, i) => `shot ${i + 1} ${TIERS[o?.tier ?? "miss"].label}`).join(", ")}`}>
      <svg viewBox={`0 0 ${W} 200`} className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <pattern id="mesh" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0H10M0 0V10" stroke="rgb(255 255 255 / .09)" strokeWidth="1" />
          </pattern>
          <linearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#020409" stopOpacity=".95" />
            <stop offset="1" stopColor="#0b1424" stopOpacity=".85" />
          </linearGradient>
        </defs>
        <rect x="20" y="12" width="260" height="180" fill="url(#depth)" />
        <rect x="20" y="12" width="260" height="180" fill="url(#mesh)" />
        {LINES.map(([t, y]) => (
          <g key={t}>
            <line x1="24" x2="296" y1={y * 2} y2={y * 2} stroke="rgb(255 255 255 / .08)" strokeDasharray="3 5" />
            <text x="298" y={y * 2 + 2.5} fontSize="7.5" fontWeight="700" letterSpacing=".4" fill={LABEL[t]} fillOpacity=".8">
              {SHORT[t] ?? TIERS[t].label.toUpperCase()}
            </text>
            <text x="298" y={y * 2 + 10.5} fontSize="6.5" fill="rgb(242 246 252 / .4)">
              {TIERS[t].points} pts
            </text>
          </g>
        ))}
        {/* posts and crossbar: goal-post red, with a white highlight */}
        <path d="M20 194V12H280V194" fill="none" stroke="#e31837" strokeWidth="7" strokeLinejoin="round" />
        <path d="M18.5 194V10.5H281.5V194" fill="none" stroke="rgb(255 255 255 / .35)" strokeWidth="1" />
        <rect x="0" y="194" width={W} height="6" fill="rgb(220 240 255 / .5)" />
        <circle cx="150" cy="5" r="4" fill={lit ? "#ff2a3d" : "#3a0d14"} className={lit ? "goal-lamp" : undefined} />
      </svg>
      {outcomes.map((o, i) => {
        const tier = o?.tier ?? "miss";
        return (
          <span
            key={i}
            className={`puck-in absolute grid size-7 place-items-center rounded-full bg-[#090b10] text-xs font-black text-white ring-2 ${RING[tier]}`}
            style={{ left: left(at[i].x), top: `${at[i].y}%`, "--d": `${0.35 + i * 0.22}s` } as CSSProperties}
            title={`Shot ${i + 1}: ${TIERS[tier].label}`}
          >
            {i + 1}
          </span>
        );
      })}
    </figure>
  );
}

// ── Box score row: tap for every answer, a search that scores anything, and the Michigan.
function Explorer({ prompt, ready }: { prompt: Prompt; ready: boolean }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Tier | "all">("all");
  const [shown, setShown] = useState(100);
  const all = useMemo(
    () => (ready ? validAnswers(prompt) : prompt.answers.filter((a) => a.tier !== "miss")).slice().sort((a, b) => TIERS[b.tier].points - TIERS[a.tier].points),
    [prompt, ready],
  );
  const counts = useMemo(() => Object.fromEntries(ORDER.map((t) => [t, all.filter((a) => a.tier === t).length])), [all]);
  const verdict = useMemo(() => (key(q).length >= 2 ? judge(prompt, q) : undefined), [prompt, q, ready]);
  // A Twitch miss gets the same live check as in the game.
  const [live, setLive] = useState<Outcome | "checking">();
  useEffect(() => {
    setLive(undefined);
    if (!prompt.live || verdict?.tier !== "miss") return;
    const t = setTimeout(() => {
      setLive("checking");
      liveCheck(prompt, q).then(setLive);
    }, 600);
    return () => clearTimeout(t);
  }, [prompt, q, verdict]);
  const v = live && live !== "checking" ? live : verdict;
  const k = key(q);
  const list = all.filter((a) => (only === "all" || a.tier === only) && (!k || key(a.text).includes(k)));

  return (
    <div className="space-y-3 pt-3">
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setShown(100);
        }}
        placeholder="Try any answer…"
        aria-label={`Try any answer for: ${prompt.prompt}`}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-xl bg-black/40 px-4 py-3 font-bold ring-1 ring-white/15 placeholder:text-ink/35 focus:ring-gold/60"
      />
      {v && (
        <p role="status" className={`rounded-xl bg-white/5 px-4 py-2.5 text-sm ring-1 ring-white/10 ${TEXT[v.tier]}`}>
          <b>
            {TIERS[v.tier].icon} {TIERS[v.tier].label} · +{v.points}
          </b>
          <span className="text-ink/70">
            {v.tier === "miss" ? (live === "checking" ? " · checking Twitch…" : prompt.answers.find((a) => a.text === v.matched)?.note ? ` · ${prompt.answers.find((a) => a.text === v.matched)!.note}` : " · not on the list") : v.matched && key(v.matched) !== key(q) ? ` · counts as ${v.matched}` : ""}
          </span>
        </p>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show tier">
        {(["all", ...ORDER] as const).map((t) => {
          const n = t === "all" ? all.length : counts[t];
          if (!n) return null;
          return (
            <button
              key={t}
              aria-pressed={only === t}
              onClick={() => {
                setOnly(t);
                setShown(100);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ring-1 transition ${only === t ? "bg-white/15 ring-white/40" : "ring-white/10 hover:bg-white/5"} ${t === "all" ? "text-ink" : TEXT[t]}`}
            >
              {t === "all" ? "All" : `${TIERS[t].icon} ${TIERS[t].label}`} <span className="opacity-60 tabular-nums">{n.toLocaleString("en")}</span>
            </button>
          );
        })}
      </div>
      <ul className="max-h-80 divide-y divide-white/5 overflow-y-auto overscroll-contain rounded-xl bg-black/25 ring-1 ring-white/10">
        {list.slice(0, shown).map((a) => (
          <li key={a.text} className="px-3 py-2 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className={a.tier === "one-in-a-krillion" ? "font-black text-yellow-100" : ""}>
                <span aria-hidden className="mr-1.5">
                  {TIERS[a.tier].icon}
                </span>
                {a.text}
              </span>
              <span className={`shrink-0 font-bold tabular-nums ${TEXT[a.tier]}`}>+{TIERS[a.tier].points}</span>
            </div>
            {a.funFact && <p className="mt-1 text-xs text-ink/70">{a.funFact}</p>}
          </li>
        ))}
        {!list.length && <li className="px-3 py-3 text-sm text-ink/50">No answers like that.</li>}
      </ul>
      {list.length > shown && (
        <button className="w-full text-center text-xs font-bold text-ink/60 hover:text-ink" onClick={() => setShown(shown + 300)}>
          Showing {shown.toLocaleString("en")} of {list.length.toLocaleString("en")} · show more
        </button>
      )}
    </div>
  );
}

function BoxScore({ run, ready }: { run: Run; ready: boolean }) {
  const [open, setOpen] = useState<number>();
  return (
    <section aria-labelledby="boxscore">
      <h3 id="boxscore" className="mb-2 flex items-baseline gap-3 text-xs font-bold tracking-[.2em] text-ink/55 uppercase">
        Box score <span className="font-normal tracking-wider text-ink/35 normal-case">tap a shot for every answer</span>
      </h3>
      <ol className="divide-y divide-white/8 rounded-2xl bg-[#0c1220]/85 ring-1 ring-white/10">
        {run.prompts.map((p, i) => {
          const o = run.outcomes[i];
          const tier = o?.tier ?? "miss";
          const isOpen = open === i;
          return (
            <li key={p.id} className="px-4">
              <button className="grid w-full grid-cols-[1.25rem_1fr_auto] items-center gap-3 py-3 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : i)}>
                <span className="text-xs font-bold text-ink/40 tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-bold tracking-wider text-ink/45 uppercase">{p.prompt}</span>
                  <span className={`block truncate text-lg font-black ${o?.input ? "" : "text-ink/40"}`}>{o?.input || "No shot"}</span>
                  {o?.matched && key(o.matched) !== key(o.input) && <span className="block truncate text-xs text-ink/50">as {o.matched}</span>}
                </span>
                <span className={`flex items-center gap-2 font-arena text-lg ${TEXT[tier]}`}>
                  <span aria-hidden className="font-sans text-base">
                    {TIERS[tier].icon}
                  </span>
                  {o?.points ?? 0}
                  <span aria-hidden className={`font-sans text-xs text-ink/40 transition ${isOpen ? "rotate-45" : ""}`}>
                    ＋
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="animate-rise-in pb-4">
                  <div className="flex items-center gap-2 text-xs">
                    <Chip category={p.category} />
                    <span className={`font-bold ${TEXT[tier]}`}>{TIERS[tier].label}</span>
                  </div>
                  {o?.message && <p className="mt-2 text-sm text-ink/75">{o.message}</p>}
                  <Explorer prompt={p} ready={ready} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Recap({ run, onUnlimited, onHome }: { run: Run; onUnlimited: () => void; onHome: () => void }) {
  const pts = total(run.outcomes);
  const rank = rankFor(pts);
  const share = shareText(run.label, run.outcomes);
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);
  // Reopening a finished game skips GameScreen, so the big answer lists may not be loaded yet.
  useEffect(() => void loadLists(run.prompts).then(() => setReady(true), () => undefined), [run.prompts]);
  const daily = run.mode === "daily";

  return (
    <div className="space-y-7">
      {pts >= 351 && <Celebrate count={pts >= 450 ? 90 : 40} hats horn={pts >= 450} />}
      <header className="animate-rise-in text-center">
        <p className="text-xs font-bold tracking-[.3em] text-ink/55 uppercase">{daily ? `${run.label} · Final` : "Practice · Final"}</p>
        <p className="glow-text mt-1 font-arena text-7xl tabular-nums sm:text-8xl">
          <CountUp to={pts} ms={1400} />
        </p>
        <p className="font-arena text-xl tracking-wider text-gold">{rank.title}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/70">
          {Math.round((pts / MAX_POINTS) * 100)}% of a perfect game. {rank.verdict}
        </p>
      </header>

      <ShotChart outcomes={run.prompts.map((_, i) => run.outcomes[i])} />

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button
          className={BTN_PRIMARY}
          onClick={async () => {
            await copy(share);
            setCopied(true);
          }}
        >
          {copied ? "Copied! Paste it in the chat" : "📋 Copy result"}
        </button>
        {"share" in navigator && (
          <button className={BTN_GHOST} onClick={() => navigator.share({ text: share }).catch(() => undefined)}>
            Share…
          </button>
        )}
        <button className={`${BTN_GHOST} col-span-2`} onClick={onUnlimited}>
          {daily ? "♾️ Keep shooting: Practice" : "♾️ Play again"}
        </button>
      </div>
      <p className="-mt-5 text-center text-xs text-ink/45">The copied result has no answers, so no spoilers.</p>

      <BoxScore run={run} ready={ready} />

      <section aria-labelledby="ranks">
        <h3 id="ranks" className="mb-2 text-xs font-bold tracking-[.2em] text-ink/55 uppercase">
          The standings
        </h3>
        <ol className="divide-y divide-white/8 rounded-2xl bg-[#0c1220]/85 text-sm ring-1 ring-white/10">
          {RANKS.map((r, i) => {
            const me = r === rank;
            const top = i ? RANKS[i - 1].min - 1 : undefined;
            return (
              <li key={r.title} className={`flex items-baseline gap-3 px-4 py-2.5 ${me ? "bg-gold/10" : "text-ink/50"}`}>
                <span className="w-16 shrink-0 text-xs tabular-nums">{top === undefined ? `${r.min}+` : `${r.min}–${top}`}</span>
                <span className={me ? "font-black text-gold" : ""}>{r.title}</span>
                {me && <span className="ml-auto text-xs font-bold text-gold">◀ YOU</span>}
              </li>
            );
          })}
        </ol>
      </section>

      <button className={`${BTN_GHOST} w-full`} onClick={onHome}>
        {daily ? "🌙 Come back tomorrow" : "Home"}
      </button>
    </div>
  );
}
