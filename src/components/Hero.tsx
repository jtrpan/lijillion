import { useEffect, useState, type CSSProperties } from "react";
import { MAX_POINTS } from "../lib/scoring.ts";
import { heroName, pose, readSprites, type Hero, type Pose } from "../lib/sprites.ts";
import { CARD } from "./ui.tsx";

const mine = readSprites(import.meta.glob<string>("../sprites/*.{png,PNG}", { eager: true, query: "?url", import: "default" }));
const plain = readSprites(import.meta.glob<string>("../sprites/plain/*.png", { eager: true, query: "?url", import: "default" }));
/** James's heroes first, then the plain climbers; the plain flyers only until he has drawn one. */
const HEROES = [...mine.heroes, ...plain.heroes.filter((p) => !mine.heroes.some((h) => h.id === p.id))];
export const FLYERS = mine.flyers.length ? mine.flyers : plain.flyers;

const ROPES = { Orange: "#ff9f2e", Blue: "#4aa8ff", Green: "#5fe08a", Purple: "#c98bff", Red: "#ff5a4d", White: "#f4f7fb" };
const STORE = "mattillion:climber";
function choice(): { hero?: Hero; rope: keyof typeof ROPES } {
  let c: { hero?: unknown; rope?: unknown } | null = null;
  try { c = JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { /* the first of each, then */ }
  return { hero: HEROES.find((h) => h.id === c?.hero) ?? HEROES[0], rope: Object.keys(ROPES).find((r) => r === c?.rope) as keyof typeof ROPES ?? "Orange" };
}

/** One picture, scaled up crisp; more frames take turns (index.css). `flip`: facing left. */
export const Sprite = ({ frames, size, flip }: { frames: string[]; size: number; flip?: boolean }) => (
  <span className={`sprite sprite-${frames.length}`} style={{ width: size, height: size, scale: flip ? "-1 1" : undefined }}>
    {frames.map((src, i) => <img key={src + i} src={src} alt="" draggable={false} style={{ "--i": i } as CSSProperties} />)}
  </span>
);

/** The player on the rope. `points`: this round's answer, so they rappel up by that much (undefined while the question is open); 0 is a slip. */
export function Climber({ points, className }: { points?: number; className: string }) {
  const [{ hero }] = useState(choice), [settled, settle] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => settle(true), 1500);
    return () => clearTimeout(t);
  }, []);
  if (!hero) return null;
  const look: Pose = points === 0 && !settled ? "slip" : points && points >= 60 && settled ? "cheer" : "climb";
  const moving = !!points && !settled || look === "cheer"; // hanging still, only the rope sways
  return (
    <div aria-hidden data-pose={look} className={`rappel ${points === undefined ? "" : points ? "rappel-up" : "rappel-slip"} ${className}`} style={{ "--rise": `${50 + (points ?? 0) * 1.3}px` } as CSSProperties}>
      <Sprite frames={moving ? pose(hero, look) : pose(hero, look).slice(0, 1)} size={128} flip />
    </div>
  );
}

/** The rope down the side of the tower, and on wide screens the glass beside it, sliding past as you climb. */
export function Rope({ points }: { points: number }) {
  const [{ hero, rope }] = useState(choice);
  return hero && (
    <div aria-hidden className="ropes" style={{ "--rope": ROPES[rope], "--h": Math.min(1, points / MAX_POINTS) } as CSSProperties}>
      <div className="glass"><i /></div>
      <i className="rope" />
    </div>
  );
}

/** On phones the climber hangs in front of the result card, so the rope shows there too. */
export function CardRope() {
  const [{ hero, rope }] = useState(choice);
  return hero && <div aria-hidden className="card-rope" style={{ "--rope": ROPES[rope] } as CSSProperties}><i className="rope" /></div>;
}

/** Hero select: who climbs, and on what rope. Remembered on this device. */
export function HeroSelect() {
  const [c, setC] = useState(choice);
  if (!c.hero) return null;
  const pick = (next: typeof c) => {
    setC(next);
    try { localStorage.setItem(STORE, JSON.stringify({ hero: next.hero?.id, rope: next.rope })); } catch { /* only for this visit, then */ }
  };
  return (
    <section aria-labelledby="hero" className={`${CARD} text-left`}>
      <div className="flex items-center gap-4">
        <div aria-hidden className="hero-stage" style={{ "--rope": ROPES[c.rope] } as CSSProperties}>
          <i className="rope" />
          <div key={c.hero.id} className="rappel rappel-in"><Sprite frames={pose(c.hero, "climb")} size={128} /></div>
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="hero" className="text-xs font-bold tracking-[.2em] text-ink/70 uppercase">Hero select</h2>
          <p className="truncate font-arena text-4xl text-gold">{heroName(c.hero.id)}</p>
          <div role="radiogroup" aria-label="Rope colour" className="mt-1 grid w-fit grid-cols-3">
            {(Object.keys(ROPES) as (keyof typeof ROPES)[]).map((r) => (
              <input type="radio" name="rope" key={r} aria-label={`${r} rope`} checked={r === c.rope} onChange={() => pick({ ...c, rope: r })} className="rope-pick appearance-none" style={{ "--rope": ROPES[r] } as CSSProperties} />
            ))}
          </div>
        </div>
      </div>
      <div role="radiogroup" aria-label="Climber" className="mt-3 flex flex-wrap gap-2 px-1">
        {HEROES.map((h) => (
          <label key={h.id} className="hero-pick">
            <Sprite frames={pose(h, "face").slice(0, 1)} size={64} />
            <input type="radio" name="climber" aria-label={heroName(h.id)} checked={h === c.hero} onChange={() => pick({ ...c, hero: h })} className="absolute inset-0 size-full cursor-pointer appearance-none" />
          </label>
        ))}
      </div>
    </section>
  );
}
