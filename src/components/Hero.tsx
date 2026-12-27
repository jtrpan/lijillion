import { useEffect, useState, type CSSProperties } from "react";
import { MAX_POINTS } from "../lib/scoring.ts";
import { pose, readSprites, type Pose } from "../lib/sprites.ts";

const mine = readSprites(import.meta.glob<string>("../sprites/*.{png,PNG}", { eager: true, query: "?url", import: "default" }));
const plain = readSprites(import.meta.glob<string>("../sprites/plain/*.png", { eager: true, query: "?url", import: "default" }));
/** The plain flyers only until James has drawn one. */
export const FLYERS = mine.flyers.length ? mine.flyers : plain.flyers;

/** One picture, scaled up crisp; more frames take turns (index.css). `flip`: facing left. */
export const Sprite = ({ frames, size, flip }: { frames: string[]; size: number; flip?: boolean }) => (
  <span className={`sprite sprite-${frames.length}`} style={{ width: size, height: size, scale: flip ? "-1 1" : undefined }}>
    {frames.map((src, i) => <img key={src + i} src={src} alt="" draggable={false} style={{ "--i": i } as CSSProperties} />)}
  </span>
);

/** The attacker on the rope (nobody until climb-attacker.png is drawn). `points`: this round's answer, so they rappel up by that much (undefined while the question is open); 0 is a slip. */
export function Climber({ points, className }: { points?: number; className: string }) {
  const [settled, settle] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => settle(true), 1500);
    return () => clearTimeout(t);
  }, []);
  if (!mine.climber) return null;
  const look: Pose = points === 0 && !settled ? "slip" : points && points >= 60 && settled ? "cheer" : "climb";
  const moving = !!points && !settled || look === "cheer"; // hanging still, only the rope sways
  return (
    <div aria-hidden data-pose={look} className={`rappel ${points === undefined ? "" : points ? "rappel-up" : "rappel-slip"} ${className}`} style={{ "--rise": `${50 + (points ?? 0) * 1.3}px` } as CSSProperties}>
      <Sprite frames={moving ? pose(mine.climber, look) : pose(mine.climber, look).slice(0, 1)} size={128} flip />
    </div>
  );
}

/** The rope down the side of the tower, and on wide screens the glass beside it, sliding past as you climb. */
export function Rope({ points }: { points: number }) {
  return (
    <div aria-hidden className="ropes" style={{ "--h": Math.min(1, points / MAX_POINTS) } as CSSProperties}>
      <div className="glass"><i /></div>
      <i className="rope" />
    </div>
  );
}
