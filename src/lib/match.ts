// Answer matching: normalization, the per-prompt index, and typo/partial matching with anti-exploit guardrails.
// Every rule and threshold is explained in docs/MATCHING_DESIGN.md; game.test.ts holds the James test and golden set.
import type { Answer, Prompt, Tier, Tiered } from "../data/prompts.ts";
import { getList, hasCommon, isCommon } from "./lists.ts";

export const POINTS: Record<Tier, number> = { miss: 0, plankton: 10, "too-clever": 15, schooler: 30, rare: 60, "deep-cut": 85, "one-in-a-krillion": 100 };
const TIER_ORDER: Tier[] = ["plankton", "too-clever", "schooler", "rare", "deep-cut", "one-in-a-krillion", "miss"];

// ── normalization (identical for answers, aliases and input) ────────────────
const LETTERS: Record<string, string> = { æ: "ae", œ: "oe", ø: "o", ł: "l", ß: "ss", đ: "d", ð: "d", þ: "th", ı: "i", ħ: "h" };
const UNITS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS: Record<string, string> = { first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th" };
// Roman numerals II–XX, only after another word ("Jarvan IV", "Elizabeth II"), never alone ("Malcolm X", "Xi Jinping" stay words).
const ROMAN = Object.fromEntries("ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx".split(" ").map((r, i) => [r, String(i + 2)]).filter(([r]) => r.length > 1));

/** One spelling for words people write both ways: "Dr. Strange" = "Doctor Strange", "St. Louis" = "Saint Louis". */
const SAME: Record<string, string> = { doctor: "dr", mister: "mr", saint: "st" };

/** Every word numbers() changes: most names have none, and skipping them matters on a 225k-name list. */
const SPECIAL = new Set([...UNITS, ...Object.keys(TENS), ...Object.keys(ORDINALS), ...Object.keys(ROMAN), ...Object.keys(SAME), "v"]);

function numbers(w: string[]): string[] {
  if (!w.some((t) => SPECIAL.has(t))) return w;
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const t = w[i];
    const unit = UNITS.indexOf(t);
    if (Object.hasOwn(TENS, t)) { // not `in`: every object has a "constructor"
      const next = UNITS.indexOf(w[i + 1] ?? "");
      out.push(String(TENS[t] + (next > 0 && next < 10 ? (i++, next) : 0)));
    } else if (unit >= 0) out.push(String(unit));
    else if (Object.hasOwn(ORDINALS, t)) out.push(ORDINALS[t]);
    else if (i > 0 && Object.hasOwn(ROMAN, t)) out.push(ROMAN[t]);
    else if (i > 0 && t === "v" && i === w.length - 1) out.push("5");
    else if (Object.hasOwn(SAME, t)) out.push(SAME[t]); // "GTA V", "Civilization V" (X stays: "Malcolm X")
    else out.push(t);
  }
  return out;
}

