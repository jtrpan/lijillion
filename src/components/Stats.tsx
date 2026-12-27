import type { Tier } from "../data/prompts.ts";
import { careerStats, diveLabel, promptById, type Dives } from "../lib/daily.ts";
import { BTN_GHOST, CARD, TierBadge, TierIcon } from "./ui.tsx";

const ORDER: Tier[] = ["one-in-a-krillion", "deep-cut", "rare", "schooler", "too-clever", "plankton", "miss"];

/** Career profile: lifetime numbers from finished daily matches. */
export function Stats({ dives, today, onBack }: { dives: Dives; today: string; onBack: () => void }) {
  const s = careerStats(dives, today);
  const shots = ORDER.reduce((n, t) => n + (s.tiers[t] ?? 0), 0);
  const tiles = [
    ["Matches", s.played],
    ["Average", s.average],
    ["Best", s.best?.points ?? "—"],
    ["Streak", s.streak],
    ["Best streak", s.bestStreak],
    ["POTGs", s.michigans.length],
  ] as const;

  return (
    <div className="space-y-5">
      <h2 className="font-arena text-5xl">Career Profile</h2>
      {s.played === 0 && <p className="text-ink/80">Nothing here yet. Finish a daily match and your numbers show up here.</p>}
      <dl className="grid grid-cols-3 gap-2">
        {tiles.map(([label, value]) => (
          <div key={label} className={`${CARD} p-3 text-center`}>
            <dd className="font-arena text-4xl text-gold tabular-nums">{value}</dd>
            <dt className="text-xs tracking-wider text-ink/60 uppercase">{label}</dt>
          </div>
        ))}
      </dl>
      {s.best && (
        <p className="w-fit rounded-lg bg-[#0a1322]/80 px-2 py-1 text-sm text-ink/70">
          Best match: {diveLabel(s.best.k)} with {s.best.points} points.
        </p>
      )}

      {shots > 0 && (
        <section className={`${CARD} space-y-2`}>
          <h3 className="font-black">Every round you've played ({shots})</h3>
          <ul className="space-y-1.5">
            {ORDER.map((t) => {
              const n = s.tiers[t] ?? 0;
              return (
                <li key={t} className="grid grid-cols-[9.5rem_1fr_2rem] items-center gap-2 text-sm">
                  <TierBadge tier={t} />
                  <span className="h-3 overflow-hidden rounded-full bg-white/10" aria-hidden>
                    <span className="block h-full rounded-full bg-gradient-to-r from-go to-gold" style={{ width: `${(n / shots) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {s.michigans.length > 0 && (
        <section className={`${CARD} space-y-2 ring-yellow-300/40`}>
          <h3 className="font-black"><TierIcon tier={"one-in-a-krillion"} /> Your Plays of the Game</h3>
          <ul className="space-y-1.5 text-sm">
            {s.michigans.map((m) => (
              <li key={m.k + m.id}>
                <b>{m.answer}</b> <span className="text-ink/70">· {promptById(m.id)?.prompt ?? m.id} · {diveLabel(m.k)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button className={BTN_GHOST} onClick={onBack}>
        ← Back
      </button>
    </div>
  );
}
