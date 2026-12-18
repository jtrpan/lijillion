import { TIERS, type Outcome } from "../lib/scoring.ts";

/** Full-screen arena: dark stands, sweeping spotlights, the ice below. `heat` (0–1) turns the goal light on. */
export function Arena({ heat }: { heat: number }) {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-[radial-gradient(ellipse_at_50%_-10%,#1c2a45_0%,#0a0f1a_55%,#05070c_100%)]">
      {/* Camera flashes in the crowd. */}
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="cam-flash" style={{ left: `${(i * 37) % 100}%`, top: `${4 + ((i * 53) % 30)}%`, animationDelay: `${(i * 1.7) % 9}s`, animationDuration: `${6 + (i % 5)}s` }} />
      ))}
      <div className="spot left-[5%]" />
      <div className="spot right-[5%] [animation-delay:-7s]" />
      <div
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#e31837,transparent_65%)] transition-opacity duration-[2500ms]"
        style={{ opacity: Math.min(1, heat) * 0.45 }}
      />
      <svg viewBox="0 0 200 85" className="ice absolute -bottom-[6%] left-1/2 w-[160vmax] max-w-none -translate-x-1/2 opacity-30">
        <rect x="1" y="1" width="198" height="83" rx="28" fill="#dfeaf5" stroke="#9fb3c8" strokeWidth="1.5" />
        <rect x="99" y="1" width="2" height="83" fill="#e31837" />
        <rect x="70" y="1" width="3" height="83" fill="#2b6cb0" />
        <rect x="127" y="1" width="3" height="83" fill="#2b6cb0" />
        <rect x="15" y="1" width="1" height="83" fill="#e31837" />
        <rect x="184" y="1" width="1" height="83" fill="#e31837" />
        <circle cx="100" cy="42.5" r="12" fill="none" stroke="#2b6cb0" strokeWidth="1" />
        {[[40, 22], [40, 63], [160, 22], [160, 63]].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="11" fill="none" stroke="#e31837" strokeWidth=".8" />
            <circle cx={x} cy={y} r="1.6" fill="#e31837" />
          </g>
        ))}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#05070c] to-transparent" />
    </div>
  );
}

/** Jumbotron strip: one light per shot, then the score. */
export function ShotTracker({ outcomes, shots, current, points }: { outcomes: Outcome[]; shots: number; current: number; points: number }) {
  return (
    <div
      role="img"
      aria-label={`Shot ${Math.min(current + 1, shots)} of ${shots}, ${points} points`}
      className="vt-hud flex items-center justify-between gap-3 rounded-2xl bg-black/60 px-3 py-2 ring-1 ring-white/10"
    >
      <ol className="flex gap-1.5">
        {Array.from({ length: shots }, (_, i) => {
          const o = outcomes[i];
          return (
            <li
              key={i}
              className={`grid size-7 place-items-center rounded-full text-sm ring-1 ${
                o ? "bg-white/10 ring-white/20" : i === current ? "animate-pulse bg-sens/30 ring-sens" : "ring-white/15"
              }`}
            >
              {o ? TIERS[o.tier].icon : ""}
            </li>
          );
        })}
      </ol>
      <span className="font-mono text-xl font-black text-gold tabular-nums">{String(points).padStart(3, "0")}</span>
    </div>
  );
}
