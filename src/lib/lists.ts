// Generated answer lists (src/data/lists/<NAME>.json), registered by name. The browser loads them lazily
// (lists-browser.ts, one chunk per list); tests and scripts load them all from disk (lists-node.ts).
import type { Tier, Tiered } from "../data/prompts.ts";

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
  shortForms?: "nicknames" | "surnames" | "names";
}

const LISTS = new Map<string, Tiered>();
export const registerList = (f: ListFile) => void LISTS.set(f.name, { ...f.tiers, exact: f.exact, aliases: f.aliases ?? {}, shortForms: f.shortForms });
export const getList = (name?: string) => (name ? LISTS.get(name) : undefined);
export const hasList = (name: string) => LISTS.has(name);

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
