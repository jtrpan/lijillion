// Browser only: each generated list is its own lazily loaded chunk, fetched when a game that needs it starts.
import type { Prompt } from "../data/prompts.ts";
import { hasList, registerList, setCommon, type ListFile } from "./lists.ts";

const files = import.meta.glob<ListFile>("../data/lists/*.json", { import: "default" });

/** Load the lists these prompts need, retrying a failed chunk (a deploy, a flaky phone connection). Throws if one still
 *  won't load: a game judged without its list would call real answers wrong, so callers must not carry on silently. */
export async function loadLists(prompts: Prompt[]) {
  const names = [...new Set(prompts.map((p) => p.alsoValid).filter((n): n is string => !!n && !hasList(n)))];
  const common = import("../data/common.json").then((m) => setCommon(m.default)).catch(() => undefined);
  const one = async (n: string) => {
    for (let i = 0; ; i++) {
      try { return registerList(await files[`../data/lists/${n}.json`]()); }
      catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
  };
  await Promise.all([common, ...names.filter((n) => files[`../data/lists/${n}.json`]).map(one)]);
}
