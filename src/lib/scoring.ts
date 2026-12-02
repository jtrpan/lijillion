import { ROASTS, type Answer, type Prompt, type Tier } from "../data/prompts.ts";

export const SECONDS = 25;
export const MAX_POINTS = 700;

export const TIERS: Record<Tier, { label: string; points: number; square: string; icon: string }> = {
  miss: { label: "Miss", points: 0, square: "⬛", icon: "🫧" },
  plankton: { label: "Plankton", points: 10, square: "⬜", icon: "🦠" },
  "too-clever": { label: "Too Clever", points: 15, square: "🟫", icon: "🤓" },
  schooler: { label: "Schooler", points: 30, square: "🟩", icon: "🐟" },
  rare: { label: "Rare", points: 60, square: "🟦", icon: "🐠" },
  "deep-cut": { label: "Deep Cut", points: 85, square: "🟪", icon: "🦑" },
  "one-in-a-krillion": { label: "One in a Krillion", points: 100, square: "🟨", icon: "🌟" },
};

export interface Outcome {
  id: string;
  input: string;
  tier: Tier;
  points: number;
  /** The answer it matched (canonical spelling), if any. */
  matched?: string;
  message: string;
}

/** Comparison key: case, accents, punctuation, spaces and a leading article don't matter. */
export const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(the|a|an) /, "")
    .replace(/ /g, "");

/** Edit distance where swapping two neighbouring letters counts as one typo. */
export function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Typos forgiven, by length of the real answer. Short answers ("Asa", "Go", "C") must be exact. */
const allowedTypos = (n: number) => (n < 4 ? 0 : n < 7 ? 1 : n < 12 ? 2 : 3);

type Candidate = { k: string; a: Answer; slack: number };
const cache = new WeakMap<Prompt, Candidate[]>();

/** Every accepted spelling: hand-written answers first, then the big `alsoValid` list (minus anything already covered). */
function candidates(p: Prompt): Candidate[] {
  let list = cache.get(p);
  if (list) return list;
  list = p.answers.flatMap((a) => [a.text, ...(a.aliases ?? [])].map((s) => ({ k: key(s), a, slack: 0 })));
  const seen = new Set(list.map((c) => c.k));
  const byKey = new Map(list.map((c) => [c.k, c.a]));
  const { aliases = {}, ...generated } = p.alsoValid ?? {};
  for (const [tier, names] of Object.entries(generated) as [Tier, string[]][])
    for (const text of names) {
      const k = key(text);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const a = { text, tier, points: TIERS[tier].points };
      byKey.set(k, a);
      // Long lists get one less typo, so random words don't land on obscure entries.
      list.push({ k, a, slack: 1 });
    }
  // Short forms ("Bruins") count as their full answer ("Boston Bruins"), even when that answer is hand-tiered.
  for (const [alias, full] of Object.entries(aliases)) {
    const k = key(alias);
    const a = byKey.get(key(full));
    if (!k || !a || seen.has(k)) continue;
    seen.add(k);
    list.push({ k, a, slack: 1 });
  }
  cache.set(p, list);
  return list;
}

/** All valid (non-trap) answers, for the recap. */
export const validAnswers = (p: Prompt) => [...new Set(candidates(p).map((c) => c.a))].filter((a) => a.tier !== "miss");

export function findAnswer(p: Prompt, k: string): Answer | undefined {
  let best: Answer | undefined;
  let bestD = Infinity;
  for (const c of candidates(p)) {
    if (c.k === k) return c.a;
    // Numbers are never "typos": Set 3 ≠ Set 13, Nat 1 ≠ Nat 20.
    if (/\d/.test(c.k) || /\d/.test(k)) continue;
    const d = distance(c.k, k);
    if (d <= Math.max(0, allowedTypos(c.k.length) - c.slack) && d < bestD) [best, bestD] = [c.a, d];
  }
  return best;
}

const line = (lines: string[], a = "") => lines[Math.floor(Math.random() * lines.length)].replaceAll("{a}", a);

function outcome(p: Prompt, input: string, tier: Tier, message: string, matched?: string): Outcome {
  return { id: p.id, input, tier, points: TIERS[tier].points, matched, message };
}

export const timeoutOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.timeout));
export const refreshOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.refresh));

export function judge(p: Prompt, raw: string): Outcome {
  const input = raw.trim();
  if (!input) return timeoutOutcome(p);
  const k = key(input);
  const a = findAnswer(p, k);
  if (a) {
    const lines = a.tier === "miss" ? ROASTS.wrong : ROASTS[a.tier];
    return outcome(p, input, a.tier, a.note ?? line(lines, a.text), a.text);
  }
  if (k === "asa" || k === "enamiasa") return outcome(p, input, "miss", line(ROASTS.asa));
  if (p.closed) return outcome(p, input, "miss", line(ROASTS.wrong, input));
  // ponytail: open prompts trust Matt. Anything off-list counts as Plankton (spec: never punish a gap in our list).
  return outcome(p, input, "plankton", line(ROASTS.unlisted));
}

export const total = (os: Outcome[]) => os.reduce((s, o) => s + o.points, 0);
export const metres = (points: number) => `${(points * 10).toLocaleString("en-US")}m`;

export const RANKS = [
  { min: 450, title: "One in a Matthew", verdict: "Frame this next to the Displates. Asa would be proud." },
  { min: 351, title: "Deep Cut Diver", verdict: "Seriously deep. Alex is checking your character sheet for cheats." },
  { min: 251, title: "Rare Catch", verdict: "Respectable. Garrick raises a tankard." },
  { min: 151, title: "Schooler", verdict: "Swimming with the crowd. Comfortable. Predictable." },
  { min: 0, title: "Plankton", verdict: "Floating at the surface with the other snacks. Tomorrow's a new dive." },
];
export const rankFor = (points: number) => RANKS.find((r) => points >= r.min)!;

export const shareText = (label: string, os: Outcome[]) => {
  const pts = total(os);
  return `Mattillion — ${label}\n🦐 ${pts} points · ${metres(pts)} · ${rankFor(pts).title}\n${os.map((o) => TIERS[o.tier].square).join("")}`;
};

/** Real ocean zones, for the depth gauge. */
export const zoneFor = (m: number) =>
  m < 200 ? "Sunlight Zone" : m < 1000 ? "Twilight Zone" : m < 4000 ? "Midnight Zone" : m < 6000 ? "Abyssal Zone" : "Hadal Zone";
