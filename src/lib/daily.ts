import { CATEGORY_TIERS, DAILY_DIVES, LAUNCH_DATE, PROMPTS, TIER_SHARE, type Prompt } from "../data/prompts.ts";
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
  "LoL Esports": "League of Legends", Riot: "League of Legends", Caedrel: "League of Legends", Battlegrounds: "Hearthstone", Senators: "NHL",
  "Our Campaign": "D&D", BABYMONSTER: "K-pop", aespa: "K-pop", "Monster Hunter Rise": "Monster Hunter World",
};
export const gameOf = (category: string) => GAME[category] ?? category;

/** Up to 7 categories, each a different game: every pick draws a tier by TIER_SHARE, then a category in it at random. */
function pickCategories(categories: string[], rand: () => number): string[] {
  const left = [...new Set(categories)].sort(), out: string[] = [];
  while (out.length < DIVE_LENGTH && left.length) {
    const tiers = ([1, 2, 3, 0] as (0 | 1 | 2 | 3)[]).filter((t) => left.some((c) => tierOf(c) === t));
    let r = rand() * tiers.reduce<number>((n, t) => n + TIER_SHARE[t], 0), tier = tiers[tiers.length - 1];
    for (const t of tiers) if ((r -= TIER_SHARE[t]) < 0) { tier = t; break; }
    const inTier = left.filter((c) => tierOf(c) === tier), c = inTier[Math.floor(rand() * inTier.length)];
    out.push(c);
    for (let i = left.length - 1; i >= 0; i--) if (gameOf(left[i]) === gameOf(c)) left.splice(i, 1);
  }
  return out;
}

/** Category packs Matt can switch off for Practice and Free-for-All (the daily game is always the full mix). */
export const PACKS: [string, string[]][] = [
  ["🎮 Games", ["Pokémon", "League of Legends", "LoL Esports", "TFT", "Riot", "Caedrel", "Battlegrounds", "Hearthstone", "Blizzard",
    "Games", "Black Ops", "Destiny 2", "StarCraft II", "Overwatch", "Smash Bros", "Apex Legends", "Valorant", "Rainbow Six Siege", "Deadlock",
    "Halo Reach", "Mario Kart", "PlateUp!", "Avorion", "Civilization V", "Marvel Snap", "Bloons TD 6", "Risk of Rain 2", "Slay the Spire",
    "Baldur's Gate 3", "Humankind", "Helldivers 2", "Brawlhalla", "Gigantic", "Smite", "Monster Hunter World", "Monster Hunter Rise"]],
  ["♟️ Board games", ["Root", "Catan"]],
  ["🏎️ F1", ["F1"]],
  ["🏆 Sports", ["NHL", "Senators", "NBA", "Blue Jays", "NFL", "MLB", "Swimming", "Sports", "Golf"]],
  ["🎤 K-pop", ["K-pop", "BABYMONSTER", "aespa"]],
  ["🎸 Music", ["Music", "Metal & Rock", "Country"]],
  ["🐉 D&D", ["D&D"]],
  ["🪖 Military history", ["Military History"]],
  ["📺 TV & movies", ["TV", "Movies", "Superheroes"]],
  ["🎥 Streamers", ["Streamers"]],
  ["👥 Friend group", ["Friend Group", "Our Campaign"]],
]; // anything else, food included, is "Everything else"
export const OTHER_PACK = "🎲 Everything else";
export const packOf = (p: Prompt) => PACKS.find(([, cats]) => cats.includes(p.category))?.[0] ?? OTHER_PACK;
const PACK_STORE = "mattillion:off-packs";
export function offPacks(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PACK_STORE) ?? "[]");
    return Array.isArray(saved) ? saved : [];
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

/** 7 random prompts for Practice, from the packs that are on: weighted by tier, a different game each round when there are enough. */
export function pickSeven(rand: () => number, pool = packPool()): Prompt[] {
  const dive = pickCategories(pool.map((p) => p.category), rand).map((c) => {
    const ps = pool.filter((p) => p.category === c);
    return ps[Math.floor(rand() * ps.length)];
  });
  for (const p of shuffle(pool, rand)) if (dive.length < DIVE_LENGTH && !dive.includes(p)) dive.push(p); // small packs: fill from what's on
  return dive;
}

// ── the daily match ─────────────────────────────────────────────────────────
// Dealt day by day from EPOCH, so each category's prompts rotate (a shuffled order per pass) and don't repeat until the
// category has run through. The same date always gives the same match, for everyone.
const EPOCH = addDays(LAUNCH_DATE, -60);
const CATEGORIES = [...new Set(PLAYABLE.map((p) => p.category))].sort();
const IN = new Map(CATEGORIES.map((c) => [c, PLAYABLE.filter((p) => p.category === c)]));
const dealt = new Map<string, Prompt[]>(), picks = new Map<string, number>(), orders = new Map<string, Prompt[][]>();
let next = EPOCH;
/** Pass r through category c: a seeded shuffle whose first third holds nothing from the end of pass r - 1 (no back-to-back repeats). */
function order(c: string, r: number): Prompt[] {
  const done = orders.get(c) ?? [];
  orders.set(c, done);
  for (let i = done.length; i <= r; i++) {
    const g = Math.floor(IN.get(c)!.length / 3), tail = new Set(done[i - 1]?.slice(-g));
    let o: Prompt[] = [];
    for (let t = 0; t < 50; t++) if (!(o = shuffle(IN.get(c)!, seeded(`rotation-${c}-${i}-${t}`))).slice(0, g).some((p) => tail.has(p))) break;
    // Big categories rarely shuffle that way by luck (1 in 250 at 33 prompts): then move the recent ones behind the first third.
    if (o.slice(0, g).some((p) => tail.has(p))) {
      const fresh = o.filter((p) => !tail.has(p)), start = fresh.slice(0, g);
      o = [...start, ...o.filter((p) => !start.includes(p))];
    }
    done.push(o);
  }
  return done[r];
}
function rotate(c: string): Prompt {
  const n = picks.get(c) ?? 0, len = IN.get(c)!.length;
  picks.set(c, n + 1);
  return order(c, Math.floor(n / len))[n % len];
}
export const diveFor = (k: string): Prompt[] => {
  if (DAILY_DIVES[k]) return DAILY_DIVES[k].flatMap((id) => byId.get(id) ?? []);
  if (k < EPOCH) return pickCategories(CATEGORIES, seeded(`day-${k}`)).map((c) => shuffle(IN.get(c)!, seeded(`old-${k}`))[0]);
  for (; next <= k; next = addDays(next, 1)) if (!DAILY_DIVES[next]) dealt.set(next, pickCategories(CATEGORIES, seeded(`day-${next}`)).map(rotate));
  return dealt.get(k)!;
};

/**
 * The dive for date k, minus anything played in the last 60 days. Adding prompts changes every rotation, so
 * without this a bank change after launch would deal repeats. A repeat is swapped for a fresh prompt from the same category
 * when there is one, else from another game. Swaps come from a seeded shuffle, so the same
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
