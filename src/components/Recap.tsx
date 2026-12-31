import { type CSSProperties, useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Prompt, Tier } from "../data/prompts.ts";
import { getList } from "../lib/lists.ts";
import { isReady, prepare, prepareRest } from "../lib/lists-browser.ts";
import { judge, key, liveAt, liveCheck, MAX_POINTS, RANKS, rankFor, search, TIERS, total, validAnswers, won, type Outcome } from "../lib/scoring.ts";
import { Celebrate } from "./Celebrate.tsx";
import { FrontPage } from "./FrontPage.tsx";
import { shareText } from "../lib/paper.ts";
import { ShouldCount } from "./Feedback.tsx";
import { TowerShape } from "./Lijiang.tsx";
import type { Run } from "./GameScreen.tsx";
import { BTN_GHOST, BTN_PRIMARY, Chip, Fit, Icon, TierIcon } from "./ui.tsx";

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

// ── Tower chart: each round is a lantern on the tower. Higher = rarer (Play of the Game at the top, whiffs on the ground).
const BAND: Record<Exclude<Tier, "miss">, [y: number, x0: number, x1: number]> = {
  "one-in-a-krillion": [11, 90, 10], // up by the spire, out to the sides
  "deep-cut": [24, 26, 74],
  rare: [38, 14, 86],
  schooler: [55, 22, 78],
  "too-clever": [71, 32, 68],
  plankton: [86, 38, 62],
};
const LINES = Object.entries(BAND).map(([t, [y]]) => [t as Tier, y] as const);
// The chart fills x 20–280 of a 372-wide frame; the tier column (like Krillion's depth ruler) sits on the right.
const W = 372;
const SHORT: Partial<Record<Tier, string>> = { "one-in-a-krillion": "POTG" };
const left = (x: number) => `${((20 + 2.6 * x) / W) * 100}%`;
const LABEL: Record<Tier, string> = { miss: "#94a3b8", plankton: "#e4e4e7", "too-clever": "#fcd34d", schooler: "#6ee7b7", rare: "#7dd3fc", "deep-cut": "#c4b5fd", "one-in-a-krillion": "#fde047" };

function spots(outcomes: (Outcome | undefined)[]) {
  const by = new Map<Tier, number[]>();
  outcomes.forEach((o, i) => by.set(o?.tier ?? "miss", [...(by.get(o?.tier ?? "miss") ?? []), i]));
  const at: { x: number; y: number }[] = [];
  for (const [tier, idx] of by)
    idx.forEach((i, j) => {
      const n = idx.length;
      if (tier === "miss") at[i] = { x: j % 2 ? 100 : 0, y: 92 - 9 * Math.floor(j / 2) }; // dropped on the ground, either side
      else {
        const [y, a, b] = BAND[tier];
        at[i] = { x: n === 1 ? a : a + ((b - a) * j) / (n - 1), y: y + (n > 3 ? (j % 2) * 7 : 0) };
      }
    });
  return at;
}

function TowerChart({ outcomes }: { outcomes: (Outcome | undefined)[] }) {
  const at = spots(outcomes);
  const lit = outcomes.some((o) => o?.tier === "one-in-a-krillion");
  return (
    <figure className="relative mx-auto aspect-[93/50] w-full max-w-lg rounded-md bg-[#0a1322]/85" aria-label={`Tower chart: ${outcomes.map((o, i) => `round ${i + 1} ${TIERS[o?.tier ?? "miss"].label}`).join(", ")}`}>
      <svg viewBox={`0 0 ${W} 200`} className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#060818" stopOpacity=".95" />
            <stop offset="1" stopColor="#2a1030" stopOpacity=".85" />
          </linearGradient>
        </defs>
        <rect x="20" y="4" width="260" height="190" rx="10" fill="url(#sky)" />
        <g transform="translate(92.5 9) scale(1.15)" opacity=".55">
          <TowerShape lit={lit} />
        </g>
        {LINES.map(([t, y]) => (
          <g key={t}>
            <line x1="24" x2="296" y1={y * 2} y2={y * 2} stroke="rgb(255 255 255 / .08)" strokeDasharray="3 5" />
            <text x="298" y={y * 2 + 2.5} fontSize="7.5" fontWeight="700" letterSpacing=".4" fill={LABEL[t]} fillOpacity=".8">
              {SHORT[t] ?? TIERS[t].label.toUpperCase()}
            </text>
            <text x="298" y={y * 2 + 10.5} fontSize="6.5" fill="rgb(242 246 252 / .65)">
              {TIERS[t].points} pts
            </text>
          </g>
        ))}
        <rect x="0" y="194" width={W} height="6" fill="rgb(242 193 78 / .35)" />
      </svg>
      {outcomes.map((o, i) => {
        const tier = o?.tier ?? "miss";
        return (
          <span
            key={i}
            className={`pin-in absolute grid size-7 place-items-center rounded-[40%] bg-linear-to-b from-[#7a1020] to-[#3a0810] text-xs font-black text-white ring-2 ${RING[tier]}`}
            style={{ left: left(at[i].x), top: `${at[i].y}%`, "--d": `${0.35 + i * 0.22}s` } as CSSProperties}
            title={`Round ${i + 1}: ${TIERS[tier].label}`}
          >
            {i + 1}
          </span>
        );
      })}
    </figure>
  );
}

