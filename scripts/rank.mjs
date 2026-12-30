#!/usr/bin/env node
// Who gets which points, decided by a real number: how many people can name it (scripts/ranks/recall.mjs) where somebody counted that, else pick rates, sales, reads (scripts/ranks/*.json).
//   node scripts/rank.mjs                 what would change in every prompt of PLAN, nothing written
//   node scripts/rank.mjs ow-tank f1-…    just these
//   node scripts/rank.mjs --write         put it in prompts.ts (run `npm test` afterwards)
//   node scripts/rank.mjs --json f.json   the before and after as data
// A prompt keeps its shape: as many Body Shots, Final Blows, Headshots and Team Wipes as before. The number only says who is in which.
// Stay as written: the Play of the Game, one or two Boops (the "clever" pick everybody makes is a judgement; three or more are just another
// step on the ladder), whatever has no number, and whatever `keep` names, with the reason. A hand-written answer moves one step at most, and two
// answers that are as good as level don't swap (within 15%, or closer than the tries behind a quiz can tell apart). `at` puts one answer where the number would be silly, with the reason. A note that ends on a tier's name
// ("Team Wipe.") gets the new one, and the prompt's `sources` a line that says where the order comes from. Run it on main's prompts.ts: a second run moves things on.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import "../src/lib/lists-node.ts";
import { PROMPTS } from "../src/data/prompts.ts";
import { index, key, POINTS } from "../src/lib/match.ts";
import { PLAN } from "./ranks/plan.mjs";
import { RECALL, RETRIEVED, drivers, odds } from "./ranks/recall.mjs";

const SAYS = { plankton: "Body Shot", "too-clever": "Boop", schooler: "Final Blow", rare: "Headshot", "deep-cut": "Team Wipe" };
const DIR = new URL("./ranks/", import.meta.url), FILE = new URL("../src/data/prompts.ts", import.meta.url);
export const DATA = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, DIR), "utf8"))]));
/** A file in scripts/ranks/, or "recall:<quiz>+<quiz>" / "recall-drivers" out of scripts/ranks/recall.mjs. */
function data(from) {
  if (!DATA[from] && from.startsWith("recall")) {
    const ids = from === "recall-drivers" ? ["f1-drivers"] : from.slice(7).split("+"), map = from === "recall-drivers" ? drivers(DATA["f1-drivers"].numbers) : odds(...ids);
    DATA[from] = { credit: `how many people can name each one, ${ids.reduce((n, i) => n + RECALL[i].taken, 0).toLocaleString("en")} tries (${ids.map((i) => RECALL[i].url).join(", ")})`, retrieved: RETRIEVED, tries: ids.reduce((n, i) => n + RECALL[i].taken, 0), numbers: Object.fromEntries([...map].map(([n, v]) => [n, { odds: v }])) };
  }
  if (!DATA[from]) throw new Error(`no scripts/ranks/${from}.json`);
  return DATA[from];
}
const LADDER = ["plankton", "too-clever", "schooler", "rare", "deep-cut"], NEAR = 1.15;

