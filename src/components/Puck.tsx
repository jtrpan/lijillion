import type { CSSProperties } from "react";

/** The mascot: a puck in a Sens-red toque. */
export function Puck({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 112" className={className} style={style} aria-hidden>
      <ellipse cx="60" cy="104" rx="44" ry="6" fill="#000" opacity=".4" />
      <path d="M14 66 v18 a46 16 0 0 0 92 0 v-18 z" fill="#0b0d12" />
      <path d="M14 74 a46 16 0 0 0 92 0" stroke="#2a2f3a" strokeWidth="2" fill="none" />
      <ellipse cx="60" cy="66" rx="46" ry="16" fill="#22262f" />
      <ellipse cx="60" cy="66" rx="37" ry="11.5" fill="none" stroke="#353b48" strokeWidth="1.5" />
      {/* toque */}
      <path d="M32 64 C30 26 90 26 88 64 Z" fill="#e31837" />
      <path d="M29 64 q31 12 62 0 v-9 q-31 12 -62 0 z" fill="#f2c14e" />
      <path d="M36 50 C40 36 50 32 56 31" stroke="#ff6b81" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".6" />
      <circle cx="60" cy="24" r="8" fill="#fff" />
      {/* face, on the edge of the puck */}
      <circle cx="46" cy="81" r="5.5" fill="#fff" />
      <circle cx="74" cy="81" r="5.5" fill="#fff" />
      <circle cx="47.5" cy="82" r="2.6" fill="#0b0d12" />
      <circle cx="75.5" cy="82" r="2.6" fill="#0b0d12" />
      <ellipse cx="38" cy="89" rx="4" ry="2" fill="#e31837" opacity=".55" />
      <ellipse cx="82" cy="89" rx="4" ry="2" fill="#e31837" opacity=".55" />
      <path d="M53 90 q7 6 14 0" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
