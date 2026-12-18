import { DAILY_DIVES, LAUNCH_DATE, PROMPTS, type Prompt } from "../data/prompts.ts";
import type { Outcome } from "./scoring.ts";

export const DIVE_LENGTH = 7;
const byId = new Map(PROMPTS.map((p) => [p.id, p]));
/** What actually gets played. Placeholders hold made-up answers about Matt, so they stay out until James makes them real. */
export const PLAYABLE = PROMPTS.filter((p) => !p.placeholder);
export const promptById = (id: string) => byId.get(id);

// ── dates (local calendar day, "YYYY-MM-DD") ─────────────────────────────────
const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = (k: string) => k.split("-").map(Number) as [number, number, number];
export const addDays = (k: string, n: number) => {
  const [y, m, d] = parts(k);
  return dateKey(new Date(y, m - 1, d + n));
};
const utc = (k: string) => {
  const [y, m, d] = parts(k);
  return Date.UTC(y, m - 1, d);
};
export const diveNumber = (k: string) => Math.round((utc(k) - utc(LAUNCH_DATE)) / 864e5) + 1;
export const diveLabel = (k: string) => (diveNumber(k) >= 1 ? `Game #${diveNumber(k)}` : "Sneak Peek");
export const prettyDate = (k: string) => {
  const [y, m, d] = parts(k);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
};

// ── picking prompts ─────────────────────────────────────────────────────────
function seeded(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Broad themes, so a dive isn't five sports prompts. Categories not listed here are their own theme. */
const THEME: Record<string, string> = {
  F1: "sports", Senators: "sports", Swimming: "sports", Golf: "sports", Food: "food", Cooking: "food", "Asian Food": "food", "Blue Jays": "sports", NHL: "sports", NBA: "sports", NFL: "sports", MLB: "sports",
  BABYMONSTER: "kpop", aespa: "kpop", "K-pop": "kpop",
  "League of Legends": "games", "LoL Esports": "esports", Caedrel: "esports", "Black Ops": "games", "Halo Reach": "games", "Smash Bros": "games", "Mario Kart": "games", "Pokémon": "games", "Rainbow Six Siege": "games", "Apex Legends": "games", Valorant: "games", Deadlock: "games", Avorion: "games", "PlateUp!": "games", "Civilization V": "games", "Marvel Snap": "games", "Bloons TD 6": "games", "Risk of Rain 2": "games", "Slay the Spire": "games", "Baldur's Gate 3": "games", "Humankind": "games", "Helldivers 2": "games", "Brawlhalla": "games", TFT: "games", Battlegrounds: "games",
  Hearthstone: "games", Overwatch: "games", "Destiny 2": "games", "StarCraft II": "games", Blizzard: "games", Riot: "games", Streamers: "esports",
  Cybersecurity: "tech", Code: "tech", AI: "tech", Ottawa: "places", Geography: "places", Canada: "places", "D&D": "dnd", "Our Campaign": "dnd",
  Movies: "screen", TV: "screen", Science: "science", Christmas: "holiday",
};
const CAP: Record<string, number> = { games: 3 }; // games are his biggest interest; every other theme max 2 per dive
export const GROUP = new Set(["Friend Group", "Our Campaign"]);
const themeOf = (p: Prompt) => THEME[p.category] ?? p.category;

/** Fill one dive from `pool` (mutated): new category with theme under its cap first, then anything left. */
function takeDive(pool: Prompt[], first?: Prompt): Prompt[] {
  const dive: Prompt[] = first ? [first] : [];
  const fits = (p: Prompt) =>
    !dive.some((d) => d.category === p.category) && dive.filter((d) => themeOf(d) === themeOf(p)).length < (CAP[themeOf(p)] ?? 2);
  for (const strict of [true, false])
    for (let i = 0; i < pool.length && dive.length < DIVE_LENGTH; )
      if (!strict || fits(pool[i])) dive.push(...pool.splice(i, 1));
      else i++;
  return dive;
}

/** Category packs Matt can switch off for Practice and the Shootout (the daily game is always the full mix). */
export const PACKS: [string, string[]][] = [
  ["🟡 Pokémon", ["Pokémon"]],
  ["⚔️ League", ["League of Legends", "LoL Esports", "TFT", "Riot", "Caedrel"]],
  ["🃏 Hearthstone", ["Battlegrounds", "Hearthstone", "Blizzard"]],
  ["🎮 Other games", ["Games", "Black Ops", "Destiny 2", "StarCraft II", "Overwatch", "Smash Bros", "Apex Legends", "Valorant", "Rainbow Six Siege", "Deadlock", "Halo Reach", "Mario Kart", "PlateUp!", "Avorion", "Civilization V", "Marvel Snap", "Bloons TD 6", "Risk of Rain 2", "Slay the Spire", "Baldur's Gate 3", "Humankind", "Helldivers 2", "Brawlhalla"]],
  ["🏒 Hockey", ["NHL", "Senators"]],
  ["🏀 Other sports", ["NBA", "Blue Jays", "NFL", "MLB", "F1", "Swimming", "Sports", "Golf"]],
  ["🎤 K-pop & music", ["K-pop", "BABYMONSTER", "aespa", "Music"]],
  ["🐉 D&D", ["D&D"]],
  ["📺 TV & streamers", ["TV", "Movies", "Streamers", "Superheroes"]],
  ["🍜 Food", ["Food", "Cooking", "Asian Food"]],
  ["👥 Friend group", ["Friend Group", "Our Campaign"]],
];
export const OTHER_PACK = "🎲 Everything else";
export const packOf = (p: Prompt) => PACKS.find(([, cats]) => cats.includes(p.category))?.[0] ?? OTHER_PACK;
const PACK_STORE = "mattillion:off-packs";
export function offPacks(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PACK_STORE) ?? "[]");
  } catch {
    return [];
  }
}
export function setOffPacks(off: string[]) {
  try {
    localStorage.setItem(PACK_STORE, JSON.stringify(off));
  } catch {
    /* fine */
  }
}
/** The playable prompts in the packs that are on. */
export function packPool(off = offPacks()): Prompt[] {
  return PLAYABLE.filter((p) => !off.includes(packOf(p))); // empty when every pack is off: the start screen greys out Practice
}

