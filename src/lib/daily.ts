import { DAILY_DIVES, LAUNCH_DATE, PROMPTS, type Prompt } from "../data/prompts.ts";
import type { Outcome } from "./scoring.ts";

export const DIVE_LENGTH = 7;
const byId = new Map(PROMPTS.map((p) => [p.id, p]));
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
export const diveLabel = (k: string) => (diveNumber(k) >= 1 ? `Dive #${diveNumber(k)}` : "Sneak Peek");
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

/** 7 prompts, one per category first so a dive isn't three League questions. */
export function pickSeven(rand: () => number): Prompt[] {
  const shuffled = shuffle(PROMPTS, rand);
  const picked: Prompt[] = [];
  const cats = new Set<string>();
  for (const p of shuffled) if (picked.length < DIVE_LENGTH && !cats.has(p.category)) picked.push(p), cats.add(p.category);
  for (const p of shuffled) if (picked.length < DIVE_LENGTH && !picked.includes(p)) picked.push(p);
  return picked;
}

// ponytail: each day shuffles independently, so a prompt can repeat on nearby days. Grow the bank (or hand-pick in DAILY_DIVES) if that bugs him.
export const diveFor = (k: string): Prompt[] =>
  DAILY_DIVES[k] ? DAILY_DIVES[k].flatMap((id) => byId.get(id) ?? []) : pickSeven(seeded(k));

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
