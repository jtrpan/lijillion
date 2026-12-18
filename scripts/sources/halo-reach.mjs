import { key, wikitext } from "../lib.mjs";

const HOST = "https://www.halopedia.org";
const clean = (s) => s.replace(/<[^>]*>/g, "").replace(/''+/g, "").replace(/\s+/g, " ").trim();

function between(text, startText, endText) {
  const start = text.indexOf(startText);
  const end = text.indexOf(endText, start + startText.length);
  if (start < 0 || end < 0) throw new Error(`Missing section boundary ${startText} / ${endText}`);
  return text.slice(start, end);
}

function addAlias(aliases, short, full) {
  short = clean(short);
  full = clean(full);
  if (!key(short) || !key(full) || key(short) === key(full)) return;
  const existing = aliases.get(key(short));
  if (existing && key(existing.full) !== key(full)) return;
  aliases.set(key(short), { short, full });
}

function uniqueNames(names) {
  const seen = new Set();
  return names.filter((name) => {
    const k = key(name);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function result(source, method, names, aliasMap = new Map()) {
  const unique = uniqueNames(names);
  const canonical = new Set(unique.map(key));
  const aliases = Object.fromEntries([...aliasMap.values()]
    .filter(({ short, full }) => !canonical.has(key(short)) && canonical.has(key(full)))
    .map(({ short, full }) => [short, full]));
  return { source, method, tiers: { "deep-cut": unique }, aliases };
}

function usableEntries(block, { includePatterns = false } = {}) {
  let active = false;
  const names = [];
  const aliases = new Map();
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    if (line === ";Usable") {
      active = true;
      continue;
    }
    if (line === ";Unusable") {
      active = false;
      continue;
    }
    if (/^={3,}/.test(line)) {
      active = false;
      continue;
    }
    if (!active || !/^\*+/.test(line)) continue;

    const pattern = line.match(/\{\{Pattern\|([^|{}]+)\|([^|{}]+)(?:\|[^{}]*)?\}\}/);
    if (pattern) {
      const full = clean(pattern[2]);
      if (includePatterns) names.push(full);
      addAlias(aliases, `${clean(pattern[1])}-pattern ${full}`, full);
      continue;
    }

    const link = line.match(/\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]/);
    if (link) {
      const target = clean(link[1]);
      const display = clean(link[2] ?? link[1]);
      names.push(display);
      if (!/[#:/()]/.test(target)) addAlias(aliases, target, display);
      continue;
    }

    if (!/\[\[|\{\{|''|</.test(line)) {
      const name = clean(line.replace(/^\*+/, ""));
      if (name) names.push(name);
    }
  }
  return { names, aliases };
}

/** "M68 Gauss cannon" also counts as "Gauss cannon", and as "M68" when no other name has that code. */
function modelAliases(names, aliases) {
  const CODE = /^(M\d+\w*(\/\w+)?|MA\d+\w*|Mark \d+|Type[- ]\d+|Class-\d+|H-\d+|SRS\d+(-AM)?|ST\/)\s*/i;
  const codes = new Map();
  for (const n of names) {
    const m = n.match(CODE);
    if (!m || !n.slice(m[0].length).trim()) continue;
    addAlias(aliases, n.slice(m[0].length), n);
    const c = m[1].replace(/\/$/, "");
    if (/\d/.test(c)) codes.set(key(c), codes.has(key(c)) ? null : [c, n]);
  }
  for (const v of codes.values()) if (v) { addAlias(aliases, v[0], v[1]); if (/-AM$/i.test(v[0])) addAlias(aliases, v[0].replace(/-AM$/i, ""), v[1]); }
}

function weapons(page, sevenWood) {
  const block = between(page, "|title-6=Weapons|", "|title-7=Vehicles|");
  const { names, aliases } = usableEntries(block, { includePatterns: true });
  modelAliases(names, aliases);
  if (uniqueNames(names).length !== 46) throw new Error("Halo: Reach usable weapon list changed; review its coverage");
  if (!sevenWood.includes("is a melee weapon") || !sevenWood.includes("Halo: Reach"))
    throw new Error("Halopedia 7 wood page no longer confirms it is a Reach weapon");
  return result("Halopedia: Halo: Reach Weapons featurelist (UNSC/Covenant Usable sections); 7 wood article",
    "All unique weapon labels and model variants in the UNSC and Covenant Usable subsections, including pattern-template variants and gametype-specific weapons; Unusable entries are excluded.",
    names, aliases);
}

function maps(page) {
  const block = between(page, "===Multiplayer===", "===Appearance===");
  const names = [];
  for (const line of block.split("\n")) {
    if (!/^\s*\*+/.test(line)) continue;
    const link = line.match(/\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]/);
    if (link) names.push(clean(link[2] ?? link[1]));
  }
  if (uniqueNames(names).length !== 35) throw new Error("Halo: Reach multiplayer map list changed; review its coverage");
  return result("Halopedia: Halo: Reach Multiplayer maps, including DLC and Firefight",
    "Every distinct map linked in the multiplayer and Firefight lists. The article's prose says 34 maps (24 standard and 10 Firefight), but its bullets contain 35 names because Forge World is also listed; it remains included as a map.",
    names);
}

function vehicles(page) {
  const block = between(page, "|title-7=Vehicles|", "|title-8=Equipment & technology|");
  const { names, aliases } = usableEntries(block);
  modelAliases(names, aliases);
  if (uniqueNames(names).length !== 30) throw new Error("Halo: Reach usable vehicle list changed; review its coverage");
  addAlias(aliases, "Tractor", "Tractor unit");
  return result("Halopedia: Halo: Reach Vehicles featurelist (UNSC/Covenant Usable sections)",
    "Every named vehicle and variant in the UNSC and Covenant Usable subsections, including named Sabre and Pelican craft; Unusable entries and linked Easter egg annotations are excluded. Pattern-template variants are aliases of their vehicle.",
    names, aliases);
}

export default {
  async REACH_WEAPONS() {
    const [page, sevenWood] = await Promise.all([
      wikitext("Halo: Reach", HOST),
      wikitext("7 wood", HOST),
    ]);
    return weapons(page, sevenWood);
  },
  async REACH_MAPS() {
    return maps(await wikitext("Halo: Reach", HOST));
  },
  async REACH_VEHICLES() {
    return vehicles(await wikitext("Halo: Reach", HOST));
  },
};
