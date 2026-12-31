import { useEffect, useRef, useState } from "react";
import { Archive } from "./components/Archive.tsx";
import { Climb } from "./components/Climb.tsx";
import { GameScreen, type Run } from "./components/GameScreen.tsx";
import { Stage } from "./components/Dva.tsx";
import { Party } from "./components/Party.tsx";
import { Recap } from "./components/Recap.tsx";
import { StartScreen } from "./components/StartScreen.tsx";
import { Stats } from "./components/Stats.tsx";
import { dateKey, diveLabel, freshDive, isComplete, loadDives, packPool, pickSeven, promptById, rememberPlayed, saveDive, streak } from "./lib/daily.ts";
import { total, won, type Outcome } from "./lib/scoring.ts";
import { heavy, loadHeavy, prepare } from "./lib/lists-browser.ts";
import { stopSong } from "./lib/music.ts";
import { cleanCode } from "./lib/session.ts";
import { menuSound, play, setSound, soundOn } from "./lib/sound.ts";
import { warmSfx } from "./lib/sfx.ts";
import { hush } from "./lib/voice.ts";
import type { Prompt } from "./data/prompts.ts";
import { Icon, smooth } from "./components/ui.tsx";

type View = { name: "start" } | { name: "play"; run: Run } | { name: "recap"; run: Run; fresh?: boolean } | { name: "archive" } | { name: "party" } | { name: "stats" };

