// Songs and albums: tens of thousands of titles, many of them everyday words, and many shared by several artists. So they get rules of
// their own (docs/MATCHING_DESIGN.md, "Songs and albums"): a title counts as its most streamed song, "by" and an artist picks another one,
// and an everyday title that isn't a big hit needs the artist, because "Home" is a guess and "Home by Michael Bublé" isn't.
import type { Answer, Prompt } from "../data/prompts.ts";
import { isCommon, isFirstName, isGeneric, type Works } from "./lists.ts";
import { budget, distance, type Entry, type Index, key, type Match, norm, POINTS } from "./match.ts";

/** One song or album. */
interface Work { a: Answer; title: string; by: string; /** In its list. Written by hand in prompts.ts: 0, as well known as any. */ place: number; /** The music of a film, a game or a musical. */ score?: boolean; /** Who else is on it: "Uptown Funk by Bruno Mars" is Mark Ronson's. */ guests?: string }
/** What a songs or albums prompt has on top of the usual index. */
export interface Titles {
  /** Title key → everything called that, most streamed first. */
  at: Map<string, Work[]>;
  /** The title keys by first letter, best known first: a typo keeps its first letter. */
  first: Map<string, string[]>;
  /** The best-known artists, by key: "Adele" on its own is no song. */
  artists: Map<string, string>;
  /** What only counts with the artist: everyday words that are half of a title ("I'm Good (Blue)" is "I'm Good", not "Blue", but it is "Blue by David Guetta"), and titles that
   *  everybody knows as somebody else's, who isn't on this list. */
  halves: Map<string, Work[]>;
  /** What people call them ("dark side"): enough, however everyday the words are. */
  called: Set<string>;
  famous: number;
}

/** An everyday title counts on its own down to this place: "Zombie" and "Halo" are songs that everybody knows. Two or three such words are less of a guess ("Space Song"). A list nobody knows that far down says so itself (`famous`: this year's albums). */
const HIT = 1000, PHRASE = 2.5 * HIT;
/** Typos in a bare title are fixed down to this place; with the artist next to it, everywhere. */
const TYPOS = 12_000;
const ARTISTS = 4000;

/** The numbers of the answers written in prompts.ts, which stay as they were written. */
const HAND = new WeakMap<Answer, string>();
/** What puts it on the list: "1.9 billion Spotify streams". */
export const statOf = (a: Answer) => a.stat ?? HAND.get(a);

/** "Hello by Adele". */
export const workName = (title: string, by: string) => `${title} by ${by}`;

const split = (text: string) => text.split(/ by (?!.* by )/);

/** A first name, or short and every word in it is one that anybody might type: "Daniel", "Home", "I Love You". "Old Town Road" isn't, nobody types that by accident. */
const easy = (w: string[]) => (w.length < 2 || w.join("").length < 10) && w.every((x) => /^\d+$/.test(x) || isGeneric(x) || isCommon(x) || (w.length < 2 && isFirstName(x)));

