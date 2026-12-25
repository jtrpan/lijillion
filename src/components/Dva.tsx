import type { CSSProperties } from "react";

/** The bomb of Nerf This!: a little pink mech about to self-destruct (an original drawing, not Blizzard's). */
export const Mech = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden>
    <path d="M30 26 22 6l14 14M70 26 78 6 64 20" fill="#ff8fc7" stroke="#7a1548" strokeWidth="3" strokeLinejoin="round" />
    <path d="M33 70 26 92h16l3-18M67 70l7 22H58l-3-18" fill="#5b2a86" stroke="#2b0f3d" strokeWidth="3" strokeLinejoin="round" />
    <rect x="4" y="44" width="17" height="30" rx="7" fill="#e6e9f5" stroke="#7a1548" strokeWidth="3" />
    <rect x="79" y="44" width="17" height="30" rx="7" fill="#e6e9f5" stroke="#7a1548" strokeWidth="3" />
    <path d="M9 74v7M16 74v7M84 74v7M91 74v7" stroke="#2b0f3d" strokeWidth="4" strokeLinecap="round" />
    <ellipse cx="50" cy="48" rx="33" ry="30" fill="#ff4fa3" stroke="#7a1548" strokeWidth="3" />
    <path d="M24 38a33 30 0 0 1 52 0Q50 28 24 38Z" fill="#ff9fd0" />
    <ellipse cx="50" cy="50" rx="21" ry="14" fill="#5fe3ff" stroke="#fff" strokeWidth="3" />
    <path d="M37 47q6-7 15-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <circle cx="50" cy="71" r="5" fill="#fff36b" stroke="#7a1548" strokeWidth="2" />
  </svg>
);

/** The concert behind the game: spotlights over a crowd waving light sticks. Only transforms move. */
export function Stage() {
  return (
    <div aria-hidden className="stage">
      {[18, 40, 60, 82].map((x, i) => (
        <span key={x} className="beam" style={{ left: `${x}%`, "--beam": i % 2 ? "#5fe3ff" : "#ff4fa3", animationDelay: `${-i * 1.9}s` } as CSSProperties} />
      ))}
      {Array.from({ length: 26 }, (_, i) => (
        <span key={i} className="lightstick" style={{ left: `${i * 4}%`, bottom: `${-12 + ((i * 37) % 26)}px`, "--stick": ["#ff4fa3", "#5fe3ff", "#c49bff"][i % 3], animationDelay: `${-(i % 5) * 0.12}s` } as CSSProperties} />
      ))}
    </div>
  );
}
