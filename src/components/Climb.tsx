import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { MAX_POINTS, TIERS } from "../lib/scoring.ts";
import { FLYERS, Sprite } from "./Hero.tsx";
import { roof } from "./Lijiang.tsx";

// Krillion sinks, Lijillion climbs: every point lifts the camera a metre up the tower, through the map's three points and out the top.
// Drawn from scratch (no game art). One unit is 1% of the screen's height, x = 0 is the middle, y = 0 the street and up is negative.
export const ZONES = [
  { at: 0, name: "Night Market" },
  { at: 200, name: "Garden" },
  { at: 420, name: "Control Center" },
  { at: 600, name: "The Summit" },
];
export const zoneAt = (points: number) => ZONES.findLastIndex((z) => points >= z.at);

// The world is a noir city (stepped towers, searchlights, ziplines, something watching from the top); the HUD over it is all sport.
const LANES = ["#ffcf3f", "#4aa8ff", "#5fe08a", "#c98bff"];
const NIGHT = "#090b20", GOLD = "#f2c14e", RED = "#ff4d3d", CYAN = "#5fe3ff", PINK = "#ff9ec4";
const TOP = 420; // the whole tower; index.css moves the camera 320 of it
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Lit windows in a grid. */
const Windows = ({ x, y, w, h, color, dx = 3, dy = 4.5 }: { x: number; y: number; w: number; h: number; color: string; dx?: number; dy?: number }) => {
  const cols = Math.floor(w / dx), rows = Math.floor(h / dy);
  let on = "", dim = "";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = (r * 7 + c * 5 + Math.round(Math.abs(x))) % 9, d = `M${x + (w - cols * dx) / 2 + c * dx + dx * 0.3} ${y + r * dy + 1}h${dx * 0.4}v${dy * 0.45}h${-dx * 0.4}z`;
    if (k < 3) on += d;
    else if (k < 5) dim += d;
  }
  return <><path d={on} fill={color} opacity=".75" /><path d={dim} fill={color} opacity=".25" /></>;
};
const Lamp = ({ x, y, r = 1.1, color = RED }: { x: number; y: number; r?: number; color?: string }) => (
  <><circle cx={x} cy={y} r={r * 2.6} fill={color} opacity=".16" /><circle cx={x} cy={y} r={r} fill={color} /></>
);
const Lanterns = ({ x1, y1, x2, y2, n = 6, color }: { x1: number; y1: number; x2: number; y2: number; n?: number; color?: string }) => {
  const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + 7;
  return (
    <>
      <path d={`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`} stroke={GOLD} strokeOpacity=".35" strokeWidth=".25" fill="none" />
      {range(n).map((i) => {
        const t = (i + 0.5) / n;
        return <Lamp key={i} x={(1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2} y={(1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2 + 1.4} color={color} />;
      })}
    </>
  );
};
/** A blossom tree on a terrace. */
const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0Q1-6-1-9Q-3-12-6-13M-1-9Q1-13 5-15" stroke="#3a2030" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    {[[-7, -14, 4.4], [-2, -17, 5], [4, -17, 4.6], [8, -14, 3.4], [0, -13, 3.6]].map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={i % 2 ? "#a8456f" : "#7d3158"} />)}
    {[[-8, -16], [-3, -20], [3, -20], [7, -16], [0, -15], [-5, -13]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r=".9" fill={PINK} />)}
  </g>
);

/** The tower itself: old pagoda floors at the bottom, glass and steel further up, a spire with the red lantern on top. */
function TheTower() {
  const half = (y: number) => 13 - (y / 385) * 8; // it narrows on the way up
  const floors: number[] = [];
  for (let y = 0; y < 200; y += 22) floors.push(y);
  return (
    <>
      <path d={`M-13 0L${-half(372)}-372H${half(372)}L13 0Z`} fill={NIGHT} stroke="#2b2f5c" strokeWidth=".4" />
      {floors.map((y) => <Windows key={y} x={-half(y + 20)} y={-y - 18} w={half(y + 20) * 2} h={14} color={y < 100 ? GOLD : "#ffd9a0"} />)}
      {floors.map((y) => (
        <g key={y}>
          <path d={roof(0, -y - 20, half(y) * 2 + 7, 3.4)} fill={NIGHT} stroke={GOLD} strokeOpacity=".55" strokeWidth=".35" />
          <Lamp x={-half(y) - 7} y={-y - 21} />
          <Lamp x={half(y) + 7} y={-y - 21} />
        </g>
      ))}
      {range(7).map((i) => {
        const y = 212 + i * 23, w = half(y);
        return (
          <g key={y}>
            <Windows x={-w + 0.6} y={-y - 17} w={w * 2 - 1.2} h={15} color={CYAN} dx={2.2} dy={3} />
            <path d={`M${-w} ${-y}H${w}`} stroke={CYAN} strokeWidth=".5" opacity=".8" />
          </g>
        );
      })}
      <path d="M0-372V-398" stroke={GOLD} strokeWidth=".9" />
      <path d={roof(0, -372, 17, 6)} fill={NIGHT} stroke={GOLD} strokeWidth=".4" />
      <Lamp x={0} y={-399} r={1.8} />
    </>
  );
}

const Market = () => (
  <>
    {[[-120, 22, 34], [-96, 16, 48], [-78, 20, 28], [-56, 15, 40], [-39, 17, 24], [23, 15, 30], [40, 17, 44], [59, 20, 26], [81, 15, 50], [98, 26, 32]].map(([x, w, h], i) => (
      <g key={x}>
        <rect x={x} y={-h} width={w} height={h} fill={i % 2 ? "#0d0e28" : "#0a0b20"} />
        <Windows x={x + 1} y={-h + 3} w={w - 2} h={h - 12} color={GOLD} />
        <path d={roof(x + w / 2, -h, w + 3, 3.6)} fill="#0a0b20" stroke={GOLD} strokeOpacity=".3" strokeWidth=".3" />
        {/* a stall with a striped awning */}
        <path d={`M${x + 1}-9h${w - 2}l1.4 4h${-w - 0.8}z`} fill={["#a3243a", "#1f6f78", "#8a5a18"][i % 3]} />
        <rect x={x + 1.5} y={-5} width={w - 3} height="5" fill={GOLD} opacity=".22" />
      </g>
    ))}
    {[[-52, -34, 3.4, 11, "#ff4fa3"], [-34, -20, 3, 8, CYAN], [28, -26, 3, 10, "#ff7a2f"], [48, -40, 3.4, 13, CYAN], [86, -44, 3.4, 12, "#ff4fa3"], [-90, -42, 3.4, 12, "#ff7a2f"]].map(([x, y, w, h, c]) => (
      <g key={x as number}>
        <rect x={(x as number) - 1.2} y={(y as number) - 1.2} width={(w as number) + 2.4} height={(h as number) + 2.4} rx="1.4" fill={c as string} opacity=".16" />
        <rect x={x as number} y={y as number} width={w as number} height={h as number} rx=".6" fill="none" stroke={c as string} strokeWidth=".6" />
      </g>
    ))}
    <Lanterns x1={-39} y1={-26} x2={-13} y2={-40} />
    <Lanterns x1={13} y1={-42} x2={40} y2={-44} />
    <Lanterns x1={-78} y1={-30} x2={-41} y2={-42} n={8} />
    <Lanterns x1={57} y1={-46} x2={96} y2={-52} n={8} />
    <Lanterns x1={-13} y1={-62} x2={-62} y2={-41} n={9} color="#ff9f43" />
    <Lanterns x1={13} y1={-62} x2={66} y2={-28} n={9} color="#ff9f43" />
  </>
);

/** Terraces hanging off the tower: blossom trees, a moon gate, a waterfall. */
const Garden = () => (
  <>
    {[[-1, 112, 46], [1, 134, 40], [-1, 160, 62], [1, 178, 52], [-1, 204, 34]].map(([side, y, w], i) => (
      <g key={y} transform={`translate(0 ${-y}) scale(${side} 1)`}>
        <path d={`M8 0H${w}Q${w - 6} 7 ${w * 0.55} 8Q20 9 8 15Z`} fill="#0c1a2a" stroke="#2f6b62" strokeWidth=".5" />
        <path d={`M8-.4H${w}`} stroke="#4fae8a" strokeWidth="1" />
        <Tree x={w - 9} y={0} s={0.8} />
        <Tree x={w * 0.52} y={0} s={0.55} />
        {i === 2 && <path d="M30 0V-10A7 7 0 1 1 41-10V0" fill="none" stroke={GOLD} strokeWidth="1" opacity=".7" />}
        {i % 2 === 1 && <path d={`M${w - 3} 0v26`} stroke="#9fe8ff" strokeWidth="1.4" opacity=".35" />}
        <Lamp x={w * 0.36} y={-2} r={0.9} color="#ffb14a" />
      </g>
    ))}
  </>
);

/** Rings of light, landing pads and drones around the glass part. */
const Control = () => (
  <>
    {[[232, 40], [262, 58], [292, 34], [318, 46]].map(([y, w], i) => (
      <g key={y}>
        <ellipse cx="0" cy={-y} rx={w} ry={w * 0.13} fill="none" stroke={CYAN} strokeWidth="2.6" opacity=".14" />
        <ellipse cx="0" cy={-y} rx={w} ry={w * 0.13} fill="none" stroke={i % 2 ? "#a78bfa" : CYAN} strokeWidth=".5" strokeDasharray={i % 2 ? "6 3" : undefined} />
        {[-1, 1].map((s) => (
          <g key={s} transform={`translate(${s * w * 0.72} ${-y - 4})`}>
            <path d="M-6 0H6L4 2.4H-4Z" fill="#12204a" stroke={CYAN} strokeWidth=".35" />
            <Lamp x={0} y={-1} r={0.7} color={i % 2 ? "#a78bfa" : CYAN} />
          </g>
        ))}
      </g>
    ))}
    {[-22, 22].map((x) => <path key={x} d={`M${x}-214V-330`} stroke={CYAN} strokeWidth=".3" opacity=".45" strokeDasharray="1 5" />)}
  </>
);

/** A stepped tower: three setbacks, a spire, strips of lit windows, sometimes a water tank. */
function Deco({ x, w, h, c, tank }: { x: number; w: number; h: number; c: string; tank?: boolean }) {
  const l = x - w / 2, a = h * 0.62, b = h * 0.86;
  return (
    <g>
      <path d={`M${l} 0V${-a}H${l + w * 0.16}V${-b}H${l + w * 0.32}V${-h}H${x - 0.6}L${x}-${h + w * 0.5}L${x + 0.6}-${h}H${l + w * 0.68}V${-b}H${l + w * 0.84}V${-a}H${l + w}V0Z`} fill={c} stroke="#d8a24a" strokeOpacity=".4" strokeWidth=".25" />
      <path d={range(3).map((i) => `M${l + w * (0.38 + i * 0.12)}-${h - 1.5}V-${b}`).join("")} stroke={GOLD} strokeWidth=".35" opacity=".6" />
      <Windows x={l + w * 0.18} y={-b + 1.5} w={w * 0.64} h={b - a - 1} color={GOLD} dx={1.7} dy={2.6} />
      <Windows x={l + 0.6} y={-a + 1.5} w={w - 1.2} h={a - 4} color="#ffb95e" dx={1.9} dy={2.9} />
      {tank && <path d={`M${l + 0.6}-${a + 1.6}h2.8v-3l-1.4-1.3l-1.4 1.3zM${l + 1}-${a}v-1.6M${l + 3}-${a}v-1.6`} fill={c} stroke="#d8a24a" strokeOpacity=".5" strokeWidth=".25" />}
    </g>
  );
}
const City = () => (
  <>
    {range(26).map((i) => <Deco key={i} x={-125 + i * 10} w={9 + (i % 3) * 2} h={34 + ((i * 29) % 31)} c="#143033" />)}
    {range(17).map((i) => <Deco key={i} x={-128 + i * 16} w={11 + (i % 4) * 2} h={18 + ((i * 17) % 23)} c="#0b1d20" tank={i % 2 === 0} />)}
  </>
);

/** What waits at the top: a great eye in a ring of rays. */
const Patron = ({ y, s = 1 }: { y: number; s?: number }) => (
  <g transform={`translate(0 ${y}) scale(${s})`}>
    <circle r="34" fill="#4be0b8" opacity=".07" /><circle r="26" fill="#7a5cff" opacity=".14" />
    <path d={range(32).map((i) => { const a = (i * Math.PI) / 16, r = [31, 23, 27, 23][i % 4], p = (k: number, d: number) => `${(Math.cos(a + d) * k).toFixed(1)} ${(Math.sin(a + d) * k).toFixed(1)}`; return `M${p(18, -0.05)}L${p(r, 0)}L${p(18, 0.05)}Z`; }).join("")} fill="#8ff5da" opacity=".75" />
    <circle r="16.5" fill="#0a1024" stroke="#8ff5da" strokeWidth=".8" /><circle r="14.6" fill="none" stroke={GOLD} strokeWidth=".35" strokeDasharray="1 1.3" />
    <path d="M-13 0Q0-13 13 0Q0 13-13 0Z" fill="#103a44" stroke="#c9fff0" strokeWidth=".7" />
    <circle r="5.6" fill="#6ff0cf" /><path d="M0-5.6Q2.2 0 0 5.6Q-2.2 0 0-5.6Z" fill="#06121c" /><circle cx="-1.8" cy="-2" r=".9" fill="#fff" />
  </g>
);

/** Four ziplines up the outside of the tower, one per lane. */
const Ziplines = () => (
  <>
    {LANES.map((c, i) => {
      const s = i % 2 ? 1 : -1, at = (t: number) => `${(s * (24 - (i > 1 ? 5 : 0) - 14 * t)).toFixed(1)} ${(-8 - 372 * t).toFixed(1)}`;
      return (
        <g key={c} stroke={c} fill="none">
          <path d={`M${at(0)}L${at(1)}`} strokeWidth="1.5" opacity=".16" /><path d={`M${at(0)}L${at(1)}`} strokeWidth=".4" opacity=".9" />
          {range(9).map((k) => <circle key={k} cx={at((k + 0.5 + i * 0.12) / 9.5).split(" ")[0]} cy={at((k + 0.5 + i * 0.12) / 9.5).split(" ")[1]} r="1" strokeWidth=".5" fill={NIGHT} />)}
        </g>
      );
    })}
  </>
);

const Near = memo(() => (
  <svg viewBox={`-130 ${-TOP} 260 ${TOP}`} className="climb-svg" style={{ height: `${TOP}lvh`, width: "260lvh" }}>
    <Garden />
    <Control />
    <TheTower />
    <Ziplines />
    <Market />
  </svg>
));

/** Behind it, and slower: the city, the hills, the stars, and what waits at the top. */
// Only as wide as the screen, cut from the middle (the same picture): at 260lvh it was five phone screens of drawing, most of it never seen.
const Far = memo(() => (
  <svg viewBox="-130 -220 260 220" preserveAspectRatio="xMidYMax slice" className="climb-svg" style={{ height: "220lvh", width: "min(260lvh, 100vw)" }}>
    {range(120).map((i) => <circle key={i} cx={((i * 73) % 260) - 130} cy={-50 - ((i * 47) % 168)} r={0.12 + (i % 4) * 0.08} fill="#fff" opacity={0.3 + (i % 5) * 0.14} />)}
    <path d="M-130 0V-44L-104-66L-84-50L-60-78L-38-54L-20-64L0-48L26-72L46-52L70-74L92-50L112-62L130-46V0Z" fill="#0e2426" />
    <path d="M-130 0V-30L-108-44L-82-30L-52-50L-26-34L4-46L34-32L62-50L96-32L130-42V0Z" fill="#0a191c" />
    <Patron y={-83} s={0.4} />
    <Patron y={-178} />
    <City />
    {[-114, -57, 57, 114].map((x) => <g key={x} transform={`translate(${x} 0) scale(.222)`} opacity=".8"><Market /></g>)}
  </svg>
));

/** What's in the air: sky lanterns over the market, petals in the garden, light through the control center, dust in space. */
const Air = memo(({ zone }: { zone: number }) => (
  <div key={zone} className="air">
    {zone === 0 && [22, 74].map((x, i) => <span key={x} className="search" style={{ left: `${x}%`, animationDelay: `${-i * 6}s` }} />)}
    {zone === 3 && <span className="patron-glow" />}
    {range(16).map((i) => (
      <span
        key={i}
        className={["sky-lantern drift", "petal", "streak", "dust"][zone]}
        style={{ left: `${(i * 37 + 5) % 100}%`, animationDuration: `${[26, 11, 2.6, 16][zone] + (i % 5) * [5, 2, 0.6, 3][zone]}s`, animationDelay: `${-i * 2.3}s`, "--drift": `${(i % 2 ? 1 : -1) * (30 + (i % 4) * 14)}px`, scale: `${0.55 + (i % 4) * 0.2}` } as CSSProperties}
      />
    ))}
  </div>
));

/** Somebody flies past behind the tower now and then, one at a time; a Team Wipe sends a whole squad. */
interface Flight { id: number; frames: string[]; left: boolean; size: number; style: CSSProperties }
let flights = 0;
const flight = (squad = 0): Flight => {
  const n = flights++, left = squad ? flights % 2 === 0 : Math.random() < 0.5;
  return {
    id: n, left, frames: FLYERS[squad ? n % FLYERS.length : Math.floor(Math.random() * FLYERS.length)].frames, size: squad ? 64 * (1 + (squad % 2)) : 128,
    style: { top: `${squad ? 8 + squad * 14 : 14 + Math.random() * 60}%`, animationDuration: `${squad ? 3.2 + (squad % 3) * 0.6 : 9 + Math.random() * 4}s`, animationDelay: `${squad * 0.22}s` },
  };
};
const Flyers = memo(({ points }: { points: number }) => {
  const [up, setUp] = useState<Flight[]>([]), last = useRef(points);
  const still = !FLYERS.length || matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (!still && points - last.current === TIERS["deep-cut"].points) setUp([1, 2, 3, 4, 5].map(flight));
    last.current = points;
  }, [points, still]);
  useEffect(() => {
    if (still || up.length) return;
    const t = setTimeout(() => setUp([flight()]), 5000 + Math.random() * 11000);
    return () => clearTimeout(t);
  }, [still, up]);
  return up.map((f) => (
    <div key={f.id} className={`flyer ${f.left ? "flyer-left" : ""}`} style={f.style} onAnimationEnd={(e) => e.target === e.currentTarget && setUp((all) => all.filter((x) => x !== f))}>
      <Sprite frames={f.frames} size={f.size} flip={f.left} />
    </div>
  ));
});

