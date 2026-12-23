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

let COMMON: Set<string> | undefined;
export const setCommon = (f: { words: string }) => void (COMMON = new Set(f.words.split(" ")));
export const hasCommon = () => !!COMMON;
/** Very common English words and first names (wordfreq Zipf ≥ 3.5, plus the James list): never autocorrected.
 *  Until the list has loaded, every word counts as common, so nothing gets autocorrected by accident. */
export const isCommon = (k: string) => !COMMON || COMMON.has(k);
