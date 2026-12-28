import { INTRO_MESSAGE, type Tier } from "../data/prompts.ts";
import { useState, type CSSProperties } from "react";
import { LOGGING, sendFeedback } from "../lib/guesslog.ts";
import { careerStats, isComplete, offPacks, type Dives, OTHER_PACK, PACKS, packOf, packPool, PLAYABLE, prettyDate, setOffPacks, type DiveRecord } from "../lib/daily.ts";
import { rankFor, TIERS, total } from "../lib/scoring.ts";
import { useNow } from "./Timer.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, Fit, Icon, TierBadge } from "./ui.tsx";

const LEGEND = Object.keys(TIERS) as Tier[];

const SIZE: Record<string, number> = {};
for (const p of PLAYABLE) SIZE[packOf(p)] = (SIZE[packOf(p)] ?? 0) + 1;
const ALL_PACKS = [...PACKS.map(([name]) => name), OTHER_PACK].filter((n) => SIZE[n]); // no switch for a pack with nothing in it yet

/** Toggle chips: which categories Practice (saved on this device) or a Nerf This! lobby deals from. Without `save` they only show it. */
export function Packs({ off, save, title, note, open }: { off: string[]; save?: (next: string[]) => void; title: string; note: string; open: boolean }) {
  const n = packPool(off).length;
  return (
    <details className={`${CARD} text-left`} open={open}>
      <summary className="-my-2 cursor-pointer py-2 text-lg font-black">
        {title} <span className="text-sm font-bold text-ink/60">{note}{!off.length ? "all on" : n ? `${n} prompts` : "none on"}</span>
      </summary>
      <div className="mt-3 flex flex-wrap gap-2">
        {ALL_PACKS.map((name) => {
          const on = !off.includes(name);
          return (
            <button
              key={name}
              aria-pressed={on}
              disabled={!save}
              onClick={() => save?.(on ? [...off, name] : off.filter((x) => x !== name))}
              className={`min-h-11 rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition active:scale-95 ${on ? "bg-gold/20 text-ink ring-gold/60 shadow-[0_0_12px_rgba(242,193,78,.35)]" : "bg-white/5 text-ink/70 ring-white/10 line-through"}`}
            >
              {name} <span className="font-normal opacity-80">{SIZE[name]}</span>
            </button>
          );
        })}
      </div>
      {save && <div className="mt-1 flex items-center gap-1 text-sm">
        <button className="min-h-11 min-w-11 shrink-0 underline opacity-75" onClick={() => save([])}>All on</button>
        <button className="min-h-11 min-w-11 shrink-0 underline opacity-75" onClick={() => save(ALL_PACKS)}>All off</button>
        <span className="text-ink/60">(tap one after "All off" to play only that)</span>
      </div>}
    </details>
  );
}

/** The suggestion box: goes to James's Google Sheet. */
function SuggestionBox() {
  const [name, setName] = useState(""), [text, setText] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent" | "failed">("");
  const field = "w-full rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/20 placeholder:text-ink/60 focus:bg-white/15";
  return (
    <details className={`${CARD} text-left`}>
      <summary className="-my-2 cursor-pointer py-2 text-lg font-black">Suggestion box</summary>
      <form
        className="mt-3 space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setState("sending");
          const ok = await sendFeedback(name, text);
          if (ok) setText("");
          setState(ok ? "sent" : "failed");
        }}
      >
        <input aria-label="Your name (optional)" placeholder="Your name (optional)" value={name} maxLength={30} autoComplete="off" onChange={(e) => setName(e.target.value)} className={field} />
        <textarea aria-label="Your suggestion" placeholder="Prompt ideas, missing answers, bugs, complaints…" value={text} rows={3} maxLength={1000} onChange={(e) => (setText(e.target.value), setState(""))} className={field} />
        <button className={`${BTN_GHOST} w-full disabled:opacity-40`} disabled={!text.trim() || state === "sending"}>Send to James</button>
        <p role="status" className="text-sm text-ink/75">{state === "sent" ? "Sent! Thank you." : state === "failed" ? "Couldn't send it. Check your connection and try again." : ""}</p>
      </form>
    </details>
  );
}

