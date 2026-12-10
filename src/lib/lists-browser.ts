// Browser only: each generated list is its own lazily loaded chunk, fetched when a game that needs it starts.
import type { Prompt } from "../data/prompts.ts";
import { hasList, registerList, setCommon, type ListFile } from "./lists.ts";

const files = import.meta.glob<ListFile>("../data/lists/*.json", { import: "default" });

/** Load the lists these prompts need. Offline and never loaded before: the hand answers still work. */
export async function loadLists(prompts: Prompt[]) {
  const names = [...new Set(prompts.map((p) => p.alsoValid).filter((n): n is string => !!n && !hasList(n)))];
  const common = import("../data/common.json").then((m) => setCommon(m.default)).catch(() => undefined);
  await Promise.all([common, ...names.map((n) => files[`../data/lists/${n}.json`]?.().then(registerList).catch(() => undefined))]);
}
