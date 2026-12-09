import { useState, type CSSProperties } from "react";

const CONFETTI = ["#e31837", "#f2c14e", "#ffffff", "#a9dcff", "#0b0d12"];

/** One-shot confetti (or hats on the ice), plus the goal light when `horn`. Mount it to fire; hidden for reduced motion. */
export function Celebrate({ count = 48, hats, horn }: { count?: number; hats?: boolean; horn?: boolean }) {
  const [bits] = useState(() =>
    Array.from({ length: count }, (_, i) => {
      const size = hats ? 22 + Math.random() * 16 : 6 + Math.random() * 10;
      return {
        left: `${Math.random() * 100}%`,
        width: hats ? undefined : size,
        height: hats ? undefined : size * 0.5,
        fontSize: hats ? size : undefined,
        borderRadius: 2,
        background: hats ? undefined : CONFETTI[i % CONFETTI.length],
        animationDelay: `${Math.random() * 1.2}s`,
        animationDuration: `${2.4 + Math.random() * 2.4}s`,
        "--drift": `${(Math.random() - 0.5) * 160}px`,
        "--spin": `${(Math.random() - 0.5) * (hats ? 360 : 900)}deg`,
      } as CSSProperties;
    }),
  );
  return (
    <>
      {horn && <div aria-hidden className="goal-flash" />}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {bits.map((style, i) => (
          <span key={i} className="burst-bit" style={style}>
            {hats ? "🧢" : ""}
          </span>
        ))}
      </div>
    </>
  );
}
