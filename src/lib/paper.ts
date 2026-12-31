// The end of a match as a 1940s newspaper front page (James liked the idea, Dec 27), and the result people copy into the chat.
// Plain words, from what happened in the match only: the player's own answers and points, never an answer they didn't give
// (the Play of the Game stays secret unless they scored it). The copied result names no answer at all, because everyone plays the same match.
import type { Prompt, Tier } from "../data/prompts.ts";
import { height, ZONES, zoneAt } from "./climb.ts";
import { rankFor, TIERS, total, won, type Outcome } from "./scoring.ts";

export interface PaperRow { n: number; tier: Tier; label: string; icon: string; points: number; said?: string }
export interface FrontPage {
  /** "No. 7", or "Practice" when it isn't a numbered match. */
  issue: string;
  date: string;
  weather: string;
  headline: string;
  deck: string;
  lead: string;
  caption: string;
  /** How high up the tower the match ended, 0 to 1, for the picture. */
  height: number;
  rank: string;
  points: number;
  won: boolean;
  rows: PaperRow[];
}

/** The weather in each part of the tower (it matches the sky the climber ends under: Climb.tsx). */
export const WEATHER = ["Warm and hazy over the Night Market", "Mist in the Garden, calm winds", "Low cloud below the Control Center", "Clear above the clouds at The Summit"];
const SHORT_WEATHER = ["Warm, hazy", "Mist, calm", "Low cloud", "Clear skies"];

const PLURAL: Record<Tier, [string, string]> = {
  "one-in-a-krillion": ["Play of the Game", "Plays of the Game"],
  "deep-cut": ["Team Wipe", "Team Wipes"],
  rare: ["Headshot", "Headshots"],
  schooler: ["Final Blow", "Final Blows"],
  "too-clever": ["Boop", "Boops"],
  plankton: ["Body Shot", "Body Shots"],
  miss: ["Whiff", "Whiffs"],
};
const ORDER: Tier[] = ["one-in-a-krillion", "deep-cut", "rare", "schooler", "too-clever", "plankton", "miss"];
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];
const count = (t: Tier, n: number) => `${WORDS[n] ?? n} ${PLURAL[t][n === 1 ? 0 : 1]}`;

/** Where the climber got to, as a sentence ends: "the Garden", "the Summit". */
const place = (points: number) => `the ${ZONES[zoneAt(points)].name.replace(/^The /, "")}`;

/** What the player said, as the paper prints it: the answer it matched, else what they typed, cut at a word past `max` letters. */
const said = (o: Outcome, max = 40) => {
  const s = (o.matched ?? o.input).trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1), space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "")}…`;
};

/** "Thursday, December 31, 2026" for a match's day ("2026-12-31"), today for Practice. */
function dateOf(key: string) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(key), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  return d.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** A headline with no answer in it, from the tiers alone: the paper's subhead and the copied result's top line. */
export function plainHeadline(outcomes: Outcome[]) {
  const pts = total(outcomes), best = ORDER.find((t) => t !== "miss" && outcomes.some((o) => o?.tier === t));
  if (!best) return "Quiet night on the tower";
  const n = outcomes.filter((o) => o?.tier === best).length, up = zoneAt(pts) > 0;
  const what = count(best, n);
  if (pts >= 450) return `${what} and the climber reaches the top`;
  return up ? `${what} ${n === 1 ? "takes" : "take"} the climber to ${place(pts)}` : `${what}, but the climber stays in the Night Market`;
}

export function frontPage(label: string, prompts: Prompt[], outcomes: Outcome[], key = ""): FrontPage {
  const pts = total(outcomes), rank = rankFor(pts), scored = outcomes.map((o, i) => ({ o, p: prompts[i], n: i + 1 })).filter((x) => x.o?.points > 0);
  const byPoints = [...scored].sort((a, b) => b.o.points - a.o.points || a.n - b.n), best = byPoints[0], second = byPoints[1];
  const q = (p?: Prompt) => (p ? `“${p.prompt.replace(/\?$/, "")}”` : "the question");
  let headline: string, deck: string;
  if (!best) [headline, deck] = ["Quiet night on the tower", `${outcomes.length} shots, no points. The climber is back tomorrow.`];
  else {
    const a = said(best.o, 26), t = best.o.tier;
    [headline, deck] =
      t === "one-in-a-krillion" ? [`Play of the Game: ${a}`, `One answer was worth 100 on ${q(best.p)}, and the climber found it.`]
      : t === "deep-cut" ? [`Team wipe: ${a}`, `${a} clears the room on ${q(best.p)} for ${best.o.points} points.`]
      : t === "rare" ? [`Headshot: ${a}`, `${a} lands clean on ${q(best.p)} for ${best.o.points} points.`]
      : t === "schooler" ? [`${a} gets the job done`, `The best shot of the night: ${best.o.points} points on ${q(best.p)}.`]
      : [`Playing it safe: ${a}`, `The best shot of the night: ${best.o.points} points on ${q(best.p)}.`];
  }
  const misses = outcomes.filter((o) => o && !o.points).length;
  const lead = [
    won(pts) ? `A ${pts}-point night ends in victory, and the climber reached ${place(pts)}.`
    : pts ? `A ${pts}-point night, short of the 151 a victory takes. The climber reached ${place(pts)}.`
    : `A night without a point, and the climber never left ${place(pts)}.`,
    second ? `Also on the tower: ${said(second.o)}, for ${second.o.points}.` : "",
    misses ? `${WORDS[misses] ?? misses} of ${outcomes.length} shots went wide.` : "Not a single shot went wide.",
  ].filter(Boolean).join(" ");
  const number = /#(\d+)/.exec(label)?.[1];
  return {
    issue: number ? `No. ${number}` : label,
    date: dateOf(key),
    weather: SHORT_WEATHER[zoneAt(pts)],
    headline,
    deck,
    lead,
    caption: `${WEATHER[zoneAt(pts)]}, where the climber ended the night.`,
    height: height(pts),
    rank: rank.title,
    points: pts,
    won: won(pts),
    rows: prompts.map((_, i) => {
      const o = outcomes[i], tier: Tier = o?.tier ?? "miss";
      return { n: i + 1, tier, label: TIERS[tier].label, icon: TIERS[tier].icon, points: o?.points ?? 0, said: o && o.points > 0 ? said(o) : undefined };
    }),
  };
}

/**
 * The text "Copy result" puts on the clipboard. It names no answer, and no tier the player didn't reach, so it gives nothing away about
 * the day's match. "paper" is the one in use; "icons" and "tally" are the others James can pick by changing SHARE_STYLE.
 */
export type ShareStyle = "paper" | "icons" | "tally";
export const SHARE_STYLE: ShareStyle = "paper";
export function shareText(label: string, os: Outcome[], style: ShareStyle = SHARE_STYLE) {
  const pts = total(os), icons = os.map((o) => TIERS[o.tier].icon).join(""), rank = rankFor(pts).title;
  if (style === "icons") return `Lijillion · ${label}\n${icons}\n${pts} points · ${rank} · up to ${place(pts)}`;
  if (style === "tally") {
    const tally = ORDER.map((t) => [t, os.filter((o) => o.tier === t).length] as const).filter(([, n]) => n).map(([t, n]) => `${TIERS[t].icon} ${n}`).join("  ");
    return `Lijillion · ${label}\n🏯 ${pts} points · ${rank}\n${tally}`;
  }
  const head = plainHeadline(os);
  return `🗞️ Lijillion · ${label}\n${head.charAt(0).toUpperCase()}${head.slice(1)}\n${icons}\n${pts} points · ${rank}`;
}