const PLAIN = /^[a-z0-9]+(?: [a-z0-9]+)*$/;
/** norm() before number words turn into digits: "Dark Zero" is still the word that sits inside "DarkZero". */
function words(s: string): string[] {
  const plain = /^[\x00-\x7f]*$/.test(s) ? s.toLowerCase() : s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[æœøłßđðþıħ]/g, (c) => LETTERS[c]);
  // Most names are plain words already: skipping the clean-up halves the index build on the 225k-game list.
  const t = PLAIN.test(plain) ? plain : plain
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/(\d)\.(\d)/g, "$1 point $2") // decimals stay decimals: "Set 1.5" isn't "Set 15"
    .replace(/['’‘`´ʻ.]/g, "") // apostrophes and dots join: Kai'Sa = Kaisa, A.J. = AJ, Dr. Mundo = Dr Mundo
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  let w = t ? t.split(" ") : []; // the "a" of "A. J. Burnett" isn't an article
  if (w.length > 1 && /^(the|a|an)$/.test(w[0]) && !(w[0] === "a" && w[1].length === 1)) w = w.slice(1);
  return w;
}
const split = (s: string) => numbers(words(s));
/** Normalised words: case, accents, punctuation, a leading "the/a/an", number words and II–XX don't matter. */
export const norm = (s: string) => split(s).join(" ");
/** Letters only, number words left as words ("zerohour"), or "" when there is no number word in it. */
const spelled = (s: string) => {
  const w = words(s);
  return w.length > 1 && w.some((t) => UNITS.includes(t) || Object.hasOwn(TENS, t) || Object.hasOwn(ORDINALS, t)) ? w.join("") : "";
};
/** Comparison key: like norm(), and spaces don't matter either. */
export const key = (s: string) => split(s).join("");

/**
 * Light English plural folding: apples → apple, cherries → cherry, boxes → box. A plural typed for a singular answer
 * always counts ("Posters" = Poster); a singular for a plural answer only on `nouns` prompts and team nicknames
 * ("Burger" = Burgers, "Rocket" = Rockets), never for names ("Edward" ≠ Edwards, "yellow" ≠ YellowS).
 */
const stem = (w: string) =>
  w.length < 4 || w.charCodeAt(w.length - 1) !== 115 /* s */ ? w : /ies$/.test(w) ? w.slice(0, -3) + "y" : /(ss|sh|ch|x|z|o)es$/.test(w) ? w.slice(0, -2) : /[^su]s$/.test(w) ? w.slice(0, -1) : w;
const stemKey = (s: string) => norm(s).split(" ").map(stem).join("");
/** stemKey() of words that are normalised already (`k`: the same words glued together, the usual answer); only a leading article or a number word would change on a second pass. */
const stemWords = (w: string[], k: string) => w.every((t) => t.charCodeAt(t.length - 1) !== 115 && t !== "the" && t !== "a" && t !== "an" && !SPECIAL.has(t)) ? k : (/^(the|a|an)$/.test(w[0]) || w.some((t) => SPECIAL.has(t)) ? stemKey(w.join(" ")) : w.map(stem).join(""));
const NOT_PLURAL = new Set(["frances"]);
/** Hand-written answers are often phrases: "attacked a vending machine" is "Attacked the vending machine". Needs two real words. */
const FILLER = /^(the|a|an|his|her|their|my|he|she|they|got|gets|was|is|to)$/;
const bareKey = (s: string) => {
  const w = norm(s).split(" ").filter((t) => !FILLER.test(t));
  return w.length > 1 ? w.map((t) => (t === "into" ? "in" : stem(t))).join("") : "";
};

/** Damerau-Levenshtein distance (optimal string alignment): a swap of two neighbouring letters is one typo. Stops early past `max`. */
export function distance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      low = Math.min(low, d);
    }
    if (low > max) return max + 1;
    [prev2, prev] = [prev, cur];
  }
  return prev[b.length];
}

/** Typos forgiven, by length: none up to 4 letters, 1 up to 8, 2 from 9 on. */
export const budget = (n: number) => (n <= 4 ? 0 : n <= 8 ? 1 : 2);

// ── the per-prompt index ─────────────────────────────────────────────────────
/** How an input matched: hand answer text, hand alias, generated-list name, generated short form, plural, typo, or part of a name. */
export type How = "exact" | "alias" | "list" | "listAlias" | "stem" | "fuzzy" | "partial" | "nick";
interface Entry {
  a: Answer;
  k: string;
  w: string[];
  how: How;
  /** Exact-only: a deep-cut (Team Wipe) name in a huge list (every Steam game). Typo and part-of-name matching skip it. */
  x?: boolean;
  /** From a list's `exact` names: counts typed in full only, no title drop either ("Pikachu" isn't Gigantamax Pikachu). */
  only?: boolean;
  /** A nickname from the prompt's listAliases, not a name of its own. */
  short?: boolean;
  /** Its own words fold ("Posters"): folding what was typed never leads straight to it. */
  folds?: boolean;
}
interface Index {
  exact: Map<string, Entry>;
  /** Names with a number word, letters only: "zerohour" is "Zero Hour", which is "0 hour" everywhere else. */
  spelt: Map<string, Entry>;
  /** Folded words → the entry they came from, only where folding changed something (stemmed() looks up the rest in `exact`). */
  stems: Map<string, Entry | null>; bare: Map<string, Entry | null>;
  byFirst: Map<string, Entry[]>;
  /** Entries that typo, part-of-name and nickname matching look at (everything but the exact-only ones). */
  loose: Entry[];
  /** Loose entries by each word in them: part-of-a-name checks only look at names that hold the word. */
  byWord: Map<string, Entry[]>;
  /** How many answers there are, traps and capped short forms included, and every answer that scores, once. */
  size: number; valid: Answer[];
}

