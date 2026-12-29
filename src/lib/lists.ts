// Generated answer lists (src/data/lists/<NAME>.json), registered by name. The browser loads them lazily
// (lists-browser.ts, one chunk per list); tests and scripts load them all from disk (lists-node.ts).
import type { Tier, Tiered } from "../data/prompts.ts";
import { key } from "./match.ts";

/** A list file: provenance plus the names by tier and short forms → full names. */
export interface ListFile {
  name: string;
  source: string;
  retrieved?: string;
  query?: string;
  method?: string;
  tiers: Partial<Record<Tier, string[]>>;
  /** deep-cut (Team Wipe) names that only count typed exactly (every small TV show, every Marvel extra). */
  exact?: string[];
  aliases?: Record<string, string>;
  /** What people call them, written by hand: these count alone, everyday word or not. */
  nicknames?: Record<string, string>;
  /** Songs and albums: how many of them people know, so that an everyday title is enough. */
  famous?: number;
  shortForms?: "nicknames" | "surnames" | "names";
  /** How many of its best known count by one everyday word, on a prompt with `names: "titles"`. */
  known?: number;
  /** Songs or albums instead of tiers (scripts/sources/streams.mjs), most streamed first: "title\tartist\tnumber\tother titles|…\textra". */
  works?: string[];
  /** What to say about one: {s} is the number as streams in millions ("1.9 billion"), {n} the number as it is, {x} the extra. What's in [] is only said when there is a number. */
  say?: string;
  /** Artists instead of tiers, most listened to first: "name\tthousand monthly listeners\twho\tcountries\tfirst year\tother names|…". */
  artists?: string[];
}

const LISTS = new Map<string, Tiered>(), WORKS = new Map<string, Works>(), ARTISTS = new Map<string, { rows: string[]; nicknames: Record<string, string> }>();
export function registerList(f: ListFile) {
  const { name, works, artists, say = "", nicknames = {}, famous } = f;
  LISTS.set(name, { ...f.tiers, exact: f.exact, aliases: { ...f.aliases, ...nicknames }, alone: f.nicknames && Object.keys(nicknames), shortForms: f.shortForms, known: f.known ?? (f.nicknames && f.tiers.schooler?.length) });
  if (works) WORKS.set(name, { rows: works, nicknames, famous, cut: shape(works.length), say: (n, x = "") => say.replace(/\[(.*)\]/, n && "$1").replace("{s}", many(Number(n) * 1e6)).replace("{n}", n).replace("{x}", x) });
  if (artists) ARTISTS.set(name, { rows: artists, nicknames });
}
/** The file a prompt's list is in: "SPOTIFY_ARTISTS#female" is one way to look at SPOTIFY_ARTISTS. */
export const listFile = (name: string) => name.split("#")[0];
/** Gets one prompt's view of a list ready, a little at a time like the index itself (match.ts): "SPOTIFY_ARTISTS#female", "ALBUMS#250". */
export function* makeView(name = ""): Generator<undefined> {
  const [file, view] = name.split("#");
  if (!view) return;
  const works = WORKS.get(file), artists = ARTISTS.get(file);
  if (works && !WORKS.has(name)) { // the albums with 250 (million streams) or more
    const rows: string[] = [];
    for (let i = 0; i < works.rows.length; i++) {
      if (!(i & 1023)) yield;
      if (Number(works.rows[i].split("\t", 3)[2]) >= Number(view)) rows.push(works.rows[i]);
    }
    WORKS.set(name, { ...works, rows, cut: shape(rows.length) });
    LISTS.set(name, LISTS.get(file)!);
  }
  const made = artists && !LISTS.has(name) && (yield* artistsWho(artists.rows, artists.nicknames, view));
  if (made) LISTS.set(name, made);
}
const viewed = <T,>(of: Map<string, T>, name?: string): T | undefined => {
  if (name && !of.has(name)) for (const steps = makeView(name); !steps.next().done; );
  return name ? of.get(name) : undefined;
};
export const getList = (name?: string) => viewed(LISTS, name);
export const hasList = (name: string) => LISTS.has(listFile(name));

// ── songs, albums and artists ────────────────────────────────────────────────
export interface Works { rows: string[]; nicknames?: Record<string, string>; famous?: number; cut: { schooler: number; rare: number }; say: (n: string, extra?: string) => string }
export const getWorks = (name?: string) => viewed(WORKS, name);

/** These lists run to thousands of hits that everybody knows, so their Final Blows go as far as other lists' Headshots (Krillion's 1.7·n^0.56), and the
 *  Headshots to where a Team Wipe starts anywhere else (wipeFrom() in match.ts), and at least to a third of the list: "Bohemian Rhapsody" is a normal kill, not a precise one. */
export const shape = (n: number) => {
  const schooler = n <= 50 ? 5 : Math.round(1.7 * n ** 0.56);
  return { schooler, rare: Math.max(8, Math.round(Math.min(n / 2, Math.max(n / 3, 8 * n ** 0.6), 2000)) - schooler) };
};
/** 5241300000 → "5.2 billion", 87300000 → "87 million", 600000 → "600,000". */
export function many(n: number): string {
  const [x, unit] = n >= 999.5e6 ? [n / 1e9, " billion"] : n >= 999_500 ? [n / 1e6, " million"] : [n, ""];
  return (unit && x < 9.95 ? String(Number(x.toFixed(1))) : Math.round(x).toLocaleString("en")) + unit;
}