/** The answers of one prompt with their number and their new tier, best known first. */
export function rank(p, plan) {
  const ix = index(p), values = pairs(plan.by).map(([from, score]) => {
    const d = data(from), value = new Map();
    for (const [name, row] of Object.entries(d.numbers)) {
      const a = ix.exact.get(key(plan.names?.[name] ?? name))?.a, n = a && score(row, name, d);
      if (a?.points && n > (value.get(a) ?? -1)) value.set(a, n);
    }
    return value;
  });
  // Two numbers for the same answers (how many people can name a champion, how often he's played) count the same: each on its own scale, and then the middle.
  const value = values.length > 1 ? middle(values) : values[0];
  const keep = new Set(Object.keys(plan.keep ?? {}).map((n) => { const a = ix.exact.get(key(n))?.a; if (!a) throw new Error(`[${p.id}] keep: no answer "${n}"`); return a; }));
  const fixed = new Map(Object.entries(plan.at ?? {}).map(([n, [tier]]) => { const a = ix.exact.get(key(n))?.a; if (!a) throw new Error(`[${p.id}] at: no answer "${n}"`); return [a, tier]; }));
  const boops = ix.valid.filter((a) => a.tier === "too-clever").length, ladder = LADDER.filter((t) => t !== "too-clever" || boops > 2);
  const all = ix.valid.filter((a) => value.has(a) && !keep.has(a) && !fixed.has(a) && ladder.includes(a.tier));
  const size = ladder.map((t) => plan.sizes?.[t] ?? all.filter((a) => a.tier === t).length);
  const at = (a) => ladder.indexOf(a.tier);
  all.sort((a, b) => value.get(b) - value.get(a) || at(a) - at(b));
  // `tail`: the number says what everybody picks, not what comes to mind first (Fireball), so the hand's order stands. Only this changes: an answer that is one of the `tail`
  // most picked of all, and gets picked more than the middle one of the hand's Final Blows, doesn't pay like a rare one. One that only the list had goes to 30, a
  // hand-written one a step down.
  if (plan.tail) {
    const mid = p.answers.filter((a) => a.tier === "schooler" && value.has(a)).map((a) => value.get(a)).sort((a, b) => b - a), [from, score] = pairs(plan.by)[0], top = Object.entries(data(from).numbers).map(([n, r]) => score(r, n, data(from))).sort((a, b) => b - a);
    const line = Math.max(mid[mid.length >> 1], top[plan.tail - 1]);
    const to = (a) => (at(a) < ladder.indexOf("rare") || !(value.get(a) >= line) ? a.tier : p.answers.includes(a) && a.tier === "deep-cut" ? "rare" : "schooler");
    return { all: all.map((a) => ({ a, n: value.get(a), was: a.tier, now: to(a) })), left: ix.valid.filter((a) => !value.has(a) && a.tier !== "one-in-a-krillion"), value };
  }
  // Two answers within 15% of each other, or closer than that many tries can tell apart (95 in 100), are level.
  const tries = values.length === 1 ? data(pairs(plan.by)[0][0]).tries : 0, noise = (odds) => (1 + odds) ** 2 / (tries * odds);
  const near = (a, b) => Math.log(a / b) < Math.max(Math.log(NEAR), tries ? 1.96 * Math.sqrt(noise(a) + noise(b)) : 0);
  const now = new Map();
  // Somebody chose the tier of a hand-written answer: the number moves it one step at most (`free`: as far as it says). One that only a list had goes anywhere but
  // among the Body Shots: those are picked by hand.
  const hand = new Set(p.answers), step = (a) => (plan.free || !hand.has(a) ? 9 : 1);
  const can = (a, s) => Math.abs(at(a) - s) <= step(a) && (hand.has(a) || s >= ladder.indexOf("schooler") || at(a) === s);
  ladder.forEach((t, s) => {
    const last = s === ladder.length - 1, open = all.filter((a) => !now.has(a));
    const must = open.filter((a) => last || at(a) + step(a) <= s), may = open.filter((a) => !must.includes(a) && can(a, s));
    for (const a of [...must, ...may.slice(0, Math.max(0, size[s] - must.length))]) now.set(a, s);
  });
  // Near-ties across a line stay the way they were.
  for (let again = true; again; ) {
    again = false;
    for (const a of all) for (const b of all)
      if (now.get(a) + 1 === now.get(b) && at(a) >= now.get(b) && at(b) <= now.get(a) && can(a, now.get(b)) && can(b, now.get(a)) && near(value.get(a), value.get(b))) { const s = now.get(a); now.set(a, now.get(b)), now.set(b, s), (again = true); }
  }
  return { all: [...all.map((a) => [a, ladder[now.get(a)]]), ...fixed].map(([a, t]) => ({ a, n: value.get(a), was: a.tier, now: t })), left: ix.valid.filter((a) => !value.has(a) && !fixed.has(a) && a.tier !== "one-in-a-krillion"), value };
}
function middle(values) {
  const all = new Set(values.flatMap((v) => [...v.keys()])), both = [...all].filter((a) => values.every((v) => v.has(a))), logs = values.map((v) => both.map((a) => Math.log(v.get(a))));
  const mean = logs.map((l) => l.reduce((x, y) => x + y, 0) / l.length), sd = logs.map((l, i) => Math.sqrt(l.reduce((x, y) => x + (y - mean[i]) ** 2, 0) / l.length));
  return new Map([...all].map((a) => { const z = values.flatMap((v, i) => (v.has(a) ? [(Math.log(v.get(a)) - mean[i]) / sd[i]] : [])); return [a, Math.exp(z.reduce((x, y) => x + y, 0) / z.length)]; }));
}
const pairs = (by) => (Array.isArray(by[0]) ? by : [by]);

