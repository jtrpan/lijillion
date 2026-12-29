// The prompt-bank rules, shared by `npm test` (game.test.ts) and `node scripts/check.mjs` (for drafts).
import type { Prompt } from "../data/prompts.ts";
import JAMES from "../data/james.json" with { type: "json" };
import { getList, getWorks } from "./lists.ts";
import { index } from "./match.ts";
import { statOf } from "./works.ts";
import { judge, key, TIERS, validAnswers } from "./scoring.ts";

/** Everything wrong with one prompt's shape: counts, tiers, the Play of the Game, collisions, list references. */
export function problems(p: Prompt): string[] {
  const out: string[] = [];
  const at = `[${p.id}]`;
  if (!/^[a-z0-9-]+$/.test(p.id)) out.push(`${at} id must be lowercase-with-dashes`);
  if (!p.prompt?.trim() || !p.category?.trim()) out.push(`${at} needs a prompt and a category`);
  if (p.alsoValid && !getList(p.alsoValid)) out.push(`${at} alsoValid "${p.alsoValid}" has no file src/data/lists/${p.alsoValid}.json`);
  const valid = validAnswers(p);
  if (valid.length < 6) out.push(`${at} needs at least 6 valid answers, has ${valid.length}`);
  const tiers = new Set(valid.map((a) => a.tier));
  if (tiers.size < 4) out.push(`${at} needs at least 4 different tiers, has ${[...tiers].join(", ")}`);
  const top = p.answers.filter((a) => a.tier === "one-in-a-krillion");
  if (top.length !== 1) out.push(`${at} needs exactly one "one-in-a-krillion" answer, has ${top.length}`);
  else if (!top[0].funFact?.trim()) out.push(`${at} the one-in-a-krillion answer "${top[0].text}" needs a funFact`);
  else if (p.hint?.toLowerCase().includes(top[0].text.toLowerCase())) out.push(`${at} the hint gives away the Play of the Game "${top[0].text}"`);
  for (const [short, full] of Object.entries(p.listAliases ?? {}))
    if (!valid.some((a) => key(a.text) === key(full))) out.push(`${at} listAliases "${short}" points at "${full}", which isn't an answer`);
  // The music lists come with a number for every answer: one written by hand has to be on the list too, or it isn't true (any more).
  const list = p.alsoValid && getList(p.alsoValid);
  if (list && (list.stat || getWorks(p.alsoValid))) for (const a of p.answers) if (a.points && !(list.stat ? list.stat(a.text) : statOf(a))) out.push(`${at} "${a.text}" isn't in ${p.alsoValid}: that list says it doesn't count`);
  const texts = p.answers.map((a) => a.text);
  for (const t of new Set(texts.filter((t, i) => texts.indexOf(t) !== i))) out.push(`${at} "${t}" is listed twice`);
  const owner = new Map<string, string>();
  for (const a of p.answers) {
    if (!(a.tier in TIERS)) out.push(`${at} "${a.text}" has unknown tier "${a.tier}"`);
    else if (a.points !== TIERS[a.tier].points) out.push(`${at} "${a.text}" is ${a.tier}, so points must be ${TIERS[a.tier].points}`);
    for (const s of [a.text, ...(a.aliases ?? [])]) {
      const k = key(s);
      if (!k) out.push(`${at} "${s}" has no letters or numbers to match on`);
      const other = owner.get(k);
      if (other && other !== a.text) out.push(`${at} "${s}" is the same as an answer/alias of "${other}"`);
      owner.set(k, a.text);
    }
  }
  return out;
}

/** The James test for one prompt: no common name/word may be autocorrected into an answer. */
export function jamesFailures(p: Prompt): string[] {
  const out: string[] = [];
  for (const w of JAMES.words) {
    const o = judge(p, w);
    if (o.tier === "miss") continue;
    // Ships, planes and circuits go by one word ("Betty" is a bomber), and F1 drivers by the last name ("Russell"); of people and characters only the ones written in `alone` do.
    const generated = o.how === "listAlias" && o.points > TIERS.schooler.points && (p.names === "drivers" ? !index(p).last.has(key(w)) : p.names ? !p.alone?.some((a) => key(a) === key(w)) : !getList(p.alsoValid)?.shortForms);
    if (o.how === "fuzzy" || o.how === "partial" || generated) out.push(`[${p.id}] "${w}" → ${o.matched} (${o.tier}, ${o.how})`);
  }
  return out;
}

/** Golden inputs: every "accept" must score, every "reject" must be a Miss, and every "ask" a real name that isn't enough on its own: a question, no points. */
export function goldenFailures(p: Prompt, g?: { accept?: string[]; ask?: string[]; reject?: string[] }): string[] {
  const out: string[] = [];
  for (const s of g?.accept ?? []) if (judge(p, s).tier === "miss") out.push(`[${p.id}] should accept "${s}"`);
  for (const s of g?.ask ?? []) {
    const o = judge(p, s, { canRetry: true });
    if (!o.retry || o.points) out.push(`[${p.id}] should ask for more after "${s}" (${o.points ? `matched ${o.matched}, ${o.tier}, ${o.how}` : "a miss"})`);
  }
  for (const s of g?.reject ?? []) {
    const o = judge(p, s);
    if (o.tier !== "miss") out.push(`[${p.id}] should reject "${s}" (matched ${o.matched}, ${o.tier}, ${o.how})`);
  }
  return out;
}
