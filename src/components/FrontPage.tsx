import { useEffect, useMemo, useRef } from "react";
import { frontPage, type FrontPage as Page } from "../lib/paper.ts";
import attacker from "../sprites/climb-attacker.png";
import type { Run } from "./GameScreen.tsx";
import { roof } from "./Lijiang.tsx";
import { Overlay } from "./ui.tsx";

const INK = "#2a1f17", RED = "#9b2230";

/** The front-page picture: an engraving of Lijiang Tower with James's climber where the match ended. Drawn from scratch; nothing in it moves. */
function Engraving({ page }: { page: Page }) {
  const ground = 146, top = 24, y = ground - page.height * (ground - top + 6);
  const tiers = Array.from({ length: 7 }, (_, i) => {
    const b = ground - 6 - i * 16, w = 34 - i * 3.4, n = Math.max(2, Math.floor(w / 6));
    return (
      <g key={i}>
        <rect x={60 - w / 2} y={b - 11} width={w} height={11} fill="none" stroke={INK} strokeWidth=".7" />
        {Array.from({ length: n }, (_, j) => (
          <rect key={j} x={60 - w / 2 + (w - n * 6) / 2 + j * 6 + 2} y={b - 8.5} width="2" height="5" fill={INK} opacity=".75" />
        ))}
        <path d={roof(60, b - 11, w + 8, 5)} fill={INK} />
      </g>
    );
  });
  return (
    <svg viewBox="0 0 120 150" className="paper-art" role="img" aria-label={`Lijiang Tower, the climber at ${Math.round(page.height * 100)}% of the way up`}>
      <path d="M0 132L14 112L24 122L38 98L52 118L62 106L76 122L90 100L104 116L120 104V150H0Z" fill="none" stroke={INK} strokeWidth=".5" opacity=".55" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${2 + i * 4} ${136 - i * 2.2}h${10 - i}`} stroke={INK} strokeWidth=".35" opacity=".4" />)}
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${86 + i * 3} ${128 + i * 2}h${12 - i}`} stroke={INK} strokeWidth=".35" opacity=".4" />)}
      <path d={`M0 ${ground}H120`} stroke={INK} strokeWidth="1" />
      <rect x="40" y={ground - 6} width="40" height="6" fill={INK} />
      {tiers}
      <path d={`M60 ${ground - 118}V${top - 2}`} stroke={INK} strokeWidth="1" />
      <circle cx="60" cy={top - 4} r="2.4" fill={RED} />
      {/* The rope the climber went up, and the climber where the match ended. */}
      <path d={`M84 ${ground}V${top}`} stroke={INK} strokeWidth=".4" strokeDasharray="1.2 1" opacity=".7" />
      <path d={`M80 ${y}H96`} stroke={RED} strokeWidth=".8" />
      <image href={attacker} x="78" y={Math.max(top - 4, y - 17)} width="20" height="20" className="paper-climber" />
    </svg>
  );
}

/** The end of a match as a newspaper front page, over the recap. Still and silent; one tap (or Enter, Space or Escape) puts it away. */
export function FrontPage({ run, onClose }: { run: Run; onClose: () => void }) {
  const p = useMemo(() => frontPage(run.label, run.prompts, run.outcomes, run.key), [run]);
  const close = useRef<HTMLButtonElement>(null), done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => ["Escape", "Enter", " "].includes(e.key) && (e.preventDefault(), done.current());
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <Overlay>
      <div role="dialog" aria-modal="true" aria-label="The match on the front page" className="paper-wrap" onClick={onClose}>
        <article className="paper">
          <header className="paper-masthead">
            <p className="paper-ear"><b>Late edition</b>{p.issue}</p>
            <h2 className="paper-mast">The Lijiang Times</h2>
            <p className="paper-ear paper-ear-right" style={{ order: 2 }}><b>Weather</b>{p.weather}</p>
          </header>
          <p className="paper-dateline"><span>{p.date}</span><span>Lijiang Tower</span></p>
          <h3 className={`paper-head ${p.headline.length > 30 ? "paper-head-long" : ""}`}>{p.headline}</h3>
          <p className="paper-deck">{p.deck}</p>
          <div className="paper-body">
            <figure className="paper-photo">
              <Engraving page={p} />
              <figcaption>{p.caption}</figcaption>
            </figure>
            <div className="paper-lead">
              <p>{p.lead}</p>
              <p className={`paper-stamp ${p.won ? "" : "paper-stamp-lost"}`} aria-label={`Rank: ${p.rank}`}>{p.rank}</p>
            </div>
          </div>
          <h4 className="paper-box-head">Box score</h4>
          <table className="paper-box">
            <tbody>
              {p.rows.map((r) => (
                <tr key={r.n} className={r.tier === "miss" ? "paper-whiff" : undefined}>
                  <td className="paper-n">{r.n}</td>
                  <td className="paper-tier">{r.label}</td>
                  <td className="paper-said">{r.said ?? ""}</td>
                  <td className="paper-pts">{r.points}</td>
                </tr>
              ))}
              <tr className="paper-total"><td className="paper-n" /><td className="paper-tier">Total</td><td /><td className="paper-pts">{p.points}</td></tr>
            </tbody>
          </table>
          <button ref={close} className="paper-tap" onClick={onClose}>Tap anywhere to read on</button>
        </article>
      </div>
    </Overlay>
  );
}
