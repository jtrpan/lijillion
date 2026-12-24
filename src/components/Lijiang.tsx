import type { CSSProperties } from "react";
import { TIERS, type Outcome } from "../lib/scoring.ts";

// Lijiang Tower at night, drawn from scratch (no game art): a pagoda tower, rooftops with upturned eaves, lantern strings.
const NIGHT = "#07091a", GOLD = "#f2c14e", RED = "#ff4d3d";

/** A roof with upturned eaves sitting on y, `w` wide at the eaves. */
const roof = (cx: number, y: number, w: number, h: number) => {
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

/** The logo: just the tower. */
export const Tower = ({ className = "", style }: { className?: string; style?: CSSProperties }) => (
  <svg viewBox="-8 0 116 162" className={className} style={style} aria-hidden>
    <TowerShape />
  </svg>
);

// [x, width, height, pagoda roof?]: the town around the tower (the tower stands at x 250–350).
const TOWN: [number, number, number, boolean][] = [
  [0, 60, 40, true], [62, 40, 72, false], [104, 70, 52, true], [176, 44, 92, false], [222, 40, 44, true],
  [358, 52, 50, true], [412, 44, 86, false], [458, 70, 58, true], [530, 40, 76, false], [572, 58, 42, true],
];
// Lantern strings between rooftops: [x1, y1, x2, y2].
const STRINGS = [[20, 118, 130, 106], [196, 66, 240, 114], [370, 108, 430, 72], [478, 100, 590, 116]];
const along = ([x1, y1, x2, y2]: number[], t: number) => {
  const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + 14;
  return [(1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2];
};

/** The town at night: the tower in the middle, rooftops and lit windows either side (the town repeats out to the edges), lantern strings between. */
function Skyline({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-185 0 1000 160" className={className} aria-hidden>
      {[-630, 0, 630].map((dx) => (
        <g key={dx} transform={`translate(${dx} 0)`}>
          <Town />
        </g>
      ))}
      <g transform="translate(250 0)">
        <TowerShape />
      </g>
    </svg>
  );
}

function Town() {
  return (
    <>
      {TOWN.map(([x, w, h, roofed]) => (
        <g key={x}>
          <rect x={x} y={160 - h} width={w} height={h} fill={NIGHT} />
          {roofed ? (
            <path d={roof(x + w / 2, 160 - h, w, 10)} fill={NIGHT} />
          ) : (
            Array.from({ length: Math.floor((h - 8) / 10) * Math.floor((w - 6) / 8) }, (_, k) => {
              const cols = Math.floor((w - 6) / 8), r = Math.floor(k / cols), c = k % cols;
              return (r * 7 + c * 3 + x) % 5 < 2 ? <rect key={k} x={x + 5 + c * 8} y={160 - h + 6 + r * 10} width="3" height="4" fill={GOLD} opacity=".55" /> : null;
            })
          )}
        </g>
      ))}
      {STRINGS.map((s) => {
        const [cx, cy] = [(s[0] + s[2]) / 2, Math.max(s[1], s[3]) + 14];
        return (
          <g key={s[0]}>
            <path d={`M${s[0]} ${s[1]}Q${cx} ${cy} ${s[2]} ${s[3]}`} stroke={GOLD} strokeOpacity=".3" fill="none" />
            {[1, 2, 3, 4, 5].map((k) => {
              const [x, y] = along(s, k / 6);
              return <circle key={k} cx={x} cy={y + 3} r="2.6" fill={RED} className="lantern-glow" />;
            })}
          </g>
        );
      })}
    </>
  );
}

/** Full-screen night over Lijiang: stars, sky lanterns drifting up, the town below. `heat` (0–1) warms the sky behind it. */
export function Backdrop({ heat }: { heat: number }) {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-[linear-gradient(180deg,#060818_0%,#120f30_45%,#2a1030_78%,#07091a_100%)]">
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className="star" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, animationDelay: `${-((i * 1.7) % 6)}s`, animationDuration: `${3 + (i % 4)}s` }} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <span
          key={i}
          className="sky-lantern drift"
          style={{ left: `${8 + ((i * 29) % 84)}%`, animationDuration: `${34 + (i % 4) * 7}s`, animationDelay: `${-i * 6.5}s`, "--drift": `${(i % 2 ? 1 : -1) * 40}px`, scale: `${0.6 + (i % 3) * 0.2}` } as CSSProperties}
        />
      ))}
      <div
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,#e31837,transparent_60%)] transition-opacity duration-[2500ms]"
        style={{ opacity: Math.min(1, heat) * 0.5 }}
      />
      <Skyline className="absolute bottom-0 left-1/2 w-[max(100vw,1100px)] max-w-none -translate-x-1/2 opacity-95" />
      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#05070c]/90 to-transparent" />
    </div>
  );
}

/** Kill feed strip: one light per round, then the score. */
export function RoundTracker({ outcomes, rounds, current, points }: { outcomes: Outcome[]; rounds: number; current: number; points: number }) {
  return (
    <div
      role="img"
      aria-label={`Round ${Math.min(current + 1, rounds)} of ${rounds}, ${points} points`}
      className="vt-hud flex items-center justify-between gap-3 rounded-2xl bg-black/60 px-3 py-2 ring-1 ring-white/10"
    >
      <ol className="flex gap-1.5">
        {Array.from({ length: rounds }, (_, i) => {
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
      <span className="font-mono text-xl font-black text-gold tabular-nums">
        <span className="mr-2 font-sans text-[10px] font-bold tracking-widest text-ink/60 uppercase">Total</span>
        {points}
      </span>
    </div>
  );
}
