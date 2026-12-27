import { useState, type CSSProperties } from "react";
import type { Tier } from "../data/prompts.ts";

/** How hard each play hits the boards: how far they fly, and how many splinters. A whiff only shakes them loose. */
const FORCE: Record<Tier, number> = { miss: 0, plankton: 0.3, "too-clever": 0.4, schooler: 0.55, rare: 0.8, "deep-cut": 1.15, "one-in-a-krillion": 1.5 };
const some = (n: number) => (Math.random() - 0.5) * n;

/** The boarded-up window over a result. Gone in under a second, and never in the way of a tap. */
export function Breach({ tier }: { tier: Tier }) {
  const f = FORCE[tier];
  const [bits] = useState(() => ({
    boards: Array.from({ length: 5 }, (_, i) => [-1, 1].map((s) => ({
      top: `${i * 20 - 1}%`, [s < 0 ? "left" : "right"]: "-2%", "--tilt": `${(i % 2 ? 1 : -1) * (1.5 + i * 0.4)}deg`,
      "--x": `${s * (30 + Math.random() * 260) * f}px`, "--y": `${(i - 3) * 90 * f + some(50)}px`, "--fall": `${260 + 200 * f}px`, "--r": `${s * (10 + Math.random() * 190 * f)}deg`, "--d": `${f ? 0 : i * 0.05}s`,
    }) as CSSProperties)).flat(),
    splinters: Array.from({ length: f ? Math.round(4 + f * 14) : 0 }, (_, i) => {
      const a = i * 2.4, r = (90 + Math.random() * 230) * f;
      return { "--x": `${Math.cos(a) * r}px`, "--y": `${Math.sin(a) * r}px`, "--r": `${some(900)}deg`, scale: `${0.6 + Math.random()}` } as CSSProperties;
    }),
  }));
  return (
    <div aria-hidden className={`breach ${f ? "" : "breach-loose"}`}>
      <div>
        <i className="breach-dark" />
        {bits.boards.map((style, i) => <i key={i} className="board" style={style} />)}
        {bits.splinters.map((style, i) => <i key={i} className="splinter" style={style} />)}
        {f >= 0.8 && <i className="breach-ring" style={{ "--size": f } as CSSProperties} />}
      </div>
    </div>
  );
}