/** Lines rushing past while the camera climbs. */
function Rush({ points }: { points: number }) {
  const [last, setLast] = useState(points), [gain, setGain] = useState(0);
  if (points !== last) (setLast(points), setGain(points - last));
  if (gain <= 0) return null;
  return (
    <div key={points} className="rush" style={{ opacity: Math.min(1, 0.35 + gain / 100) }}>
      {range(14).map((i) => <i key={i} style={{ left: `${(i * 31 + 4) % 100}%`, animationDelay: `${0.3 + (i % 7) * 0.09}s`, "--lane": LANES[i % 4] } as CSSProperties} />)}
    </div>
  );
}

/** The whole background. `points` 0–700: how high up you are. `wide`: the whole tower from across town (the menus); a match flies in. */
export function Climb({ points, wide }: { points: number; wide?: boolean }) {
  const h = Math.min(1, points / MAX_POINTS), zone = zoneAt(points);
  return (
    <div aria-hidden className={`climb ${wide ? "climb-wide" : ""}`} style={{ "--h": h } as CSSProperties}>
      {ZONES.map((z, i) => <div key={z.name} className={`sky sky-${i}`} style={{ opacity: i <= zone ? 1 : 0 }} />)}
      <div className="climb-layer" style={{ "--far": 0.35 } as CSSProperties}><Far /></div>
      <Flyers points={points} />
      <div className="climb-layer climb-near" style={{ "--far": 1 } as CSSProperties}><Near /></div>
      <Air zone={zone} />
      <Rush points={points} />
      <div className="climb-shade" />
    </div>
  );
}
