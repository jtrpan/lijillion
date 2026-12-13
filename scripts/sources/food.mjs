// Food track: fruit, vegetables, dishes by cuisine, menus, chains... (James's rule: purpose-built data first).
// Familiarity (Krillion-style): one-word names use wordfreq Zipf; multi-word names use Wikipedia page views of their
// own article, mapped onto the Zipf scale by a straight-line fit on the same list's one-word names (wordfreq can't
// rate phrases: it scores "sweet cup" like "cup"). Plankton is always left to the hand answers in prompts.ts.
import { execFileSync } from "node:child_process";
import { between, byQuantile, clean, firstCells, isCommonWord, key, link, noParen, pageviews, wikitext, zipf } from "../lib.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const PY = ROOT + ".venv/bin/python";

/**
 * WordNet nouns under `roots`, down to `depth` levels; anything deeper (cultivars like "Granny Smith") becomes an alias
 * of its ancestor at that depth, so a variety scores as its fruit. One entry per synset, most common lemma as the name.
 */
function wn(roots, { exclude = [], depth = 2 } = {}) {
  const code = `
import json, re, sys
import nltk
nltk.data.path.insert(0, ${JSON.stringify(ROOT + ".venv/nltk_data")})
from nltk.corpus import wordnet as wn
from wordfreq import zipf_frequency as z
roots, exclude, depth = json.loads(sys.argv[1])
banned = set()
for x in exclude:
    s = wn.synset(x); banned |= {s, *s.closure(lambda t: t.hyponyms() + t.instance_hyponyms())}
out, seen = {}, set()
def lem(s):
    ls = [l.name().replace("_", " ") for l in s.lemmas()]
    return [l for l in dict.fromkeys(ls) if not re.search(r"\\d", l) and len(l) > 1]
def walk(s, d, anchor):
    for c in s.hyponyms() + s.instance_hyponyms():
        if c in banned or c in seen: continue
        seen.add(c)
        if d < depth:
            ls = sorted(lem(c), key=lambda l: z(l, "en"), reverse=True)
            if not ls: continue
            out[c.name()] = {"name": ls[0], "aliases": ls[1:], "zipf": round(z(ls[0], "en"), 2), "synset": c.name()}
            walk(c, d + 1, c.name())
        else:
            if anchor in out: out[anchor]["aliases"] += lem(c)
            walk(c, d + 1, anchor)
for r in roots:
    walk(wn.synset(r), 0, None)
print(json.dumps(list(out.values())))
`;
  return JSON.parse(execFileSync(PY, ["-c", code, JSON.stringify([roots, exclude, depth])], { maxBuffer: 1 << 28 }).toString());
}

const isMulti = (n) => /[\s-]/.test(n.trim());
/**
 * Sets e.score on every entry (see the header). Entries: { name, title?, aliases? }. A page view only counts when the
 * name's article is its own: a redirect into a "List of …" page, a `generic` page, or a sibling entry's page doesn't.
 */
async function familiarity(entries, { generic = [] } = {}) {
  const z = zipf([...new Set(entries.map((e) => e.name))]);
  const pv = await pageviews(entries.map((e) => e.title ?? e.name));
  const names = new Set(entries.map((e) => key(e.name)));
  const gen = new Set(generic.map(key));
  const views = (e) => {
    const { views: v, page } = pv.get(e.title ?? e.name);
    const own = key(noParen(page));
    if (/^List of|^Lists of|^Glossary/.test(page) || gen.has(own)) return -1;
    if (own !== key(e.name) && names.has(own) && !(e.title && key(noParen(e.title)) === own)) return -1; // a sibling's page
    return v;
  };
  const pts = entries.filter((e) => !isMulti(e.name) && z[e.name] > 0 && views(e) > 0).map((e) => [Math.log10(views(e)), z[e.name]]);
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / (pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0) || 1);
  const a = my - b * mx;
  const top = Math.max(...entries.filter((e) => !isMulti(e.name)).map((e) => z[e.name] ?? 0));
  for (const e of entries) {
    const v = views(e);
    const fit = v > 0 ? Math.min(top, Math.max(0, a + b * Math.log10(v))) : 0;
    e.score = Math.round((isMulti(e.name) || !(z[e.name] > 0) ? fit : z[e.name]) * 100) / 100;
  }
  return { fit: `zipf ≈ ${a.toFixed(2)} + ${b.toFixed(2)}·log10(views), from ${n} one-word names` };
}

