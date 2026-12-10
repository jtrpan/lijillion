#!/usr/bin/env node
// Merge checked drafts into prompts.ts:  node scripts/merge.mjs draft.ts [more.ts ...]
// Each file: `export default [prompt, ...]`. New ids are added above the placeholders; existing ids are rewritten
// in place (same line-preserving writer as the prompt editor). Run `npm test` afterwards.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { save } from "./prompt-editor.mjs";

for (const f of process.argv.slice(2)) {
  const prompts = (await import(pathToFileURL(path.resolve(f)).href)).default;
  for (const p of prompts) await save(p);
  console.log(`${f}: ${prompts.length} prompts merged`);
}