/** 7 random prompts with a good mix (Practice), from the packs that are on. */
export const pickSeven = (rand: () => number, pool = packPool()): Prompt[] => takeDive(shuffle(pool, rand));

/**
 * Daily dives come in cycles: each cycle shuffles the whole bank (seeded) and deals it out 7 at a time,
 * so no prompt repeats until nearly every other prompt has had a turn.
 */
const cycles = new Map<number, Prompt[][]>();
/** One category's most prompts per cycle (Pokémon has 115): the rest sit out and get their chance in a later cycle. */
const PER_CATEGORY = 35;
const capped = (pool: Prompt[]) => {
  const seen = new Map<string, number>();
  return pool.filter((p) => GROUP.has(p.category) || (seen.set(p.category, (seen.get(p.category) ?? 0) + 1), seen.get(p.category)! <= PER_CATEGORY));
};
export function cycleDives(c: number): Prompt[][] {
  let dives = cycles.get(c);
  if (!dives) {
    const pool = capped(shuffle(PLAYABLE, seeded(`cycle-${c}`)));
    const n = Math.floor(pool.length / DIVE_LENGTH);
    // Inside jokes first (James: "we LOVE group prompts"), spread evenly: never two days in a row without one.
    const group = pool.filter((p) => GROUP.has(p.category)).slice(0, n);
    // Spread each category evenly through the cycle (the k-th of a category's n prompts sits near k/n of the way), so the last
    // dives aren't whatever was left over: with ~100 sports prompts, greedy dealing piled them into the final days.
    const rand = seeded(`spread-${c}`), seen = new Map<string, number>(), size = new Map<string, number>();
    for (const p of pool) size.set(p.category, (size.get(p.category) ?? 0) + 1);
    const at = new Map(pool.map((p) => { const t = p.category, k = seen.get(t) ?? 0; seen.set(t, k + 1); return [p, (k + rand()) / size.get(t)!]; }));
    const rest = pool.filter((p) => !group.includes(p)).sort((a, b) => at.get(a)! - at.get(b)!);
    const g = (d: number) => Math.floor((d * group.length) / n);
    dives = [];
    for (let d = 0; d < n; d++) dives.push(takeDive(rest, g(d + 1) > g(d) ? group[g(d)] : undefined));
    cycles.set(c, dives);
  }
  return dives;
}
export const diveFor = (k: string): Prompt[] => {
  if (DAILY_DIVES[k]) return DAILY_DIVES[k].flatMap((id) => byId.get(id) ?? []);
  const perCycle = Math.floor(capped(PLAYABLE).length / DIVE_LENGTH);
  const day = Math.round(utc(k) / 864e5);
  return cycleDives(Math.floor(day / perCycle))[day % perCycle];
};