/** Builds the index of a songs or albums prompt, a little at a time like the others (match.ts). */
export function* indexWorks(p: Prompt, works: Works): Generator<undefined, Index> {
  const at: Titles["at"] = new Map(), first: Titles["first"] = new Map(), artists: Titles["artists"] = new Map(), exact = new Map<string, Entry>(), valid: Answer[] = [], halves: Titles["halves"] = new Map();
  // "Golden by HUNTR/X" in prompts.ts is the list's "Golden" by HUNTR/X, EJAE and the rest.
  const hand = new Map<string, { a: Answer; by: string }[]>(), here = new Set<Answer>();
  for (const a of p.answers) { const [title, by = ""] = split(a.text), l = hand.get(key(title)); if (l) l.push({ a, by }); else hand.set(key(title), [{ a, by }]); }
  const { schooler, rare } = works.cut;
  // key("Hello by Adele") from the key of the title and that of the artist, once per artist: 187,000 albums take a slow phone seconds. Not for a title that is only "The", or that ends in a 5: key() reads "GTA V" as one and "GTA V by Somebody" not.
  const byKeys = new Map<string, string>(), stats = new Map<string, string>();
  const byKey = (by: string) => { let k = byKeys.get(by); if (k === undefined) byKeys.set(by, (k = key(`x by ${by}`).slice(1))); return k; };
  const said = (num: string, extra = "") => { const x = `${num}\t${extra}`; let s = stats.get(x); if (s === undefined) stats.set(x, (s = works.say(num, extra))); return s; };
  let place = 0;
  for (const row of works.rows) {
    if (!(++place & 63)) yield;
    const [title, by, num, more, extra, flags, guests] = row.split("\t"), text = workName(title, by), titleKey = key(title), k = titleKey.length < 4 || titleKey.endsWith("5") ? key(text) : titleKey + byKey(by);
    const tier = place <= schooler ? "schooler" : place <= schooler + rare ? "rare" : "deep-cut";
    const mine = hand.get(titleKey)?.find((h) => !here.has(h.a) && isBy({ by }, h.by))?.a, stat = said(num, extra), a: Answer = mine ?? { text, tier, points: POINTS[tier], stat };
    if (mine) HAND.set(mine, stat);
    if (exact.has(k)) continue;
    const work: Work = { a, title, by, place: mine ? 0 : place, score: !!flags?.includes("s"), guests: guests === "=" ? extra.replace(/ & |, /g, "|") : guests };
    exact.set(k, { a, k, w: [], how: mine ? "exact" : "list", s: text });
    if (mine) here.add(mine), exact.set(key(mine.text), exact.get(k)!);
    if (a.points) valid.push(a);
    const plain = title.replace(/ \(Remix\)$/, ""); // somebody features on the remix only: "Save Your Tears by The Weeknd" is right too
    for (const t of new Set([title, plain, ...(more ? more.split("|") : [])])) {
      const tk = t === title ? titleKey : key(t);
      if (!tk) continue;
      if (flags?.includes("?") || (t !== title && !title.startsWith(`${t} (`) && easy(norm(t).split(" ")))) { const l = halves.get(tk); if (l) l.push(work); else halves.set(tk, [work]); continue; }
      const same = at.get(tk);
      if (same) { if (!same.includes(work)) same.push(work); continue; }
      at.set(tk, [work]);
      const l = first.get(tk[0]);
      if (l) l.push(tk);
      else first.set(tk[0], [tk]);
    }
    if (place <= ARTISTS) for (const x of [by, ...by.split(/ & |, /)]) if (!artists.has(key(x))) artists.set(key(x), x);
  }
  const called = new Set<string>();
  for (const [other, full] of [...Object.entries({ ...works.nicknames, ...p.listAliases }), ...p.answers.flatMap((a) => (a.aliases ?? []).map((x) => [x, a.text]))]) {
    const [title, by = ""] = split(full), work = [...(at.get(key(title)) ?? []), ...(halves.get(key(title)) ?? [])].find((x) => isBy(x, by)), k = key(other);
    if (work) called.add(k), at.set(k, [work, ...(at.get(k) ?? []).filter((x) => x !== work)]);
  }
  for (const a of p.answers) if (!exact.has(key(a.text))) { // a trap ("miss"), or one the source doesn't have (validate.ts won't let that through)
    const [title, by = ""] = split(a.text), k = key(a.text), work: Work = { a, title, by, place: 0 };
    exact.set(k, { a, k, w: [], how: "exact", s: a.text });
    if (a.points) valid.push(a);
    for (const t of [title, ...(a.aliases ?? [])]) at.set(key(t), [...(at.get(key(t)) ?? []), work]);
  }
  return { exact, spelt: new Map(), stems: new Map(), bare: new Map(), byFirst: new Map(), loose: [], byWord: new Map(), last: new Set(), tailed: new Map(), size: exact.size, valid, titles: { at, first, artists, called, halves, famous: works.famous ?? HIT } };
}

/** Is that this artist? The title is right already, so part of the name ("Kendrick") or a typo in it is enough. */
function isBy(work: { by: string }, typed: string): boolean {
  const t = key(typed);
  if (!t) return false;
  for (const x of [work.by, ...work.by.split(/ & |, | feat\. /)]) {
    const k = key(x);
    if (k === t || (t.length >= 4 && distance(k, t, budget(k.length)) <= budget(k.length))) return true;
    const w = norm(x).split(" "), v = norm(typed).split(" ");
    if (t.length >= 3 && v.length < w.length && w.some((_, i) => v.every((y, j) => w[i + j] === y))) return true;
  }
  return false;
}

/** "Hello by Adele", "Adele - Hello", "Hello, Adele": every way to read it as a title and an artist. */
function pairs(input: string): [title: string, by: string][] {
  const out: [string, string][] = [];
  for (const m of input.matchAll(/\s+(?:by|from)\s+/gi)) out.push([input.slice(0, m.index), input.slice(m.index + m[0].length)]);
  for (const m of input.matchAll(/\s+[-–—~:|]+\s+|\s*,\s+/g)) {
    const a = input.slice(0, m.index), b = input.slice(m.index + m[0].length);
    out.push([a, b], [b, a]);
  }
  return out.filter(([t, by]) => key(t) && key(by));
}

