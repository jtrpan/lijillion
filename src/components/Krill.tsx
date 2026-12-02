import { useId, type CSSProperties } from "react";

/** The mascot. Real krill glow: those teal dots are photophores. */
export function Krill({ className = "", style }: { className?: string; style?: CSSProperties }) {
  const g = useId();
  return (
    <svg viewBox="0 0 120 80" className={className} style={style} aria-hidden>
      <defs>
        <radialGradient id={g} cx="60%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffc2d8" />
          <stop offset="1" stopColor="#ff4d8d" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#ff9ec4" strokeWidth="1.6" strokeLinecap="round">
        <path d="M96 30 C106 14 114 10 119 3" />
        <path d="M98 34 C110 24 116 24 119 18" />
      </g>
      <g stroke="#ff7aa8" strokeWidth="2.2" strokeLinecap="round">
        <path d="M82 52 l-2 9" />
        <path d="M71 53 l-3 9" />
        <path d="M60 54 l-3 9" />
        <path d="M49 54 l-3 8" />
        <path d="M38 53 l-2 7" />
      </g>
      <path d="M18 46 L3 35 L7 47 L3 60 Z" fill="#ff7aa8" />
      <ellipse cx="22" cy="47" rx="7" ry="6" fill={`url(#${g})`} />
      <ellipse cx="33" cy="46" rx="9" ry="8" fill={`url(#${g})`} />
      <ellipse cx="46" cy="45" rx="11" ry="10" fill={`url(#${g})`} />
      <ellipse cx="61" cy="43" rx="13" ry="12" fill={`url(#${g})`} />
      <ellipse cx="81" cy="40" rx="18" ry="15" fill={`url(#${g})`} />
      <g fill="#5eead4">
        <circle cx="33" cy="52" r="1.4" />
        <circle cx="46" cy="53" r="1.7" />
        <circle cx="61" cy="53" r="1.7" />
      </g>
      <circle cx="89" cy="34" r="6.5" fill="#0b1020" />
      <circle cx="91.5" cy="31.5" r="2.2" fill="#fff" />
      <ellipse cx="82" cy="46" rx="4" ry="2.2" fill="#ff2d6f" opacity=".45" />
      <path d="M92 44 q3.5 3.5 7 0" stroke="#0b1020" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}
