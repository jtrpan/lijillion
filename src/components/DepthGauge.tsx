import { MAX_POINTS, metres, zoneFor } from "../lib/scoring.ts";
import { Krill } from "./Krill.tsx";

/** Vertical gauge with the krill diving down it. */
export function DepthGauge({ points }: { points: number }) {
  const pct = `${Math.min(1, points / MAX_POINTS) * 100}%`;
  return (
    <div role="img" aria-label={`Depth ${metres(points)}, ${zoneFor(points * 10)}`} className="flex w-9 shrink-0 flex-col items-center gap-2 text-[10px] text-ink/60">
      <span className="mb-4">0m</span>
      <div className="relative h-[55vh] max-h-[460px] min-h-[260px] w-2.5 rounded-full bg-gradient-to-b from-sky-400/40 via-teal-600/30 to-black ring-1 ring-white/10">
        <div className="absolute inset-x-0 top-0 rounded-full bg-glow/70 shadow-[0_0_12px_#5eead4] transition-[height] duration-[1500ms] ease-out" style={{ height: pct }} />
        <Krill
          className="absolute left-1/2 w-11 -translate-x-1/2 -translate-y-1/2 rotate-[75deg] drop-shadow-[0_0_8px_#ff4d8d] transition-[top] duration-[1500ms] ease-out"
          style={{ top: pct }}
        />
      </div>
      <span>7km</span>
    </div>
  );
}

/** Full-screen ocean that darkens (navy → teal → black) as you descend. */
export function Ocean({ frac }: { frac: number }) {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-black">
      <div
        className="absolute inset-x-0 top-0 h-[400%] transition-transform duration-[2500ms] ease-out"
        style={{
          transform: `translateY(${-Math.min(1, frac) * 75}%)`,
          background: "linear-gradient(180deg,#145079 0%,#0b2545 16%,#0b3d4f 36%,#07343c 50%,#04202a 66%,#020a12 82%,#000 100%)",
        }}
      />
      <div className="marine-snow absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#5eead41f,transparent_60%)]" />
    </div>
  );
}