if (process.argv[1]?.endsWith("/rank.mjs")) {
  const args = process.argv.slice(2), write = args.includes("--write"), j = args.indexOf("--json"), out = j < 0 ? "" : args[j + 1];
  const only = args.filter((a) => !a.startsWith("--") && a !== out), report = [];
  let text = readFileSync(FILE, "utf8"), prompts = 0, answers = 0;
  for (const [id, plan] of Object.entries(PLAN)) {
    if (only.length && !only.includes(id)) continue;
    const p = PROMPTS.find((x) => x.id === id);
    if (!p) { console.warn(`${id} isn't in the bank any more`); continue; }
    const { all, left } = rank(p, plan), moved = all.filter((x) => x.was !== x.now);
    report.push({ id, category: p.category, prompt: p.prompt, by: pairs(plan.by).map(([d]) => d), rows: all.map(({ a, n, was, now }) => ({ name: a.text, n, was: POINTS[was], now: POINTS[now], hand: p.answers.includes(a), note: a.note })), left: left.length, keep: plan.keep });
    if (moved.length) prompts++, (answers += moved.length);
    if (write) text = put(text, p, moved, pairs(plan.by).map(([d]) => `Order: ${data(d).credit}, retrieved ${data(d).retrieved}`));
    else {
      console.log(`\n${id}  (${moved.length} of ${all.length} move, ${left.length} without a number)`);
      for (const t of LADDER) { const l = all.filter((x) => x.now === t); if (l.length) console.log(`  ${String(POINTS[t]).padStart(2)}: ${l.slice(0, 45).map((x) => x.a.text + (x.was !== t ? ` [${POINTS[x.was]}]` : "")).join(", ")}${l.length > 45 ? ` +${l.length - 45}` : ""}`); }
      if (left.length) console.log(`  no number: ${left.slice(0, 25).map((a) => `${a.text} ${a.points}`).join(", ")}${left.length > 25 ? ` +${left.length - 25}` : ""}`);
    }
  }
  if (write) writeFileSync(FILE, text);
  if (out) writeFileSync(out, JSON.stringify(report, null, 1));
  console.log(`\n${prompts} prompts, ${answers} answers ${write ? "changed" : "would change"}.`);
}

/** Changes tier and points where they stand; an answer that only the generated list had gets a line of its own. */
function put(text, p, moved, credit) {
  if (!moved.length) return text;
  const from = text.indexOf(`\n    id: "${p.id}",`), start = text.indexOf("\n    answers: [", from), end = text.indexOf("\n    ],", start);
  if (from < 0 || start < 0 || end < 0) throw new Error(`can't find ${p.id} in prompts.ts`);
  let body = text.slice(start, end), head = text.slice(from, start);
  // Some short names only count for an answer everybody knows ("Tesla", "Stewart"). One that counted before still does: it's written down as another name.
  const tiers = new Map(moved.map((m) => [m.a, m.now])), more = new Map(), set = (a) => ({ ...a, tier: tiers.get(a), points: POINTS[tiers.get(a)] });
  const after = index({ ...p, answers: [...p.answers.map((a) => (tiers.has(a) ? set(a) : a)), ...moved.filter((m) => !p.answers.includes(m.a)).map((m) => ({ text: m.a.text, tier: m.now, points: POINTS[m.now] }))] }).exact;
  for (const [k, e] of index(p).exact) if (tiers.has(e.a) && !after.has(k)) more.set(e.a, [...(more.get(e.a) ?? []), e.s]);
  for (const { a, was, now } of moved) {
    const q = JSON.stringify(a.text), names = [...(a.aliases ?? []), ...(more.get(a) ?? [])];
    if (more.has(a)) console.log(`${p.id}: ${a.text} keeps ${more.get(a).join(", ")}`);
    const aka = more.has(a) ? ` aliases: [${names.map((n) => JSON.stringify(n)).join(", ")}],` : "";
    if (!p.answers.includes(a)) { body += `\n      { text: ${q},${aka} tier: "${now}", points: ${POINTS[now]} },`; continue; }
    const i = body.indexOf(`{ text: ${q},`), next = body.indexOf("\n      {", i), stop = next < 0 ? body.length : next;
    if (i < 0) throw new Error(`can't find ${p.id}: ${a.text}`);
    const entry = body.slice(i, stop).replace(/tier: "[a-z-]+", points: \d+/, `tier: "${now}", points: ${POINTS[now]}`)
      .replace(new RegExp(`\\b${SAYS[was]}(?=[.!,)]|\\\\?")`, "g"), SAYS[now]);
    const named = aka ? entry.replace(/ aliases: \[[^\]]*\],/, "").replace(`{ text: ${q},`, () => `{ text: ${q},${aka}`) : entry;
    body = body.slice(0, i) + named + body.slice(stop);
  }
  const lines = credit.filter((c) => !head.includes(c)).map((c) => JSON.stringify(c)).join(", ");
  if (lines) head = /\n    sources: \[/.test(head) ? head.replace(/(\n    sources: \[.*?)\](,?(?:\n|$))/s, (_, l, e) => `${l}${/\[\s*$/.test(l) ? "" : ", "}${lines}]${e}`) : `${head}\n    sources: [${lines}],`;
  return text.slice(0, from) + head + body + text.slice(end);
}
