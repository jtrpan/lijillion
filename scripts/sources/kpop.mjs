// K-pop: dbkpop.com is the purpose-built idol database (every idol: stage name, real name, group, country).
// It has no popularity data and Wikidata sitelinks rank idols badly (Seulgi above Jungkook), so the prompts that use
// these lists set headByHand: the list says who counts, the famous head is hand-tiered in prompts.ts.
import { category, get, key, noParen, sparql } from "../lib.mjs";

const cell = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&#8217;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/†/g, "").trim();

async function idols(keep = () => true) {
  const out = new Map(); // stage name → real names
  for (const sex of ["female"]) { // girl groups and female idols only (James: "we know nothing about boy groups")
    const h = await get(`https://dbkpop.com/db/${sex}-k-pop-idols/`, { text: true });
    for (const [, r] of h.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
      const c = [...r.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => cell(m[1]));
      const [, stage, full] = c;
      if (!stage || !keep(c)) continue;
      const e = out.get(key(stage)) ?? { name: stage, real: new Set() };
      if (full && key(full) !== key(stage)) e.real.add(full); // "Kim Chaewon" for Chaewon
      out.set(key(stage), e);
    }
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const result = (all, what) => ({
  source: `dbkpop.com female K-pop idol database: ${all.length} ${what}`,
  method: `Every ${what} in dbkpop.com's female idol table (stage names; real names are aliases). No ranking: the prompt hand-tiers the head.`,
  tiers: { "deep-cut": all.map((e) => e.name) },
  aliases: Object.fromEntries(all.flatMap((e) => [...e.real].map((a) => [a, e.name]))),
});

export default {
  // Every girl group in dbkpop's group table (short names are aliases: SNSD), Wikipedia's Category:South Korean girl
  // groups, and Wikidata's girl groups (Q641066) that are Korean or K-pop (KATSEYE). No ranking: the prompt tiers the head.
  async KPOP_GIRL_GROUPS() {
    const names = new Map(), aliases = {};
    const add = (n, short) => { n = noParen(n).trim(); if (!n) return; if (!names.has(key(n))) names.set(key(n), n); if (short && key(short) !== key(n)) aliases[short] = names.get(key(n)); };
    const h = await get("https://dbkpop.com/db/k-pop-girlgroups/", { text: true });
    for (const [, r] of h.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
      const c = [...r.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => cell(m[1]));
      if (c[1]) add(c[1], c[2]);
    }
    const nDb = names.size;
    for (const g of await category("South Korean girl groups")) if (!g.title.startsWith("List of")) add(g.title);
    const wd = await sparql(`SELECT DISTINCT ?l WHERE { ?i wdt:P31 wd:Q641066; rdfs:label ?l. { ?i wdt:P495 wd:Q884 } UNION { ?i wdt:P136 wd:Q213665 } FILTER(LANG(?l) IN ("en","mul")) }`);
    for (const { l } of wd) add(l);
    const all = [...names.values()].sort((a, b) => a.localeCompare(b));
    return { source: `dbkpop.com girl group table (${nDb}) + Wikipedia Category:South Korean girl groups + Wikidata Korean/K-pop girl groups: ${all.length} groups`,
      method: "Every girl group in any of the three sources; dbkpop short names are aliases. No ranking: the prompt hand-tiers the head.",
      tiers: { "deep-cut": all }, aliases };
  },
  async KPOP_KATSEYE_MEOVV() { return result(await idols((c) => /^(KATSEYE|MEOVV)$/i.test(c[6])), "KATSEYE and MEOVV members"); },
  async KPOP_JAPANESE() { return result(await idols((c) => c[7] === "Japan" || c[8] === "Japan"), "Japanese female idols (country or second country Japan)"); },
  async KPOP_IDOLS() {
    // dbkpop's table is group members only: soloists (Lee Hi, Heize, Ailee) come from Wikidata (female, genre K-pop).
    const all = await idols(), seen = new Set(all.map((e) => key(e.name)));
    const wd = await sparql(`SELECT DISTINCT ?l WHERE { ?i wdt:P136 wd:Q213665; wdt:P21 wd:Q6581072; wdt:P31 wd:Q5; rdfs:label ?l. FILTER(LANG(?l) IN ("en","mul")) }`);
    for (const { l } of wd) if (!seen.has(key(l))) { seen.add(key(l)); all.push({ name: l, real: new Set() }); }
    return {
      source: `dbkpop.com female K-pop idol database + Wikidata female K-pop artists (genre Q213665): ${all.length} names`,
      method: "Every female idol in dbkpop.com's female idol table (stage names; real names are aliases), plus every female K-pop artist on Wikidata (soloists). No ranking: the prompt hand-tiers the head.",
      tiers: { "deep-cut": all.map((e) => e.name) },
      aliases: Object.fromEntries(all.flatMap((e) => [...e.real].map((a) => [a, e.name]))),
    };
  },
};
