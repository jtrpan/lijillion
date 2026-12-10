import { useEffect, useRef, useState } from "react";
import type { Prompt } from "../data/prompts.ts";
import { loadLists } from "../lib/lists-browser.ts";
import { index } from "../lib/match.ts";
import { judge, refreshOutcome, SECONDS, timeoutOutcome, total, type Outcome } from "../lib/scoring.ts";
import { play } from "../lib/sound.ts";
import { ShotTracker } from "./Arena.tsx";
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

/**
 * One prompt: big text, countdown, one answer. No pause, no skip; an empty Enter does nothing.
 * A risky correction ("did you mean…?" territory) gets ONE "check your spelling" while the clock keeps running.
 */
export function Round({ prompt, seconds, label, onSubmit }: { prompt: Prompt; seconds: number; label: string; onSubmit: (o: Outcome) => void }) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [deadline] = useState(() => Date.now() + seconds * 1000);
  const left = Math.max(0, deadline - useNow(100));
  const sent = useRef(false);
  // Build the answer index (≈25 ms for the 2,000-name lists on a laptop) while Matt reads, not when he shoots.
  useEffect(() => void setTimeout(() => index(prompt)), [prompt]);
  const send = (o: Outcome) => {
    if (sent.current) return;
    sent.current = true;
    onSubmit(o);
  };
  useEffect(() => {
    if (left === 0) send(text.trim() && hint ? judge(prompt, text) : timeoutOutcome(prompt));
  });
  const shoot = () => {
    const o = judge(prompt, text, { canRetry: !hint });
    if (o.retry) setHint(o.message);
    else send(o);
  };

  return (
    <form
      className="animate-rise-in"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) shoot();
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
          aria-describedby={hint ? "spelling" : undefined}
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
          Shoot
        </button>
      </div>
      {hint ? (
        <p id="spelling" role="alert" className="mt-2 font-bold text-yellow-200">
          {hint} Fix it and shoot again (one try).
        </p>
      ) : (
        <p className="mt-2 text-xs text-ink/50">Enter to submit · small typos are OK · no take-backs</p>
      )}
    </form>
  );
}

export function GameScreen({ run, onProgress, onDone }: { run: Run; onProgress: (os: Outcome[]) => void; onDone: (os: Outcome[]) => void }) {
  const [outcomes, setOutcomes] = useState(run.outcomes);
  const [revealing, setRevealing] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Lists load, and answer indexes build, behind the loading line: big lists (films) take a moment on a phone.
    void loadLists(run.prompts).then(() => {
      run.prompts.forEach((p) => index(p));
      setReady(true);
    });
  }, [run.prompts]);
  const i = revealing ? outcomes.length - 1 : outcomes.length;
  const prompt = run.prompts[i];
  const points = total(outcomes);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    // Pessimistic save: refresh mid-prompt and this prompt stays a Miss. A reload is not a pause button.
    if (!revealing) onProgress([...outcomes, refreshOutcome(prompt)]);
  }, [i, revealing]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (o: Outcome) => {
    play(o.tier === "one-in-a-krillion" ? "horn" : o.points ? "puck" : "post");
    const next = [...outcomes, o];
    setOutcomes(next);
    setRevealing(true);
    onProgress(next);
  };

  return (
    <div className="space-y-5">
      <ShotTracker outcomes={outcomes} shots={run.prompts.length} current={i} points={points} />
      <div>
        {revealing ? (
          <Feedback
            key={`f${i}`}
            prompt={prompt}
            outcome={outcomes[i]}
            last={outcomes.length >= run.prompts.length}
            onNext={() => (outcomes.length >= run.prompts.length ? onDone(outcomes) : setRevealing(false))}
          />
        ) : ready ? (
          <Round key={i} prompt={prompt} seconds={SECONDS} label={`${i + 1}/${run.prompts.length}`} onSubmit={submit} />
        ) : (
          <p className="py-16 text-center text-ink/60">Lacing up the skates…</p>
        )}
      </div>
    </div>
  );
}
