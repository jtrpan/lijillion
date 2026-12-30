import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { TIERS } from "../lib/scoring.ts";
import { height, ZONES, zoneAt } from "../lib/climb.ts";
import { FLYERS, Sprite } from "./Hero.tsx";
import { roof } from "./Lijiang.tsx";

// Krillion sinks, Lijillion climbs: points lift the camera up the tower, through the map's three points (lib/climb.ts) and out the top.
// Drawn from scratch (no game art). One unit is 1% of the screen's height, x = 0 is the middle, y = 0 the street and up is negative.
export { ZONES, zoneAt };

// The world is Lijiang at night (James, Dec 29: "what the fuck happened to Lijiang tower??"): a pagoda tower with upturned eaves,
// red and gold lanterns, tiled rooftops and mountains behind. No stepped city, no ziplines, nothing watching from the top. The HUD over it is Overwatch.
const LANES = ["#ffcf3f", "#ff4d3d", "#ff9f43", "#ff9ec4"];
const NIGHT = "#0c0818", WOOD = "#1a0d1c", LACQUER = "#8a1a26", GOLD = "#f2c14e", RED = "#ff4d3d", AMBER = "#ffcf7a", PINK = "#ff9ec4";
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

/** The tower itself: sixteen tiers, each a lit floor under its own roof with upturned eaves and a lantern at each tip,
 *  the glass floors of the control center higher up, and a crown of two roofs, a gold finial and the red lantern on top. */
