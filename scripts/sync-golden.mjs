// node scripts/sync-golden.mjs PROMPT_ID: the prompt editor runs this after a save, so James's latest edit beats old test
// expectations. Only that prompt's cases move, and only when he decided it: a guess that now hits one of his wrong answers
// must miss, a deleted answer's case goes, a "must miss" that he made an answer must score. Everything else still fails the test.
import "../src/lib/lists-node.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PROMPTS } from "../src/data/prompts.ts";
import { judge, key } from "../src/lib/scoring.ts";

/** @param before the answers and aliases the prompt had before the save */
export function sync(p, cases, before = []) {
  const names = (as) => new Set(as.flatMap((a) => [a.text, ...(a.aliases ?? [])]).map(key));
  const right = names(p.answers.filter((a) => a.tier !== "miss")), wrong = names(p.answers.filter((a) => a.tier === "miss")), old = new Set(before.map(key));
  const accept = [], reject = [], moved = [];
  for (const g of cases.accept ?? []) {
    const o = judge(p, g);
    if (o.points > 0) accept.push(g);
    else if (wrong.has(key(g)) || (o.matched && wrong.has(key(o.matched)))) { reject.push(g); moved.push(g); }
    else if (old.has(key(g)) && !right.has(key(g))) moved.push(g); // he deleted it
    else accept.push(g); // a real surprise: let the test say so
  }
  for (const g of cases.reject ?? []) if (right.has(key(g))) { accept.push(g); moved.push(g); } else reject.push(g);
  return { cases: { ...cases, accept: [...new Set(accept)], reject: [...new Set(reject)] }, moved };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const FILE = fileURLToPath(new URL("../src/data/golden.json", import.meta.url)), golden = JSON.parse(readFileSync(FILE, "utf8"));
  const id = process.argv[2], p = PROMPTS.find((x) => x.id === id);
  if (golden[id]) {
    if (!p) delete golden[id];
    else {
      const r = sync(p, golden[id], JSON.parse(process.argv[3] ?? "[]"));
      if (!r.moved.length) process.exit();
      golden[id] = r.cases;
      console.log(r.moved.join(", "));
    }
    writeFileSync(FILE, JSON.stringify(golden, null, 2) + "\n");
  }
}
