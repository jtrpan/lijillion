import { LAUNCH_DATE } from "../data/prompts.ts";
import { addDays, diveLabel, diveNumber, isComplete, prettyDate, type Dives } from "../lib/daily.ts";
import { rankFor, total } from "../lib/scoring.ts";
import { BTN_GHOST } from "./ui.tsx";

/** Every past daily dive. Unplayed ones are still playable (but don't count for the streak). */
export function Archive({ dives, today, onPick, onBack }: { dives: Dives; today: string; onPick: (k: string) => void; onBack: () => void }) {
  const days: string[] = [];
  for (let k = addDays(today, -1); diveNumber(k) >= 1; k = addDays(k, -1)) days.push(k);

  return (
    <div className="space-y-4">
      <h2 className="text-3xl font-black">🗓️ Archive</h2>
      {days.length === 0 ? (
        <p className="text-ink/80">No past matches yet. Match #1 is {prettyDate(LAUNCH_DATE)}.</p>
      ) : (
        <ul className="space-y-2">
          {days.map((k) => {
            const r = dives[k];
            const pts = r ? total(r.outcomes) : 0;
            return (
              <li key={k}>
                <button className={`${BTN_GHOST} w-full justify-between text-left`} onClick={() => onPick(k)}>
                  <span>
                    {diveLabel(k)} <span className="font-normal text-ink/60">· {prettyDate(k)}</span>
                  </span>
                  <span className="text-sm">{isComplete(r) ? `${pts} pts · ${rankFor(pts).title}` : r ? "Resume →" : "Play →"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button className={BTN_GHOST} onClick={onBack}>
        ← Back
      </button>
    </div>
  );
}
