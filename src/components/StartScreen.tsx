import { INTRO_MESSAGE, type Tier } from "../data/prompts.ts";
import { isComplete, prettyDate, type DiveRecord } from "../lib/daily.ts";
import { rankFor, TIERS, total } from "../lib/scoring.ts";
import { Puck } from "./Puck.tsx";
import { useNow } from "./Timer.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, TierBadge } from "./ui.tsx";

const LEGEND = Object.keys(TIERS) as Tier[];

function NextGameIn() {
  const now = new Date(useNow(1000));
  const ms = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  const [h, m, s] = [ms / 36e5, (ms / 6e4) % 60, (ms / 1e3) % 60].map(Math.floor);
  return (
    <span className="tabular-nums">
      {h}h {String(m).padStart(2, "0")}m {String(s).padStart(2, "0")}s
    </span>
  );
}

interface Props {
  today: string;
  label: string;
  record?: DiveRecord;
  streak: number;
  onDaily: () => void;
  onUnlimited: () => void;
  onArchive: () => void;
  onParty: () => void;
  onStats: () => void;
  soundOff: boolean;
}

export function StartScreen({ today, label, record, streak, onDaily, onUnlimited, onArchive, onParty, onStats, soundOff }: Props) {
  const done = isComplete(record);
  const pts = record ? total(record.outcomes) : 0;

  return (
    <div className="space-y-7 text-center">
      <header className="pt-4">
        <Puck className="mx-auto w-36 animate-bob drop-shadow-[0_0_20px_rgba(227,24,55,.5)]" />
        <h1 className="glow-text mt-2 text-5xl font-black tracking-[.1em] sm:text-7xl">MATTILLION</h1>
        <p className="mt-1 bg-gradient-to-r from-sens to-gold bg-clip-text text-2xl font-black text-transparent">One in a Matthew.</p>
        <p className="mt-3 text-lg text-ink/85">Name the rarest answer. Obvious = empty netter. Obscure = bar down.</p>
      </header>

      <figure className={`${CARD} text-left`}>
        <blockquote className="text-lg leading-relaxed">“{INTRO_MESSAGE}”</blockquote>
      </figure>

      {done ? (
        <section className={`${CARD} space-y-3 ring-gold/40`} aria-live="polite">
          <p className="text-sm tracking-widest text-ink/60 uppercase">{label} · done</p>
          <p className="text-3xl font-black">{pts} pts</p>
          <p className="text-lg font-bold text-glow">{rankFor(pts).title}</p>
          <p className="text-ink/80">
            One game a day. Next puck drop in <NextGameIn />
          </p>
          <button className={`${BTN_GHOST} w-full`} onClick={onDaily}>
            See today's results
          </button>
        </section>
      ) : (
        <button className={`${BTN_PRIMARY} w-full py-5 text-2xl`} onClick={onDaily}>
          {record?.outcomes.length ? "Resume today's game 🏒" : "Drop the Puck 🏒"}
        </button>
      )}

      {soundOff && <p className="text-sm text-ink/65">🔊 Turn the sound on (top right) for the goal horn.</p>}
      <p className="text-sm text-ink/65">
        {label} · {prettyDate(today)} · {streak > 0 ? `🔥 ${streak}-day streak` : "start a streak today"}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button className={BTN_GHOST} onClick={onUnlimited}>
          ♾️ Unlimited <span className="text-xs font-normal opacity-70">practice</span>
        </button>
        <button className={BTN_GHOST} onClick={onArchive}>
          🗓️ Archive
        </button>
        <button className={BTN_GHOST} onClick={onParty}>
          🥅 Shootout
        </button>
        <button className={BTN_GHOST} onClick={onStats}>
          🏆 Trophy Case
        </button>
      </div>

      <details className={`${CARD} text-left`}>
        <summary className="cursor-pointer text-lg font-black">How to play</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-ink/85">
          <li>One game a day: 7 shots (prompts), 25 seconds each.</li>
          <li>Your first answer that scores locks in. Wrong ones just cost time, so keep shooting. Spelling doesn't have to be perfect.</li>
          <li>Rarer answer = prettier goal = more points. Perfect game: 700.</li>
          <li>Each prompt has one secret answer that scores The Michigan.</li>
          <li>Unlimited is practice. Play forever, streak stays safe.</li>
          <li>Shootout: pass the phone. Repeat an answer, say a wrong one or run out of time and the goalie stops you.</li>
        </ul>
        <p className="mt-4 font-black">The goal ladder (worst to best)</p>
        <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {LEGEND.map((t) => (
            <li key={t} className="text-sm">
              <span className="flex items-center gap-2">
                <span aria-hidden>{TIERS[t].square}</span>
                <TierBadge tier={t} />
                <span className="text-ink/70 tabular-nums">{TIERS[t].points} pts</span>
              </span>
              <span className="mt-0.5 block pl-7 text-ink/65">{TIERS[t].means}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