function TheTower() {
  const half = (y: number) => 17 - (y / 372) * 8; // it narrows on the way up
  return (
    <>
      <path d="M-23 0V-3H-20V-5H20V-3H23V0Z" fill="#241326" stroke={GOLD} strokeOpacity=".3" strokeWidth=".3" />
      {range(16).map((i) => {
        const b = 5 + i * ((372 - 5) / 16), t = b + (372 - 5) / 16, w = half(b) - 1.2, eave = t - 3.6, glass = i >= 9 && i <= 13;
        return (
          <g key={i}>
            <rect x={-w} y={-eave} width={w * 2} height={eave - b} fill={WOOD} />
            <path d={`M${-w + 0.4} ${-b}V${-eave}M${w - 0.4} ${-b}V${-eave}`} stroke={LACQUER} strokeWidth="1.1" />
            {glass ? (
              <>
                <Windows x={-w + 1.4} y={-eave + 0.8} w={w * 2 - 2.8} h={eave - b - 1.6} color={AMBER} dx={2.2} dy={3} />
                <path d={`M${-w} ${-b - 0.4}H${w}`} stroke={RED} strokeWidth=".5" opacity=".8" />
              </>
            ) : (
              <Windows x={-w + 1.6} y={-eave + 1.4} w={w * 2 - 3.2} h={eave - b - 2.4} color={i < 5 ? GOLD : "#ffd9a0"} />
            )}
            <path d={roof(0, -eave, w * 2 + 7, t - eave)} fill={NIGHT} stroke={GOLD} strokeOpacity=".6" strokeWidth=".35" />
            <Lamp x={-w - 7.5} y={-eave + 1.6} />
            <Lamp x={w + 7.5} y={-eave + 1.6} />
          </g>
        );
      })}
      <rect x="-6" y="-384" width="12" height="12" fill={WOOD} />
      <path d="M-5.6-373V-383M5.6-373V-383" stroke={LACQUER} strokeWidth="1" />
      <Windows x={-4.5} y={-382} w={9} h={8} color={GOLD} />
      <path d={roof(0, -372, 24, 5)} fill={NIGHT} stroke={GOLD} strokeWidth=".45" />
      <path d={roof(0, -384, 17, 6)} fill={NIGHT} stroke={GOLD} strokeWidth=".45" />
      <path d="M0-390V-404" stroke={GOLD} strokeWidth="1" />
      {[-393, -396.5, -400].map((y) => <ellipse key={y} cx="0" cy={y} rx="1.9" ry=".6" fill={GOLD} />)}
      <Lamp x={-15.5} y={-370.5} r={1.3} />
      <Lamp x={15.5} y={-370.5} r={1.3} />
      <Lamp x={0} y={-406} r={2} />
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
    {[[-52, -34, 3.4, 11, "#ff4fa3"], [-34, -20, 3, 8, AMBER], [28, -26, 3, 10, "#ff7a2f"], [48, -40, 3.4, 13, AMBER], [86, -44, 3.4, 12, "#ff4fa3"], [-90, -42, 3.4, 12, "#ff7a2f"]].map(([x, y, w, h, c]) => (
      <g key={x as number}>
        <rect x={(x as number) - 1.2} y={(y as number) - 1.2} width={(w as number) + 2.4} height={(h as number) + 2.4} rx="1.4" fill={c as string} opacity=".16" />
        <rect x={x as number} y={y as number} width={w as number} height={h as number} rx=".6" fill="none" stroke={c as string} strokeWidth=".6" />
      </g>
    ))}
    <Lanterns x1={-39} y1={-26} x2={-17} y2={-40} />
    <Lanterns x1={17} y1={-42} x2={40} y2={-44} />
    <Lanterns x1={-78} y1={-30} x2={-41} y2={-42} n={8} />
    <Lanterns x1={57} y1={-46} x2={96} y2={-52} n={8} />
    <Lanterns x1={-17} y1={-62} x2={-62} y2={-41} n={9} color="#ff9f43" />
    <Lanterns x1={17} y1={-62} x2={66} y2={-28} n={9} color="#ff9f43" />
  </>
);

/** Terraces hanging off the tower: blossom trees, a moon gate, a waterfall. */
const Garden = () => (
  <>
    {[[-1, 112, 50], [1, 134, 48], [-1, 160, 62], [1, 178, 54], [-1, 204, 44]].map(([side, y, w], i) => (
      <g key={y} transform={`translate(0 ${-y}) scale(${side} 1)`}>
        <path d={`M8 0H${w}Q${w - 6} 7 ${w * 0.55} 8Q20 9 8 15Z`} fill="#1a0e1c" stroke={LACQUER} strokeWidth=".6" />
        <path d={`M8-.4H${w}`} stroke={GOLD} strokeWidth=".8" opacity=".75" />
        <Tree x={w - 9} y={0} s={0.8} />
        <Tree x={w * 0.52} y={0} s={0.55} />
        {i === 2 && <path d="M30 0V-10A7 7 0 1 1 41-10V0" fill="none" stroke={GOLD} strokeWidth="1" opacity=".7" />}
        {i % 2 === 1 && <path d={`M${w - 3} 0v26`} stroke="#9fe8ff" strokeWidth="1.4" opacity=".35" />}
        <Lamp x={w * 0.36} y={-2} r={0.9} color="#ffb14a" />
      </g>
    ))}
  </>
);

/** Rings of lantern light and landing decks around the glass floors. */
const Control = () => (
  <>
    {[[232, 40], [262, 58], [292, 34], [318, 46]].map(([y, w], i) => (
      <g key={y}>
        <ellipse cx="0" cy={-y} rx={w} ry={w * 0.13} fill="none" stroke={AMBER} strokeWidth="2.6" opacity=".14" />
        <ellipse cx="0" cy={-y} rx={w} ry={w * 0.13} fill="none" stroke={i % 2 ? "#ff6a4d" : AMBER} strokeWidth=".5" strokeDasharray={i % 2 ? "6 3" : undefined} />
        {[-1, 1].map((s) => (
          <g key={s} transform={`translate(${s * w * 0.72} ${-y - 4})`}>
            <path d="M-6 0H6L4 2.4H-4Z" fill="#2a1424" stroke={AMBER} strokeWidth=".35" />
            <Lamp x={0} y={-1} r={0.7} color={i % 2 ? "#ff6a4d" : AMBER} />
          </g>
        ))}
      </g>
    ))}
    {[-22, 22].map((x) => <path key={x} d={`M${x}-214V-330`} stroke={AMBER} strokeWidth=".3" opacity=".45" strokeDasharray="1 5" />)}
  </>
);

/** A house with a tiled roof and upturned eaves, lit windows under it. */
const House = ({ x, w, h, c }: { x: number; w: number; h: number; c: string }) => (
  <g>
    <rect x={x - w / 2} y={-h} width={w} height={h} fill={c} />
    <Windows x={x - w / 2 + 0.8} y={-h + 1.6} w={w - 1.6} h={h - 3} color={GOLD} dx={2} dy={3.2} />
    <path d={roof(x, -h, w + 2, 2.6)} fill={c} stroke={GOLD} strokeOpacity=".28" strokeWidth=".22" />
  </g>
);
/** A small pagoda across town: three tiers and a lantern. */
const Pagoda = ({ x, s = 1 }: { x: number; s?: number }) => (
  <g transform={`translate(${x} 0) scale(${s})`}>
    {range(3).map((i) => {
      const b = i * 9, w = 7 - i * 1.6;
      return (
        <g key={i}>
          <rect x={-w} y={-b - 7} width={w * 2} height={7} fill="#1d0f22" />
          <Windows x={-w + 0.8} y={-b - 6} w={w * 2 - 1.6} h={4} color={GOLD} dx={2} dy={3} />
          <path d={roof(0, -b - 7, w * 2 + 4, 2.4)} fill="#1d0f22" stroke={GOLD} strokeOpacity=".35" strokeWidth=".25" />
        </g>
      );
    })}
    <path d="M0-28V-33" stroke={GOLD} strokeWidth=".5" />
    <Lamp x={0} y={-34} r={0.9} />
  </g>
);
const Town = () => (
  <>
    {range(23).map((i) => <House key={i} x={-126 + i * 11.5} w={8 + (i % 3) * 2.5} h={16 + ((i * 29) % 15)} c="#1a0f24" />)}
    {[-100, -58, 54, 98].map((x, i) => <Pagoda key={x} x={x} s={i % 2 ? 1.25 : 1.05} />)}
    {range(19).map((i) => <House key={i} x={-128 + i * 14} w={10 + (i % 4) * 2} h={7 + ((i * 17) % 10)} c="#120a1a" />)}
    <Lanterns x1={-112} y1={-18} x2={-82} y2={-22} n={7} />
    <Lanterns x1={-40} y1={-16} x2={-12} y2={-20} n={7} color="#ff9f43" />
    <Lanterns x1={14} y1={-20} x2={44} y2={-15} n={7} />
    <Lanterns x1={80} y1={-21} x2={116} y2={-17} n={8} color="#ff9f43" />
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

/** Behind it, and slower: the stars, the moon, three ranges of mountains and the old town's rooftops. */
// Only as wide as the screen, cut from the middle (the same picture): at 260lvh it was five phone screens of drawing, most of it never seen.
const Far = memo(() => (
  <svg viewBox="-130 -220 260 220" preserveAspectRatio="xMidYMax slice" className="climb-svg" style={{ height: "220lvh", width: "min(260lvh, 100vw)" }}>
    {range(120).map((i) => <circle key={i} cx={((i * 73) % 260) - 130} cy={-50 - ((i * 47) % 168)} r={0.12 + (i % 4) * 0.08} fill="#fff" opacity={0.3 + (i % 5) * 0.14} />)}
    <circle cx="46" cy="-162" r="22" fill="#ffd9a0" opacity=".05" />
    <circle cx="46" cy="-162" r="14" fill="#ffd9a0" opacity=".08" />
    <circle cx="46" cy="-162" r="9" fill="#fff0cf" />
    <circle cx="49.5" cy="-164.5" r="7.6" fill="#f4dfb4" opacity=".55" />
    <path d="M-130 0V-62L-118-80L-108-66L-96-96L-84-74L-72-88L-58-62L-46-90L-34-70L-20-84L-6-64L8-92L22-72L34-86L48-60L60-94L74-70L88-84L100-62L112-88L130-70V0Z" fill="#2a1530" />
    <path d="M-130 0V-44L-116-60L-102-46L-88-68L-70-48L-54-62L-38-44L-22-58L-4-42L14-64L32-46L50-60L68-42L86-64L104-46L120-56L130-48V0Z" fill="#1d0f26" />
    <path d="M-130 0V-30L-110-40L-90-30L-66-44L-40-30L-14-38L12-28L38-42L64-30L92-40L118-30L130-34V0Z" fill="#150a1e" />
    <Town />
  </svg>
));

/** What's in the air: sky lanterns over the market, petals in the garden, embers past the control center, stars at the summit. */
const Air = memo(({ zone }: { zone: number }) => (
  <div key={zone} className="air">
    {zone === 3 && <span className="moon-glow" />}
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

/** The whole background. `points`: how high up you are (lib/climb.ts turns them into a height). `wide`: the whole tower from across town (the menus); a match flies in. */
export function Climb({ points, wide }: { points: number; wide?: boolean }) {
  const h = height(points), zone = zoneAt(points);
  return (
    <div aria-hidden className={`climb ${wide ? "climb-wide" : ""}`} style={{ "--h": h } as CSSProperties}>
      {ZONES.map((z, i) => <div key={z.name} className={`sky sky-${i}`} style={{ opacity: i <= zone ? 1 : 0 }} />)}
      <div className="climb-layer" style={{ "--far": 0.35 } as CSSProperties}><Far /></div>
      <Flyers points={points} />
      <div className="climb-layer climb-near" style={{ "--far": 1 } as CSSProperties}><Near /></div>
      {ZONES.map((z, i) => <div key={z.name} className={`weather weather-${i}`} style={{ opacity: i === zone ? 1 : 0 }} />)}
      <Air zone={zone} />
      <Rush points={points} />
      <div className="climb-shade" />
    </div>
  );
}