/** The title and the artist somebody typed, for the check online (scoring.ts): only when they said both. */
export const titleAndArtist = (input: string) => pairs(input)[0];

/** "Frozen soundtrack", "The Lion King by Disney": who knows who made it? */
const SCORE = /^(.+?)[\s,:(–-]+(?:the\s+)?(?:(?:original|official|motion picture|movie|film|game|video game)\s+)*(?:soundtrack|ost|score)\)?$/i, STUDIO = /^(?:disney|pixar|dreamworks|marvel|netflix|nintendo|(?:the )?(?:movie|film|game|musical|soundtrack|original (?:broadway )?cast|(?:broadway )?cast)|various(?: artists)?)$/i;

const hit = (work: Work, how: "exact" | "list" | "fuzzy" = "list", fix?: string, shared?: string): Match => ({ kind: "hit", a: work.a, how, fix, shared });

export function matchWork(ix: Index, input: string): Match {
  const { at, first, artists, called, halves, famous } = ix.titles!, k = key(input), w = norm(input).split(" ");
  const full = ix.exact.get(k);
  if (full) return { kind: "hit", a: full.a, how: full.how };
  const said = pairs(input), theirs = (t: string, by: string) => { const l = [...(at.get(t) ?? []), ...(halves.get(t) ?? [])]; return l.find((x) => isBy(x, by)) ?? l.find((x) => x.guests?.split("|").some((g) => isBy({ by: g }, by))); };
  const score = input.match(SCORE)?.[1], film = score ?? said.find(([, by]) => STUDIO.test(by.trim()))?.[0];
  const of = film ? [...(at.get(key(film)) ?? []), ...(halves.get(key(film)) ?? [])] : [], made = of.find((x) => x.score) ?? (score && !easy(norm(film!).split(" ")) ? of[0] : undefined);
  if (made) return hit(made);
  if (film && !score) return matchWork(ix, film); // "Let It Go by Disney"
  let wrong: Match | undefined;
  for (const [title, by] of said) {
    const all = at.get(key(title)) ?? halves.get(key(title))?.filter((x) => key(x.title) === key(title)), work = theirs(key(title), by);
    if (work) return hit(work);
    if (all?.length) wrong ??= { kind: "none", why: `“${all[0].title}” is on the list, but not by ${artists.get(key(by)) ?? by.trim()}.` };
  }
  const all = at.get(k);
  if (all) {
    const [top] = all;
    if (top.place > (w.length < 2 ? 1 : PHRASE / HIT) * famous && easy(w) && !called.has(k)) return { kind: "generic" };
    // Somebody else's song of that name pays more: they get to see whose this one is, and can change it.
    const other = all.find((x) => x.a.points !== top.a.points && x.a.points);
    return other ? hit(top, "list", top.a.text, top.by) : hit(top);
  }
  if (halves.has(k)) return { kind: "generic" };
  // "hello adele", "adele hello". An artist's whole name is no title: "Michael Jackson" isn't his album "Michael".
  const artist = artists.get(k);
  for (let i = 1; i < w.length && !artist; i++) {
    const a = w.slice(0, i).join(" "), b = w.slice(i).join(" ");
    for (const [title, by] of [[a, b], [b, a]]) {
      const work = by.length > 2 && theirs(title.replaceAll(" ", ""), by);
      if (work) return hit(work);
    }
  }
  // Typos in the title. With the right artist next to it, in any song; on its own, in the better-known ones.
  const near = (title: string, by?: string): Work | undefined => {
    const t = key(title);
    if (t.length < 5 || (!by && easy(norm(title).split(" ")))) return;
    let best: Work | undefined, least = 99;
    for (const x of first.get(t[0]) ?? []) {
      const max = budget(x.length);
      if (Math.abs(x.length - t.length) > max || max < 1) continue;
      const d = distance(x, t, Math.min(max, least - 1));
      if (d >= least || d > max || x.replace(/\D/g, "") !== t.replace(/\D/g, "")) continue;
      const work = at.get(x)!.find((y) => (by ? isBy(y, by) : y.place <= TYPOS));
      if (work) (best = work), (least = d);
    }
    return best;
  };
  for (const [title, by] of said) {
    const work = near(title, by);
    if (work) return hit(work, "fuzzy", work.a.text);
  }
  const typo = wrong || said.length || artist ? undefined : near(input);
  if (typo) return hit(typo, "fuzzy", typo.a.text);
  if (wrong) return wrong;
  if (artist) return { kind: "none", why: `${artist} is who made it. What's it called?` };
  return !said.length && easy(w) && w.length < 4 ? { kind: "generic" } : { kind: "none" };
}
