import { CATEGORY_TIERS, DAILY_DIVES, LAUNCH_DATE, PROMPTS, TIER_SHARE, type Prompt } from "../data/prompts.ts";
import type { Outcome } from "./scoring.ts";

export const DIVE_LENGTH = 7;
const byId = new Map(PROMPTS.map((p) => [p.id, p]));
/** What actually gets played. Placeholders hold made-up answers about the group, so they stay out until James makes them real. */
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
export const diveLabel = (k: string) => (diveNumber(k) >= 1 ? `Match #${diveNumber(k)}` : "Sneak Peek");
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

export const tierOf = (category: string) => CATEGORY_TIERS[category] ?? 0;
/** Categories that are the same game: a match has at most one of each. */
const GAME: Record<string, string> = {
  "LoL Esports": "League of Legends", Battlegrounds: "Hearthstone", Senators: "NHL", "Our Campaign": "D&D",
};
export const gameOf = (category: string) => GAME[category] ?? category;

/** Up to 7 categories, each a different game: every pick draws a tier by TIER_SHARE, then a category in it at random. */
function pickCategories(categories: string[], rand: () => number): string[] {
  const left = [...new Set(categories)].sort(), out: string[] = [];
  while (out.length < DIVE_LENGTH && left.length) {
    const tiers = ([1, 2, 3, 4, 0] as (0 | 1 | 2 | 3 | 4)[]).filter((t) => left.some((c) => tierOf(c) === t));
    let r = rand() * tiers.reduce<number>((n, t) => n + TIER_SHARE[t], 0), tier = tiers[tiers.length - 1];
    for (const t of tiers) if ((r -= TIER_SHARE[t]) < 0) { tier = t; break; }
    const inTier = left.filter((c) => tierOf(c) === tier), c = inTier[Math.floor(rand() * inTier.length)];
    out.push(c);
    for (let i = left.length - 1; i >= 0; i--) if (gameOf(left[i]) === gameOf(c)) left.splice(i, 1);
  }
  return out;
}

/** Category packs players can switch off for Practice and Nerf This! (the daily game is always the full mix). */
export const PACKS: [string, string[]][] = [
  // One switch per game (James, 2026-12-26).
  ["🟠 Overwatch", ["Overwatch"]],
  ["🎩 Deadlock", ["Deadlock"]],
  ["⚔️ League & TFT", ["League of Legends", "LoL Esports", "TFT"]],
  ["🌌 Destiny 2", ["Destiny 2"]],
  ["🟡 Pokémon", ["Pokémon"]],
  ["🃏 Hearthstone", ["Hearthstone", "Battlegrounds"]],
  ["🔺 Apex Legends", ["Apex Legends"]],
  ["🏃 Marathon", ["Marathon"]],
  ["🛡️ Rainbow Six Siege", ["Rainbow Six Siege"]],
  ["🔫 Valorant", ["Valorant"]],
  ["💣 Black Ops", ["Black Ops"]],
  ["🪐 Halo Reach", ["Halo Reach"]],
  ["🍄 Mario Kart", ["Mario Kart"]],
  ["👊 Smash Bros", ["Smash Bros"]],
  ["🦖 Monster Hunter", ["Monster Hunter"]],
  ["🎲 Baldur's Gate 3", ["Baldur's Gate 3"]],
  ["🏛️ Civilization V", ["Civilization V"]],
  ["🔱 Smite", ["Smite"]],
  ["🗼 Slay the Spire", ["Slay the Spire"]],
  ["👾 StarCraft II", ["StarCraft II"]],
  ["🌧️ Risk of Rain 2", ["Risk of Rain 2"]],
  ["🪂 Helldivers 2", ["Helldivers 2"]],
  ["🗡️ For Honor", ["For Honor"]],
  ["🧨 Counter-Strike", ["Counter-Strike"]],
  ["🚜 World of Tanks", ["World of Tanks"]],
  ["✈️ War Thunder", ["War Thunder"]],
  ["🐢 Guild Wars", ["Guild Wars"]],
  ["🎮 Other games", ["Games"]],
  ["♟️ Board games", ["Board Games"]],
  ["🏎️ F1", ["F1"]],
  ["🏆 Sports", ["NHL", "Senators", "NBA", "Blue Jays", "MLB", "Swimming", "Sports"]],
  ["🎤 K-pop", ["K-pop"]],
  ["🎸 Music", ["Music"]],
  ["🐉 D&D", ["D&D"]],
  ["🪖 Military history", ["Military History"]],
  ["📺 TV & movies", ["TV & Movies"]],
  ["👥 Friend group", ["Friend Group", "Our Campaign"]],
]; // anything else, food included, is "Everything else"
export const OTHER_PACK = "🎲 Everything else";
export const packOf = (p: Prompt) => PACKS.find(([, cats]) => cats.includes(p.category))?.[0] ?? OTHER_PACK;
const PACK_STORE = "mattillion:off-packs";
/** Packs renamed or split since 22 Dec 2026: a pack switched off under its old name stays off. */
const GAME_PACKS = PACKS.slice(0, PACKS.findIndex(([n]) => n === "🎮 Other games") + 1).map(([n]) => n);
const OLD_PACKS: Record<string, string[]> = { "🎮 Games": GAME_PACKS, "🏒 Sports": ["🏆 Sports", "🏎️ F1"], "🎵 Music": ["🎸 Music"], "🎥 Streamers": [],
  "🃏 Hearthstone & Battlegrounds": ["🃏 Hearthstone"] };
