import { useEffect, useRef, useState } from "react";
import type { Prompt } from "../data/prompts.ts";
import { judge, metres, refreshOutcome, SECONDS, total, zoneFor, type Outcome } from "../lib/scoring.ts";
import { play } from "../lib/sound.ts";
import { DepthGauge } from "./DepthGauge.tsx";
import { Feedback } from "./Feedback.tsx";
import { Timer, useNow } from "./Timer.tsx";
import { BTN_PRIMARY, Chip } from "./ui.tsx";

export interface Run {
  mode: "daily" | "unlimited";
  key: string;
  label: string;
  prompts: Prompt[];
  outcomes: Outcome[];
}

/** One prompt: big text, countdown, one answer. No pause, no skip; an empty Enter does nothing. */
export function Round({ prompt, seconds, label, onSubmit }: { prompt: Prompt; seconds: number; label: string; onSubmit: (answer: string) => void }) {
  const [text, setText] = useState("");
  const [deadline] = useState(() => Date.now() + seconds * 1000);
  const left = Math.max(0, deadline - useNow(100));
  const sent = useRef(false);
  const send = (s: string) => {
    if (sent.current) return;
    sent.current = true;
    onSubmit(s);
  };
  useEffect(() => {
    if (left === 0) send("");
  });

  return (
    <form
      className="animate-rise-in"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) send(text);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-black text-ink/70 tabular-nums">{label}</span>
          <Chip category={prompt.category} />
        </div>
        <Timer left={left} total={seconds * 1000} />
      </div>
      <h2 className="mt-3 text-3xl leading-tight font-black text-balance sm:text-4xl">{prompt.prompt}</h2>
      {prompt.hint && <p className="mt-2 text-ink/65">{prompt.hint}</p>}
      <label htmlFor="answer" className="sr-only">
        Your answer
      </label>
      <div className="mt-6 flex gap-2">
        <input
          id="answer"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={80}
          placeholder="Type your answer…"
          className="min-w-0 flex-1 rounded-2xl bg-white/10 px-4 py-4 text-2xl font-bold ring-1 ring-white/20 placeholder:text-ink/30 focus:bg-white/15"
        />
        <button className={BTN_PRIMARY} disabled={!text.trim()}>
          Dive
        </button>
      </div>
      <p className="mt-2 text-xs text-ink/50">Enter to submit · spelling doesn't need to be perfect · no take-backs</p>
    </form>
  );
}

export function GameScreen({ run, onProgress, onDone }: { run: Run; onProgress: (os: Outcome[]) => void; onDone: (os: Outcome[]) => void }) {
  const [outcomes, setOutcomes] = useState(run.outcomes);
  const [revealing, setRevealing] = useState(false);
  const i = revealing ? outcomes.length - 1 : outcomes.length;
  const prompt = run.prompts[i];
  const points = total(outcomes);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    // Pessimistic save: refresh mid-prompt and this prompt stays a Miss. A reload is not a pause button.
    if (!revealing) onProgress([...outcomes, refreshOutcome(prompt)]);
  }, [i, revealing]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (raw: string) => {
    const o = judge(prompt, raw);
    play(o.points ? "bubble" : "pop");
    if (o.tier === "deep-cut" || o.tier === "one-in-a-krillion") play("deep");
    const next = [...outcomes, o];
    setOutcomes(next);
    setRevealing(true);
    onProgress(next);
  };

  return (
    <div className="flex gap-3 sm:gap-6">
      <div className="min-w-0 flex-1">
        {revealing ? (
          <Feedback
            key={`f${i}`}
            prompt={prompt}
            outcome={outcomes[i]}
            last={outcomes.length >= run.prompts.length}
            onNext={() => (outcomes.length >= run.prompts.length ? onDone(outcomes) : setRevealing(false))}
          />
        ) : (
          <Round key={i} prompt={prompt} seconds={SECONDS} label={`${i + 1}/${run.prompts.length}`} onSubmit={submit} />
        )}
        <p className="mt-6 text-sm text-ink/70">
          Depth <b className="text-ink tabular-nums">{metres(points)}</b> · {zoneFor(points * 10)}
        </p>
      </div>
      <DepthGauge points={points} />
    </div>
  );
}
