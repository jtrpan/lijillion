#!/usr/bin/env node
// Turns what collect.mjs brought home into the answer lists of the music prompts (src/data/lists/).
//   node scripts/streams/build.mjs <data folder> [NAME ...]     only these lists; none = all of them
// The lists are rows instead of tiers (src/lib/lists.ts): the game shows the number next to the answer.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [dir, ...only] = process.argv.slice(2);
if (!dir) throw new Error("which folder has the data?");
export const DATA = pathToFileURL(resolve(dir) + "/");
const OUT = new URL("../../src/data/lists/", import.meta.url);
export const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "").replace(/^the(?=.{3})/, "");
export const raw = (f) => readFileSync(new URL(f, DATA));
export const json = (f) => JSON.parse(raw(f));
const today = new Date().toISOString().slice(0, 10);

/** Other names, if nobody else goes by them: a name of its own always wins, and one that two of them share is nobody's. */
export function fair(names, others) {
  const own = new Set(names.map(key)), whose = new Map();
  for (const [other, name] of others) { const k = key(other); if (k.length > 1 && !own.has(k)) whose.set(k, whose.has(k) && whose.get(k)[1] !== name ? [other, null] : [whose.get(k)?.[0] ?? other, name]); }
  return Object.fromEntries([...whose.values()].filter(([, n]) => n));
}

const LISTS = {
  /** Every podcast in the top 200 of Canada, the US, the UK or Australia, overall or in its category. Best place first, the overall charts of Canada and the US ahead. */
  PODCASTS() {
    const all = Object.values(json("podcasts.json")), place = ([c, g, n]) => n + (c === "ca" || c === "us" ? 0 : 150) + (g ? 400 : 0);
    const best = new Map();
    for (const p of all) {
      const name = p.n.replace(/\s+/g, " ").trim(), at = Math.min(...p.at.map(place)) + Math.max(0, 20 - p.at.length) * 5; // on more charts: better known
      if (!best.has(key(name)) || at < best.get(key(name)).at) best.set(key(name), { name, at });
    }
    const list = [...best.values()].sort((a, b) => a.at - b.at || a.name.localeCompare(b.name)).map((x) => x.name), others = [];
    const cut = (s) => s.replace(/\s*(?:\b(?:with|w\/|hosted by|from NPR|by)\s.*|[|(\[].*|\s[-–—]\s.*|:\s.*)$/i, "").trim();
    const plain = (s) => s.replace(/^the\s+/i, "").replace(/\s+(?:the\s+)?(?:podcast|show|pod|radio)$/i, "").replace(/\s+podcast$/i, "").trim();
    for (const n of list) for (const a of new Set([cut(n), plain(n), plain(cut(n)), cut(n).replace(/\s+podcast$/i, "")])) if (a.length > 2 && a !== n && !/^(the|a|an|my|this|with|on|in|of|and)$/i.test(a)) others.push([a, n]);
    const charted = Object.values(json("podcasts.json")).filter((p) => p.at.some(([c, g]) => !g && (c === "ca" || c === "us"))).length;
    return { source: `Apple Podcasts charts (itunes.apple.com/<country>/rss/toppodcasts): the top 200 of Canada, the US, the UK and Australia, overall and in 19 categories: ${list.length} podcasts`,
      method: "Best place first: the overall charts of Canada and the US, then the UK's and Australia's, then the categories. Nobody publishes how many listeners a podcast has.",
      query: "top 200 = limit=200, category = genre=<id>", tiers: shape(list), aliases: fair(list, others), shortForms: "nicknames", known: charted };
  },
};

/** Krillion's tier sizes (krillionShape in scripts/lib.mjs), for a list that's in order already. */
export function shape(l) {
  const n = l.length, a = n <= 50 ? 5 : Math.round(3.1 * n ** 0.26), b = n <= 50 ? 8 : Math.round(1.7 * n ** 0.56);
  return { schooler: l.slice(0, a), rare: l.slice(a, a + b), "deep-cut": l.slice(a + b) };
}

for (const [name, make] of Object.entries(LISTS)) {
  if (only.length && !only.includes(name)) continue;
  const { source, method, query, ...rest } = make();
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify({ name, source, retrieved: today, method, ...(query && { query }), tiers: {}, ...rest }, null, 1) + "\n");
  console.log(name.padEnd(18), (rest.works ?? rest.artists ?? Object.values(rest.tiers).flat()).length, "answers,", Object.keys(rest.aliases ?? {}).length, "other names");
}
