// Browser only: each generated list is its own lazily loaded chunk, fetched when a game that needs it starts.
import type { Prompt } from "../data/prompts.ts";
import { index } from "./match.ts";
import { getList, hasList, registerList, setCommon, type ListFile } from "./lists.ts";

const files = import.meta.glob<ListFile>("../data/lists/*.json", { import: "default" });

/** Load the lists these prompts need, retrying a failed chunk (a deploy, a flaky phone connection). Throws if one still
 *  won't load: a game judged without its list would call real answers wrong, so callers must not carry on silently. */
export async function loadLists(prompts: Prompt[]) {
  const names = [...new Set(prompts.map((p) => p.alsoValid).filter((n): n is string => !!n && !hasList(n)))];
  const retry = async <T>(load: () => Promise<T>) => {
    for (let i = 0; ; i++) {
      try { return await load(); }
      catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
  };
  const common = retry(() => import("../data/common.json")).then((m) => setCommon(m.default)).catch(() => undefined);
  const one = async (n: string) => registerList(await retry(files[`../data/lists/${n}.json`]));
  await Promise.all([common, ...names.filter((n) => files[`../data/lists/${n}.json`]).map(one)]);
}

const ready = new WeakSet<Prompt>();
export const isReady = (p: Prompt) => ready.has(p);
/** Load one prompt's list and build its answer index: seconds on a phone for 225k games, so it happens before the clock
 *  starts. `light`: skip the build for a big list (that belongs behind the loading line, not under a button). */
export async function prepare(p: Prompt, light = false) {
  await loadLists([p]); // the common words too: an index built without them drops short forms for good
  const l = getList(p.alsoValid);
  if (light && l && Object.values(l).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0) > 5000) return;
  await new Promise((r) => setTimeout(r, light ? 0 : 50)); // let the loading line paint first
  index(p);
  ready.add(p);
}
