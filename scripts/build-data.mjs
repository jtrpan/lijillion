#!/usr/bin/env node
// `npm run data` rebuilds every generated answer list into src/data/lists/<NAME>.json (needs internet; cached a day).
//   node scripts/build-data.mjs                 rebuild and write every list
//   node scripts/build-data.mjs NHL_TEAMS ...   dry run: print the tiers of just these, write nothing
//   node scripts/build-data.mjs --write A B     rebuild and write just these
//   node scripts/build-data.mjs --list          every source name, by file
//
// Sources live in scripts/sources/*.mjs (each `export default { NAME: async () => result }`), helpers in
// scripts/lib.mjs. A result is { source, tiers, aliases?, method?, query?, shortForms? } (byQuantile() gives
// tiers/aliases/method), or the older [source, { tier: [names], aliases }] pair.
//
// Rarity works like Krillion's: a familiarity score per answer (games played, wins, races held, Wikidata
// sitelinks, Wikipedia page views, word frequency), cut into tiers by position. Hand answers in prompts.ts win.
import { readdirSync, writeFileSync } from "node:fs";
import { addSecond, fetched, krillionShape, SHAPE_NOTE } from "./lib.mjs";

const DIR = new URL("./sources/", import.meta.url);
const OUT = new URL("../src/data/lists/", import.meta.url);
const SOURCES = {};
const FILE_OF = {};
for (const f of readdirSync(DIR).filter((f) => f.endsWith(".mjs")).sort()) {
  let mod;
  try {
    mod = await import(new URL(f, DIR));
  } catch (e) {
    console.warn(`⚠️  skipping scripts/sources/${f}: ${e.message}`); // someone else's file mid-edit shouldn't block yours
    continue;
  }
  for (const [name, fn] of Object.entries(mod.default)) {
    if (SOURCES[name]) throw new Error(`${name} is defined in both ${FILE_OF[name]} and ${f}`);
    SOURCES[name] = fn;
    FILE_OF[name] = f;
  }
}

const args = process.argv.slice(2);
if (args.includes("--list")) {
  for (const [n, f] of Object.entries(FILE_OF)) console.log(`${f.padEnd(16)} ${n}`);
  process.exit(0);
}
const write = !args.length || args.includes("--write");
const only = args.filter((a) => !a.startsWith("--"));
for (const n of only) if (!SOURCES[n]) throw new Error(`no source ${n} (see --list)`);

const today = new Date().toISOString().slice(0, 10);
/** Wiki leftovers: page addresses that aren't names go, HTML codes become the character. */
const JUNK = /\/zh-\w+$|\]\]|^Category:/;
const tidy = (l) => l.filter((n) => !JUNK.test(n)).map((n) => n.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&eacute;/g, "é").replace(/&amp;/g, "&"));
for (const [name, fn] of Object.entries(SOURCES)) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write(`${name}… `);
  fetched.length = 0;
  const r = await fn();
  const { source, tiers: raw, aliases = {}, method, query, shortForms } = Array.isArray(r)
    ? { source: r[0], tiers: Object.fromEntries(Object.entries(r[1]).filter(([k]) => k !== "aliases" && k !== "shortForms")), aliases: r[1].aliases ?? {}, shortForms: r[1].shortForms }
    : r;
  const { tiers, exact, aliases: second } = addSecond(name, krillionShape(Object.fromEntries(Object.entries(raw).map(([t, l]) => [t, tidy(l)]))), r.exact);
  for (const [a, n] of Object.entries(second)) aliases[a] ??= n;
  for (const a of Object.keys(aliases)) aliases[a] = tidy([aliases[a]])[0] ?? aliases[a];
  const counts = Object.entries(tiers).map(([t, l]) => `${t} ${l.length}`).join(", ");
  console.log(`${counts}, aliases ${Object.keys(aliases).length}`);
  if (!write) {
    for (const [t, l] of Object.entries(tiers)) console.log(`   ${t}: ${l.slice(0, 14).join(" · ")}`);
    console.log(`   aliases: ${Object.entries(aliases).slice(0, 14).map((x) => x.join("→")).join(" · ")}`);
    continue;
  }
  const file = {
    name, source, retrieved: today, method: `${method ?? "Tiers from the source's own ranking (see this source in scripts/sources/)."} ${SHAPE_NOTE}`,
    ...(query ? { query } : {}), fetched: [...new Set(fetched)].slice(0, 20), ...(shortForms ? { shortForms } : {}), tiers, ...(exact && { exact }), aliases,
  };
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(file, null, 1) + "\n");
}
