import { key, wikiRedirects, wikitext } from "../lib.mjs";

const HOST = "https://www.mariowiki.com";
const clean = (s) => s.replace(/<[^>]*>/g, "").replace(/''+/g, "").replace(/\s+/g, " ").trim();

function section(text, title) {
  const marker = `==${title}==`;
  const start = text.indexOf(marker);
  if (start < 0) throw new Error(`Missing section ${title}`);
  const rest = text.slice(start + marker.length);
  const end = rest.search(/\n==[^=]/);
  return text.slice(start, end < 0 ? undefined : start + marker.length + end);
}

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
    .filter(({ short }) => !canonical.has(key(short)))
    .map(({ short, full }) => [short, full]));
  return { source, method, tiers: { "deep-cut": unique }, aliases };
}

function marioKartWiiTracks(page) {
  const courses = section(page, "Courses");
  const newCourses = between(courses, "===Wii Grand Prix===", "===Retro Grand Prix===");
  const retroCourses = between(courses, "===Retro Grand Prix===", "===Battle stages===");
  const battleStages = between(courses, "===Battle stages===", "===Tournament arena==="); // battle courses are tracks too (Block Plaza)
  const names = [];
  const aliases = new Map();
  const classic = /\{\{classic link\|([^|{}]+)\|([^|{}]+)(?:\|([^{}]+))?\}\}/g;
  const links = /\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]/g;

  for (const line of `${newCourses}\n${retroCourses}\n${battleStages}`.split("\n")) {
    if (!line.trimStart().startsWith("|") || /^\s*\|-/.test(line)) continue;
    const found = [];
    for (const m of line.matchAll(classic)) {
      const prefix = clean(m[1]);
      const target = clean(m[2]);
      const display = clean(m[3] ?? m[2]);
      const full = `${prefix} ${display}`;
      names.push(full);
      found.push(full);
      addAlias(aliases, target, full);
      addAlias(aliases, display, full);
    }

    const rest = line.replace(classic, "").replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "");
    for (const m of rest.matchAll(links)) {
      const target = clean(m[1]);
      const display = clean(m[2] ?? m[1]);
      names.push(display);
      found.push(display);
      if (!/\s*\((?:Mario Kart Wii|race course)\)$/i.test(target)) addAlias(aliases, target, display);
    }
    if (found.length === 1) {
      for (const m of line.matchAll(/<small>\s*''([^']+)''\s*<\/small>/gi)) addAlias(aliases, m[1], found[0]);
    }
  }
  if (uniqueNames(names).length < 32) throw new Error("Mario Kart Wii source did not return all 32 Grand Prix courses");
  return result("Super Mario Wiki: Mario Kart Wii, Wii and Retro Grand Prix course tables",
    "All course cells in the Wii and Retro Grand Prix tables; battle stages and the tournament arena are excluded. Regional course names and retro-game prefixes are retained as aliases.",
    names, aliases);
}

function seriesItems(page) {
  const mainGames = section(page, "Main games");
  const names = [];
  const aliases = new Map();
  for (const m of mainGames.matchAll(/'''\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]'''/g)) {
    const target = clean(m[1]);
    const display = clean(m[2] ?? m[1]);
    names.push(display);
    addAlias(aliases, target, display);
  }
  if (uniqueNames(names).length < 54) throw new Error("Mario Kart item table appears incomplete");
  return result("Super Mario Wiki: List of items in the Mario Kart series, Main games table",
    "Every item name in the Main games table, including items appearing in Mario Kart Tour and Mario Kart World.",
    names, aliases);
}

function mk8DeluxeDrivers(page) {
  const characters = section(page, "Characters");
  const variants = characters.slice(0, characters.indexOf("===Character variants==="));
  const tableStart = variants.indexOf('{|class="wikitable spinoff mk center"');
  const tableEnd = variants.indexOf("\n|}", tableStart);
  if (tableStart < 0 || tableEnd < 0) throw new Error("Missing Mario Kart 8 Deluxe character roster table");
  const table = variants.slice(tableStart, tableEnd);
  const names = [];
  const aliases = new Map();
  for (const m of table.matchAll(/\{\{color link\|black\|([^|{}]+)(?:\|([^{}]+))?\}\}/g)) {
    const target = clean(m[1]);
    const display = clean(m[2] ?? m[1]);
    names.push(display);
    if (target === "Princess Peach") addAlias(aliases, target, display);
  }
  if (uniqueNames(names).length < 48) throw new Error("Mario Kart 8 Deluxe roster table appears incomplete");
  if (!characters.includes("Inkling Boy") || !characters.includes("female Villager"))
    throw new Error("Mario Kart 8 Deluxe source no longer identifies both shared-slot character variants");
  addAlias(aliases, "Inkling Boy", "Inkling");
  addAlias(aliases, "Female Villager", "Villager");
  return result("Super Mario Wiki: Mario Kart 8 Deluxe, Characters roster and shared-slot variants",
    "All roster-table drivers; Inkling Boy and female Villager are included as variants of their shared character slots.",
    names, aliases);
}

function marioKartCups(page) {
  const start = page.indexOf("==List of ''Mario Kart'' cups==");
  const end = page.indexOf("==''Mario Kart Tour''==", start);
  if (start < 0 || end < 0) throw new Error("Missing non-Tour Mario Kart cups section");
  const cups = page.slice(start, end);
  const names = [];
  const aliases = new Map();
  for (const m of cups.matchAll(/^!\s*\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]/gm)) {
    const target = clean(m[1]);
    const display = clean(m[2] ?? m[1]);
    names.push(display);
    addAlias(aliases, target, display);
  }
  if (!cups.includes("All Cup Tour") || uniqueNames(names).length < 27)
    throw new Error("Mario Kart cups table appears incomplete");
  return result("Super Mario Wiki: Cup, List of Mario Kart cups table",
    "Every cup row before the separate Mario Kart Tour section; Tour cups are excluded as the prompt specifies.",
    names, aliases);
}

export default {
  async MKWII_TRACKS() {
    const r = marioKartWiiTracks(await wikitext("Mario Kart Wii", HOST));
    // The wiki's redirects to each track ("DK Jungle Parkway" → DK's Jungle Parkway), onto the name we keep.
    const names = new Set(r.tiers["deep-cut"]), to = (t) => (names.has(t) ? t : r.aliases[t]);
    // Not names every game has (their pages are the series-wide place: "Neon Castle" is another Bowser's Castle).
    const shared = /^(Bowser's Castle|Rainbow Road|Mario Circuit|Luigi Circuit)$/;
    for (const [a, t] of Object.entries(await wikiRedirects([...names, ...Object.keys(r.aliases)].filter((n) => !shared.test(n)), HOST, /^Donkey Kong Cannon$/)))
      if (to(t) && !names.has(a) && !r.aliases[a]) r.aliases[a] = to(t);
    return r;
  },
  async MK_ITEMS() {
    return seriesItems(await wikitext("List of items in the Mario Kart series", HOST));
  },
  async MK8D_DRIVERS() {
    return mk8DeluxeDrivers(await wikitext("Mario Kart 8 Deluxe", HOST));
  },
  async MK_CUPS() {
    return marioKartCups(await wikitext("Cup", HOST));
  },
};
