// Browser only: loads what a prompt needs when a game needs it (its answers, its generated list, the common words), and builds its index.
import type { Prompt } from "../data/prompts.ts";
import { promptById } from "./daily.ts";
import { readAnswers, readCommon, readList } from "./files.ts";
import { indexing } from "./match.ts";
import { hasList, registerList, setCommon } from "./lists.ts";
import { Slices, type Pace } from "./slices.ts";

/** Its answers are in. In dev always; a build loads them per category. */
export const hasAnswers = (p: Prompt) => !!p.answers;

/** One download per file at a time, retried when it fails (a deploy, a flaky phone connection). */
const loading = new Map<string, Promise<void>>();
function once(what: string, load: () => Promise<void>) {
  const retry = async () => {
    for (let i = 0; ; i++) {
      try { return await load(); }
      catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
  };
  if (!loading.has(what)) loading.set(what, retry().finally(() => loading.delete(what)));
  return loading.get(what)!;
}

let common = false;
/** Load the answers and lists these prompts need. Throws if one still won't load: a game judged without its list would call
 *  real answers wrong, so callers must not carry on silently. */
export async function loadLists(prompts: Prompt[], pace: Pace = { light: false }) {
  const lists = () => Promise.all([...new Set(prompts.map((p) => p.alsoValid).filter((n): n is string => !!n && !hasList(n)))]
    .map((n) => once(n, async () => registerList(await readList(n, new Slices(pace))))));
  const words = common ? undefined : once("common", async () => { setCommon(await readCommon(new Slices(pace))); common = true; }).catch(() => undefined);
  await Promise.all([words, lists(), loadAnswers(prompts, pace)]);
  await lists(); // a tab older than the last deploy gets the newest answers, and those can name another list
}
/** Only the hand answers: enough to show the Play of the Game. */
export async function loadAnswers(prompts: Prompt[], pace: Pace = { light: false }) {
  await Promise.all([...new Set(prompts.filter((p) => !hasAnswers(p)).map((p) => p.category))].map((c) => once(c, async () => {
    for (const [id, body] of await readAnswers(c, new Slices(pace))) {
      const p = promptById(id);
      if (p && !hasAnswers(p)) Object.assign(p, body);
    }
  })));
  const lost = prompts.find((p) => !hasAnswers(p));
  if (lost) throw new Error(`no answers for ${lost.id}`); // cut from the bank since this tab was opened
}

const ready = new WeakSet<Prompt>();
export const isReady = (p: Prompt) => ready.has(p);
const jobs = new Map<Prompt, { pace: Pace; done: Promise<void> }>();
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
/** The rounds still to come, one after the other, while this one is played. All their files come first: a phone may lose its connection. */
export async function prepareRest(prompts: Prompt[]) {
  void loadLists(prompts, { light: true }).catch(() => undefined);
  for (const p of prompts) await prepare(p, true).catch(() => undefined);
}
