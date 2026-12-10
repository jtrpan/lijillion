#!/usr/bin/env node
// Check draft prompts before they go into prompts.ts:  node scripts/check.mjs draft.ts [golden.json] [--replace]
// --replace: the drafts are rewrites of prompts already in the bank (same ids), so their ids MUST exist.
// draft.ts:  import type { Prompt } from "<repo>/src/data/prompts.ts"; export default [ { id: ..., ... }, ... ] satisfies Prompt[];
// golden.json: { "<id>": { "accept": [...], "reject": [...] } }
// Runs the same rules as `npm test`: shape, the James test, the golden inputs, and id clashes with the bank.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import "../src/lib/lists-node.ts";
import { PROMPTS } from "../src/data/prompts.ts";
import { goldenFailures, jamesFailures, problems } from "../src/lib/validate.ts";

const replace = process.argv.includes("--replace");
const [draft, goldenFile] = process.argv.slice(2).filter((a) => a !== "--replace");
if (!draft) {
  console.log("usage: node scripts/check.mjs draft.ts [golden.json]");
  process.exit(1);
}
const prompts = (await import(pathToFileURL(path.resolve(draft)).href)).default;
const golden = goldenFile ? JSON.parse(readFileSync(goldenFile, "utf8")) : {};
const bank = new Set(PROMPTS.map((p) => p.id));
const issues = [];
const seen = new Set();
for (const p of prompts) {
  if (bank.has(p.id) !== replace) issues.push(`[${p.id}] ${replace ? "is not in prompts.ts (nothing to replace)" : "id already exists in prompts.ts"}`);
  if (seen.has(p.id)) issues.push(`[${p.id}] id used twice in this draft`);
  seen.add(p.id);
  issues.push(...problems(p), ...jamesFailures(p), ...goldenFailures(p, golden[p.id]));
  if (goldenFile && !golden[p.id]) issues.push(`[${p.id}] has no golden entry`);
}
console.log(issues.length ? issues.join("\n") : `OK: ${prompts.length} prompts pass every check.`);
process.exit(issues.length ? 1 : 0);