// ── Scoreboard row: tap for every answer, a search that scores anything, and the Play of the Game.
function Explorer({ prompt }: { prompt: Prompt }) {
  // Reopening a finished game skips GameScreen, so the answers may not be in yet.
  const [ready, setReady] = useState(() => isReady(prompt));
  const [failed, setFailed] = useState(false);
  useEffect(() => void (ready || prepare(prompt).then(() => setReady(true), () => setFailed(true))), [prompt]); // eslint-disable-line react-hooks/exhaustive-deps
  const [typed, setQ] = useState("");
  const q = useDeferredValue(typed); // the box keeps up with the typing, however long the list takes
  const [only, setOnly] = useState<Tier | "all">("all");
  const [shown, setShown] = useState(100);
  const { all, counts } = useMemo(() => {
    const by = ORDER.map((t) => [t, (ready ? validAnswers(prompt) : prompt.answers ?? []).filter((a) => a.tier === t)] as const);
    return { all: by.flatMap(([, l]) => l), counts: Object.fromEntries(by.map(([t, l]) => [t, l.length])) };
  }, [prompt, ready]);
  const verdict = useMemo(() => (ready && key(q) ? judge(prompt, q, { canRetry: true }) : undefined), [prompt, q, ready]);
  // A miss that can be checked online gets the same check as in the game.
  const [live, setLive] = useState<Outcome | "checking">();
  useEffect(() => {
    setLive(undefined);
    if (!prompt.live || verdict?.tier !== "miss" || verdict.retry) return;
    const t = setTimeout(() => {
      setLive("checking");
      liveCheck(prompt, q).then(setLive);
    }, 600);
    return () => clearTimeout(t);
  }, [prompt, q, verdict]);
  const v = live && live !== "checking" ? live : verdict;
  const k = key(q);
  const searching = k !== "";
  // The answer the judge matched is always listed, whatever nickname or typo found it.
  const list = useMemo(() => {
    const found = searching && ready ? search(prompt, k) : undefined;
    return all.filter((a) => (only === "all" || a.tier === only) && (!found || a.text === v?.matched || found.has(a)));
  }, [all, only, k, v?.matched]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3 pt-3">
      <input
        value={typed}
        onChange={(e) => {
          setQ(e.target.value);
          setShown(100);
        }}
        placeholder="Try any answer…"
        aria-label={`Try any answer for: ${prompt.prompt}`}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-xl bg-black/40 px-4 py-3 font-bold ring-1 ring-white/15 placeholder:text-ink/60 focus:ring-gold/60"
      />
      {!ready && <p className="text-sm text-ink/70">{failed ? "Couldn't load every answer. Check your connection." : "Loading every answer…"}</p>}
      {v && (
        <p role="status" className={`rounded-xl bg-white/5 px-4 py-2.5 text-sm ring-1 ring-white/10 ${TEXT[v.tier]}`}>
          <b>
            <TierIcon tier={v.tier} /> {TIERS[v.tier].label} · +{v.points}
          </b>
          <span className="text-ink/70">
            {v.retry ? ` · ${v.message}` : v.tier === "miss" ? (live === "checking" ? ` · checking ${liveAt(prompt)}…` : live || (getList(prompt.alsoValid)?.near && !v.matched) ? ` · ${v.message}` : prompt.answers.find((a) => a.text === v.matched)?.note ? ` · ${prompt.answers.find((a) => a.text === v.matched)!.note}` : " · not on the list") : v.matched && key(v.matched) !== key(q) ? ` · counts as ${v.matched}` : ""}
          </span>
        </p>
      )}
      {v?.tier === "miss" && !v.retry && live !== "checking" && !v.matched && !list.length && k.length > 2 && <ShouldCount key={q} prompt={prompt} input={q.trim()} />}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show tier">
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
              className={`relative min-h-9 rounded-lg px-2.5 text-xs after:absolute after:-inset-1 font-bold ring-1 transition ${only === t ? "bg-white/15 ring-white/40" : "ring-white/10 hover:bg-white/5"} ${t === "all" ? "text-ink" : TEXT[t]}`}
            >
              {t === "all" ? "All" : <><TierIcon tier={t} /> {TIERS[t].label}</>} <span className="opacity-80 tabular-nums">{n.toLocaleString("en")}</span>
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
                  <TierIcon tier={a.tier} />
                </span>
                {a.text}
              </span>
              <span className={`shrink-0 font-bold tabular-nums ${TEXT[a.tier]}`}>+{TIERS[a.tier].points}</span>
            </div>
            {a.funFact && <p className="mt-1 text-xs text-ink/70">{a.funFact}</p>}
          </li>
        ))}
        {!list.length && <li className="px-3 py-3 text-sm text-ink/65">{v?.points ? `Nothing like that in ${only === "all" ? "the list" : TIERS[only].label}.` : "No answers like that."}</li>}
      </ul>
      {list.length > shown && (
        <button className="w-full text-center min-h-11 text-xs font-bold text-ink/60 hover:text-ink" onClick={() => setShown(shown + 300)}>
          Showing {shown.toLocaleString("en")} of {list.length.toLocaleString("en")} · show more
        </button>
      )}
    </div>
  );
}

