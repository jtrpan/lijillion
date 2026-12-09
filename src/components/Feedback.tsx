import { useEffect, useRef, useState } from "react";
import type { Prompt } from "../data/prompts.ts";
import { key, TIERS, type Outcome } from "../lib/scoring.ts";
import { Celebrate } from "./Celebrate.tsx";
import { BTN_PRIMARY, CARD, TierBadge } from "./ui.tsx";

export const topAnswer = (p: Prompt) => p.answers.find((a) => a.tier === "one-in-a-krillion")!;

/** The reveal after each prompt. Only the top (Michigan) answer is shown; the full list waits for the recap. */
export function Feedback({ prompt, outcome, last, onNext }: { prompt: Prompt; outcome: Outcome; last: boolean; onNext: () => void }) {
  const top = topAnswer(prompt);
  const [ready, setReady] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // A beat for the reveal, and so a held Enter key can't skip it.
    const t = setTimeout(() => setReady(true), 900);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (ready) next.current?.focus({ preventScroll: true });
  }, [ready]);
  const corrected = outcome.matched && key(outcome.matched) !== key(outcome.input);

  return (
    <section aria-live="polite" className="space-y-5">
      {outcome.tier === "one-in-a-krillion" && <Celebrate horn />}
      <p className="text-sm text-ink/60">{prompt.prompt}</p>
      <div className="animate-pop">
        <TierBadge tier={outcome.tier} big />
      </div>
      <p className="animate-rise-in text-3xl font-black tabular-nums">
        +{outcome.points} pts
      </p>
      <p className="text-xl leading-snug">{outcome.message}</p>
      {outcome.input && (
        <p className="text-ink/70">
          You said <b className="text-ink">“{outcome.input}”</b>
          {corrected && (
            <>
              {" "}
              (counted as <b className="text-ink">{outcome.matched}</b>)
            </>
          )}
        </p>
      )}
      <div className={`${CARD} ring-yellow-300/40`}>
        <p className="text-xs font-bold tracking-wider text-yellow-200 uppercase">{TIERS["one-in-a-krillion"].icon} The Michigan</p>
        <p className="mt-1 text-2xl font-black">{top.text}</p>
        <p className="mt-2 leading-relaxed text-ink/85">{top.funFact}</p>
      </div>
      <button ref={next} disabled={!ready} onClick={onNext} className={`${BTN_PRIMARY} w-full text-lg`}>
        {last ? "Final buzzer →" : "Next shot →"}
      </button>
    </section>
  );
}
