// K-pop: dbkpop.com is the purpose-built idol database (every idol: stage name, real name, group, country).
// It has no popularity data and Wikidata sitelinks rank idols badly (Seulgi above Jungkook), so the prompts that use
// these lists set headByHand: the list says who counts, the famous head is hand-tiered in prompts.ts.
import { get, key } from "../lib.mjs";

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
  async KPOP_KATSEYE_MEOVV() { return result(await idols((c) => /^(KATSEYE|MEOVV)$/i.test(c[6])), "KATSEYE and MEOVV members"); },
  async KPOP_JAPANESE() { return result(await idols((c) => c[7] === "Japan" || c[8] === "Japan"), "Japanese female idols (country or second country Japan)"); },
  async KPOP_IDOLS() {
    const all = await idols();
    return {
      source: `dbkpop.com female K-pop idol database: ${all.length} stage names`,
      method: "Every female idol in dbkpop.com's female idol table (stage names; real names are aliases). No ranking: the prompt hand-tiers the head.",
      tiers: { "deep-cut": all.map((e) => e.name) },
      aliases: Object.fromEntries(all.flatMap((e) => [...e.real].map((a) => [a, e.name]))),
    };
  },
};
