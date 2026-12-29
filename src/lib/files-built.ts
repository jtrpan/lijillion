// A build's answers: one file per category (hand answers) and one per generated list, in assets/answers/, written by vite.config.ts.
// Their names never change, so a tab opened before a deploy still finds them; the page's bank file knows the version of each.
import type { Body, Common } from "./files.ts";
import type { ListFile } from "./lists.ts";
import { unpack } from "./pack.ts";
import type { Slices } from "./slices.ts";
import { join, unveil } from "./veil.ts";

/** Set by assets/bank-….js, which index.html runs before the game. */
declare const lijillion: { files: Record<string, string>; late?: Record<string, number> };
/** The lists that a phone doesn't save ahead for offline play, with their size in kilobytes. */
export const late = (typeof lijillion === "undefined" ? undefined : lijillion.late) ?? {}; // vite.config.ts reads this file too
const HERE = import.meta.url; // /assets/index-….js

export const answersFile = (category: string) => `${category.normalize("NFKD").replace(/[^\w]+/g, "-").toLowerCase()}.txt`;

const asked = new Set<string>();
/** Asks for what this tab has read once more: the browser still has it, and a worker that wasn't there the first time (a first visit) keeps it for offline play. */
export const askAgain = () => asked.forEach((url) => void fetch(url).catch(() => undefined));

/** One file, piece by piece: a line is one piece, a veiled JSON text in quotes (the lists are also scripts: builds before 27 Dec 2026 import them). */
async function read<T>(file: string, s: Slices, each: (piece: T) => void) {
  const v = lijillion.files[file];
  const get = async (init?: RequestInit) => {
    const url = new URL(`answers/${file}?v=${v}`, HERE).href, r = await fetch(url, init);
    if (!r.ok) throw new Error(`${r.status} ${file}`);
    asked.add(url);
    return r.text();
  };
  let text = await get();
  if (!text.startsWith(`//${v}\n`)) text = await get({ cache: "reload" }); // some cache's older copy
  let any = false;
  for (let at = 0, end; at < text.length; at = end + 1) {
    end = text.indexOf("\n", at);
    if (end < 0) end = text.length;
    if (text[at] !== '"') continue;
    await s.breathe();
    each(JSON.parse(unveil(JSON.parse(text.slice(at, text.lastIndexOf('"', end) + 1)))) as T);
    any = true;
  }
  if (!any) throw new Error(`nothing in ${file}`); // a host's "not found" page
}

export async function readList(name: string, s: Slices): Promise<ListFile> {
  const list = {} as ListFile;
  await read<Partial<ListFile>>(`${name}.json.js`, s, (piece) => join(list, piece));
  if (list.packed) list.works = await s.run(unpack(list.packed));
  delete list.packed;
  return list;
}

export async function readAnswers(category: string, s: Slices): Promise<[id: string, body: Body][]> {
  const all: [string, Body][] = [];
  await read<[string, Body]>(answersFile(category), s, (x) => all.push(x));
  return all;
}

export async function readCommon(s: Slices): Promise<Common> {
  let all: Common | undefined;
  await read<Common>("common.txt", s, (x) => (all = x));
  return all!;
}
