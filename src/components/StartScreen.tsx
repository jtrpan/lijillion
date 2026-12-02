import { INTRO_MESSAGE, type Tier } from "../data/prompts.ts";
import { isComplete, prettyDate, type DiveRecord } from "../lib/daily.ts";
import { metres, rankFor, TIERS, total } from "../lib/scoring.ts";
import { Krill } from "./Krill.tsx";
import { useNow } from "./Timer.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, TierBadge } from "./ui.tsx";

const LEGEND = Object.keys(TIERS) as Tier[];

function NextDiveIn() {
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
}

export function StartScreen({ today, label, record, streak, onDaily, onUnlimited, onArchive, onParty }: Props) {
  const done = isComplete(record);
  const pts = record ? total(record.outcomes) : 0;

  return (
    <div className="space-y-7 text-center">
      <header className="pt-4">
        <Krill className="mx-auto w-36 animate-bob drop-shadow-[0_0_20px_rgba(255,77,141,.55)]" />
        <h1 className="glow-text mt-2 text-5xl font-black tracking-[.1em] sm:text-7xl">MATTILLION</h1>
        <p className="mt-1 bg-gradient-to-r from-bm to-ae bg-clip-text text-2xl font-black text-transparent">One in a Matthew.</p>
        <p className="mt-3 text-lg text-ink/85">Name the rarest answer. Obvious = Plankton. Obscure = glory.</p>
      </header>

      <figure className={`${CARD} text-left`}>
        <blockquote className="text-lg leading-relaxed">“{INTRO_MESSAGE}”</blockquote>
      </figure>

      {done ? (
        <section className={`${CARD} space-y-3 ring-glow/40`} aria-live="polite">
          <p className="text-sm tracking-widest text-ink/60 uppercase">{label} · done</p>
          <p className="text-3xl font-black">
            {pts} pts · {metres(pts)}
          </p>
          <p className="text-lg font-bold text-glow">{rankFor(pts).title}</p>
          <p className="text-ink/80">
            One dive a day. Come back tomorrow. Next dive in <NextDiveIn />
          </p>
          <button className={`${BTN_GHOST} w-full`} onClick={onDaily}>
            See today's results
          </button>
        </section>
      ) : (
        <button className={`${BTN_PRIMARY} w-full py-5 text-2xl`} onClick={onDaily}>
          {record?.outcomes.length ? "Resume today's dive ↓" : "Begin Descent ↓"}
        </button>
      )}

      <p className="text-sm text-ink/65">
        {label} · {prettyDate(today)} · {streak > 0 ? `🔥 ${streak}-day streak` : "start a streak today"}
      </p>

      <div className="grid gap-2 sm:grid-cols-3">
        <button className={BTN_GHOST} onClick={onUnlimited}>
          ♾️ Unlimited <span className="text-xs font-normal opacity-70">practice</span>
        </button>
        <button className={BTN_GHOST} onClick={onArchive}>
          🗓️ Archive
        </button>
        <button className={BTN_GHOST} onClick={onParty}>
          🐡 Puffer Party
        </button>
      </div>

      <details className={`${CARD} text-left`}>
        <summary className="cursor-pointer text-lg font-black">How to play</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-ink/85">
          <li>One dive a day: 7 prompts, 25 seconds each.</li>
          <li>Type one answer. Spelling doesn't have to be perfect.</li>
          <li>Rarer answer = more points. Points × 10 = metres deep. Max 700 = 7,000m.</li>
          <li>Each prompt has one secret "One in a Krillion" answer.</li>
          <li>Unlimited is practice. Play forever, streak stays safe.</li>
          <li>Puffer Party: pass the phone. Repeat an answer or run out of time and you pop.</li>
        </ul>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {LEGEND.map((t) => (
            <li key={t} className="flex items-center gap-2 text-sm">
              <span aria-hidden>{TIERS[t].square}</span>
              <TierBadge tier={t} />
              <span className="text-ink/70 tabular-nums">{TIERS[t].points} pts</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
