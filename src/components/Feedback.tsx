import { sendFeedback } from "../lib/guesslog.ts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Prompt } from "../data/prompts.ts";
import { findSong, playSong, stopSong, type Track } from "../lib/music.ts";
import { CAPPED, key, type Outcome } from "../lib/scoring.ts";
import { soundOn, souls } from "../lib/sound.ts";
import { Breach } from "./Breach.tsx";
import { Celebrate } from "./Celebrate.tsx";
import { Climber } from "./Hero.tsx";
import { BTN_GHOST, BTN_PRIMARY, Fit, Overlay, TierBadge, TierIcon } from "./ui.tsx";

const topAnswer = (p: Prompt) => p.answers.find((a) => a.tier === "one-in-a-krillion")!;

/** A prompt's secret best answer and its fun fact. Never shown mid-game unless the player scored it (James's rule). */
export function TopAnswer({ prompt, className = "" }: { prompt: Prompt; className?: string }) {
  const top = topAnswer(prompt);
  return (
    <div className={`rounded-2xl bg-yellow-400/10 p-3 ring-1 ring-yellow-300/30 ${className}`}>
      <p className="text-sm font-black text-yellow-100"><TierIcon tier="one-in-a-krillion" tint /> Play of the Game: {top.text}</p>
      <p className="mt-1 text-sm text-ink/85">{top.funFact}</p>
    </div>
  );
}

/** For a wrong guess: send James the answer that should have counted, to the suggestion box's sheet. */
export function ShouldCount({ prompt, input }: { prompt: Prompt; input: string }) {
  const [state, setState] = useState<"" | "sending" | "sent" | "failed">("");
  const send = async () => {
    setState("sending");
    setState((await sendFeedback("SHOULD COUNT", `"${input}" for "${prompt.prompt}" (${prompt.id})`)) ? "sent" : "failed");
  };
  return (
    <button onClick={send} disabled={state === "sending" || state === "sent"} className={`${BTN_GHOST} w-full text-sm`}>
      {state === "sent" ? "Sent! James will look at it" : state === "failed" ? "Couldn't send it. Tap to try again" : `“${input}” should count! →  tell James`}
    </button>
  );
}

/** The song for a music prompt (the one the player named, when Apple has it), with the link back Apple asks for. */
function useSong(prompt: Prompt, outcome: Outcome) {
  const [track, setTrack] = useState<Track>();
  useEffect(() => {
    if (!prompt.music || !soundOn()) return;
    let live = true;
    const answer = outcome.tier === "miss" ? undefined : (outcome.matched ?? outcome.input);
    findSong(prompt.music, answer).then(
      (t) => {
        if (!live || !t) return;
        setTrack(t);
        playSong(t, outcome.tier === "one-in-a-krillion" ? 2000 : 400);
      },
      () => {},
    );
    return () => {
      live = false;
      stopSong();
    };
  }, [prompt, outcome]);
  return track;
}

/** Big call across the screen for the best plays. */
const CALL: Partial<Record<Outcome["tier"], string>> = { "deep-cut": "TEAM WIPE!", rare: "HEADSHOT!" };
/** Souls: they burst out of the hit and fly into the score. */
function Souls({ points }: { points: number }) {
  const [to] = useState(() => {
    const r = document.getElementById("souls")?.getBoundingClientRect();
    return r && [r.x + r.width / 2 - innerWidth / 2, r.y + r.height / 2 - innerHeight * 0.42];
  });
  return to && Array.from({ length: souls(points) }, (_, i) => {
    const a = i * 2.4, r = 60 + (i % 4) * 26;
    return <i key={i} aria-hidden className="soul" style={{ "--bx": `${Math.cos(a) * r}px`, "--by": `${Math.sin(a) * r}px`, "--tx": `${to[0]}px`, "--ty": `${to[1]}px`, animationDelay: `${0.12 + i * 0.05}s` } as CSSProperties} />;
  });
}

const SHAKE: Partial<Record<Outcome["tier"], string>> = { "one-in-a-krillion": "shake-big", "deep-cut": "shake", rare: "shake-small" };

