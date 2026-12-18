import { useEffect, useRef, useState } from "react";
import type { Prompt } from "../data/prompts.ts";
import { key, TIERS, type Outcome } from "../lib/scoring.ts";
import { Celebrate } from "./Celebrate.tsx";
import { BTN_GHOST, BTN_PRIMARY, TierBadge } from "./ui.tsx";

const topAnswer = (p: Prompt) => p.answers.find((a) => a.tier === "one-in-a-krillion")!;

/** A prompt's secret best answer and its fun fact. Never shown mid-game unless the player scored it (James's rule). */
export function Michigan({ prompt, className = "" }: { prompt: Prompt; className?: string }) {
  const top = topAnswer(prompt);
  return (
    <div className={`rounded-2xl bg-yellow-400/10 p-3 ring-1 ring-yellow-300/30 ${className}`}>
      <p className="text-sm font-black text-yellow-100">{TIERS["one-in-a-krillion"].icon} The Michigan: {top.text}</p>
      <p className="mt-1 text-sm text-ink/85">{top.funFact}</p>
    </div>
  );
}

/** On a miss: send James the answer that should have counted. The site is static (GitHub Pages), so it goes out through the phone's share sheet, or the clipboard. */
function ShouldCount({ prompt, input }: { prompt: Prompt; input: string }) {
  const [sent, setSent] = useState("");
  const text = `Mattillion: "${input}" should count for "${prompt.prompt}" (${prompt.id})`;
  const send = async () => {
    const share = "share" in navigator;
    try {
      if (share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
      setSent(share ? "Sent!" : "Copied — text it to James");
    } catch {
      // ponytail: share cancelled; nothing to do
    }
  };
  return (
    <button onClick={send} className={`${BTN_GHOST} w-full text-sm`}>
      {sent || "That should count! →  tell James"}
    </button>
  );
}

/** After each shot: the goal type and points. The Michigan stays secret until the recap. */
export function Feedback({ prompt, outcome, last, onNext }: { prompt: Prompt; outcome: Outcome; last: boolean; onNext: () => void }) {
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
      {outcome.tier === "one-in-a-krillion" ? (
        <Michigan prompt={prompt} />
      ) : (
        <p className="text-sm text-ink/60">{TIERS["one-in-a-krillion"].icon} The Michigan stays secret until the final buzzer.</p>
      )}
      {outcome.tier === "miss" && outcome.input && !outcome.retry && <ShouldCount prompt={prompt} input={outcome.input} />}
      <button ref={next} disabled={!ready} onClick={onNext} className={`${BTN_PRIMARY} w-full text-lg`}>
        {last ? "Final buzzer →" : "Next shot →"}
      </button>
    </section>
  );
}
