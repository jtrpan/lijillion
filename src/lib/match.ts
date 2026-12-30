// Answer matching: normalization, the per-prompt index, and typo/partial matching with anti-exploit guardrails.
// Every rule and threshold is explained in docs/MATCHING_DESIGN.md; game.test.ts holds the James test and golden set.
import type { Answer, Prompt, Tier, Tiered } from "../data/prompts.ts";
import { getWorks, getList, makeView, hasCommon, isCommon, isCommonFirst, isFirstName, isGeneric, isName } from "./lists.ts";
import { indexWorks, matchWork, type Titles } from "./works.ts";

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
  let w = t ? t.split(" ") : []; // the "a" of "A. J. Burnett" isn't an article, and neither is A-Rod's
  if (w.length > 1 && /^(the|a|an)$/.test(w[0]) && !(w[0] === "a" && (w[1].length === 1 || /^\W*a-/i.test(s)))) w = w.slice(1);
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
/** What its answers are the names of. F1 drivers go by the last name, so there only the first names are special: everything else is as on any other prompt. */
const kind = (p: Prompt) => (p.names === "drivers" ? undefined : p.names);
/** Names have no plural: "Edwards" isn't two Edwards, and "bonos" no two Bonos. A well-known title may be typed with an s too many. */
const plurals = (p: Prompt, a: Answer) => !kind(p) || (p.names === "titles" && a.points <= POINTS.schooler);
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
export interface Entry {
  a: Answer;
  k: string;
  w: string[];
  how: How;
  /** As it's written: what autocorrect puts in the box. */
  s: string;
  /** A last name: the people who have it, one answer each, the lowest-scoring first. */
  who?: Answer[];
  /** A last name that's too common to count alone ("Smith"). Only here so a misspelling of it gets the same answer as the name. */
  generic?: boolean;
  /** A hand-written misspelling of one of those ("Mathews"): it goes the way the right spelling goes. */
  typo?: boolean;
  /** Exact-only: a deep-cut (Team Wipe) name in a huge list (every Steam game). Typo and part-of-name matching skip it. */
  x?: boolean;
  /** From a list's `exact` names: counts typed in full only, no title drop either ("Pikachu" isn't Gigantamax Pikachu). */
  only?: boolean;
  /** A nickname from the prompt's listAliases, not a name of its own. */
  short?: boolean;
  /** Its own words fold ("Posters"): folding what was typed never leads straight to it. */
  folds?: boolean;
}
export interface Index {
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
  /** On a prompt that asks for people or characters: their last names. */
  last: Set<string>;
  /** How many answers there are, traps included, and every answer that scores, once. */
  size: number; valid: Answer[];
  /** Artists and podcasts that go by an everyday word or a first name ("Rush", "Serial"): they count as "Rush band" and "Serial podcast". */
  tailed: Map<string, Answer>;
  /** On a prompt for songs or albums (works.ts), which goes by titles and artists instead of the rest. */
  titles?: Titles;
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

/** Bare titles of games past this place on their list (Steam's own list, below every game Wikidata knows) are "Chair" and "James": real, but anybody could guess them. */
const KNOWN_TITLES = 43_000;

const PARTICLE = /^(van|von|der|den|de|del|della|da|di|du|la|le|st|el|al|ter|ten|mac)$/;
/** The last name in a full name, with and without its "van" ("van Riemsdyk", "Riemsdyk"); none in a band, a title or a single name. */
export function lastNames(text: string): string[] {
  const t = text.replace(/\s*\(.*?\)/g, "").replace(/,? (Jr|Sr|II|III|IV)\.?$/, "").split(" ");
  const last = t.at(-1)!;
  if (t.length < 2 || /[&\d":/]/.test(text) || t.some((x) => /^(the|and|of|with)$/i.test(x)) || !/^\p{L}/u.test(last) || (/^\p{Ll}/u.test(last) && !/^\p{Ll}\p{Lu}/u.test(last))) return [];
  const from = t.findIndex((x, i) => i > 0 && i < t.length - 1 && PARTICLE.test(norm(x)));
  return from > 0 ? [t.slice(from).join(" "), last] : [last];
}

/** One answer for each person: "Alex Ovechkin" and "Alexander Ovechkin" are one man, and so are a player and his Jr. as far as a last name goes. The lowest-scoring first; on equal points the one the list has first, which is the best known. */
function onePerPerson(who: Answer[]): Answer[] {
  const out: Answer[] = [], name = (a: Answer) => norm(a.text).split(" ")[0];
  /** One first name in two spellings: "Vitaly" and "Vitalii". */
  const same = (a: string, b: string) => a === b || sameFirst(a, b) || (a[0] === b[0] && Math.min(a.length, b.length) >= 6 && distance(a, b, 2) <= 2);
  for (const a of [...who].sort((a, b) => Number(!a.points) - Number(!b.points) || a.points - b.points)) if (!out.some((b) => same(name(a), name(b)))) out.push(a);
  return out;
}

const built = new Map<Prompt, { list?: object; common: boolean; ix: Index }>();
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
  yield* makeView(p.alsoValid);
  const list = getList(p.alsoValid), works = getWorks(p.alsoValid), common = hasCommon();
  const hit = built.get(p);
  if (hit && hit.list === (works ?? list) && hit.common === common) return hit.ix; // built before its list or the common words came in: build again
  if (works) {
    const ix = yield* indexWorks(p, works);
    built.set(p, { list: works, common, ix });
    return ix;
  }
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
    const e: Entry = { a, k, w, how, s };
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
  // On a prompt that asks for people, characters or titles (`names`), a word that's too easy to guess ("James", "Smith", "Bishop") only counts
  // when somebody well-known goes by it: James's rule, docs/MATCHING_DESIGN.md. Hand-written nicknames do ("Rocket"), on a cast also first names.
  const alone = new Set([...(p.alone ?? []), ...(list?.alone ?? [])].map(key));
  /** Is this one word enough? `known`: the answer is one everybody knows. */
  const enough = (k: string, w: string[], known: boolean) => !kind(p) || w.length > 1 || alone.has(k) || known || (!isGeneric(k) && !TITLE.test(k) && !(list?.alone && (isFirstName(k) || /^\d{1,2}$/.test(k))) && (p.names === "titles" || !/^\d+$/.test(k)));
  /** A Headshot or less that isn't in its list's famous head: a bare title or a short form of it needs more care. */
  const obscure = new Set<Answer>(), tailed = new Map<string, Answer>();
  /** Too easy to guess alone ("May"): only the full name counts ("Hirokawa Mao"). */
  const refused = new Map<string, Answer>(), fullNamed = new Set<Answer>();
  let size = p.answers.length;
  if (list) {
    const wipe = wipeFrom(p, list);
    // A codename that's an everyday word ("Bishop", "Blade") counts from the best-known twentieth of a ranked list.
    const codenames = list.schooler?.length || list.rare?.length ? TIER_ORDER.reduce((n, t) => n + (list[t]?.length ?? 0), 0) / 20 : 0;
    let place = 0;
    for (const t of TIER_ORDER)
      for (const text of (list[t] ?? []) as string[]) {
        if (pause()) yield;
        const w = split(text), k = w.join("");
        place++;
        const head = t !== "deep-cut", known = p.names === "titles" ? place <= (list.known ?? KNOWN_TITLES) : head || (!isName(k) && (p.names === "people" || place <= codenames)); // a band called Rush, a Marvel hero called Bishop
        if (k && !exact.has(k) && enough(k, w, known)) {
          const tier: Tier = !p.headByHand && t !== "deep-cut" ? t : place > wipe ? "deep-cut" : "rare";
          const a = { text, tier, points: POINTS[tier] };
          if ((p.headByHand || t === "deep-cut") && tier !== "deep-cut") obscure.add(a);
          size++;
          add(text, a, "list", w, k);
        } else if (k && list.alone && !exact.has(k) && !tailed.has(k)) tailed.set(k, { text, tier: place > wipe ? "deep-cut" : "rare", points: POINTS[place > wipe ? "deep-cut" : "rare"] });
        else if (k && !list.alone && !exact.has(k) && !refused.has(k)) refused.set(k, { text, tier: place > wipe ? "deep-cut" : "rare", points: POINTS[place > wipe ? "deep-cut" : "rare"] });
      }
    for (const text of list.exact ?? []) {
      if (pause()) yield;
      const w = split(text), k = w.join("");
      const tier = isCommon(k) ? "schooler" : wipe === Infinity && !p.live ? "rare" : "deep-cut"; // a show called "Bob" is real, but no brag
      if (k && !exact.has(k) && enough(k, w, p.names !== "cast" && !isName(k))) size++, exact.set(k, { a: { text, tier, points: POINTS[tier] }, k, w, how: "list", s: text, x: true, only: true });
    }
  }
  // Short forms → full names. Hand-written ones first, so they beat generated ones.
  for (const [short, full] of Object.entries(p.listAliases ?? {})) {
    const a = byName(full) ?? (list?.alone && tailed.get(key(full))), w = split(short), k = w.join(""); // "V from BTS": "V" alone isn't enough
    if (a && k && !exact.has(k)) add(short, a, "alias", w, k), (exact.get(k)!.short = true);
  }
  for (const [short, full] of Object.entries(list?.aliases ?? {})) {
    if (pause()) yield;
    const a = byName(full) ?? (list?.alone && tailed.get(key(full)));
    const [, who, group] = (list?.alone && short.match(/^(.+) (?:of|from) (\p{Lu}.+)$/u)) || [];
    if (a && who) { // "Lisa of BLACKPINK" is Lisa, but BLACKPINK isn't
      for (const s of [short, `${who} from ${group}`, `${who} ${group}`, `${group} ${who}`]) if (!exact.has(key(s))) add(s, a, "listAlias"), (exact.get(key(s))!.x = true);
      continue;
    }
    const by = !a && refused.get(key(full)), whole = by && split(short);
    if (whole && whole.length > 1 && !TITLE.test(whole[0]) && !exact.has(whole.join(""))) {
      if (!fullNamed.has(by)) fullNamed.add(by), size++;
      add(short, by, "listAlias", whole), (exact.get(whole.join(""))!.x = true);
      continue;
    }
    // A generated short form that's also a common word ("Paul", "House") only points at a famous entry (Final Blow or better). It pays
    // what the full name pays, or it doesn't count: how an answer was typed never changes its points (James).
    const w = split(short), k = w.join(""), common = (!kind(p) && !list?.shortForms && isCommon(k)) || /^\d+(st|nd|rd|th)?$/.test(k); // "Six" is "6" and "first" is "1st" by now
    const known = a && a.points <= POINTS.schooler && (p.names !== "people" || (!isName(k) && !lastNames(a.text).some((l) => key(l) === k)));
    // "Darryl" is on Wikipedia's list of hockey nicknames, as Sidney Crosby's: a first name is no nickname.
    if (p.names === "people" && w.length === 1 && isFirstName(k)) continue;
    if (a && list?.alone && !exact.has(k) && !tailed.has(k) && !enough(k, w, false)) { tailed.set(k, a); continue; } // "DOOM": the rapper, if they say so
    if (a && (list?.shortForms === "nicknames" || !common || known) && enough(k, w, !!known)) add(short, a, "listAlias", w, k);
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
  for (const e of list?.alone ? [] : sofar()) { // artists and podcasts come with their short forms: "The Taylor Swift Fan Podcast" is a description
    if (pause()) yield;
    const m = e.how === "alias" || e.how === "listAlias" ? null : e.a.text.match(/^(.+?)\s*(?::|\s[–—-]\s)\s*(.+)$/);
    if (!m) continue;
    const [main, sub] = [m[1], m[2]].map((s) => norm(s).split(" "));
    // The bare title only for a famous entry or a series ("Breaking Bad: Original Minisodes" isn't "Breaking Bad").
    const series = (series_[key(m[1])] ??= prefixes.get(m[1]) ?? 0) > 1;
    const known = e.a.points <= POINTS.rare && !obscure.has(e.a);
    if ((known || series) && (main.length > 1 || !isCommon(key(m[1])) || known) && key(m[1]).length >= 4 && !/^\d+$/.test(key(m[1]))) add(m[1], e.a, "listAlias");
    if (sub.length > 1 && !isCommon(key(m[2])) && !/\b(edition|version|game|card game|board game|remaster(ed)?|collection|trilogy|deluxe|complete|anthology|mobile|season|part)\b/i.test(m[2]))
      add(m[2], e.a, "listAlias");
  }

  // A leading title drops: "Sir Roland" is "Roland", "Queen Nai" is "Nai" (never to a common word: "Stone" ≠ Dr. Stone).
  for (const e of sofar()) {
    if (pause()) yield;
    if (e.how === "alias" || e.how === "listAlias" || e.only || e.w.length < 2) continue;
    const d = TITLE.test(e.w.slice(0, 2).join(" ")) && e.w.length > 2 ? 2 : TITLE.test(e.w[0]) ? 1 : 0;
    const rest = e.w.slice(d).join(" ");
    if (d && key(rest).length >= 3 && !/^(\d+|of|the|and|who|what|in|on|at|to|for)( |$)/.test(rest) && (kind(p) ? enough(key(rest), rest.split(" "), false) : !isCommon(key(rest)))) add(rest, e.a, "listAlias"); // "Robot" isn't Mr. Robot
  }

  // Other names of the exact-only entries ("Steven Rogers" for an obscure Rogers): typed in full only, and last, so they never take another answer's key.
  if (list?.exact?.length)
    for (const [short, full] of Object.entries(list.aliases ?? {})) {
      if (pause()) yield;
      const e = exact.get(key(full)), w = split(short), k = w.join("");
      if (e?.only && k.length >= 3 && !exact.has(k) && !isCommon(k) && !isName(k) && !/^\d+(st|nd|rd|th)?$/.test(k)) exact.set(k, { ...e, k, w, how: "listAlias", s: short });
    }

  // Last names. Only one person here has it ("Ohtani"): it counts alone. Several do ("Tkachuk"): the lowest-scoring one, once the player has seen
  // who that is. Easily guessed ("Smith"): never alone.
  const surnames = new Set<string>(), generic: Entry[] = [];
  if (p.names === "drivers") {
    // "Max", "Lewis" and "Kevin" are guesses, and so is "Bryan", though a Jimmy Bryan once won a race. "Lando" and "Russell" aren't, and "Clark" is written by hand.
    for (const e of sofar()) {
      if (pause()) yield;
      for (const s of lastNames(e.a.text)) if (!isCommonFirst(key(s)) || e.a.tier !== "deep-cut" || (e.how === "alias" && e.k === key(s))) surnames.add(key(s));
    }
    for (const [k, e] of exact) {
      if (pause()) yield;
      if (e.w.length < 2 && e.how !== "exact" && isCommonFirst(k) && !surnames.has(k)) exact.delete(k);
    }
  }
  if (p.names === "people" || p.names === "cast") {
    const people = p.names === "people", last = new Map<string, { s: string; who: Answer[] }>(), seen = new Set<Answer>();
    for (const e of sofar()) {
      if (pause()) yield;
      if (e.x || (e.how !== "exact" && e.how !== "list") || seen.has(e.a)) continue;
      seen.add(e.a);
      for (const s of lastNames(e.a.text)) {
        const k = key(s), had = last.get(k);
        if (!people && /^\d/.test(k)) continue; // "Subject Four"
        if (had) had.who.push(e.a); else last.set(k, { s, who: [e.a] });
      }
    }
    for (const [k, e] of exact) {
      if (pause()) yield;
      // A hand-written "Smith", "Wayne" or "Mike" is no more than the name; a nickname that's an everyday word ("Rocket", "Bread") stays.
      if (people && e.how === "alias" && e.w.length < 2 && !alone.has(k) && isGeneric(k) && (isName(k) || last.has(k))) exact.delete(k);
    }
    for (const [k, { s, who }] of last) {
      if (pause()) yield;
      surnames.add(k);
      const w = split(s), e = exact.get(k);
      if (alone.has(k) && e) continue;
      // Somebody's whole name comes first. On a cast so does every other name there is ("Milhouse"), also when the list says whose it is ("Quimby" is the mayor).
      if (e && (!people || e.how === "exact" || e.how === "list")) continue;
      const all = onePerPerson(who);
      if (enough(k, w, false)) exact.set(k, { a: all[0], k, w, how: e?.how === "alias" ? "alias" : "listAlias", s, who: all, x: !people }); // a small part's last name has to be spelled right
      else if (!e) generic.push({ a: all[0], k, w, how: "listAlias", s, generic: true });
    }
    if (people) for (const a of p.answers) for (const s of a.aliases ?? []) {
      const k = key(s), e = exact.get(k);
      if (e?.a !== a || e.how !== "alias" || e.who || e.w.length > 1 || alone.has(k)) continue;
      const right = lastNames(a.text).map(key).find((l) => l[0] === k[0] && Math.abs(l.length - k.length) < 2 && distance(l, k, 2) <= budget(l.length));
      const to = right && generic.find((g) => g.k === right);
      if (to) exact.set(k, { ...to, k, w: e.w, typo: true });
    }
  }

  const loose: Entry[] = [], valid: Answer[] = [], stems = new Map<string, Entry | null>(), hand = new Set(p.answers);
  for (const e of exact.values()) {
    if (pause()) yield;
    if (!e.x) loose.push(e);
    if (e.a.tier !== "miss" && (e.how === "list" || hand.delete(e.a))) valid.push(e.a); // short forms are names of answers that are in here already
    if (e.x || !plurals(p, e.a)) continue;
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
  loose.push(...generic);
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
        if (b) bare.set(b, other === undefined || other?.a === a ? { a, k: key(t), w: norm(t).split(" "), how: "alias", s: t } : null);
      }
  for (const e of exact.values()) {
    if (pause()) yield;
    if (e.x) e.w = NO_WORDS; // only the loose ones are ever compared word by word: a big list needs a third less memory
  }
  const shown = new Set(tailed.size ? valid : []);
  for (const a of tailed.values()) if (a.points && !shown.has(a)) shown.add(a), valid.push(a);
  valid.push(...fullNamed);
  const ix = { exact, spelt, stems, bare, byFirst, loose, byWord, last: surnames, tailed, size, valid };
  built.set(p, { list, common, ix });
  return ix;
}

// ── matching ─────────────────────────────────────────────────────────────────
export type Match =
  /** `fix`: what goes in the box first, because the spelling was wrong or the last name is `shared` by several people here (the name itself,
   *  "Tkachuk"; the lowest-scoring of them is the hit). Nothing is scored before the player sends that. */
  | { kind: "hit"; a: Answer; how: How; fix?: string; shared?: string }
  | { kind: "ambiguous"; options: Answer[] }
  /** One word that's too easy to guess, on a prompt that asks for names. The same whether or not the list has it. */
  | { kind: "generic"; fix?: string }
  /** `why`: what we do know about it ("Drake is a man"), where a list says so. */
  | { kind: "none"; why?: string };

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

const VOWEL = /[aeiouy]/, KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
/** Letters that sound alike. */
const SOUNDS = ["ckqx", "szx", "gj", "fvp", "bp", "dt", "mn", "uvw"];
const nextTo = (a: string, b: string) => {
  const at = (c: string) => { const y = KEYS.findIndex((r) => r.includes(c)); return y < 0 ? undefined : [KEYS[y].indexOf(c) + y * 0.4, y]; };
  const p = at(a), q = at(b);
  return !!p && !!q && Math.abs(p[1] - q[1]) < 2 && Math.abs(p[0] - q[0]) < 1.1;
};
/**
 * Could somebody who means this short word have typed that? A letter too many, too few or swapped with its neighbour: always. Another
 * letter only when it's next to the right one on the keyboard, sounds like it, or is a vowel for a vowel; and everybody can spell a
 * short everyday word, so there only the keyboard counts. This is what stops nonsense: "bonos" is no Bonds, Bones or Botos.
 */
function honest(typed: string, word: string): boolean {
  if (word.length > 6 || typed.length !== word.length || swapped(typed, word)) return true;
  const i = [...word].findIndex((c, i) => c !== typed[i]), a = typed[i], b = word[i];
  if (nextTo(a, b)) return true;
  return !(isGeneric(word) && !isName(word)) && ((VOWEL.test(a) && VOWEL.test(b)) || SOUNDS.some((s) => s.includes(a) && s.includes(b)));
}

/** What an entry comes to when it's typed as it's written. */
const reads = (e: Entry, how = e.how, fix = e.typo ? e.s : undefined): Match =>
  e.generic ? { kind: "generic", fix } : e.who && e.who.length > 1 ? { kind: "hit", a: e.a, how, fix: e.a.text, shared: e.s } : { kind: "hit", a: e.a, how, fix };

/** Autocorrect: the nearest spelling. Same first letter, same numbers, per-word budgets. When several are as near, the lowest-scoring one (James). */
function fuzzy(ix: Index, ik: string, iw: string[], people = false): Match {
  if (ik.length < 5 || isCommon(ik)) return { kind: "none" }; // a real word or name typed on purpose is never "corrected" into another
  let best: Entry | undefined, least = 99;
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
    if (d > max || d > least) continue;
    if (e.w.length !== iw.length ? d > 1 : iw.length === 1 && !honest(ik, e.k)) continue; // a missing/extra space plus at most one letter
    if (!best || d < least || cheaper(e, best)) (best = e), (least = d);
  }
  // On a prompt about people the box gets the full name ("Ovechkni" → Alex Ovechkin), so they see who they're getting.
  return best ? reads(best, "fuzzy", people && !best.generic ? best.a.text : written(best)) : { kind: "none" };
}
const cheaper = (a: Entry, b: Entry) => (a.a.points || 999) < (b.a.points || 999);
/** What autocorrect writes: the name as we show it, or the short form with a capital if it's all in small letters. */
const written = (e: Entry) => (e.s === e.s.toLowerCase() && e.a.text !== e.a.text.toLowerCase() ? e.s.replace(/(^|[ -])\p{Ll}/gu, (c) => c.toUpperCase()) : e.s);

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
  danny: "daniel", joe: "joseph", joey: "joseph", jake: "jacob", zach: "zachary", zack: "zachary", johnny: "john", steve: "steven",
  stephen: "steven", dave: "david", sammy: "samuel" };
const sameFirst = (a: string, b: string) => {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s !== l && ((s.length >= 3 && l.startsWith(s)) || (NICKS[s] ?? s) === (NICKS[l] ?? l));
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
/** "Twister game" on a prompt that asks for a game is Twister, and "Morbid podcast" is Morbid where it asks for a podcast. */
const TAILS: [asks: RegExp, tail: RegExp][] = [[/\bgames?\b/i, / (?:(?:video|card|board|party|drinking|racing) )?game$/], [/\bpodcasts?\b/i, / (?:podcast|pod)$/],
  [/\bartist\b/i, / (?:the )?(?:band|group|singer|rapper|artist|musician|dj|duo|trio)$/],
  // "Equifax data breach" is Equifax: the bare company or worm counts there already.
  [/\bhack or cyberattack\b/i, / (?:data breach|breach|data leak|leak|hack|cyber ?attack|ransomware attack|attack|virus|worm|trojan|malware|ransomware|botnet)$/]];
/** The answer without that word, if it has one. */
export const untailed = (p: Prompt, input: string) => { const s = norm(input), t = TAILS.find(([asks, x]) => asks.test(p.prompt) && x.test(s))?.[1]; return t && s.replace(t, ""); };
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
    if (r.kind === "hit" && (sure || looks ? SURE.includes(r.how) : r.how !== "partial")) return r.fix && !kind(p) ? { ...r, fix: `${input.trim().split(/\s+/).slice(0, -(w.length - d)).join(" ")} ${r.fix}` } : r;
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
  if (ix.titles) return matchWork(ix, input);
  // "Dark Zero" = "DarkZero" and "zerohour" = "Zero Hour": a number word glued to its neighbour is the same name.
  const e = ix.exact.get(k) ?? ix.spelt.get(k) ?? ix.exact.get(spelled(input));
  const iw = norm(input).split(" "), one = iw.length === 1;
  const music = !!getList(p.alsoValid)?.alone; // artists or podcasts
  // One word that anybody could guess. A first name is one too, unless somebody here has it as a last name.
  const easy = one && (kind(p) ? isGeneric(k) || TITLE.test(k) || ((p.names === "people" || music) && (/^\d+$/.test(k) || (isFirstName(k) && !ix.last.has(k)))) : !!p.names && isCommonFirst(k) && !ix.last.has(k));
  if (e && !(easy && (p.names !== "titles" || music) && norm(e.s).includes(" "))) return reads(e); // "Edward" isn't Ed Ward
  // Nobody types "The Who" or "T.I." without meaning them, though "who" and "ti" are too easy.
  const meant = one && music && ix.tailed.get(k), as = input.trim().toLowerCase();
  if (meant && (/^the\s/.test(as) ? /^the\s/i.test(meant.text) : /[^\p{L}\p{N}\s]/u.test(as) && as === meant.text.toLowerCase())) return { kind: "hit", a: meant, how: "list" };
  if (easy) {
    const f = p.names === "drivers" ? fuzzy(ix, k, iw) : undefined; // "Alonzo" is Alonso misspelled
    return f?.kind === "hit" && f.a.tier !== "deep-cut" && ix.last.has(key(f.fix ?? "")) ? f : { kind: "generic" };
  }
  const whole = extra ? untailed(p, input) : undefined, called = whole && (ix.tailed.get(key(whole)) ?? (music ? ix.exact.get(key(whole))?.a : undefined));
  if (called) return { kind: "hit", a: called, how: "list" };
  const l = extra ? lead(p, input, true) : undefined;
  if (l) return l;
  const sk = stemKey(input);
  const s = stemmed(ix, sk);
  // ponytail: names that only look like plurals ("Frances" isn't two Frances); add one here if the James test finds it
  if (s && plurals(p, s.a) && !NOT_PLURAL.has(k) && (sk !== k || p.nouns || getList(p.alsoValid)?.shortForms === "nicknames")) return { kind: "hit", a: s.a, how: "stem" };
  const b = ix.bare.get(bareKey(input));
  if (b) return { kind: "hit", a: b.a, how: "alias" };
  // An exact word of exactly one name ("Rallo" → Rallo Tubbs) beats a typo guess at some other name.
  const pa = partial(ix, k, iw);
  if (pa.kind === "hit") return pa;
  const ni = nick(ix, iw);
  if (ni.kind !== "none") return ni;
  const f = fuzzy(ix, k, iw, p.names === "people" || p.names === "cast");
  if (f.kind !== "none") return f;
  // Exact forms only, and never on the 225k-game list, where some game is always called that.
  if (whole && (ix.size < 10_000 || getList(p.alsoValid)?.alone)) {
    const g = match(p, whole, false);
    if (g.kind === "hit" && SURE.includes(g.how)) return g;
  }
  // Last resort, after a typo fix of the whole thing failed: extra words + a typo ("Princess Azulla").
  const l2 = extra && lead(p, input, false);
  if (l2) return l2;
  // One word typed as two ("Watch Tower" for Watchtower North/South) is still that word: same rules as typing it whole.
  return pa.kind === "none" && iw.length === 2 ? partial(ix, k, [k]) : pa;
}

/** Every valid (non-trap) answer once, for the recap. */
export const validAnswers = (p: Prompt): Answer[] => index(p).valid;

/** The answers with this key somewhere in a name or nickname, for the recap's search. */
export function search(p: Prompt, k: string): Set<Answer> {
  const found = new Set<Answer>();
  for (const e of index(p).exact.values()) if (e.k.includes(k)) found.add(e.a);
  return found;
}
