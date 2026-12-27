#!/usr/bin/env node
// The scheduled checker's bookmark, so every run picks up where the last one stopped:
//   node scripts/next-batch.mjs 8             the next 8 prompts nobody has checked this lap (when all are done, a new lap starts)
//   node scripts/next-batch.mjs done ID ...   tick them off
// The bookmark is a file outside the repo (BOOKMARK below): it survives new clones and never gets published.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { PROMPTS } from "../src/data/prompts.ts";

const BOOKMARK = process.env.BOOKMARK ?? `${homedir()}/Documents/Personal/Projects/Lijillion/lore/checker-bookmark.json`;
const mark = existsSync(BOOKMARK) ? JSON.parse(readFileSync(BOOKMARK, "utf8")) : { lap: 1, done: {} };
const keep = () => writeFileSync(BOOKMARK, JSON.stringify(mark, null, 1) + "\n");
const left = () => PROMPTS.filter((p) => !p.placeholder && !mark.done[p.id]);
const args = process.argv.slice(2);

if (args[0] === "done") {
  for (const id of args.slice(1)) {
    if (!PROMPTS.some((p) => p.id === id)) throw new Error(`no prompt "${id}"`);
    mark.done[id] = new Date().toISOString().slice(0, 10);
  }
  keep();
  console.log(`Lap ${mark.lap}: ${left().length} prompts left.`);
} else {
  if (!left().length) { mark.lap++; mark.done = {}; keep(); }
  const batch = left().slice(0, Number(args[0]) || 8);
  console.log(`Lap ${mark.lap}, ${left().length} prompts left. This batch:`);
  for (const p of batch) console.log(`${p.id} | ${p.category} | ${p.prompt} | ${p.answers.filter((a) => !a.note && !a.funFact).length} of ${p.answers.length} answers need a note`);
}
