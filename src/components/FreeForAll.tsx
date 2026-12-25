import { useEffect, useState } from "react";
import type { Tier } from "../data/prompts.ts";
import { packPool, PLAYABLE, rememberPlayed, shuffle, unplayed } from "../lib/daily.ts";
import { loadLists, prepare } from "../lib/lists-browser.ts";
import { key, type Outcome } from "../lib/scoring.ts";
import { play } from "../lib/sound.ts";
import { Celebrate } from "./Celebrate.tsx";
import { TopAnswer } from "./Feedback.tsx";
import { playSound, Round } from "./GameScreen.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, Chip, TierBadge } from "./ui.tsx";

const TURN_SECONDS = 15;
type Stage = "setup" | "ready" | "turn" | "popped" | "final";
interface Said {
  who: number;
  text: string;
  tier: Tier;
  points: number;
  k: string;
}

/** Pass-and-play: same prompt, take turns naming a NEW answer. Repeat, miss, or time out = eliminated, round over. */
export function FreeForAll({ onExit }: { onExit: () => void }) {
  const [names, setNames] = useState(["James", "Berke", "Braedan", "Sanad", "Josh", "Paolo", "Alex", "Matt"]);
  const [scores, setScores] = useState<number[]>([]);
  const [stage, setStage] = useState<Stage>("setup");
  const [deck, setDeck] = useState(PLAYABLE);
  const [round, setRound] = useState(0);
  const [turn, setTurn] = useState(0);
  const [said, setSaid] = useState<Said[]>([]);
  const [popped, setPopped] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const prompt = deck[round % deck.length];
  // Build this round's answer index on the "pass the phone" screen, not on someone's clock.
  useEffect(() => {
    if (stage !== "ready") return;
    rememberPlayed([prompt.id]);
    prepare(prompt).catch(() => undefined);
  }, [stage, prompt]);

  const newRound = (r: number) => {
    setRound(r);
    setSaid([]);
    setTurn(r % names.length); // a different player opens each round
    setStage("ready");
  };
  const start = async () => {
    const players = names.map((n) => n.trim()).filter(Boolean);
    setNames(players);
    const fresh = unplayed();
    const d = [...shuffle(fresh), ...shuffle(packPool().filter((p) => !fresh.includes(p)))];
    setLoadFailed(false);
    setLoading(true);
    try {
      await loadLists(d.slice(0, 40)); // ponytail: the first 40 prompts' lists; nobody plays 40 Free-for-All rounds
    } catch {
      return setLoadFailed(true); // never play without the answer lists: real answers would be called wrong
    } finally {
      setLoading(false);
    }
    // Only now: on "Play again" the final screen is still up while it loads, and it lists its deck's Plays of the Game.
    setScores(players.map(() => 0));
    setDeck(d);
    newRound(0);
  };
  const pop = (why: string, buzzer = false) => {
    play(buzzer ? "buzzer" : "whiff");
    setPopped(why);
    setStage("popped");
  };
  const answer = (o: Outcome) => {
    const name = names[turn];
    if (!o.input) return pop(`${name} ran out of time.`, true);
    if (o.tier === "miss") return pop(`${name} said “${o.input}”. ${o.message}`);
    const k = key(o.matched ?? o.input);
    const dupe = said.find((s) => s.k === k);
    if (dupe) return pop(`${name} repeated ${names[dupe.who]}'s answer: ${o.matched ?? o.input}.`);
    playSound(o);
    setScores((sc) => sc.map((s, i) => (i === turn ? s + o.points : s)));
    setSaid((s) => [...s, { who: turn, text: o.matched ?? o.input, tier: o.tier, points: o.points, k }]);
    setTurn((t) => (t + 1) % names.length);
    setStage("ready");
  };

  const board = (
    <ol className="space-y-1">
      {names
        .map((n, i) => ({ n, s: scores[i] ?? 0, i }))
        .sort((a, b) => b.s - a.s)
        .map(({ n, s, i }, place) => (
          <li key={i} className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
            <span>
              {place === 0 && s > 0 ? "👑 " : ""}
              {n}
            </span>
            <b className="tabular-nums">{s}</b>
          </li>
        ))}
    </ol>
  );
  const saidList = said.length > 0 && (
    <ul className="flex flex-wrap gap-2" aria-label="Answers so far">
      {said.map((s) => (
        <li key={s.k} className="flex items-center gap-1.5 rounded-full bg-white/8 py-1 pr-1 pl-3 text-sm ring-1 ring-white/10">
          <span className="text-ink/60">{names[s.who]}:</span> <b>{s.text}</b> <TierBadge tier={s.tier} />
        </li>
      ))}
    </ul>
  );

  if (stage === "setup")
    return (
      <div className="space-y-5">
        <h2 className="text-4xl font-black">⚔️ Free-for-All</h2>
        <p className="text-ink/85">
          2–6 players, one phone. Everyone gets the same prompt. Take turns naming a <b>new</b> answer in {TURN_SECONDS} seconds. Repeat an answer, say something
          wrong, or run out of time and you're <b>eliminated</b>. Rarer answers score more.
        </p>
        <ul className="space-y-2">
          {names.map((n, i) => (
            <li key={i} className="flex gap-2">
              <label className="sr-only" htmlFor={`p${i}`}>
                Player {i + 1}
              </label>
              <input
                id={`p${i}`}
                value={n}
                maxLength={16}
                onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
                className="min-w-0 flex-1 rounded-2xl bg-white/10 px-4 py-3 text-lg font-bold ring-1 ring-white/20"
              />
              {names.length > 2 && (
                <button className={BTN_GHOST} aria-label={`Remove ${n || `player ${i + 1}`}`} onClick={() => setNames(names.filter((_, j) => j !== i))}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="grid gap-2 sm:grid-cols-3">
          <button className={BTN_GHOST} disabled={names.length >= 10} onClick={() => setNames([...names, ""])}>
            + Add player
          </button>
          <button className={`${BTN_PRIMARY} sm:col-span-2`} disabled={loading || names.filter((n) => n.trim()).length < 2} onClick={start}>
            {loading ? "Loading into Lijiang…" : "Start the match"}
          </button>
          {loadFailed && <p className="text-center text-sm text-ink/80 sm:col-span-2">Couldn't load the answers. Check your connection and try again.</p>}
        </div>
        <button className={BTN_GHOST} onClick={onExit}>
          ← Back
        </button>
      </div>
    );

  if (stage === "turn")
    return (
      <div className="space-y-5">
        <Round key={`${round}-${said.length}`} prompt={prompt} seconds={TURN_SECONDS} label={`${names[turn]}'s turn`} match="Free-for-All" onSubmit={answer} />
        {saidList}
      </div>
    );

  if (stage === "ready")
    return (
      <div className="space-y-5">
        <p className="text-sm text-ink/60">Round {round + 1}</p>
        <div className="space-y-3">
          <Chip category={prompt.category} />
          <h2 className="text-3xl font-black text-balance">{prompt.prompt}</h2>
        </div>
        {saidList}
        <button autoFocus className={`${BTN_PRIMARY} w-full py-5 text-2xl`} onClick={() => setStage("turn")}>
          Pass to {names[turn]}. Tap when ready
        </button>
        <div className={CARD}>{board}</div>
      </div>
    );

  if (stage === "popped")
    return (
      <div className="space-y-5">
        <div className="animate-pop text-center">
          <p className="text-7xl" aria-hidden>
            💀
          </p>
          <h2 className="text-5xl font-black">ELIMINATED!</h2>
        </div>
        <p className="text-center text-xl">{popped}</p>
        {saidList}
        <div className={CARD}>{board}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button autoFocus className={BTN_PRIMARY} onClick={() => newRound(round + 1)}>
            Next round
          </button>
          <button className={BTN_GHOST} onClick={() => setStage("final")}>
            End the match
          </button>
        </div>
      </div>
    );

  const best = Math.max(...scores);
  return (
    <div className="space-y-5 text-center">
      {best > 0 && <Celebrate lanterns />}
      <h2 className="text-4xl font-black">
        👑 {names.filter((_, i) => scores[i] === best).join(" & ")} {best > 0 ? "wins!" : "...nobody scored?"}
      </h2>
      <div className={`${CARD} text-left`}>{board}</div>
      <ol className="space-y-3 text-left">
        {deck.slice(0, round + 1).map((p) => (
          <li key={p.id} className={CARD}>
            <p className="font-bold">{p.prompt}</p>
            <TopAnswer prompt={p} className="mt-3" />
          </li>
        ))}
      </ol>
      <div className="grid gap-2 sm:grid-cols-2">
        <button className={BTN_PRIMARY} disabled={loading} onClick={start}>
          {loading ? "Loading…" : "Play again"}
        </button>
        <button className={BTN_GHOST} onClick={onExit}>
          Home
        </button>
        {loadFailed && <p className="text-sm text-ink/80 sm:col-span-2">Couldn't load the answers. Check your connection and try again.</p>}
      </div>
    </div>
  );
}
