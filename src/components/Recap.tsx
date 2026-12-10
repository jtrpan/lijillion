import { useEffect, useState } from "react";
import type { Tier } from "../data/prompts.ts";
import { loadLists } from "../lib/lists-browser.ts";
import { MAX_POINTS, rankFor, shareText, TIERS, total, validAnswers } from "../lib/scoring.ts";
import { Celebrate } from "./Celebrate.tsx";
import { topAnswer } from "./Feedback.tsx";
import type { Run } from "./GameScreen.tsx";
import { Puck } from "./Puck.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, Chip, TierBadge } from "./ui.tsx";

const ORDER: Tier[] = ["one-in-a-krillion", "deep-cut", "rare", "schooler", "too-clever", "plankton"];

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

export function Recap({ run, onUnlimited, onHome }: { run: Run; onUnlimited: () => void; onHome: () => void }) {
  const pts = total(run.outcomes);
  const rank = rankFor(pts);
  const share = shareText(run.label, run.outcomes);
  const [copied, setCopied] = useState(false);
  const [, setListsReady] = useState(false);
  // Reopening a finished game skips GameScreen, so the big answer lists may not be loaded yet.
  useEffect(() => void loadLists(run.prompts).then(() => setListsReady(true)), [run.prompts]);
  const daily = run.mode === "daily";

  return (
    <div className="space-y-6">
      {pts >= 351 && <Celebrate count={pts >= 450 ? 90 : 40} hats horn={pts >= 450} />}
      <section className={`${CARD} space-y-3 text-center`}>
        <p className="text-sm tracking-widest text-ink/60 uppercase">
          {daily ? `${run.label} · Daily Game` : "Unlimited (practice)"}
        </p>
        <Puck className="mx-auto w-28 animate-bob drop-shadow-[0_0_16px_rgba(227,24,55,.55)]" />
        <h2 className="glow-text text-4xl font-black sm:text-5xl">{rank.title}</h2>
        <p className="text-2xl font-black tabular-nums">
          {pts} points
        </p>
        <p className="text-ink/80">
          That's <b>{Math.round((pts / MAX_POINTS) * 100)}%</b> of a perfect game. {rank.verdict}
        </p>
        <pre className="mx-auto w-fit rounded-2xl bg-black/30 px-4 py-3 text-left font-sans text-sm whitespace-pre-wrap ring-1 ring-white/10">{share}</pre>
        <button
          className={`${BTN_PRIMARY} w-full sm:w-auto`}
          onClick={async () => {
            await copy(share);
            setCopied(true);
          }}
        >
          {copied ? "Copied! Paste it in the group chat" : "📋 Copy results"}
        </button>
        <p className="text-xs text-ink/50">No answers in the copied text, so no spoilers.</p>
      </section>

      <ol className="space-y-3">
        {run.prompts.map((p, i) => {
          const o = run.outcomes[i];
          const top = topAnswer(p);
          return (
            <li key={p.id} className={CARD}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-black text-ink/70">
                  {i + 1}. <Chip category={p.category} />
                </span>
                {o && <TierBadge tier={o.tier} />}
              </div>
              <p className="mt-2 text-lg font-bold">{p.prompt}</p>
              <p className="mt-1">
                You: <b>{o?.input || "—"}</b> · <span className="tabular-nums">+{o?.points ?? 0} pts</span>
              </p>
              {o && <p className="text-sm text-ink/70">{o.message}</p>}
              <div className="mt-3 rounded-2xl bg-yellow-400/10 p-3 ring-1 ring-yellow-300/30">
                <p className="text-sm font-black text-yellow-100">{TIERS["one-in-a-krillion"].icon} The Michigan: {top.text}</p>
                <p className="mt-1 text-sm text-ink/85">{top.funFact}</p>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold text-amber-200">All answers</summary>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {ORDER.map((t) => {
                    const list = validAnswers(p).filter((a) => a.tier === t);
                    const shown = list.slice(0, 40).map((a) => a.text).join(", ");
                    return (
                      list.length > 0 && (
                        <li key={t}>
                          <span className="font-bold">
                            {TIERS[t].icon} {TIERS[t].label} ({TIERS[t].points}):
                          </span>{" "}
                          <span className="text-ink/80">
                            {shown}
                            {list.length > 40 && ` …and ${list.length - 40} more`}
                          </span>
                        </li>
                      )
                    );
                  })}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-2 sm:grid-cols-2">
        <button className={BTN_PRIMARY} onClick={onUnlimited}>
          {daily ? "♾️ Play Unlimited" : "♾️ Play again"}
        </button>
        <button className={BTN_GHOST} onClick={onHome}>
          {daily ? "🌙 Come back tomorrow" : "Home"}
        </button>
      </div>
    </div>
  );
}