/**
 * The dive for date k, minus anything he played in the last 60 days. Adding prompts reshuffles every cycle, so
 * without this a bank change after launch would deal him repeats. Swaps come from a seeded shuffle, so the same
 * history always gives the same dive. Pinned dives (DAILY_DIVES) are left alone.
 */
export function freshDive(k: string, dives: Dives, today = dateKey()): Prompt[] {
  const dive = diveFor(k);
  if (DAILY_DIVES[k]) return dive;
  const since = addDays(today, -60);
  const recent = new Set(Object.entries(dives).flatMap(([d, r]) => (d !== k && r.playedOn >= since ? r.ids : [])));
  const spare = shuffle(PLAYABLE, seeded(`fresh-${k}`)).filter((p) => !recent.has(p.id) && !dive.includes(p));
  return dive.map((p, i) => {
    if (!recent.has(p.id) || !spare.length) return p;
    const j = Math.max(0, spare.findIndex((q) => !dive.some((d, n) => n !== i && d.category === q.category)));
    return (dive[i] = spare.splice(j, 1)[0]);
  });
}

// ── saved results (localStorage only) ───────────────────────────────────────
export interface DiveRecord {
  ids: string[];
  outcomes: Outcome[];
  /** The day he actually played it (archive dives are played later). */
  playedOn: string;
}
export type Dives = Record<string, DiveRecord>;

const STORE = "mattillion:dives";
export function loadDives(): Dives {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}");
  } catch {
    return {};
  }
}
export function saveDive(k: string, rec: DiveRecord): Dives {
  const all = { ...loadDives(), [k]: rec };
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* private mode: the game still works, it just won't remember */
  }
  return all;
}

export const isComplete = (r?: DiveRecord) => !!r && r.outcomes.length >= r.ids.length;

/** Consecutive days with a finished daily dive, played on its own day. Today not played yet doesn't break it. */
export function streak(dives: Dives, today = dateKey()): number {
  const onTime = (k: string) => isComplete(dives[k]) && dives[k].playedOn === k;
  let k = onTime(today) ? today : addDays(today, -1);
  let n = 0;
  while (onTime(k)) n++, (k = addDays(k, -1));
  return n;
}

/** Lifetime numbers for the trophy case. Only finished daily games count; Unlimited is practice. */
export function careerStats(dives: Dives, today = dateKey()) {
  const done = Object.entries(dives)
    .filter(([, r]) => isComplete(r))
    .sort(([a], [b]) => a.localeCompare(b));
  const pts = (r: DiveRecord) => r.outcomes.reduce((s, o) => s + o.points, 0);
  const tiers: Partial<Record<Outcome["tier"], number>> = {};
  const michigans: { k: string; id: string; answer: string }[] = [];
  let best: { k: string; points: number } | undefined;
  let bestStreak = 0;
  let run = 0;
  let prev = "";
  for (const [k, r] of done) {
    for (const o of r.outcomes) {
      tiers[o.tier] = (tiers[o.tier] ?? 0) + 1;
      if (o.tier === "one-in-a-krillion") michigans.push({ k, id: o.id, answer: o.matched ?? o.input });
    }
    if (!best || pts(r) > best.points) best = { k, points: pts(r) };
    // ponytail: same rule as streak(): only games played on their own day chain together.
    run = r.playedOn === k ? (prev && addDays(prev, 1) === k ? run + 1 : 1) : 0;
    if (r.playedOn === k) prev = k;
    bestStreak = Math.max(bestStreak, run);
  }
  const total = done.reduce((s, [, r]) => s + pts(r), 0);
  return { played: done.length, average: done.length ? Math.round(total / done.length) : 0, best, tiers, michigans, streak: streak(dives, today), bestStreak };
}