function BoxScore({ run }: { run: Run }) {
  const [open, setOpen] = useState<number>();
  return (
    <section aria-labelledby="boxscore">
      <h3 id="boxscore" className="mb-2 flex items-baseline gap-3 text-xs font-bold tracking-[.2em] text-ink/55 uppercase">
        Scoreboard <span className="font-normal tracking-wider text-ink/65 normal-case">tap a round for every answer</span>
      </h3>
      <ol className="divide-y divide-white/8 rounded-2xl bg-[#0c1220]/85 ring-1 ring-white/10">
        {run.prompts.map((p, i) => {
          const o = run.outcomes[i];
          const tier = o?.tier ?? "miss";
          const isOpen = open === i;
          return (
            <li key={p.id} className="px-4">
              <button className="grid w-full grid-cols-[1.25rem_1fr_auto] items-center gap-3 py-3 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : i)}>
                <span className="text-xs font-bold text-ink/65 tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-bold tracking-wider text-ink/65 uppercase">{p.prompt}</span>
                  <span className={`block truncate text-lg font-black ${o?.input ? "" : "text-ink/65"}`}>{o?.input || "No answer"}</span>
                  {o?.matched && key(o.matched) !== key(o.input) && <span className="block truncate text-xs text-ink/65">as {o.matched}</span>}
                </span>
                <span className={`flex items-center gap-2 font-arena text-lg ${TEXT[tier]}`}>
                  <span aria-hidden className="font-sans text-base">
                    <TierIcon tier={tier} />
                  </span>
                  {o?.points ?? 0}
                  <span aria-hidden className={`font-sans text-xs text-ink/65 transition ${isOpen ? "rotate-45" : ""}`}>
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
                  <Explorer prompt={p} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const RANK_COLOR: Record<string, string> = { Bronze: "#d0905c", Gold: "#f2c14e", Diamond: "#8fdcff", "Top 500": "#ff9d3c", "Lijiang Legend": "#ffe28a" };
/** A crest that grows a pair of wings with every rank. */
function RankBadge({ title }: { title: string }) {
  const c = RANK_COLOR[title], wings = RANKS.length - RANKS.findIndex((r) => r.title === title);
  return (
    <svg viewBox="-60 -34 120 68" className="mx-auto h-24" aria-hidden>
      {[-1, 1].map((s) => Array.from({ length: wings }, (_, i) => <path key={s + "" + i} transform={`scale(${s} 1) rotate(${18 - i * 15})`} d={`M16-4L${50 - i * 3}-9L${42 - i * 3} 1L16 6Z`} fill={c} opacity={0.9 - i * 0.13} />))}
      <path d="M0-28L20-16V10L0 28L-20 10V-16Z" fill="#0a1322" stroke={c} strokeWidth="4" />
      <path d="M0-16L4-5H14L6 2L9 13L0 6L-9 13L-6 2L-14-5H-4Z" fill={c} />
    </svg>
  );
}

/** `fresh`: the match just ended, so the front page opens by itself. Opened again later (the archive, a finished day), it waits behind its button. */
export function Recap({ run, fresh, onUnlimited, onHome }: { run: Run; fresh?: boolean; onUnlimited: () => void; onHome: () => void }) {
  const pts = total(run.outcomes);
  const rank = rankFor(pts);
  const share = shareText(run.label, run.outcomes);
  const [paper, setPaper] = useState(!!fresh);
  const [copied, setCopied] = useState(false);
  useEffect(() => void prepareRest(run.prompts), [run.prompts]); // so that a tapped round opens at once
  const daily = run.mode === "daily";

  return (
    <div className="space-y-7">
      {paper && <FrontPage run={run} onClose={() => setPaper(false)} />}
      {!paper && pts >= 351 && <Celebrate bursts={pts >= 450 ? 8 : 4} lanterns flash={pts >= 450} />}
      <header className="panel rounded-3xl bg-[#0a1322]/85 px-4 py-5 text-center">
        <p className={`verdict ${won(pts) ? "" : "verdict-lost"}`}><Fit>{won(pts) ? "Victory!" : "Defeat"}</Fit></p>
        <p className="text-xs font-bold tracking-[.3em] text-ink/55 uppercase">{daily ? `${run.label} · Final` : "Practice · Final"}</p>
        <p className="glow-text mt-1 font-arena text-8xl leading-none tabular-nums">
          {pts}
        </p>
        <RankBadge title={rank.title} />
        <p className="font-arena text-3xl text-gold">{rank.title}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/70">
          {Math.round((pts / MAX_POINTS) * 100)}% of a perfect match. {rank.verdict}
        </p>
        <button className="paper-again" onClick={() => setPaper(true)}>
          <Icon d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 12h7M7 15h4" /> Front page
        </button>
      </header>

      <TowerChart outcomes={run.prompts.map((_, i) => run.outcomes[i])} />

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button
          className={`${BTN_PRIMARY} ${"share" in navigator ? "" : "col-span-2"}`}
          onClick={async () => {
            await copy(share);
            setCopied(true);
          }}
        >
          {copied ? "Copied! Paste it in the chat" : <><Icon d="M9 4h6v3H9zM9 5H6v16h12V5h-3" /> Copy result</>}
        </button>
        {"share" in navigator && (
          <button className={BTN_GHOST} onClick={() => navigator.share({ text: share }).catch(() => undefined)}>
            Share…
          </button>
        )}
        <button className={`${BTN_GHOST} col-span-2`} onClick={onUnlimited}>
          {daily ? "Keep playing: Practice" : "Play again"}
        </button>
      </div>
      <p className="-mt-5 text-center text-xs text-ink/65">The copied result has no answers, so no spoilers.</p>

      <BoxScore run={run} />

      <section aria-labelledby="ranks">
        <h3 id="ranks" className="mb-2 text-xs font-bold tracking-[.2em] text-ink/55 uppercase">
          Ranks
        </h3>
        <ol className="divide-y divide-white/8 rounded-2xl bg-[#0c1220]/85 text-sm ring-1 ring-white/10">
          {RANKS.map((r, i) => {
            const me = r === rank;
            const top = i ? RANKS[i - 1].min - 1 : undefined;
            return (
              <li key={r.title} className={`flex items-baseline gap-3 px-4 py-2.5 ${me ? "bg-gold/10" : "text-ink/65"}`}>
                <span className="w-16 shrink-0 text-xs tabular-nums">{top === undefined ? `${r.min}+` : `${r.min}–${top}`}</span>
                <span className={me ? "font-black text-gold" : ""}>{r.title}</span>
                {me && <span className="ml-auto text-xs font-bold text-gold">◀ YOU</span>}
              </li>
            );
          })}
        </ol>
      </section>

      <button className={`${BTN_GHOST} w-full`} onClick={onHome}>
        {daily ? "Come back tomorrow" : "Home"}
      </button>
    </div>
  );
}