/** Lists their source sorts by fame without cutting a head (scripts/sources/f1.mjs). */
const BEST_KNOWN_FIRST = new Set(["FERRARI_F1_DRIVERS", "F1_WINNERS_NO_TITLE", "F1_PODIUM_NO_WIN", "F1_GONE_TEAMS", "F1_ENGINES", "F1_FAMILIES"]);
/** Mostly A-Z: the source has no idea which of these are famous. */
const alphabetical = (l: string[]) => l.length > 5 && l.slice(1).filter((x, i) => l[i].toLowerCase() <= x.toLowerCase()).length / (l.length - 1) > 0.8;
/**
 * From which place in its generated list an answer is a Team Wipe; the ones before it are Headshots at most.
 * Ranked list: past the better-known half (past about 500 names in a list of 1,000, 2,000 in the biggest).
 * Unranked list (a wiki's A-Z category): nothing says those names are rare, so none of them is.
 * Up to 60 names every tier was looked at by hand, and lol-champion's tiers are James's: those stay as they are.
 */
function wipeFrom(p: Prompt, list: Tiered): number {
  const tail = list["deep-cut"] ?? [], n = TIER_ORDER.reduce((s, t) => s + (list[t]?.length ?? 0), 0);
  if (n <= 60 || p.id === "lol-champion") return 0;
  if ((list.schooler?.length || list.rare?.length || BEST_KNOWN_FIRST.has(p.alsoValid!)) && !alphabetical(tail.slice(0, 40))) return Math.min(n / 2, 8 * n ** 0.6, 2000);
  return n > 2 * p.answers.filter((a) => a.points && a.tier !== "deep-cut").length ? Infinity : 0;
}

const built = new Map<Prompt, { list?: Tiered; common: boolean; ix: Index }>();
const NO_WORDS: string[] = [];