/** Merge entries that share a name (keeping every alias and the first title), drop names in `drop`, apply `rename`. */
function merge(entries, { drop = [], rename = {} } = {}) {
  const out = new Map();
  const banned = new Set(drop.map(key));
  const ren = Object.fromEntries(Object.entries(rename).map(([k, v]) => [key(k), v]));
  for (const e0 of entries) {
    const name = ren[key(e0.name)] ?? e0.name;
    const e = { ...e0, name, aliases: [...(e0.aliases ?? []), ...(name !== e0.name ? [e0.name] : [])] };
    if (!key(name) || banned.has(key(name))) continue;
    const cur = out.get(key(name));
    if (cur) cur.aliases.push(...e.aliases);
    else out.set(key(name), e);
  }
  for (const e of out.values()) e.aliases = [...new Set(e.aliases)].filter((a) => !banned.has(key(a)) && key(a) !== key(e.name));
  return [...out.values()];
}

/** Rows of every wikitable: the first linked cell, as { title, name }. */
const tableNames = (t) => firstCells(t).filter((x) => !/^(File|Image|Category):/i.test(x.title));

/** Parse every {| ... |} wikitable into rows of raw cell strings (handles `||` and multiline cells). */
function wikiTables(w) {
  const out = [];
  for (const tbl of w.match(/\{\|[\s\S]*?\n\|\}/g) ?? []) {
    for (const row of tbl.split(/\n\|-/).slice(1)) {
      const cells = [];
      let cur = null;
      for (const line of row.split("\n")) {
        if (/^\|(?:[^-+}]|$)/.test(line)) {
          if (cur !== null) cells.push(cur);
          const parts = line.slice(1).split("||");
          for (let i = 0; i < parts.length - 1; i++) cells.push(parts[i]);
          cur = parts.at(-1);
        } else if (/^!/.test(line)) cur = null;
        else if (cur !== null) cur += " " + line;
      }
      if (cur !== null) cells.push(cur);
      if (cells.length) out.push(cells);
    }
  }
  return out;
}
const stripWiki = (s) => s
  .replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>|<!--[\s\S]*?-->|<[^>]+>/g, " ")
  .replace(/\{\{[^}]*\}\}/g, " ")
  .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
  .replace(/'{2,}|[†‡*]/g, "")
  .replace(/\|+$/g, "")
  .replace(/\s+/g, " ").trim();
const wholeLink = (raw) => raw.trim().match(/^\[\[([^\]|#]+)(?:#[^\]|]+)?\|([^\]]+)\]\]$/);
const addAliases = (aliases, seen, target, cands) => {
  for (const a of cands) {
    const k = key(a);
    if (k && k.length >= 2 && !seen.has(k) && !isCommonWord(k) && seen.add(k)) aliases[a] = target;
  }
};

export default {
  async FRUITS() {
    // WordNet "edible fruit" (cultivars fold into their fruit) + Wikipedia's List of culinary fruits (species table).
    const fromWn = wn(["edible_fruit.n.01"], { depth: 2 }).map((e) => ({ name: e.name, aliases: e.aliases }));
    const fromWp = tableNames(await wikitext("List of culinary fruits")).map((x) => ({ name: x.name, title: x.title, aliases: [] }));
    const entries = merge([...fromWn, ...fromWp], FRUIT_FIX);
    const { fit } = await familiarity(entries, { generic: ["Fruit", "Berry", "Citrus"] });
    const r = byQuantile(entries, { cuts: { plankton: 0, schooler: 0.05, rare: 0.2 } });
    return { source: "WordNet 3.0 (edible_fruit.n.01, varieties folded into their fruit) + Wikipedia: List of culinary fruits", ...r, method: r.method + " " + fit };
  },
  async DIM_SUM() {
    const rows = wikiTables(await wikitext("List of dim sum dishes"));
    const items = [], seen = new Set(), cands = [];
    for (const c of rows) {
      const raw = c[0].replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "").trim();
      const name = stripWiki(raw).replace(/\s*\([^)]*\)$/, "").trim();
      if (!name || name.length > 50 || /^(File|Image|Category):/i.test(name) || seen.has(key(name))) continue;
      seen.add(key(name));
      items.push(name);
      const m = wholeLink(raw);
      if (m && !/ as food|\(anatomy\)/i.test(m[1])) cands.push([name, [stripWiki(m[1]).replace(/\s*\([^)]*\)$/, "").trim()]]);
    }
    const aliases = {};
    for (const [name, al] of cands) addAliases(aliases, seen, name, al);
    return { source: "Wikipedia: List of dim sum dishes", method: `Every dish in Wikipedia's List of dim sum dishes (${items.length}). Unranked: the prompt hand-tiers the head.`, tiers: { "deep-cut": items }, aliases };
  },
  async VIETNAMESE_DISHES() {
    const rows = wikiTables(await wikitext("List of Vietnamese dishes"));
    const items = [], seen = new Set(), cands = [];
    for (const c of rows) {
      const raw = c[0].replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>|<!--[\s\S]*?-->/g, "");
      const parts = raw.split(/''+/);
      const name = stripWiki(parts[0]).replace(/\s*\([^)]*\)$/, "").trim();
      if (!name || name.length > 55 || /^(File|Image|Category):/i.test(name) || /dishes$/i.test(name) || seen.has(key(name))) continue;
      seen.add(key(name));
      items.push(name);
      const al = [];
      for (const p of parts.slice(1)) for (const sub of p.split(/,|\bor\b/)) {
        const a = stripWiki(sub).replace(/\s*\([^)]*\)/g, "").trim();
        if (a && a.length <= 40) al.push(a);
      }
      const m = wholeLink(parts[0]);
      if (m && !/ as food|juice$/i.test(m[1])) al.push(stripWiki(m[1]));
      if (/\bor\b/.test(name)) for (const s of name.split(/\s+or\s+/)) al.push(s.trim());
      cands.push([name, al]);
    }
    const aliases = {};
    for (const [name, al] of cands) addAliases(aliases, seen, name, al);
    return { source: "Wikipedia: List of Vietnamese dishes", method: `Every dish and drink in Wikipedia's List of Vietnamese dishes (${items.length}). Unranked: the prompt hand-tiers the head.`, tiers: { "deep-cut": items }, aliases };
  },
  async THAI_DISHES() {
    const rows = wikiTables(await wikitext("List of Thai dishes"));
    const items = [], seen = new Set(), cands = [];
    for (const c of rows) {
      const raw0 = c[0].replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>|<!--[\s\S]*?-->/g, "").trim();
      const name = stripWiki(raw0).replace(/\s*\([^)]*\)$/, "").trim();
      if (!name || name.length > 55 || /^(File|Image|Category):/i.test(name) || seen.has(key(name))) continue;
      seen.add(key(name));
      items.push(name);
      const al = [];
      const m = wholeLink(raw0);
      if (m && !/Hainanese|Omelette|Porridge|Congee|Glutinous/i.test(m[1])) al.push(noParen(stripWiki(m[1])));
      const engRaw = (c[2] ?? "").replace(/\[\[(?::?(?:File|Image):[^\]]*)\]\]/gi, "");
      const eng = noParen(stripWiki(engRaw)).replace(/"/g, "").trim();
      if (eng && eng.length >= 3 && eng.length <= 30 && !/^(File|Image|Category):/i.test(eng) && !/^(Concentrated|Foreigner|Mixed|Plain|Stuffed|Fried|Steamed|Grilled|Deep|Red roast|Egg noodles|Noodles|Thai noodle|Exploded)/i.test(eng)) al.push(eng);
      cands.push([name, al]);
    }
    const aliases = {};
    for (const [name, al] of cands) addAliases(aliases, seen, name, al);
    return { source: "Wikipedia: List of Thai dishes", method: `Every dish and drink in Wikipedia's List of Thai dishes (${items.length}). Unranked: the prompt hand-tiers the head.`, tiers: { "deep-cut": items }, aliases };
  },
};

const FRUIT_FIX = {
  // not a fruit you can name on its own (a state, a part, a dish) or a duplicate under a worse name
  drop: ["windfall", "melon ball", "dried fruit", "cling", "freestone", "seeded raisin", "slipskin grape", "vinifera grape", "sweet cup",
    "blade apple", "heart cherry", "net melon", "sweet melon", "eating apple", "cooking apple", "native peach", "river pear", "sour gourd", "emperor"],
  rename: { jack: "jackfruit", "dragon's eye": "longan", pitahaya: "dragon fruit", kiwi: "kiwi" },
};
