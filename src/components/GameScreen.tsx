import { useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import type { Prompt } from "../data/prompts.ts";
import { isReady, prepare, prepareRest } from "../lib/lists-browser.ts";
import { key } from "../lib/match.ts";
import { logGuess } from "../lib/guesslog.ts";
import { judge, liveCheck, loose, tipFor, refreshOutcome, SECONDS, timeoutOutcome, onFire, total, type Outcome } from "../lib/scoring.ts";
import { findSong, playSong, stopSong, themeFor, type Track } from "../lib/music.ts";
import { cheer, climb, play, smash, soundOn } from "../lib/sound.ts";
import { ZONES, zoneAt } from "./Climb.tsx";
import { Climber, Rope } from "./Hero.tsx";
import { RoundTracker } from "./Lijiang.tsx";
import { Feedback } from "./Feedback.tsx";
import { Timer, useNow } from "./Timer.tsx";
import { BTN_PRIMARY, Chip, Fit, Overlay, smooth } from "./ui.tsx";

export interface Run {
  mode: "daily" | "unlimited";
  key: string;
  label: string;
  prompts: Prompt[];
  outcomes: Outcome[];
}

/** Back in the box, with the part to change selected: typing goes over it, and Enter sends it as it is. */
export function pick(box: HTMLInputElement | null, n: number) {
  if (!box) return;
  if (document.activeElement !== box) box.focus({ preventScroll: true });
  if (!n) return;
  const text = box.value, mark = () => box.setSelectionRange(0, n);
  mark();
  // Safari's engine takes the selection away again when it's done with the Enter key, if the text in the box stayed the same.
  setTimeout(() => box.value === text && box.selectionStart === box.selectionEnd && mark());
}

/** Static for the drone feed: one small picture, made once. */
let snow = "";
function fuzz() {
  if (snow) return snow;
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 128;
  if (!g) return snow;
  const px = g.createImageData(128, 128);
  for (let i = 0; i < px.data.length; i += 4) px.data.set([150, 220, 210, Math.random() * 110], i);
  g.putImageData(px, 0, 0);
  return (snow = c.toDataURL());
}

/**
 * One prompt: big text, countdown, one answer that scores. No pause, no skip; an empty Enter does nothing.
 * A misspelled answer comes back in the box with the spelling fixed, a last name that several people have with a first name, and a second
 * Enter sends it. One that's too easy to guess ("Smith", "Brady") asks for the full name. All of that costs nothing but time: the clock keeps running.
 * A wrong answer doesn't end the shot either, like Krillion: only the first answer that scores locks in, and the clock is the only limit.
 */
function Round({ prompt, seconds, label, match, onSubmit }: { prompt: Prompt; seconds: number; label: string; match: string; onSubmit: (o: Outcome) => void }) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [nopes, setNopes] = useState(0); // wrong guesses so far: each one shakes the box
  const [deadline] = useState(() => Date.now() + seconds * 1000);
  const left = Math.max(0, deadline - useNow(100));
  const sent = useRef(false);
  const box = useRef<HTMLInputElement>(null);
  const typed = useRef(""); // what was in the box before its spelling was fixed: the same again means that wasn't it
  const misses = useRef<string[]>([]);
  const missed = (o?: Outcome) => {
    if (o?.tier === "miss" && !o.matched && !misses.current.includes(o.input)) misses.current.push(o.input);
  };
  const send = (o: Outcome) => {
    if (sent.current) return;
    sent.current = true;
    onSubmit(misses.current.length ? { ...o, misses: misses.current } : o);
  };
  const checking = useRef(false); // a live check in flight: the clock waits for it, then the miss stands
  const [checkingUi, setCheckingUi] = useState(false);
  useEffect(() => {
    if (left > 0 || checking.current) return;
    // Time's up: an answer typed in time still counts if it scores (Krillion accepts it too), else it's a whiff with no answer.
    // So do one with a spelling mistake and a last name that several people have. "Smith" is still half an answer.
    const o = text.trim() ? judge(prompt, text, { canRetry: true }) : undefined;
    if (!o?.retry) missed(o);
    send(o && o.tier !== "miss" ? o : timeoutOutcome(prompt));
  });
  useEffect(() => {
    play("start"); // round start
  }, []);
  // A quiet theme under the question, after the round-start fanfare. Never one whose title or artist would score here (no free answers).
  const [theme, setTheme] = useState<Track>();
  useEffect(() => {
    const m = soundOn() ? themeFor(prompt) : undefined;
    if (!m) return;
    let live = true;
    findSong(m).then(
      (t) => {
        if (!live || !t || [t.title, t.artist].some((x) => judge(prompt, x).tier !== "miss")) return;
        setTheme(t);
        playSong(t, 1500, 0.22);
      },
      () => {},
    );
    return () => {
      live = false;
      stopSong();
    };
  }, [prompt]);
  // Last five seconds: a clock tick each second, and the edges glow red.
  const secs = Math.ceil(left / 1000);
  useEffect(() => {
    if (secs <= 5 && secs > 0) play("tick");
    if (secs === 5) play("overtime");
  }, [secs]);
  const shoot = async () => {
    if (checking.current) return;
    const o = judge(prompt, text, { canRetry: true, asTyped: key(text) === typed.current });
    if (o.tier === "miss" && !o.retry && prompt.live) {
      checking.current = true;
      setCheckingUi(true);
      const l = await liveCheck(prompt, text);
      checking.current = false;
      setCheckingUi(false);
      if (l) return (logGuess(match, label, prompt.prompt, text, l), send(l));
    }
    logGuess(match, label, prompt.prompt, text, o);
    if (o.retry || o.fixed) {
      typed.current = o.fixed ? key(text) : "";
      play("key");
      flushSync(() => (setText(o.fixed ?? text), setHint(tipFor(o))));
      pick(box.current, loose(o));
      return;
    }
    if (o.tier === "miss") {
      missed(o);
      setText("");
      setNopes((n) => n + 1);
      play("nope");
      return setHint(`${o.message} Keep shooting!`);
    }
    send(o);
  };

  return (
    <form
      className="relative"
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
      {left > 0 && left < 5000 && (
        <Overlay>
          <div aria-hidden className="danger-vignette" />
        </Overlay>
      )}
      <Climber className="rappel-round" />
      <div className="jumbo panel mt-3 rounded-3xl bg-[#0a1322]/85 px-5 py-6 short:mt-2 short:py-3">
        <div aria-hidden className="drone" style={{ "--static": `url(${fuzz()})` } as CSSProperties}><i /><b className="short:hidden">Drone {label.split("/")[0]}</b></div>
        <h2 className="jumbo-text text-4xl leading-[1.08] text-balance sm:text-5xl short:text-2xl">{prompt.prompt}</h2>
        {prompt.hint && <p className="mt-2 text-ink/65 short:mt-1 short:text-sm">{prompt.hint}</p>}
        {left > 0 && left < 5000 && <div aria-hidden className="overtime"><b>Overtime!</b><i /></div>}
      </div>
      <label htmlFor="answer" className="sr-only">
        Your answer
      </label>
      <div className={`mt-6 flex gap-2 short:mt-3 ${nopes ? `nope-${nopes % 2}` : ""}`}>
        <input
          ref={box}
          id="answer"
          autoFocus
          value={text}
          onChange={(e) => (setText(e.target.value), play("key"))}
          onKeyDown={(e) => e.repeat && e.key === "Enter" && e.preventDefault()} // a held Enter is one Enter: it can't send what the first one only fixed
          aria-describedby={hint ? "spelling" : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={80}
          placeholder="Your answer…"
          className="min-w-0 flex-1 rounded-[3px] bg-[#eef3fa] px-4 py-4 text-2xl font-bold text-[#101a2c] caret-[#f06414] placeholder:text-[#4c5a72] short:py-2 short:text-xl"
        />
        <button className={BTN_PRIMARY} disabled={!text.trim() || checkingUi}>
          {checkingUi ? "…" : "Shoot"}
        </button>
      </div>
      {checkingUi ? (
        <p role="status" className="mt-2 text-xs font-bold text-ink/60">Not on the list: checking Twitch…</p>
      ) : hint ? (
        <p id="spelling" role="alert" className="mt-2 rounded-xl bg-[#070a14]/85 px-3 py-2 font-bold text-yellow-200">
          {hint}
        </p>
      ) : (
        <p className="mt-2 w-fit rounded-lg bg-[#070a14]/75 px-2 py-1 text-xs text-ink/75">Enter to shoot · wrong answers just cost time · first hit counts</p>
      )}
      {theme && (
        <a href={theme.link} target="_blank" rel="noreferrer" tabIndex={-1} className="mt-3 flex min-h-11 items-center gap-2 text-xs text-ink/65 hover:text-ink/80">
          <span aria-hidden className="eq scale-75">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="truncate">
            {theme.title} · {theme.artist} · Apple Music ↗
          </span>
        </a>
      )}
    </form>
  );
}

/** A gong and the crowd for the Play of the Game, four kills for a Team Wipe, the headshot ding, a hit for the rest; a whiff or the buzzer for a miss. */
export function playSound(o: Outcome) {
  if (o.tier === "one-in-a-krillion") (play("gong"), cheer(1));
  else if (o.tier === "deep-cut") (play("wipe"), cheer(0.7));
  else if (o.tier === "rare") (play("ding"), cheer(0.3));
  else if (o.points) play("hit");
  else play(o.input ? "whiff" : "buzzer");
  if (o.points) smash(o.points / 100);
  else play("slip");
}

export function GameScreen({ run, onProgress, onDone }: { run: Run; onProgress: (os: Outcome[]) => void; onDone: (os: Outcome[]) => void }) {
  const [outcomes, setOutcomes] = useState(run.outcomes);
  const [revealing, setRevealing] = useState(false);
  const [, loaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const i = revealing ? outcomes.length - 1 : outcomes.length;
  const prompt = run.prompts[i];
  // No waiting for all 7: this round waits only for its own answers (never judged without them); the rest get ready behind it.
  const ready = isReady(prompt);
  useEffect(() => void prepareRest(run.prompts.slice(run.outcomes.length)), [run.prompts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (ready) return;
    setFailed(false);
    prepare(prompt).then(() => loaded((n) => n + 1), () => setFailed(true));
  }, [prompt, ready, attempt]);
  // Get the next round ready while this one's result is on screen (after its animations).
  const upNext = revealing ? run.prompts[outcomes.length] : undefined;
  useEffect(() => {
    if (!upNext) return;
    const t = setTimeout(() => prepare(upNext, true).catch(() => undefined), 700);
    return () => clearTimeout(t);
  }, [upNext]);
  const points = total(outcomes);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    // Pessimistic save: refresh mid-prompt and this prompt stays a Miss. A reload is not a pause button.
    // Only once the prompt has been seen: a reload while it's still loading costs nothing.
    if (!revealing && ready) onProgress([...outcomes, refreshOutcome(prompt)]);
  }, [i, revealing, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (o: Outcome) => {
    playSound(o);
    const next = [...outcomes, o];
    if (o.points) climb(o.points);
    if (zoneAt(total(next)) > zoneAt(points)) play("capture");
    if (onFire(next) && !onFire(outcomes)) play("fire");
    smooth(() => {
      setOutcomes(next);
      setRevealing(true);
    });
    onProgress(next);
  };

  return (
    <div className="space-y-5 short:space-y-2">
      {!run.outcomes.length && <Overlay><div aria-hidden className="captured entering"><small>Lijiang Tower · climb it</small><Fit>{ZONES[0].name}</Fit></div></Overlay>}
      <Rope points={points} />
      <RoundTracker outcomes={outcomes} rounds={run.prompts.length} current={i} points={points} />
      <div>
        {revealing ? (
          <Feedback
            key={`f${i}`}
            prompt={prompt}
            outcome={outcomes[i]}
            last={outcomes.length >= run.prompts.length}
            captured={zoneAt(points) > zoneAt(points - outcomes[i].points) ? ZONES[zoneAt(points)].name : undefined}
            onNext={() => (outcomes.length >= run.prompts.length ? onDone(outcomes) : smooth(() => setRevealing(false)))}
          />
        ) : ready ? (
          <Round key={i} prompt={prompt} seconds={SECONDS} label={`${i + 1}/${run.prompts.length}`} match={run.label} onSubmit={submit} />
        ) : (
          failed ? (
            <div className="space-y-3 py-16 text-center">
              <p className="text-ink/80">Couldn't load today's answers. Check your connection.</p>
              <button className={BTN_PRIMARY} onClick={() => (attempt ? location.reload() : setAttempt(1))}>Try again</button>
            </div>
          ) : (
            <p className="py-16 text-center text-ink/60">Loading into Lijiang…</p>
          )
        )}
      </div>
    </div>
  );
}
