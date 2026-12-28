import { barAt } from "../lib/climb.ts";
import { onFire, type Outcome } from "../lib/scoring.ts";
import { ZONES, zoneAt } from "./Climb.tsx";
import { TierIcon } from "./ui.tsx";

// Lijiang Tower at night, drawn from scratch (no game art): a pagoda tower, rooftops with upturned eaves, lantern strings.
const NIGHT = "#07091a", GOLD = "#f2c14e", RED = "#ff4d3d";

/** A roof with upturned eaves sitting on y, `w` wide at the eaves. */
export const roof = (cx: number, y: number, w: number, h: number) => {
  const l = cx - w / 2, r = cx + w / 2;
  return `M${l - 5} ${y - 3}Q${l} ${y + 1} ${l + 6} ${y}L${r - 6} ${y}Q${r} ${y + 1} ${r + 5} ${y - 3}L${cx + w * 0.22} ${y - h}L${cx - w * 0.22} ${y - h}Z`;
};

/** Five tiers, each a lit floor under its own roof, lanterns on the eaves, a spire. 100 × 160 box, ground at y = 160. `lit` turns the top lantern red. */
export function TowerShape({ lit = true }: { lit?: boolean }) {
  let y = 160;
  const floors = [0, 1, 2, 3, 4].map((i) => {
    const bw = 54 - i * 9, bh = 20 - i * 1.5, top = y - bh, l = 50 - bw / 2;
    y = top - 7;
    const n = Math.floor(bw / 7);
    return (
      <g key={i}>
        <rect x={l} y={top} width={bw} height={bh} fill={NIGHT} />
        {Array.from({ length: n }, (_, j) => (
          <rect key={j} x={l + (bw - n * 7) / 2 + j * 7 + 2} y={top + bh / 2 - 3} width="3" height="6" rx=".5" fill={GOLD} opacity={(i + j) % 3 ? 0.85 : 0.25} />
        ))}
        <path d={roof(50, top, bw + 10, 7)} fill={NIGHT} stroke={GOLD} strokeOpacity=".35" strokeWidth=".6" />
        <circle cx={50 - (bw + 10) / 2 - 4} cy={top + 3} r="2.2" fill={RED} />
        <circle cx={50 + (bw + 10) / 2 + 4} cy={top + 3} r="2.2" fill={RED} />
      </g>
    );
  });
  return (
    <g>
      {floors}
      <path d={`M50 ${y}V${y - 26}`} stroke={GOLD} strokeWidth="1.5" />
      <circle cx="50" cy={y - 28} r="3" fill={lit ? RED : "#3a0d14"} className={lit ? "top-lantern" : undefined} />
    </g>
  );
}

/** One light per round, the score, and how far up the tower it has carried you. */
export function RoundTracker({ outcomes, rounds, current, points }: { outcomes: Outcome[]; rounds: number; current: number; points: number }) {
  const zone = zoneAt(points), fire = onFire(outcomes);
  return (
    <div role="img" aria-label={`Round ${Math.min(current + 1, rounds)} of ${rounds}, ${points} points, ${ZONES[zone].name}${fire ? ", on fire" : ""}`} className={`vt-hud panel relative isolate rounded-2xl bg-[#0a1322]/90 px-3 py-2 ${fire ? "on-fire" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <ol className="flex gap-1 min-[430px]:gap-1.5">
          {Array.from({ length: rounds }, (_, i) => {
            const o = outcomes[i];
            return (
              <li key={i} className={`grid size-6 -skew-x-9 min-[430px]:size-7 place-items-center rounded-[3px] text-sm ring-1 ${o ? "bg-white/10 ring-white/20" : i === current ? "animate-pulse bg-go/30 ring-go" : "ring-white/15"}`}>
                {o && <TierIcon tier={o.tier} tint />}
              </li>
            );
          })}
        </ol>
        <span className="flex items-center font-arena text-3xl leading-none text-gold tabular-nums">
          <span className="mr-2 font-sans text-[10px] font-bold tracking-widest text-ink/60 uppercase">Height</span>
          <i key={points} id="souls" className={`soul-pot ${points ? "soul-pot-in" : ""}`} />
          {points}
        </span>
      </div>
      <div className="mt-2 short:hidden">
        <div className="relative h-1.5 -skew-x-20 rounded-[2px] bg-white/12">
          <span className="climb-bar" style={{ transform: `scaleX(${barAt(points)})` }} />
          {ZONES.slice(1).map((z, i) => <i key={z.at} className={`absolute top-1/2 size-2.5 -translate-1/2 rotate-45 ring-1 ring-white/40 ${i < zone ? "bg-gold" : "bg-[#141a2c]"}`} style={{ left: `${barAt(z.at) * 100}%` }} />)}
        </div>
        <p className="mt-1.5 flex justify-between text-[11px] font-bold tracking-wider text-ink/70 uppercase">
          <span className={fire ? "text-[#ff9d3c]" : "text-gold"}>{fire ? "You're on fire!" : ZONES[zone].name}</span>
          {ZONES[zone + 1] && <span>{ZONES[zone + 1].name} in {ZONES[zone + 1].at - points} m</span>}
        </p>
      </div>
    </div>
  );
}