export default function App() {
  // An invite link (?room=KRLP) opens on the lobby's door.
  const [invite, setInvite] = useState(() => cleanCode(new URLSearchParams(location.search).get("room") ?? ""));
  const [view, setView] = useState<View>(invite.length === 4 ? { name: "party" } : { name: "start" });
  const [inMatch, setInMatch] = useState(false); // a live Nerf This! match
  const [dives, setDives] = useState(loadDives);
  const [sound, setSoundState] = useState(soundOn);
  const [livePoints, setLivePoints] = useState(0);
  // Checked every second: a home-screen app stays open for days, and must offer the new match after midnight.
  const [today, setToday] = useState(() => dateKey());
  useEffect(() => {
    const t = setInterval(() => setToday(dateKey()), 1000);
    return () => clearInterval(t);
  }, []);
  // A phone keyboard on iOS covers the page without resizing it: `data-short` turns on the compact round (`short:` in index.css).
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const short = vv.height * vv.scale < 520;
      if (short === document.documentElement.hasAttribute("data-short")) return;
      document.documentElement.toggleAttribute("data-short", short);
      // Undo the scroll iOS did to reach the box, if the compact round fits above the keyboard.
      const box = document.activeElement;
      if (short && box?.id === "answer" && box.getBoundingClientRect().bottom + window.scrollY <= vv.height) window.scrollTo({ top: 0 });
    };
    fit();
    vv.addEventListener("resize", fit);
    return () => vv.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.name]);

  // A quiet tune on the menus; the rounds have their own themes.
  useEffect(() => (sound ? warmSfx() : undefined), [sound]);
  const menu = sound && ["start", "archive", "stats"].includes(view.name);
  useEffect(() => (menu ? menuSound() : undefined), [menu]);

  const go = (v: View) => smooth(() => setView(v));
  const home = () => (setInvite(""), go({ name: "start" }));
  // Mid-game the logo asks twice, so a stray tap can't end a game. In the daily game the round you leave on is a miss (like a reload).
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), 3000);
    return () => clearTimeout(t);
  }, [leaving]);
  const logo = () => {
    if ((view.name !== "play" && !inMatch) || leaving) return (setLeaving(false), home());
    setLeaving(true);
  };

  const openedOn = useRef(today); // the day this match was opened: starting at 23:59 still counts for that day
  const openDaily = (k: string) => {
    openedOn.current = today;
    const rec = dives[k];
    // Saved dives replay their own prompts (even if the bank changed since); unplayed days get the dive for that date, minus recent repeats.
    const prompts = rec ? rec.ids.flatMap((id) => promptById(id) ?? []) : freshDive(k, dives);
    const outcomes = rec ? rec.outcomes.filter((o) => promptById(o.id)) : [];
    const run: Run = { mode: "daily", key: k, label: diveLabel(k), prompts, outcomes };
    setLivePoints(total(outcomes));
    // A half-played match can be finished already if its last prompts have since left the bank.
    const over = isComplete(rec) || (outcomes.length > 0 && outcomes.length >= prompts.length);
    if (over && !isComplete(rec)) setDives(saveDive(k, { ...rec!, ids: prompts.map((p) => p.id), outcomes }));
    if (!over) play("queue");
    go(over ? { name: "recap", run } : { name: "play", run });
  };

  // The first round of today's match gets ready behind the start screen, so Queue Up starts it at once. So do its songs and albums, the only lists that aren't saved ahead for offline play.
  useEffect(() => {
    if (view.name !== "start" || isComplete(dives[today])) return;
    const t = setTimeout(() => {
      const rec = dives[today], left = rec ? rec.ids.slice(rec.outcomes.length).flatMap((id) => promptById(id) ?? []) : freshDive(today, dives);
      if (left[0]) void prepare(left[0], true).catch(() => undefined).then(() => loadHeavy(left));
    }, 600);
    return () => clearTimeout(t);
  }, [view.name, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const playUnlimited = () => {
    play("queue");
    setLivePoints(0);
    const picked = pickSeven(Math.random), first = picked.find((p) => !heavy(p)) ?? picked[0]; // songs and albums load while the first round is played
    const prompts = [first, ...picked.filter((p) => p !== first)];
    rememberPlayed(prompts.map((p) => p.id));
    go({ name: "play", run: { mode: "unlimited", key: "unlimited", label: "Practice", prompts, outcomes: [] } });
  };

  /** Practice doesn't wait for songs or albums that won't come (no connection, or a very slow one): another prompt takes the round. False when there is none. */
  const swap = (p: Prompt) => {
    const mine = view.name === "play" ? view.run.prompts : [], pool = packPool().filter((x) => !heavy(x) && !mine.includes(x)), other = pool[Math.floor(Math.random() * pool.length)];
    if (!other) return false;
    rememberPlayed([other.id]);
    setView((v) => (v.name === "play" ? { ...v, run: { ...v.run, prompts: v.run.prompts.map((x) => (x === p ? other : x)) } } : v));
    return true;
  };

  const progress = (run: Run) => (outcomes: Outcome[]) => {
    setLivePoints(total(outcomes));
    if (run.mode === "daily")
      setDives(saveDive(run.key, { ids: run.prompts.map((p) => p.id), outcomes, playedOn: loadDives()[run.key]?.playedOn ?? openedOn.current }));
  };

  const run = view.name === "play" || view.name === "recap" ? view.run : undefined;
  const height = view.name === "play" ? livePoints : view.name === "recap" ? total(view.run.outcomes) : 0;
  const badge = run ? (run.mode === "daily" ? run.label : "Practice") : view.name === "party" ? "Nerf This!" : undefined;

  const flipSound = () => {
    setSound(!sound);
    if (sound) stopSong(), hush();
    setSoundState(!sound);
  };

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      {view.name === "party" ? <Stage /> : <Climb points={height} wide={view.name !== "play" && view.name !== "recap"} />}
      <header className="vt-header sticky top-0 z-20 flex items-center justify-between gap-3 bg-[#05070c]/90 py-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] short:py-1.5">
        <button onClick={logo} className={`min-h-11 font-sign text-sm whitespace-nowrap tracking-[.1em] min-[400px]:tracking-[.2em] ${leaving ? "animate-pulse text-yellow-200" : "glow-text"}`} aria-label={view.name === "play" || inMatch ? "Leave this match" : "Lijillion home"}>
          {leaving ? (run?.mode === "daily" ? "TAP AGAIN · ROUND = MISS" : "TAP AGAIN TO LEAVE") : "LIJILLION"}
        </button>
        {badge && <span className="truncate rounded-full bg-white/10 px-3 py-1 text-xs font-bold ring-1 ring-white/15">{badge}</span>}
        <button
          onClick={flipSound}
          aria-pressed={sound}
          aria-label={sound ? "Sound on. Tap to mute" : "Sound off. Tap to turn on"}
          className="grid size-11 place-items-center rounded-full bg-white/10 text-lg ring-1 ring-white/15 hover:bg-white/20"
        >
          <Icon d={`M4 9v6h4l5 4V5L8 9z${sound ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "M17 9.5l5 5M22 9.5l-5 5"}`} />
        </button>
      </header>

      <main className="vt-main mx-auto w-full max-w-2xl px-4 pt-4 pb-[max(4rem,env(safe-area-inset-bottom))]">
        {view.name === "start" && (
          <StartScreen
            dives={dives}
            today={today}
            label={diveLabel(today)}
            record={dives[today]}
            streak={streak(dives, today)}
            onDaily={() => openDaily(today)}
            onUnlimited={playUnlimited}
            onArchive={() => go({ name: "archive" })}
            onParty={() => go({ name: "party" })}
            onStats={() => go({ name: "stats" })}
            soundOff={!sound}
          />
        )}
        {view.name === "play" && (
          <GameScreen run={view.run} onProgress={progress(view.run)} onSwap={view.run.mode === "unlimited" ? swap : undefined} onDone={(outcomes) => (play(won(total(outcomes)) ? "victory" : "defeat"), go({ name: "recap", run: { ...view.run, outcomes }, fresh: true }))} />
        )}
        {view.name === "recap" && <Recap run={view.run} fresh={view.fresh} onUnlimited={playUnlimited} onHome={home} />}
        {view.name === "archive" && <Archive dives={dives} today={today} onPick={openDaily} onBack={home} />}
        {view.name === "party" && <Party invite={invite} onExit={home} onLive={setInMatch} sound={sound} onSound={flipSound} />}
        {view.name === "stats" && <Stats dives={dives} today={today} onBack={home} />}
      </main>
    </div>
  );
}
