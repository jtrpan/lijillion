import { useState, type CSSProperties } from "react";

const COLORS = ["#ff4d3d", "#f2c14e", "#ffffff", "#ff9f43", "#ffd1dc"];

/** Fireworks over the town (plus sky lanterns rising for a great game, and a red-gold flash when `flash`). Mount it to fire; hidden for reduced motion. */
export function Celebrate({ bursts = 4, lanterns, flash }: { bursts?: number; lanterns?: boolean; flash?: boolean }) {
  const [sparks] = useState(() =>
    Array.from({ length: bursts }, (_, b) => {
      const x = 12 + Math.random() * 76, y = 10 + Math.random() * 35, color = COLORS[b % COLORS.length], delay = b * 0.35 + Math.random() * 0.2;
      return Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * 2 * Math.PI, r = 70 + Math.random() * 60;
        return { left: `${x}%`, top: `${y}%`, color, background: color, animationDelay: `${delay}s`, "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r}px` } as CSSProperties;
      });
    }).flat(),
  );
  const [lamps] = useState(() =>
    lanterns
      ? Array.from({ length: 16 }, () => ({ left: `${Math.random() * 100}%`, animationDelay: `${Math.random() * 2.5}s`, animationDuration: `${5 + Math.random() * 4}s`, "--drift": `${(Math.random() - 0.5) * 140}px` }) as CSSProperties)
      : [],
  );
  return (
    <>
      {flash && <div aria-hidden className="potg-flash" />}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {sparks.map((style, i) => (
          <span key={i} className="spark" style={style} />
        ))}
        {lamps.map((style, i) => (
          <span key={`l${i}`} className="sky-lantern rise" style={style} />
        ))}
      </div>
    </>
  );
}
