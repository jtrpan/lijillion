import { useEffect, useState } from "react";
import { Archive } from "./components/Archive.tsx";
import { Arena } from "./components/Arena.tsx";
import { GameScreen, type Run } from "./components/GameScreen.tsx";
import { Shootout } from "./components/Shootout.tsx";
import { Recap } from "./components/Recap.tsx";
import { StartScreen } from "./components/StartScreen.tsx";
import { Stats } from "./components/Stats.tsx";
import { dateKey, diveLabel, freshDive, isComplete, loadDives, pickSeven, promptById, saveDive, streak } from "./lib/daily.ts";
import { MAX_POINTS, total, type Outcome } from "./lib/scoring.ts";
import { setSound, soundOn } from "./lib/sound.ts";

type View = { name: "start" } | { name: "play"; run: Run } | { name: "recap"; run: Run } | { name: "archive" } | { name: "party" } | { name: "stats" };

export default function App() {
  const [view, setView] = useState<View>({ name: "start" });
  const [dives, setDives] = useState(loadDives);
  const [sound, setSoundState] = useState(soundOn);
  const [livePoints, setLivePoints] = useState(0);
  const today = dateKey();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.name]);

  const home = () => setView({ name: "start" });

  const openDaily = (k: string) => {
    const rec = dives[k];
    // Saved dives replay their own prompts (even if the bank changed since); unplayed days get the dive for that date, minus recent repeats.
    const prompts = rec ? rec.ids.flatMap((id) => promptById(id) ?? []) : freshDive(k, dives);
    const outcomes = rec ? rec.outcomes.filter((o) => promptById(o.id)) : [];
    const run: Run = { mode: "daily", key: k, label: diveLabel(k), prompts, outcomes };
    setLivePoints(total(outcomes));
    setView(isComplete(rec) ? { name: "recap", run } : { name: "play", run });
  };

  const playUnlimited = () => {
    setLivePoints(0);
    setView({ name: "play", run: { mode: "unlimited", key: "unlimited", label: "Practice", prompts: pickSeven(Math.random), outcomes: [] } });
  };

  const progress = (run: Run) => (outcomes: Outcome[]) => {
    setLivePoints(total(outcomes));
    if (run.mode === "daily")
      setDives(saveDive(run.key, { ids: run.prompts.map((p) => p.id), outcomes, playedOn: loadDives()[run.key]?.playedOn ?? today }));
  };

  const run = view.name === "play" || view.name === "recap" ? view.run : undefined;
  const heat = view.name === "play" ? livePoints : view.name === "recap" ? total(view.run.outcomes) : view.name === "party" ? 200 : 0;
  const badge = run ? (run.mode === "daily" ? `${run.label} · Daily` : "Practice") : view.name === "party" ? "Shootout" : undefined;

  return (
    <div className="relative isolate min-h-dvh">
      <Arena heat={heat / MAX_POINTS} />
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-[#05070c]/60 px-4 py-3 backdrop-blur-md">
        <button
          onClick={home}
          disabled={view.name === "play"}
          className="glow-text text-sm font-black tracking-[.25em] disabled:cursor-default"
          aria-label="Mattillion home"
        >
          MATTILLION
        </button>
        {badge && <span className="truncate rounded-full bg-white/10 px-3 py-1 text-xs font-bold ring-1 ring-white/15">{badge}</span>}
        <button
          onClick={() => {
            setSound(!sound);
            setSoundState(!sound);
          }}
          aria-pressed={sound}
          aria-label={sound ? "Sound on. Tap to mute" : "Sound off. Tap to turn on"}
          className="grid size-10 place-items-center rounded-full bg-white/10 text-lg ring-1 ring-white/15 hover:bg-white/20"
        >
          {sound ? "🔊" : "🔇"}
        </button>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-[max(4rem,env(safe-area-inset-bottom))]">
        {view.name === "start" && (
          <StartScreen
            today={today}
            label={diveLabel(today)}
            record={dives[today]}
            streak={streak(dives, today)}
            onDaily={() => openDaily(today)}
            onUnlimited={playUnlimited}
            onArchive={() => setView({ name: "archive" })}
            onParty={() => setView({ name: "party" })}
            onStats={() => setView({ name: "stats" })}
            soundOff={!sound}
          />
        )}
        {view.name === "play" && (
          <GameScreen run={view.run} onProgress={progress(view.run)} onDone={(outcomes) => setView({ name: "recap", run: { ...view.run, outcomes } })} />
        )}
        {view.name === "recap" && <Recap run={view.run} onUnlimited={playUnlimited} onHome={home} />}
        {view.name === "archive" && <Archive dives={dives} today={today} onPick={openDaily} onBack={home} />}
        {view.name === "party" && <Shootout onExit={home} />}
        {view.name === "stats" && <Stats dives={dives} today={today} onBack={home} />}
      </main>
    </div>
  );
}