/** Scoreboard ticker: the player's career numbers, or the house rules before the first game. */
function Ticker({ dives, today }: { dives: Dives; today: string }) {
  const s = careerStats(dives, today);
  const items = s.played
    ? [`${s.played} match${s.played > 1 ? "es" : ""} played`, `Best ${s.best?.points} pts`, `Average ${s.average}`, `${s.michigans.length} Play${s.michigans.length === 1 ? "" : "s"} of the Game`, `Streak ${s.streak}`, `Best streak ${s.bestStreak}`]
    : ["Welcome to Lijillion", "7 rounds a day", "Rarest answer wins", "Find the Play of the Game", "No Googling!!"];
  return (
    <div className="ticker rounded-xl bg-black/60 py-1.5 font-arena text-xl tracking-wide text-gold ring-1 ring-white/10" aria-label={items.join(", ")}>
      <span aria-hidden>{items.join("   •   ")}</span>
    </div>
  );
}

const NAV = {
  loop: "M7 8a4 4 0 1 0 0 8c4 0 6-8 10-8a4 4 0 1 1 0 8c-4 0-6-8-10-8z",
  days: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4",
  mech: "M12 3l2.4 5.2L20 7l-2 5 4 3-5 1.3 0 5-5-3-5 3 0-5L2 15l4-3-2-5 5.6 1.2z",
  cup: "M7 4h10v5a5 5 0 0 1-10 0zM7 5H3c0 4 2 6 4.5 6M17 5h4c0 4-2 6-4.5 6M12 14v4M8 21h8M10 18h4",
};
/** A little snow over the town in December and January (it's a Christmas present). */
function Snow() {
  const m = new Date().getMonth();
  if (m !== 11 && m !== 0) return null;
  return (
    <div aria-hidden>
      {Array.from({ length: 24 }, (_, i) => (
        <span
          key={i}
          className="flake"
          style={{ left: `${(i * 41) % 100}%`, fontSize: 8 + (i % 4) * 4, animationDuration: `${9 + (i % 7) * 2}s`, animationDelay: `${-((i * 3.3) % 16)}s`, "--sway": `${(i % 2 ? 1 : -1) * (20 + (i % 5) * 12)}px` } as CSSProperties}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

function NextGameIn() {
  const now = new Date(useNow(1000));
  const ms = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  const [h, m, s] = [ms / 36e5, (ms / 6e4) % 60, (ms / 1e3) % 60].map(Math.floor);
  return (
    <span className="tabular-nums">
      {h}h {String(m).padStart(2, "0")}m {String(s).padStart(2, "0")}s
    </span>
  );
}

interface Props {
  dives: Dives;
  today: string;
  label: string;
  record?: DiveRecord;
  streak: number;
  onDaily: () => void;
  onUnlimited: () => void;
  onArchive: () => void;
  onParty: () => void;
  onStats: () => void;
  soundOff: boolean;
}

export function StartScreen({ dives, today, label, record, streak, onDaily, onUnlimited, onArchive, onParty, onStats, soundOff }: Props) {
  const done = isComplete(record);
  const pts = record ? total(record.outcomes) : 0;
  const [off, setOff] = useState(offPacks);
  const save = (next: string[]) => {
    setOff(next);
    setOffPacks(next);
  };
  const none = !packPool(off).length; // every category off: nothing to deal, so no Practice (Nerf This! then plays them all)

  return (
    <div className="space-y-7 text-center">
      <Snow />
      <header className="pt-[24vh] short:pt-4">
        <h1 className="glow-text mt-2 font-sign text-[2.6rem] tracking-[.06em] min-[400px]:text-5xl sm:text-7xl" aria-label="Lijillion">
          {["LIJILLION"].map((w, j) => (
            <span key={w} className="block">
              {[...w].map((c, i) => (
                <span key={i} aria-hidden className="drop-letter" style={{ animationDelay: `${(j * 7 + i) * 0.07}s` }}>
                  {c}
                </span>
              ))}
            </span>
          ))}
        </h1>
        <p className="mt-1 bg-linear-to-r from-go to-gold bg-clip-text font-arena text-3xl text-transparent">
          {/* Two even lines on a phone, one on a wider screen; each shrinks rather than wraps in a wide fallback font. */}
          <span className="block whitespace-nowrap sm:inline"><Fit>Happy New Year!</Fit></span>{" "}
          <span className="block whitespace-nowrap sm:inline"><Fit>China 2027 awaits</Fit></span>
        </p>
        <p className="mt-3 text-lg text-ink/85">Name the rarest answer. Obvious = body shot. Obscure = team wipe.</p>
      </header>

      <figure className={`${CARD} text-left`}>
        <blockquote className="text-lg leading-relaxed">“{INTRO_MESSAGE}”</blockquote>
      </figure>

      {done ? (
        <section className={`${CARD} space-y-3 ring-gold/40`} aria-live="polite">
          <p className="text-sm tracking-widest text-ink/60 uppercase">{label} · done</p>
          <p className="text-3xl font-black">{pts} pts</p>
          <p className="text-lg font-bold text-glow">{rankFor(pts).title}</p>
          <p className="text-ink/80">
            One match a day. Next match in <NextGameIn />
          </p>
          <button className={`${BTN_GHOST} w-full`} onClick={onDaily}>
            See today's results
          </button>
        </section>
      ) : (
        <div className="pulse-ring">
          <button className={`${BTN_PRIMARY} w-full py-4 text-4xl!`} onClick={onDaily}>
            {record?.outcomes.length ? "Resume today's match" : "Queue Up"}
          </button>
        </div>
      )}

      <Ticker dives={dives} today={today} />

      {soundOff && <p className="text-sm text-ink/65">Turn the sound on (top right) for the gong.</p>}
      {LOGGING && <p className="text-sm text-ink/65">James can see what you guess.</p>}
      <p className="text-sm text-ink/65">
        {label} · {prettyDate(today)} · {streak > 0 ? `${streak}-day streak` : "start a streak today"}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button className={`${BTN_GHOST} disabled:opacity-40`} disabled={none} onClick={onUnlimited}>
          <Icon d={NAV.loop} className="size-5 text-gold" /> Practice
        </button>
        <button className={BTN_GHOST} onClick={onArchive}>
          <Icon d={NAV.days} className="size-5 text-gold" /> Archive
        </button>
        <button className={BTN_GHOST} onClick={onParty}>
          <Icon d={NAV.mech} className="size-5 text-gold" /> Nerf This!
        </button>
        <button className={BTN_GHOST} onClick={onStats}>
          <Icon d={NAV.cup} className="size-5 text-gold" /> Career Profile
        </button>
      </div>

      {none && <p className="text-sm font-bold text-yellow-200">Every category is off: turn one on below for Practice.</p>}
      <Packs off={off} save={save} title="Pick your categories" note="for Practice & Nerf This! · " open={off.length > 0} />

      <details className={`${CARD} text-left`}>
        <summary className="-my-2 cursor-pointer py-2 text-lg font-black">How to play</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-ink/85">
          <li>One match a day: 7 rounds (prompts), 25 seconds each.</li>
          <li>Your first answer that scores locks in. Wrong ones just cost time, so keep shooting.</li>
          <li>Spelling doesn't have to be perfect: a typo gets fixed in the box, and a second Enter sends it. A last name is enough unless anybody could guess it, like Smith. A first name isn't.</li>
          <li>Rarer answer = bigger play = more points. Perfect match: 700. Every point is a soul, and every soul lifts you a metre up the tower.</li>
          <li>Two Headshots or better in a row and you're on fire. 151 points is a win.</li>
          <li>Each prompt has one secret answer that scores Play of the Game. You see them all after the last round.</li>
          <li>Practice: play forever, your streak stays safe. Pick your categories to play only the ones you want.</li>
          <li>Nerf This!: online with the group. One of you hosts, the rest join by link. D.Va's mech is about to blow: name an answer to boost it to the next player before it blows up.</li>
        </ul>
        <p className="mt-4 font-black">Every play (worst to best)</p>
        <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {LEGEND.map((t) => (
            <li key={t} className="text-sm">
              <span className="flex items-center gap-2">
                <span aria-hidden>{TIERS[t].square}</span>
                <TierBadge tier={t} />
                <span className="text-ink/70 tabular-nums">{TIERS[t].points} pts</span>
              </span>
              <span className="mt-0.5 block pl-7 text-ink/65">{TIERS[t].means}</span>
            </li>
          ))}
        </ul>
      </details>
      {LOGGING && <SuggestionBox />}
    </div>
  );
}