/** Which artists count, and what we say about one who doesn't. `who`: F woman, M man, N non-binary, GF women only, GM men only, GX both, G a group nobody has the members of. */
const WHO: Record<string, string> = { M: "is a man", F: "is a woman", N: "is non-binary", GF: "is a group of women", GM: "is a group of men", GX: "has women and men in it", G: "is a group, and Wikidata doesn't say who's in it" };
const VIEWS: Record<string, (a: { name: string; listeners: number; who: string; land: string; since: string }) => string | undefined> = {
  "5m": ({ listeners }) => (listeners >= 5e6 ? undefined : `has ${many(listeners)} monthly listeners. This one needs 5 million`),
  female: ({ who }) => (/F$/.test(who) ? undefined : WHO[who] ?? "is there, but MusicBrainz doesn't say who they are"),
  male: ({ who }) => (/M$/.test(who) ? undefined : WHO[who] ?? "is there, but MusicBrainz doesn't say who they are"),
  "not-us": ({ land }) => (!land ? "is there, but MusicBrainz doesn't say where they're from" : land.split(" ").every((x) => x === "US") ? "is from the US" : undefined),
  "not-kr": ({ land }) => (land && land.split(" ").every((x) => x === "KR") ? "is from South Korea" : undefined), // nobody knows where some small acts are from, and next to none of those are Korean
  new: ({ since }) => (!since ? "is there, but MusicBrainz doesn't say when they started" : +since > 2020 ? undefined : `already had music out in ${since}`),
};
/** The artists of one prompt, as an ordinary list: tiers by monthly listeners, other names, and why the others don't count. */
function* artistsWho(rows: string[], nicknames: Record<string, string>, view: string): Generator<undefined, Tiered | undefined> {
  const no = VIEWS[view];
  if (!no) return;
  const names: string[] = [], aliases: Record<string, string> = {}, heard = new Map<string, number>(), others = new Map<string, string>();
  const meant = new Map(Object.entries(nicknames).map(([x, name]) => [key(x), name]));
  for (let i = 0; i < rows.length; i++) {
    if (!(i & 63)) yield;
    const [name, thousands, who = "", land = "", since = "", more] = rows[i].split("\t"), n = +thousands, star = meant.get(key(name));
    const why = no({ name, listeners: n * 1000, who, land, since });
    if (why) { for (const x of more ? [name, ...more.split("|")] : [name]) if (!others.has(key(x))) others.set(key(x), `${name} ${why}.`); continue; }
    if (heard.has(name)) continue; // two artists with one name: the better-known one
    if (star && star !== name && heard.get(star)! > 10 * n) continue; // there is a singer called Bruno, but nobody who types that means him
    names.push(name);
    heard.set(name, n);
    if (more) for (const x of more.split("|")) aliases[x] ??= name;
  }
  for (const [x, name] of Object.entries(nicknames)) if (heard.has(name)) aliases[x] = name;
  const { schooler, rare } = shape(names.length);
  return {
    schooler: names.slice(0, schooler), rare: names.slice(schooler, schooler + rare), "deep-cut": names.slice(schooler + rare), aliases, alone: Object.keys(nicknames), shortForms: "nicknames", known: names.filter((n) => heard.get(n)! >= 20_000).length,
    stat: (name) => { const n = heard.get(name); return n ? `${many(n * 1000)} monthly listeners on Spotify` : undefined; },
    near: (k) => others.get(k),
  };
}

let COMMON: Set<string> | undefined, NAMES = new Set<string>(), LASTS = new Set<string>(), FIRSTS = new Set<string>(), PROPER = new Set<string>();
/** common.json, and generic.json's four lists with it. */
export function setCommon(f: { words: string; names?: string; lasts?: string; firsts?: string; proper?: string }) {
  COMMON = new Set(f.words.split(" "));
  NAMES = new Set(f.names?.split(" "));
  LASTS = new Set(f.lasts?.split(" "));
  FIRSTS = new Set(f.firsts?.split(" "));
  PROPER = new Set(f.proper?.split(" "));
}
export const hasCommon = () => !!COMMON;
/** Very common English words and first names (wordfreq Zipf ≥ 3.5, plus the James list): never autocorrected.
 *  Until the list has loaded, every word counts as common, so nothing gets autocorrected by accident. */
export const isCommon = (k: string) => !COMMON || COMMON.has(k);
/** A name anybody would guess: a common first name, or one of the 500 commonest last names in the US ("James", "Smith"). */
export const isName = (k: string) => NAMES.has(k) || LASTS.has(k);
/** A first name anybody would guess ("Kevin", "Lewis"). */
export const isCommonFirst = (k: string) => NAMES.has(k);
/** Any other first name that several people have ("Braden", "Antti"): on its own it's a guess too, unless it's the last name of somebody here. */
export const isFirstName = (k: string) => FIRSTS.has(k);
/** Too easy to guess to count alone as somebody's name: one of those, or an everyday word ("Cane", "Bishop"). "Crosby" and "Kane" are common.json words too, but only names. */
export const isGeneric = (k: string) => isName(k) || (!!COMMON && NAMES.size > 0 && COMMON.has(k) && !PROPER.has(k));
