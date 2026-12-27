import { memo, useState, type CSSProperties } from "react";
import { MAX_POINTS } from "../lib/scoring.ts";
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

const Near = memo(() => (
  <svg viewBox={`-130 ${-TOP} 260 ${TOP}`} className="climb-svg" style={{ height: `${TOP}lvh`, width: "260lvh" }}>
    <Garden />
    <Control />
    <TheTower />
    <Market />
  </svg>
));

/** Behind it, and slower: hills, a moon, the far city and the stars. */
const Far = memo(() => (
  <svg viewBox="-130 -220 260 220" className="climb-svg" style={{ height: "220lvh", width: "260lvh" }}>
    {range(120).map((i) => <circle key={i} cx={((i * 73) % 260) - 130} cy={-50 - ((i * 47) % 168)} r={0.12 + (i % 4) * 0.08} fill="#fff" opacity={0.3 + (i % 5) * 0.14} />)}
    <circle cx="25" cy="-128" r="14" fill="#cfe6ff" opacity=".06" />
    <circle cx="25" cy="-128" r="8" fill="#cddcf5" opacity=".6" />
    <path d="M22-131a1.8 1.8 0 1 0 .1 0M27-126a2.2 2.2 0 1 0 .1 0" fill="#93a5c8" opacity=".5" />
    <path d="M-130 0V-44L-104-66L-84-50L-60-78L-38-54L-20-64L0-48L26-72L46-52L70-74L92-50L112-62L130-46V0Z" fill="#17153a" />
    <path d="M-130 0V-30L-108-44L-82-30L-52-50L-26-34L4-46L34-32L62-50L96-32L130-42V0Z" fill="#100f2b" />
    {[-114, -57, 57, 114].map((x) => <g key={x} transform={`translate(${x} 0) scale(.222)`} opacity=".8"><Market /></g>)}
  </svg>
));

/** What's in the air: sky lanterns over the market, petals in the garden, light through the control center, dust in space. */
const Air = memo(({ zone }: { zone: number }) => (
  <div key={zone} className="air">
    {range(16).map((i) => (
      <span
        key={i}
        className={["sky-lantern drift", "petal", "streak", "dust"][zone]}
        style={{ left: `${(i * 37 + 5) % 100}%`, animationDuration: `${[26, 11, 2.6, 16][zone] + (i % 5) * [5, 2, 0.6, 3][zone]}s`, animationDelay: `${-i * 2.3}s`, "--drift": `${(i % 2 ? 1 : -1) * (30 + (i % 4) * 14)}px`, scale: `${0.55 + (i % 4) * 0.2}` } as CSSProperties}
      />
    ))}
  </div>
));

/** Lines rushing past while the camera climbs. */
function Rush({ points }: { points: number }) {
  const [last, setLast] = useState(points), [gain, setGain] = useState(0);
  if (points !== last) (setLast(points), setGain(points - last));
  if (gain <= 0) return null;
  return (
    <div key={points} className="rush" style={{ opacity: Math.min(1, 0.35 + gain / 100) }}>
      {range(14).map((i) => <i key={i} style={{ left: `${(i * 31 + 4) % 100}%`, animationDelay: `${0.3 + (i % 7) * 0.09}s` }} />)}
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
      <div className="climb-layer climb-near" style={{ "--far": 1 } as CSSProperties}><Near /></div>
      <Air zone={zone} />
      <Rush points={points} />
      <div className="climb-shade" />
    </div>
  );
}