export function offPacks(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PACK_STORE) ?? "[]");
    return Array.isArray(saved) ? [...new Set(saved.flatMap((n) => OLD_PACKS[n] ?? n))] : [];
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

// ── what was just played (Practice and Nerf This! only; the daily match never looks at it) ──
const RECENT_STORE = "mattillion:recent";
export function recentIds(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_STORE) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function rememberPlayed(ids: string[]) {
  try {
    localStorage.setItem(RECENT_STORE, JSON.stringify([...recentIds().filter((x) => !ids.includes(x)), ...ids].slice(-300)));
  } catch {
    /* fine */
  }
}
/** The pool minus its most recently played prompts, never more than half of it: a small pack still has something to deal. */
export function unplayed(pool = packPool(), recent = recentIds()): Prompt[] {
  const ids = new Set(pool.map((p) => p.id)), half = Math.floor(pool.length / 2);
  const skip = new Set(half ? recent.filter((x) => ids.has(x)).slice(-half) : []);
  return pool.filter((p) => !skip.has(p.id));
}

/** 7 random prompts for Practice, from the packs that are on: weighted by tier, a different game each round when there are enough. */
export function pickSeven(rand: () => number, all = packPool(), recent = recentIds()): Prompt[] {
  const pool = unplayed(all, recent);
  const dive = pickCategories(pool.map((p) => p.category), rand).map((c) => {
    const ps = pool.filter((p) => p.category === c);
    return ps[Math.floor(rand() * ps.length)];
  });
  for (const p of [...shuffle(pool, rand), ...shuffle(all, rand)]) if (dive.length < DIVE_LENGTH && !dive.includes(p)) dive.push(p); // small packs: fill from what's on
  return dive;
}

