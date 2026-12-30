// Browser only: loads what a prompt needs when a game needs it (its answers, its generated list, the common words), and builds its index.
import type { Prompt } from "../data/prompts.ts";
import { promptById } from "./daily.ts";
import { askAgain, late, readAnswers, readCommon, readList } from "./files.ts";
import { indexing } from "./match.ts";
import { hasList, listFile, registerList, setCommon } from "./lists.ts";
import { Slices, type Pace } from "./slices.ts";

export { askAgain };
/** Its answers are in. In dev always; a build loads them per category. */
export const hasAnswers = (p: Prompt) => !!p.answers;

/** One download per file at a time, retried when it fails (a deploy, a flaky phone connection), and in a hurry as soon as one of those waiting for it is. */
const loading = new Map<string, { waiting: Pace[]; done: Promise<void> }>();
function once(what: string, pace: Pace, load: (s: Slices) => Promise<void>): Promise<void> {
  const busy = loading.get(what);
  if (busy) return busy.waiting.push(pace), busy.done;
  const waiting = [pace], s = new Slices({ get light() { return waiting.every((p) => p.light); } });
  const retry = async () => {
    for (let i = 0; ; i++) {
      try { return await load(s); }
      catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
  };
  const done = retry().finally(() => loading.delete(what));
  loading.set(what, { waiting, done });
  return done;
}

let common = false;
/** Load the answers and lists these prompts need. Throws if one still won't load: a game judged without its list would call
 *  real answers wrong, so callers must not carry on silently. */
export async function loadLists(prompts: Prompt[], pace: Pace = { light: false }) {
  const lists = () => Promise.all([...new Set(prompts.map((p) => p.alsoValid).filter((n): n is string => !!n && !hasList(n)).map(listFile))]
    .map((n) => once(n, pace, async (s) => registerList(await readList(n, s)))));
  const words = common ? undefined : once("common", pace, async (s) => { setCommon(await readCommon(s)); common = true; }).catch(() => undefined);
  await Promise.all([words, lists(), loadAnswers(prompts, pace)]);
  await lists(); // a tab older than the last deploy gets the newest answers, and those can name another list
}
/** Only the hand answers: enough to show the Play of the Game. */
export async function loadAnswers(prompts: Prompt[], pace: Pace = { light: false }) {
  await Promise.all([...new Set(prompts.filter((p) => !hasAnswers(p)).map((p) => p.category))].map((c) => once(c, pace, async (s) => {
    for (const [id, body] of await readAnswers(c, s)) {
      const p = promptById(id);
      if (p && !hasAnswers(p)) Object.assign(p, { alsoValid: undefined }, body);
    }
  })));
  const lost = prompts.find((p) => !hasAnswers(p));
  if (lost) throw new Error(`no answers for ${lost.id}`); // cut from the bank since this tab was opened
}

const ready = new WeakSet<Prompt>();
export const isReady = (p: Prompt) => ready.has(p);
const jobs = new Map<Prompt, { pace: { light: boolean }; done: Promise<void> }>();
/** Load one prompt's answers and build its index before the clock starts, in slices, so nothing freezes. `light`: nobody is
 *  waiting for it yet, so it takes it easy, until somebody asks without `light`. */
export function prepare(p: Prompt, light = false): Promise<void> {
  if (ready.has(p)) return Promise.resolve();
  const busy = jobs.get(p);
  if (busy) {
    busy.pace.light &&= light;
    return busy.done;
  }
  const pace = { light };
  const work = async () => {
    await loadLists([p], pace); // the common words too: an index built without them drops short forms for good
    await new Slices(pace).run(indexing(p));
    ready.add(p);
  };
  const done = work().finally(() => jobs.delete(p));
  jobs.set(p, { pace, done });
  return done;
}

/** How many kilobytes a prompt still needs that no phone saves ahead for offline play: the songs, albums and artists. 0 for every other prompt. */
export const heavy = (p: Prompt) => (p.alsoValid && !hasList(p.alsoValid) ? late[listFile(p.alsoValid)] ?? 0 : 0);
/** Its files aren't all here yet. */
export const waiting = (p: Prompt) => !hasAnswers(p) || (!!p.alsoValid && !hasList(p.alsoValid));
/** How long a match waits for one of those before it takes another prompt, where it can (Practice and Nerf This!). */
export const ENOUGH = 6000;
/** One at a time, in the order they're played, so the next one never shares the connection with the last one. */
export async function loadHeavy(prompts: Prompt[]) {
  for (const p of prompts) if (heavy(p)) await loadLists([p], { light: true }).catch(() => undefined);
}
/** The rounds still to come, one after the other, while this one is played. All their files come first: a phone may lose its connection. */
export async function prepareRest(prompts: Prompt[]) {
  void loadLists(prompts.filter((p) => !heavy(p)), { light: true }).catch(() => undefined).then(() => loadHeavy(prompts));
  for (const p of prompts) await prepare(p, true).catch(() => undefined);
}
