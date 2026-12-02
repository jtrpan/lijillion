import { useState, type CSSProperties } from "react";

const CONFETTI = ["#ff4d8d", "#b69cff", "#5eead4", "#facc15", "#ffffff"];

/** One-shot burst of bubbles + confetti. Mount it to fire; hidden for reduced-motion users. */
export function Bubbles({ count = 48 }: { count?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: count }, (_, i) => {
      const bubble = i % 2 === 0;
      const size = 6 + Math.random() * 18;
      return {
        left: `${Math.random() * 100}%`,
        width: size,
        height: bubble ? size : size * 0.5,
        borderRadius: bubble ? 9999 : 2,
        background: bubble ? "radial-gradient(circle at 30% 30%, #fffc, #5eead426 60%)" : CONFETTI[i % CONFETTI.length],
        border: bubble ? "1px solid #befffa99" : undefined,
        animationDelay: `${Math.random() * 0.9}s`,
        animationDuration: `${2.2 + Math.random() * 2.2}s`,
        "--drift": `${(Math.random() - 0.5) * 140}px`,
        "--spin": bubble ? "0deg" : `${(Math.random() - 0.5) * 900}deg`,
      } as CSSProperties;
    }),
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {bits.map((style, i) => (
        <span key={i} className="burst-bit" style={style} />
      ))}
    </div>
  );
}
