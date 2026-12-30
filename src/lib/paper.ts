// The end of a match as a 1940s newspaper front page (James liked the idea, Dec 27). Plain words, from what happened in the match
// only: the player's own answers and points, never an answer they didn't give (the Play of the Game stays secret unless they scored it).
import type { Prompt } from "../data/prompts.ts";
import { ZONES, zoneAt } from "./climb.ts";
import { rankFor, total, won, type Outcome } from "./scoring.ts";
import type { Tier } from "../data/prompts.ts";

export interface FrontPage {
  edition: string;
  headline: string;
  deck: string;
  stories: { title: string; body: string }[];
}

/** The weather report for each part of the tower (it matches the sky the climber ends under: Climb.tsx). */
export const WEATHER = ["Warm and hazy over the Night Market", "Mist in the Garden, calm winds", "Low cloud below the Control Center", "Clear above the clouds at The Summit"];

const PLURAL: Record<Exclude<Tier, "miss">, [string, string]> = {
  "one-in-a-krillion": ["Play of the Game", "Plays of the Game"],
  "deep-cut": ["Team Wipe", "Team Wipes"],
  rare: ["Headshot", "Headshots"],
  schooler: ["Final Blow", "Final Blows"],
  "too-clever": ["Boop", "Boops"],
  plankton: ["Body Shot", "Body Shots"],
};
const ORDER = ["one-in-a-krillion", "deep-cut", "rare", "schooler", "too-clever", "plankton"] as const;

/** What the player said, as the paper prints it: the answer it matched, else what they typed. */
const said = (o: Outcome) => {
  const s = (o.matched ?? o.input).trim();
  return s.length > 36 ? `${s.slice(0, 35)}…` : s;
};

export function frontPage(label: string, prompts: Prompt[], outcomes: Outcome[]): FrontPage {
  const pts = total(outcomes), rank = rankFor(pts), scored = outcomes.map((o, i) => ({ o, p: prompts[i] })).filter((x) => x.o?.points > 0);
  const best = [...scored].sort((a, b) => b.o.points - a.o.points)[0];
  const q = (p?: Prompt) => (p ? `“${p.prompt.replace(/\?$/, "")}”` : "the question");
  let headline: string, deck: string;
  if (!best) [headline, deck] = ["Quiet night on the tower", `${outcomes.length} shots, no points. The climber is back tomorrow.`];
  else {
    const a = said(best.o), t = best.o.tier;
    [headline, deck] =
      t === "one-in-a-krillion" ? [`Play of the Game: ${a}`, `One answer was worth 100 on ${q(best.p)}, and the climber found it.`]
      : t === "deep-cut" ? [`Team wipe: ${a}`, `${a} clears the room on ${q(best.p)} for ${best.o.points} points.`]
      : t === "rare" ? [`Headshot: ${a}`, `${a} lands clean on ${q(best.p)} for ${best.o.points} points.`]
      : t === "schooler" ? [`${a} gets the job done`, `The best shot of the night: ${best.o.points} points on ${q(best.p)}.`]
      : [`Playing it safe: ${a}`, `The best shot of the night: ${best.o.points} points on ${q(best.p)}.`];
  }
  const counts = ORDER.map((t) => [t, outcomes.filter((o) => o?.tier === t).length] as const).filter(([, n]) => n);
  const misses = outcomes.filter((o) => o && !o.points).length;
  const tally = [...counts.map(([t, n]) => `${n} ${PLURAL[t][n === 1 ? 0 : 1]}`), ...(misses ? [`${misses} ${misses === 1 ? "Whiff" : "Whiffs"}`] : [])].join(", ");
  const second = [...scored].sort((a, b) => b.o.points - a.o.points)[1];
  const stories = [
    { title: won(pts) ? `Victory: ${pts} points` : `${pts} points, short of 151`, body: `The climber reached the ${ZONES[zoneAt(pts)].name.replace(/^The /, "")}. Rank: ${rank.title}.` },
    { title: "Box score", body: tally ? `${tally}.` : "No shots on the books." },
    second
      ? { title: "Also on the tower", body: `${said(second.o)} on ${q(second.p)}, for ${second.o.points}.` }
      : { title: "Also on the tower", body: misses ? `${misses} of ${outcomes.length} shots went wide.` : "Nothing else to report." },
    { title: "Weather", body: `${WEATHER[zoneAt(pts)]}.` },
  ];
  return { edition: `${label} · Late edition`, headline, deck, stories };
}