/** The prompt's index: made once, in one go. The game builds it in slices before the round (prepare() in lists-browser.ts). */
export function index(p: Prompt): Index {
  const steps = indexing(p);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Builds the index a little at a time: 225k games take a phone seconds, and every `yield` is a chance to draw a frame. */
export function* indexing(p: Prompt): Generator<undefined, Index> {
  const list = getList(p.alsoValid), common = hasCommon();
  const hit = built.get(p);
  if (hit && hit.list === list && hit.common === common) return hit.ix; // built before its list or the common words came in: build again
  let steps = 0;
  const pause = () => !(++steps & 63);
  /** The entries there are now: not the short forms the loop adds itself. */
  function* sofar() {
    let left = exact.size;
    for (const e of exact.values()) if (left-- > 0) yield e; else return;
  }
  const exact = new Map<string, Entry>(), spelt = new Map<string, Entry>();
  // ponytail: past 10k names (225k games, 17k swimmers) an obscure name only matches exactly; typo-fixing would always find *some* game
  // ("Sonos" → "Sono") and scanning them all is too slow. The famous head keeps typo and partial matching.
  const huge = !!list && TIER_ORDER.reduce((n, t) => n + ((list[t] as string[] | undefined)?.length ?? 0), 0) > 10_000;
  const add = (s: string, a: Answer, how: How, w = split(s), k = w.join("")) => {
    if (!k || exact.has(k)) return;
    const e: Entry = { a, k, w, how };
    if (huge && how !== "exact" && how !== "alias" && a.tier === "deep-cut") e.x = true;
    exact.set(k, e);
    const sp = /\d/.test(k) && !/\d/.test(s) ? spelled(s) : "";
    if (sp && !spelt.has(sp)) spelt.set(sp, e);
  };
  for (const a of p.answers) [a.text, ...(a.aliases ?? [])].forEach((s, i) => add(s, a, i ? "alias" : "exact"));
  /** The answer with this name: not one that only counts typed in full, and no short form. */
  const byName = (full: string): Answer | undefined => {
    const e = exact.get(key(full));
    return e && !e.only && !e.short && e.how !== "listAlias" ? e.a : undefined;
  };
  /** A Headshot or less that isn't in its list's famous head: a bare title or a short form of it needs more care. */
  const obscure = new Set<Answer>();
  let size = p.answers.length;
  if (list) {
    const wipe = wipeFrom(p, list);
    let place = 0;
    for (const t of TIER_ORDER)
      for (const text of (list[t] ?? []) as string[]) {
        if (pause()) yield;
        const w = split(text), k = w.join("");
        place++;
        if (k && !exact.has(k)) {
          const tier: Tier = !p.headByHand && t !== "deep-cut" ? t : place > wipe ? "deep-cut" : "rare";
          const a = { text, tier, points: POINTS[tier] };
          if ((p.headByHand || t === "deep-cut") && tier !== "deep-cut") obscure.add(a);
          size++;
          add(text, a, "list", w, k);
        }
      }
    for (const text of list.exact ?? []) {
      if (pause()) yield;
      const w = split(text), k = w.join("");
      const tier = isCommon(k) ? "schooler" : wipe === Infinity && !p.live ? "rare" : "deep-cut"; // a show called "Bob" is real, but no brag
      if (k && !exact.has(k)) size++, exact.set(k, { a: { text, tier, points: POINTS[tier] }, k, w, how: "list", x: true, only: true });
    }
  }
  // Short forms → full names. Hand-written ones first, so they beat generated ones.
  for (const [short, full] of Object.entries(p.listAliases ?? {})) {
    const a = byName(full), w = split(short), k = w.join("");
    if (a && k && !exact.has(k)) add(short, a, "alias", w, k), (exact.get(k)!.short = true);
  }
  for (const [short, full] of Object.entries(list?.aliases ?? {})) {
    if (pause()) yield;
    const a = byName(full);
    // A generated surname that's also a common word ("Paul", "House") only points at a famous entry (Final Blow or better).
    const w = split(short), k = w.join(""), generic = isCommon(k) || /^\d+(st|nd|rd|th)?$/.test(k); // "Six" is "6" and "first" is "1st" by now
    if (a && (list?.shortForms === "nicknames" || !generic || a.points <= POINTS.schooler)) add(short, a, "listAlias", w, k);
    // A cast's common first name ("Val" = Val Johnson) counts, but as a Final Blow: typing "Gary" everywhere mustn't pay.
    // Same for a player list's everyday-word surnames and nicknames ("Price", "Smith", "Bread"): real, but a Final Blow at most.
    else if (a && (list?.shortForms === "names" || list?.shortForms === "surnames")) size++, add(short, { ...a, tier: "schooler", points: POINTS.schooler }, "listAlias", w, k);
  }
  // Subtitled names: "Captain Toad: Treasure Tracker" is also "Captain Toad" and "Treasure Tracker". Existing names keep
  // their key, and the most popular of several "WarioWare: …" games gets the bare title (entries are in tier order).
  // Counted once up front: rescanning every entry per title took over a minute on the 225k-game list (a frozen phone).
  const prefixes = new Map<string, number>();
  for (const { a: { text } } of exact.values()) {
    if (pause()) yield;
    for (let i = text.indexOf(":"); i > 0; i = text.indexOf(":", i + 1)) prefixes.set(text.slice(0, i), (prefixes.get(text.slice(0, i)) ?? 0) + 1);
  }
  const series_: Record<string, number> = {};
  for (const e of sofar()) {
    if (pause()) yield;
    const m = e.how === "alias" || e.how === "listAlias" ? null : e.a.text.match(/^(.+?)\s*(?::|\s[–—-]\s)\s*(.+)$/);
    if (!m) continue;
    const [main, sub] = [m[1], m[2]].map((s) => norm(s).split(" "));
    // The bare title only for a famous entry or a series ("Breaking Bad: Original Minisodes" isn't "Breaking Bad").
    const series = (series_[key(m[1])] ??= prefixes.get(m[1]) ?? 0) > 1;
    const known = e.a.points <= POINTS.rare && !obscure.has(e.a);
    if ((known || series) && (main.length > 1 || !isCommon(key(m[1])) || known) && key(m[1]).length >= 4 && !/^\d+$/.test(key(m[1])))
      // One everyday word ("Order", "Cities") is a real bare title, but pays a Final Blow at most, like a cast's common first names.
      add(m[1], isCommon(key(m[1])) && e.a.points > POINTS.schooler ? { ...e.a, tier: "schooler", points: POINTS.schooler } : e.a, "listAlias");
    if (sub.length > 1 && !isCommon(key(m[2])) && !/\b(edition|version|game|card game|board game|remaster(ed)?|collection|trilogy|deluxe|complete|anthology|mobile|season|part)\b/i.test(m[2]))
      add(m[2], e.a, "listAlias");
  }

  // A leading title drops: "Sir Roland" is "Roland", "Queen Nai" is "Nai" (never to a common word: "Stone" ≠ Dr. Stone).
  for (const e of sofar()) {
    if (pause()) yield;
    if (e.how === "alias" || e.how === "listAlias" || e.only || e.w.length < 2) continue;
    const d = TITLE.test(e.w.slice(0, 2).join(" ")) && e.w.length > 2 ? 2 : TITLE.test(e.w[0]) ? 1 : 0;
    const rest = e.w.slice(d).join(" ");
    if (d && key(rest).length >= 3 && !/^(\d+|of|the|and|who|what|in|on|at|to|for)( |$)/.test(rest) && !isCommon(key(rest))) add(rest, e.a, "listAlias"); // "Robot" isn't Mr. Robot
  }

  // Other names of the exact-only entries ("Steven Rogers" for an obscure Rogers): typed in full only, and last, so they never take another answer's key.
  if (list?.exact?.length)
    for (const [short, full] of Object.entries(list.aliases ?? {})) {
      if (pause()) yield;
      const e = exact.get(key(full)), w = split(short), k = w.join("");
      if (e?.only && k.length >= 3 && !exact.has(k) && !isCommon(k) && !/^\d+(st|nd|rd|th)?$/.test(k)) exact.set(k, { ...e, k, w, how: "listAlias" });
    }

  const loose: Entry[] = [], valid: Answer[] = [], stems = new Map<string, Entry | null>(), hand = new Set(p.answers);
  for (const e of exact.values()) {
    if (pause()) yield;
    if (!e.x) loose.push(e);
    if (e.a.tier !== "miss" && (e.how === "list" || hand.delete(e.a))) valid.push(e.a); // short forms are names of answers that are in here already
    const s = stemWords(e.w, e.k);
    if (s === e.k) continue;
    e.folds = true;
    const other = stems.get(s);
    stems.set(s, other === undefined || other?.a === e.a ? e : null); // two different answers → ambiguous, never used
  }
  for (const [s, e] of stems) {
    if (pause()) yield;
    const same = exact.get(s); // "Poster" next to "Posters"
    if (e && same && !same.folds && same.a !== e.a) stems.set(s, null);
  }
  const byFirst = new Map<string, Entry[]>(), byWord = new Map<string, Entry[]>();
  for (const e of loose) {
    if (pause()) yield;
    for (const w of new Set(e.w)) {
      const l = byWord.get(w);
      if (l) l.push(e);
      else byWord.set(w, [e]);
    }
    const b = byFirst.get(e.k[0]);
    if (b) b.push(e);
    else byFirst.set(e.k[0], [e]);
  }
  const bare = new Map<string, Entry | null>();
  if (!list)
    for (const a of p.answers)
      for (const t of [a.text, ...(a.aliases ?? [])]) {
        const b = bareKey(t), other = bare.get(b);
        if (b) bare.set(b, other === undefined || other?.a === a ? { a, k: key(t), w: norm(t).split(" "), how: "alias" } : null);
      }
  for (const e of exact.values()) {
    if (pause()) yield;
    if (e.x) e.w = NO_WORDS; // only the loose ones are ever compared word by word: a big list needs a third less memory
  }
  const ix = { exact, spelt, stems, bare, byFirst, loose, byWord, size, valid };
  built.set(p, { list, common, ix });
  return ix;
}

// ── matching ─────────────────────────────────────────────────────────────────
export type Match =
  | { kind: "hit"; a: Answer; how: How; dist?: number; long?: boolean }
  | { kind: "ambiguous"; options: Answer[] }
  | { kind: "none" };

/** Same letters, one neighbouring pair swapped ("teh" / "the"): forgiven inside a longer name even on short words. */
const swapped = (a: string, b: string) => a.length === b.length && a.length >= 3 && [...a].sort().join() === [...b].sort().join();
const digits = (k: string) => (k.match(/\d+/g) ?? []).join(",");

/** NHL players one letter away from another NHL player: typed in full, that's who was meant, not a typo of the other one. */
const REAL = new Set(["justin faulk", "tom sestito", "tim sestito", "don maloney", "dan maloney", "don blackburn", "dan blackburn",
  "rob flockhart", "ron flockhart", "rik wilson"]);

/**
 * "Alec Manoah" is Alek Manoah and "Effiel Tower" the Eiffel Tower: when every other word is right, and one of those is a
 * real name-sized word, the last word may have one typo even in 3 or 4 letters, or two when it's the right letters in the
 * wrong order. Not two of any kind: that made Darryl Sittler a Darryl Sutter and Michael Bunting a Michael Benning.
 * Never the first letter, never a number, and a real word typed on purpose only next to a name that isn't one
 * ("Alec" beside "Manoah" is a typo, "Ford" beside "James" is another man).
 */
function oddWord(want: string[], got: string[]): number {
  if (REAL.has(got.join(" "))) return 99;
  const off = want.flatMap((w, i) => (w === got[i] ? [] : [i]));
  const sure = want.filter((w, i) => i !== off[0] && w.length >= 5);
  if (off.length !== 1 || !sure.length) return 99;
  const w = want[off[0]], g = got[off[0]];
  if (w[0] !== g[0] || w.length < 3 || g.length < 3 || /\d/.test(w + g) || (isCommon(g) && sure.every(isCommon))) return 99;
  const d = distance(w, g, 2);
  return d === 1 || (d === 2 && w.length >= 6 && swapped(w, g)) ? d : 99;
}

/** Best typo match. Same first letter, same numbers, per-word budgets, and a unique winner, or nothing. */
function fuzzy(ix: Index, ik: string, iw: string[]): Match {
  if (ik.length < 5 || isCommon(ik)) return { kind: "none" }; // a real word typed on purpose is never "corrected" into another
  const best = new Map<Answer, { d: number; e: Entry }>();
  const want = digits(ik);
  for (const e of ix.byFirst.get(ik[0]) ?? []) {
    const max = budget(e.k.length);
    if (!max || Math.abs(e.k.length - ik.length) > max || digits(e.k) !== want) continue;
    let d: number;
    if (e.w.length === iw.length && iw.length > 1) {
      // word by word, so a shared common word can't carry the match ("James Ford" is not "James Bond")
      d = 0;
      for (let i = 0; i < iw.length && d <= max; i++) {
        const di = distance(e.w[i], iw[i], budget(e.w[i].length));
        d += di > budget(e.w[i].length) && !(di === 1 && swapped(e.w[i], iw[i])) ? 99 : di;
      }
      if (d > max) d = oddWord(e.w, iw);
    } else d = distance(e.k, ik, max);
    if (e.w.length !== iw.length && d > 1) continue; // a missing/extra space plus at most one letter
    if (d > max) continue;
    const cur = best.get(e.a);
    if (!cur || d < cur.d) best.set(e.a, { d, e });
  }
  if (!best.size) return { kind: "none" };
  const min = Math.min(...[...best.values()].map((b) => b.d));
  const top = [...best].filter(([, b]) => b.d === min);
  if (top.length > 1) return { kind: "ambiguous", options: top.map(([a]) => a) };
  const [a, { d, e }] = top[0];
  return { kind: "hit", a, how: "fuzzy", dist: d, long: e.k.length >= 9 };
}

/**
 * Part of a listed name counts when it's at least half of it: "Bronze Dragon" → "Adult Bronze Dragon",
 * "Brannstrom" → "Erik Brannstrom". Never a common word on its own ("James", "Dragon"), never just a number away
 * ("Set" ≠ "Set 13"). One word must point at exactly one answer; a longer phrase picks the commonest family member
 * when it's at least half of every name it's part of ("Bronze Dragon"), else it's ambiguous ("New York": Rangers, Islanders).
 */
function partial(ix: Index, ik: string, iw: string[]): Match {
  if (ik.length < 4 || (iw.length === 1 && (ik.length < 5 || isCommon(ik)))) return { kind: "none" };
  const found = new Map<Answer, Entry>();
  const all = new Set<Answer>(); // every answer containing the phrase, even ones it's too short to pick
  for (const e of ix.byWord.get(iw[0]) ?? []) {
    if (e.w.length <= iw.length) continue;
    const at = e.w.findIndex((_, i) => iw.every((x, j) => e.w[i + j] === x));
    if (at < 0) continue;
    if ([...e.w.slice(0, at), ...e.w.slice(at + iw.length)].some((x) => /\d/.test(x))) continue;
    all.add(e.a);
    if (ik.length * 2 < e.k.length) continue;
    const cur = found.get(e.a);
    if (!cur || e.k.length < cur.k.length) found.set(e.a, e);
  }
  if (!found.size) return { kind: "none" };
  const options = [...all];
  if ((iw.length === 1 || all.size > found.size) && options.length > 1) return { kind: "ambiguous", options };
  const a = [...found].sort(([a1, e1], [a2, e2]) => e1.k.length - e2.k.length || a1.points - a2.points)[0][0];
  return { kind: "hit", a, how: "partial" };
}

// Short and long forms of one first name. Prefixes ("Alex" = Alexander/Alexei, "Matt" = Matthew) need no entry.
const NICKS: Record<string, string> = { mike: "michael", bill: "william", billy: "william", will: "william", bob: "robert",
  bobby: "robert", rob: "robert", jim: "james", jimmy: "james", ollie: "oliver", tony: "anthony", andy: "andrew",
  dick: "richard", rick: "richard", ted: "edward", eddie: "edward", sasha: "alexander", kate: "katherine", liz: "elizabeth",
  danny: "daniel", joe: "joseph", joey: "joseph", jake: "jacob", zach: "zachary", zack: "zachary", johnny: "john", steve: "steven" };
const sameFirst = (a: string, b: string) => {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s !== l && ((s.length >= 3 && l.startsWith(s)) || NICKS[s] === l || NICKS[l] === s);
};
/** "Alex Albon" → Alexander Albon, "Alexei Kovalev" → Alex Kovalev: the same name with a short or long first name. */
function nick(ix: Index, iw: string[]): Match {
  if (iw.length < 2) return { kind: "none" };
  const found = new Set<Answer>();
  for (const e of ix.byWord.get(iw[1]) ?? [])
    if (e.w.length === iw.length && iw.every((x, i) => (i ? x === e.w[i] : sameFirst(x, e.w[0])))) found.add(e.a);
  if (found.size > 1) return { kind: "ambiguous", options: [...found] };
  return found.size ? { kind: "hit", a: [...found][0], how: "nick" } : { kind: "none" };
}

const SURE: How[] = ["exact", "alias", "list", "listAlias", "stem"];
// Only titles and forms: any other word in front makes a different real thing ("Matthew Tkachuk", "Texas Rangers",
// "Utada Hikaru", "Old Spice": the golden set caught 14 of those when any 2 words counted).
const TITLE = /^(princess|prince|fire lord|lord|lady|king|queen|uncle|aunt|auntie|avatar|general|admiral|commander|captain|colonel|lieutenant|sergeant|officer|detective|agent|chief|master|professor|doctor|dr|mr|mrs|ms|miss|sir|dame|saint|st|father|mother|brother|sister|grandpa|grandma|coach|principal|president|senator|sheriff|emperor|empress|mega|shiny|alolan|galarian|hisuian|paldean|gigantamax)$/;
/** On prompts about everyday things (`nouns`), a word for how the thing looks or how old it is changes nothing:
 *  "antique mirror" is a mirror and "fake plant" a plant. Never a colour, a food word or a brand: those make other things. */
const LOOKS = /^(antique|vintage|retro|old|wooden|wood|metal|framed|decorative|fake|faux|signed|autographed|custom|homemade|big|large|giant|huge|small|little|tiny|mini|spare|extra)$/;
const GAME = / (?:(?:video|card|board|party|drinking|racing) )?game$/;
/**
 * "Princess Azula", "Uncle Iroh", "Fire Lord Ozai", "Mega Charizard": a title or form IN FRONT of an answer counts.
 * The name has to come last, so "Zuko's uncle" is no Zuko (James: you need to know his name). `sure`: the rest must
 * match without a typo fix.
 */
function lead(p: Prompt, input: string, sure: boolean): Match | undefined {
  const w = norm(input).split(" ");
  for (let d = 1; d <= 2 && d < w.length; d++) {
    const head = w.slice(0, d).join(" ");
    const looks = !!p.nouns && w.slice(0, d).every((x) => LOOKS.test(x));
    if (!TITLE.test(head) && !looks) continue;
    const h = match(p, head, false);
    if (h.kind === "hit" && h.a.tier !== "miss" && SURE.includes(h.how)) return;
    const r = match(p, w.slice(d).join(" "), false);
    if (r.kind === "hit" && (sure || looks ? SURE.includes(r.how) : r.how !== "partial")) return r;
  }
}

/** The entry whose words fold to this ("apple" for "Apples"), if they all belong to one answer. */
const stemmed = (ix: Index, sk: string) => {
  if (ix.stems.has(sk)) return ix.stems.get(sk);
  const e = ix.exact.get(sk);
  return e && !e.folds ? e : undefined;
};

export function match(p: Prompt, input: string, extra = true): Match {
  const ix = index(p);
  const k = key(input);
  if (!k) return { kind: "none" };
  // "Dark Zero" = "DarkZero" and "zerohour" = "Zero Hour": a number word glued to its neighbour is the same name.
  const e = ix.exact.get(k) ?? ix.spelt.get(k) ?? ix.exact.get(spelled(input));
  if (e) return { kind: "hit", a: e.a, how: e.how };
  const l = extra ? lead(p, input, true) : undefined;
  if (l) return l;
  const iw = norm(input).split(" ");
  const sk = stemKey(input);
  const s = stemmed(ix, sk);
  // ponytail: names that only look like plurals ("Frances" isn't two Frances); add one here if the James test finds it
  if (s && !NOT_PLURAL.has(k) && (sk !== k || p.nouns || getList(p.alsoValid)?.shortForms === "nicknames")) return { kind: "hit", a: s.a, how: "stem" };
  const b = ix.bare.get(bareKey(input));
  if (b) return { kind: "hit", a: b.a, how: "alias" };
  // An exact word of exactly one name ("Rallo" → Rallo Tubbs) beats a typo guess at some other name.
  const pa = partial(ix, k, iw);
  if (pa.kind === "hit") return pa;
  const ni = nick(ix, iw);
  if (ni.kind !== "none") return ni;
  const f = fuzzy(ix, k, iw);
  if (f.kind !== "none") return f;
  // "Twister game" on a prompt that asks for a game is Twister. Exact forms only, and never on the 225k-game list, where
  // some game is always called that.
  if (extra && ix.size < 10_000 && /\bgames?\b/i.test(p.prompt) && GAME.test(norm(input))) {
    const g = match(p, norm(input).replace(GAME, ""), false);
    if (g.kind === "hit" && SURE.includes(g.how)) return g;
  }
  // Last resort, after a typo fix of the whole thing failed: extra words + a typo ("Princess Azulla").
  const l2 = extra && lead(p, input, false);
  if (l2) return l2;
  // One word typed as two ("Watch Tower" for Watchtower North/South) is still that word: same rules as typing it whole.
  return pa.kind === "none" && iw.length === 2 ? partial(ix, k, [k]) : pa;
}

/** Every valid (non-trap) answer once, for the recap. A capped short form ("Price" pays a Final Blow) is a cheaper copy of its answer: left out. */
export const validAnswers = (p: Prompt): Answer[] => index(p).valid;

/** The answers with this key somewhere in a name or nickname, for the recap's search. */
export function search(p: Prompt, k: string): Set<Answer> {
  const found = new Set<Answer>();
  for (const e of index(p).exact.values()) if (e.k.includes(k)) found.add(e.a);
  return found;
}
