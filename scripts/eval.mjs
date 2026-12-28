#!/usr/bin/env node
// Measure the answer engine: `node scripts/eval.mjs [--root <checkout>] [--golden file.json ...] [--out report.json]`
// Works on any checkout (the old engine too), so before/after numbers come from the same inputs:
//   false rejects  = golden "accept" inputs scored as a Miss
//   false accepts  = golden "reject" inputs that scored
//   James test     = src/data/james.json typed into every prompt; anything matched by a typo/part-of-name is a failure
//   common words   = the 2,000 most common English words typed into every prompt (same rule)
//   latency        = time per judge() call, p50/p95/max, plus first-call (index build) time
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (name, many = false) => {
  const out = [];
  process.argv.forEach((a, i) => a === name && out.push(process.argv[i + 1]));
  return many ? out : out[0];
};
const root = path.resolve(arg("--root") ?? ".");
const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const imp = (f) => import(pathToFileURL(path.join(root, f)).href);

if (existsSync(path.join(root, "src/lib/lists-node.ts"))) await imp("src/lib/lists-node.ts");
const { PROMPTS } = await imp("src/data/prompts.ts");
const scoring = await imp("src/lib/scoring.ts");
const { judge, key } = scoring;
const match = existsSync(path.join(root, "src/lib/match.ts")) ? await imp("src/lib/match.ts") : {};

const golden = {};
for (const f of arg("--golden", true).length ? arg("--golden", true) : [path.join(here, "src/data/golden.json")])
  if (existsSync(f)) for (const [id, g] of Object.entries(JSON.parse(readFileSync(f, "utf8")))) golden[id] = g;
const james = JSON.parse(readFileSync(path.join(here, "src/data/james.json"), "utf8")).words;
const commonTop = existsSync(path.join(here, "scripts/eval-common.txt")) ? readFileSync(path.join(here, "scripts/eval-common.txt"), "utf8").split("\n").filter(Boolean) : [];

// Every exact spelling a prompt knows (old engine: alsoValid object; new engine: list name), to tell exact hits from corrections.
const getList = existsSync(path.join(root, "src/lib/lists.ts")) ? (await imp("src/lib/lists.ts")).getList : () => undefined;
function exactKeys(p) {
  const ks = new Set();
  for (const a of p.answers) for (const s of [a.text, ...(a.aliases ?? [])]) ks.add(key(s));
  const list = typeof p.alsoValid === "string" ? getList(p.alsoValid) : p.alsoValid;
  const { aliases = {}, ...tiers } = list ?? {};
  for (const names of Object.values(tiers)) for (const s of names ?? []) ks.add(key(s));
  for (const s of [...Object.keys(aliases), ...Object.keys(p.listAliases ?? {})]) ks.add(key(s));
  return ks;
}

const times = [];
const firsts = [];
const timed = (p, s, first) => {
  const t = performance.now();
  const o = judge(p, s);
  (first ? firsts : times).push(performance.now() - t);
  return o;
};

const live = PROMPTS.filter((p) => !p.placeholder);
const report = { root, prompts: live.length, golden: { accept: 0, falseReject: 0, reject: 0, falseAccept: 0 }, perPrompt: {}, james: { tries: 0, fails: [], legit: 0 }, common: { tries: 0, fails: [] } };
for (const p of live) {
  const ks = exactKeys(p);
  timed(p, "zzzz warmup", true);
  const g = golden[p.id];
  const row = { falseRejects: [], falseAccepts: [] };
  for (const s of g?.accept ?? []) {
    report.golden.accept++;
    const o = timed(p, s);
    if (o.tier === "miss") report.golden.falseReject++, row.falseRejects.push(s);
  }
  for (const s of g?.reject ?? []) {
    report.golden.reject++;
    const o = timed(p, s);
    if (o.tier !== "miss") report.golden.falseAccept++, row.falseAccepts.push(`${s} → ${o.matched} (${o.tier})`);
  }
  if (row.falseRejects.length || row.falseAccepts.length) report.perPrompt[p.id] = row;
  for (const [bucket, words] of [["james", james], ["common", commonTop]])
    for (const w of words) {
      report[bucket].tries++;
      const o = timed(p, w);
      if (o.tier === "miss") continue;
      const exact = ks.has(key(w)) || o.how === "stem"; // a plural/singular of a real name ("shark" = Sharks)
      // Exact hits on a real name are fine ("Jordan" is a country). Corrections never are; nor are generated short forms above a Final Blow, unless
      // they're normal there (as in jamesFailures(), src/lib/validate.ts).
      const bad = !exact || (o.how === "listAlias" && o.points > 30 && (p.names === "drivers" ? !match.index(p).last?.has(key(w)) : p.names ? !p.alone?.some((a) => key(a) === key(w)) : !getList(p.alsoValid)?.shortForms));
      if (bad) report[bucket].fails.push(`${p.id}: ${w} → ${o.matched} (${o.tier}${o.how ? ", " + o.how : ""})`);
      else if (bucket === "james") report.james.legit++;
    }
}
const pct = (xs, q) => (xs.sort((a, b) => a - b), xs[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0);
const g = report.golden;
report.summary = {
  falseRejectRate: g.accept ? +(g.falseReject / g.accept).toFixed(4) : null,
  falseAcceptRate: g.reject ? +(g.falseAccept / g.reject).toFixed(4) : null,
  jamesFailures: report.james.fails.length,
  commonWordFailures: report.common.fails.length,
  latencyMs: { p50: +pct(times, 0.5).toFixed(3), p95: +pct(times, 0.95).toFixed(3), max: +times.reduce((m, x) => Math.max(m, x), 0).toFixed(3), calls: times.length },
  firstCallMs: { p50: +pct(firsts, 0.5).toFixed(2), p95: +pct(firsts, 0.95).toFixed(2), max: +firsts.reduce((m, x) => Math.max(m, x), 0).toFixed(2) },
};
const out = arg("--out");
if (out) writeFileSync(out, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ root, prompts: live.length, golden: g, ...report.summary }, null, 1));