// ── the daily match ─────────────────────────────────────────────────────────
// Dealt day by day from EPOCH, the same for everyone. Nothing comes back within REST days, pinned days (DAILY_DIVES)
// included, and a small category waits its turn (F1's 10 prompts: one every 6 days or more) instead of repeating or
// using everything up in two weeks.
const REST = 60;
const EPOCH = addDays(LAUNCH_DATE, -REST);
const CATEGORIES = [...new Set(PLAYABLE.map((p) => p.category))].sort();
/** Each category's prompts, next one first. Ordered by a hash of the id, so adding a prompt barely moves the others. */
const QUEUE = new Map(CATEGORIES.map((c) => {
  const at = new Map(PLAYABLE.filter((p) => p.category === c).map((p) => [p, seeded(`rotation-${p.id}`)()]));
  return [c, [...at.keys()].sort((a, b) => at.get(a)! - at.get(b)!)];
}));
const PINS = Object.entries(DAILY_DIVES);
const daysApart = (a: string, b: string) => Math.abs(diveNumber(a) - diveNumber(b));
const pinnedNear = (k: string) => new Set(PINS.flatMap(([d, ids]) => (daysApart(d, k) <= REST ? ids : [])));
const dealt = new Map<string, Prompt[]>(), lastDealt = new Map<string, string>(); // prompt id or category → the last day it was dealt
let next = EPOCH;
function deal(k: string): Prompt[] {
  const pinned = pinnedNear(k), since = (x: string) => (lastDealt.has(x) ? daysApart(lastDealt.get(x)!, k) : Infinity);
  const fresh = (c: string) => QUEUE.get(c)!.find((p) => !pinned.has(p.id) && since(p.id) > REST);
  const ready = CATEGORIES.filter((c) => fresh(c) && since(c) >= Math.floor((REST + 1) / QUEUE.get(c)!.length));
  const cats = pickCategories(ready, seeded(`day-${k}`));
  // Too few games ready (only a tiny bank gets here): fill up with the rest.
  if (cats.length < DIVE_LENGTH) cats.push(...pickCategories(CATEGORIES.filter((c) => !cats.some((x) => gameOf(x) === gameOf(c))), seeded(`fill-${k}`)).slice(0, DIVE_LENGTH - cats.length));
  return cats.map((c) => {
    const q = QUEUE.get(c)!, p = fresh(c) ?? q[0];
    q.push(q.splice(q.indexOf(p), 1)[0]); // to the back: it returns after the rest of its category
    lastDealt.set(c, k).set(p.id, k);
    return p;
  });
}
export const diveFor = (k: string): Prompt[] => {
  if (DAILY_DIVES[k]) return DAILY_DIVES[k].flatMap((id) => byId.get(id) ?? []);
  if (k < EPOCH) return pickCategories(CATEGORIES, seeded(`day-${k}`)).map((c) => shuffle(PLAYABLE.filter((p) => p.category === c), seeded(`old-${k}`))[0]);
  for (; next <= k; next = addDays(next, 1)) if (!DAILY_DIVES[next]) dealt.set(next, deal(next));
  return [...dealt.get(k)!];
};

/**
 * The dive for date k, minus anything in a match this player has within 60 days of it. diveFor() never deals such a
 * repeat itself, so while the bank stays the same everyone gets the same match, whatever days they skipped or caught up on.
 * Adding prompts reshuffles the deal, and only then is a repeat swapped: for a fresh prompt from the same category when
 * there is one, else from another game. The same history always gives the same dive. Pinned dives are left alone.
 */
export function freshDive(k: string, dives: Dives): Prompt[] {
  const dive = diveFor(k);
  if (DAILY_DIVES[k]) return dive;
  const recent = new Set(Object.entries(dives).flatMap(([d, r]) => (d !== k && daysApart(d, k) <= REST ? r.ids : [])));
  const spare = shuffle(PLAYABLE, seeded(`fresh-${k}`)).filter((p) => !recent.has(p.id) && !dive.includes(p));
  return dive.map((p, i) => {
    if (!recent.has(p.id) || !spare.length) return p;
    const other = (q: Prompt) => !dive.some((d, n) => n !== i && gameOf(d.category) === gameOf(q.category));
    const same = spare.findIndex((q) => q.category === p.category && other(q));
    // nothing fresh left in this category: a weighted pick from the other games
    const [c] = same >= 0 ? [] : pickCategories(spare.filter(other).map((q) => q.category), seeded(`swap-${k}-${i}`));
    const j = same >= 0 ? same : Math.max(0, spare.findIndex((q) => q.category === c));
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
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Dives) : {};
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

/** Lifetime numbers for the career profile. Only finished daily games count; Unlimited is practice. */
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