/** After each round: the play and points. The Play of the Game stays secret until the recap. */
export function Feedback({ prompt, outcome, last, captured, onNext }: { prompt: Prompt; outcome: Outcome; last: boolean; /** The part of the tower this answer reached. */ captured?: string; onNext: () => void }) {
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
  const track = useSong(prompt, outcome);
  const call = CALL[outcome.tier];

  return (
    <section aria-live="polite" className={`panel relative isolate space-y-4 rounded-3xl bg-[#0a1322]/88 p-5 ${SHAKE[outcome.tier] ?? ""}`}>
      <Breach tier={outcome.tier} />
      <Overlay>
        {outcome.input && <div aria-hidden className={outcome.points ? "shot" : "shot shot-post"} />}
        {outcome.points > 0 && (
          <svg aria-hidden viewBox="-50 -50 100 100" className="hitmark" data-tier={outcome.tier}>
            <path d="M-34-34L-14-14M34-34L14-14M-34 34L-14 14M34 34L14 14" />
          </svg>
        )}
        {outcome.points > 0 && <Souls points={outcome.points} />}
        {captured && <div aria-hidden className={`captured ${call || outcome.tier === "one-in-a-krillion" ? "captured-late" : ""}`}><small>Point captured</small><Fit>{captured}</Fit></div>}
        {call && (
          <div aria-hidden className="goal-call goal-call-late" data-tier={outcome.tier}>
            <span><Fit room="calc(100vw - 2.5rem)">{call}</Fit></span>
          </div>
        )}
        {outcome.tier === "one-in-a-krillion" && (
          <>
            <div aria-hidden className="potg">
              <i /><i /><i />
              <p><TierIcon tier="one-in-a-krillion" tint /><small>Play of the game</small><Fit room="calc(100vw - 3rem)">{outcome.matched ?? outcome.input}</Fit></p>
            </div>
            <Celebrate bursts={6} flash />
          </>
        )}
        {outcome.tier === "deep-cut" && <Celebrate bursts={3} />}
      </Overlay>
      <p className="text-sm text-ink/60">{prompt.prompt}</p>
      <div className="animate-pop">
        <TierBadge tier={outcome.tier} big />
      </div>
      <div className="card-row flex items-center justify-between">
        <div aria-hidden className="card-rope"><i className="rope" /></div>
        <p className={`animate-rise-in font-arena text-5xl leading-none whitespace-nowrap tabular-nums ${outcome.points >= 60 ? "glow-gold" : ""}`}>
          +{outcome.points} pts
        </p>
        <Climber points={outcome.points} className="rappel-card" />
      </div>
      <p className="text-xl leading-snug">{outcome.message}</p>
      {outcome.input && (
        <div>
          <p className="sr-only">You said “{outcome.input}”</p>
          <p aria-hidden className={`killfeed ${outcome.points ? "" : "killfeed-miss"}`}>
            <span>You</span>
            <TierIcon tier={outcome.tier} />
            <b>{outcome.input}</b>
          </p>
          {corrected && <p className="mt-2 text-sm text-ink/70">Counted as <b className="text-ink">{outcome.matched}</b>{outcome.capped && `. ${CAPPED}`}</p>}
        </div>
      )}
      {outcome.tier === "one-in-a-krillion" ? (
        <TopAnswer prompt={prompt} />
      ) : (
        <p className="text-sm text-ink/60"><TierIcon tier="one-in-a-krillion" tint /> The Play of the Game stays secret until the match ends.</p>
      )}
      {track && (
        <a href={track.link} target="_blank" rel="noreferrer" className="now-playing flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3 text-left ring-1 ring-white/15 hover:bg-white/12">
          <span aria-hidden className="eq">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="min-w-0 flex-1 truncate">
            <b>{track.title}</b> <span className="text-ink/65">· {track.artist}</span>
          </span>
          <span className="shrink-0 text-xs text-ink/60">Apple Music ↗</span>
        </a>
      )}
      {(outcome.misses ?? (outcome.tier === "miss" && outcome.input && !outcome.retry ? [outcome.input] : [])).slice(-3).map((x) => (
        <ShouldCount key={x} prompt={prompt} input={x} />
      ))}
      <button ref={next} disabled={!ready} onClick={onNext} className={`${BTN_PRIMARY} w-full text-lg`}>
        {last ? "See the results →" : "Next round →"}
      </button>
    </section>
  );
}
