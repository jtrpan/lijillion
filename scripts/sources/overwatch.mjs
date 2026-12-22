// Overwatch, inside the game: every ability, weapon and perk on the Overwatch Wiki's hero pages (removed ones too) merged with
// Blizzard's own hero pages (OverFast API), plus achievements, map stages, factions, robots, shorts and events. All Bar Down:
// the heads are hand-tiered in prompts.ts.
import { readFileSync } from "node:fs";
import { api, category, flat, get, isCommonWord, key, noParen, redirectsOf, wikiRedirects, wikitext } from "../lib.mjs";
import { unique } from "./inside.mjs";

const OW = "https://overwatch.fandom.com", OF = "https://overfast-api.tekrop.fr";
const heroNames = async () => (await category("Heroes", OW)).map((h) => h.title).filter((t) => t !== "Heroes");
const list = (name) => JSON.parse(readFileSync(new URL(`../../src/data/lists/${name}.json`, import.meta.url), "utf8"));
const result = (source, names, aliases = {}) => {
  const have = new Set(names.map(key));
  return { source, tiers: flat("deep-cut", names), aliases: Object.fromEntries(Object.entries(aliases).filter(([a, n]) => names.includes(n) && key(a) && !have.has(key(a)))), shortForms: "nicknames" };
};

// ── abilities ────────────────────────────────────────────────────────────────
/** "Hand Cannon (old)", "Eject! (D.Mon)", "Rivet Gun Alt Fire" → the name people say. */
const cleanAbility = (s) => noParen(s.replace(/’/g, "'").replace(/<[^>]+>/g, "").trim()).replace(/ Alt Fire$/, "").trim();
let ABILITIES;
/** Every {{Ability details}} record on every hero page: { hero, role, name, type, keywords, heals, removed }. */
async function abilities() {
  if (ABILITIES) return ABILITIES;
  const site = await Promise.all((await get(`${OF}/heroes`)).map((h) => get(`${OF}/heroes/${h.key}`)));
  const role = new Map(site.map((h) => [key(h.name), h.role])), out = [];
  for (const hero of await heroNames()) {
    let section = "";
    for (const m of (await wikitext(hero, OW)).matchAll(/^(=+)\s*(.*?)\s*\1|\{\{Ability[ _]details\b([\s\S]*?)^\}\}/gim)) {
      if (m[2]) { section = m[2]; continue; }
      const field = (k) => m[3].match(new RegExp(`\\|[ \\t]*${k}[ \\t]*=[ \\t]*([^\\n]*)`))?.[1]?.trim() ?? "";
      const name = cleanAbility(field("ability_name"));
      if (name) out.push({ hero, role: role.get(key(hero)), name, type: field("ability_type"), keywords: field("ability_keywords").toLowerCase().split("::"), heals: !!field("heal"), removed: /removed/i.test(section) });
    }
  }
  for (const h of site) { // Blizzard's hero pages: the current kit, a second source
    const have = new Set(out.map((a) => key(a.name)));
    const add = (a, type) => !have.has(key(cleanAbility(a.name))) && out.push({ hero: h.name, role: h.role, name: cleanAbility(a.name), type, keywords: [], heals: false, removed: false });
    h.abilities.forEach((a) => add(a, "Ability"));
    [...h.perks.minor, ...h.perks.major].forEach((a) => add(a, "Perk"));
  }
  return (ABILITIES = out);
}
const isPerk = (a) => /perk/i.test(a.type), isUlt = (a) => /ultimate/i.test(a.type);
/** The wiki's Common Terms page, "Ability callouts": [callout, hero, ability] ("Hook" → Roadhog's Chain Hook). */
async function callouts() {
  const w = await wikitext("Common Terms", OW), part = w.slice(w.indexOf("== Ability callouts =="), w.indexOf("== Hero callouts =="));
  const out = [];
  for (const row of part.split(/<center>'''/).slice(1)) {
    const terms = row.slice(0, row.indexOf("'''")).replace(/\[Drop\]|\[Tac\]/g, "").replace("Mine(s)", "Mine or Mines").replace("Re(call)", "").replace("Rail(ed)", "Rail").replace("Anti'd", "Anti").split(/ or /).map((t) => t.trim()).filter(Boolean);
    let hero = "";
    for (const m of row.matchAll(/\]\] \[\[([^\]|]+)\]\]|\{\{al\|([^}|]+)/gi)) if (m[1]) hero = m[1]; else for (const t of terms) out.push([t, hero, cleanAbility(m[2])]);
  }
  return out;
}
/** Short forms for these abilities: callouts (the first owner on the list wins), "Mei wall" where several heroes share one,
 *  the wiki's redirects to hero-page sections, and a first or last word only one of them has ("Suzu", "Javelin"). */
async function shortNames(names) {
  const byKey = new Map(names.map((n) => [key(n), n])), out = {}, calls = (await callouts()).filter(([, , a]) => byKey.has(key(a)));
  for (const [t, hero, a] of calls) { out[t] ??= byKey.get(key(a)); if (calls.filter(([u]) => u === t).length > 1) out[`${hero} ${t}`] ??= byKey.get(key(a)); }
  const heroes = await heroNames();
  let cont = {};
  for (let i = 0; i < heroes.length; i += 50) for (cont = {}; ;) {
    const d = await api(OW, { action: "query", titles: heroes.slice(i, i + 50).join("|"), prop: "redirects", rdprop: "title|fragment", rdlimit: "max", rdnamespace: "0", ...cont });
    for (const p of d.query.pages) for (const r of p.redirects ?? []) if (r.fragment && byKey.has(key(r.fragment))) out[r.title] ??= byKey.get(key(r.fragment));
    if (!d.continue) break;
    cont = Object.fromEntries(Object.entries(d.continue).filter(([k]) => k !== "continue"));
  }
  const owners = new Map();
  for (const n of names) { const w = n.split(/[\s-]+/); if (w.length > 1) for (const x of new Set([w[0], w.at(-1)])) owners.set(key(x), [...(owners.get(key(x)) ?? []), [x, n]]); }
  for (const [k, o] of owners) if (o.length === 1 && k.length > 3 && !isCommonWord(k)) out[o[0][0]] ??= o[0][1];
  return out;
}
const kit = (what, keep) => async () => {
  const names = unique((await abilities()).filter((a) => keep(a) && a.name !== "Zoom").map((a) => a.name));
  return result(`Overwatch Wiki: the ability records on every hero page (Category:Heroes, removed abilities too) + OverFast API (Blizzard's hero pages): ${what}. Short forms: the wiki's Common Terms page + redirects`, names, await shortNames(names));
};
/** Abilities named in the ability tables between two headings of a wiki page. */
async function tableOf(page, from, to) {
  const w = await wikitext(page, OW), i = w.search(from), j = to ? w.slice(i + 5).search(to) : -1;
  if (i < 0) throw new Error(`${page}: no ${from}`);
  return new Set([...w.slice(i, j < 0 ? undefined : i + 5 + j).matchAll(/\{\{Ability table row\|([^|}]+)/g)].map((m) => key(cleanAbility(m[1]))));
}
const union = (...sets) => new Set(sets.flatMap((s) => [...s]));
const has = (a, re) => a.keywords.some((k) => re.test(k));

// ── heroes ───────────────────────────────────────────────────────────────────
/** The wiki's redirects + real names already on OVERWATCH_HEROES, and its Common Terms "Hero callouts" (jokes left out). */
async function heroAliases(names) {
  const out = { ...list("OVERWATCH_HEROES").aliases }, w = await wikitext("Common Terms", OW), owners = new Map();
  for (const m of w.slice(w.indexOf("== Hero callouts =="), w.indexOf("== Map Nicknames ==")).matchAll(/'''\[\[([^\]|]+)\]\]'''<\/center>\s*\n\|\s*([^\n]+)/g))
    for (const t of m[2].replace(/\s*\((his|when not)[^)]*\)/g, "").split(",").map((s) => s.trim())) if (!/joking/.test(t) && names.includes(m[1])) owners.set(t, [...(owners.get(t) ?? []), m[1]]);
  for (const [t, o] of owners) if (o.length === 1) out[t] ??= o[0];
  return out;
}
const heroes = (what, pick) => async () => {
  const names = await pick(), all = await heroNames();
  const odd = names.filter((n) => !all.includes(n));
  if (odd.length || names.length < 6) throw new Error(`heroes: ${odd} / ${names.length}`);
  return result(what, names, await heroAliases(names));
};
/** The wiki's numbered release table: [number, hero]. */
const releases = async () => [...(await wikitext("Heroes", OW)).matchAll(/'''''(\d+)'''''[\s\S]*?'''\[\[([^\]|]+)\]\]'''/g)].map((m) => [Number(m[1]), m[2]]);

// ── factions, robots ─────────────────────────────────────────────────────────
const bullets = (w) => w.split("\n").filter((l) => /^\*/.test(l)).flatMap((l) => l.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[File:[^\]]*\]\]/g, "").match(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/)?.[1] ?? []);
const section = (w, from, to) => { const i = w.indexOf(from), j = w.indexOf(to, i + 1); if (i < 0 || j < 0) throw new Error(`no ${from}…${to}`); return w.slice(i, j); };
/** Names from category pages and wiki links, heroes under their hero name; surnames of the others count too. */
async function people(source, raw, drop = /$^/) {
  const known = list("OVERWATCH_HEROES"), real = new Map(Object.entries(known.aliases).map(([a, n]) => [key(a), n]));
  const names = unique(raw.map(noParen).filter((n) => !drop.test(n)).map((n) => real.get(key(n)) ?? n));
  const others = names.filter((n) => !known.tiers["deep-cut"].includes(n));
  const aliases = { ...(await heroAliases(names)), ...(await wikiRedirects(others, OW, /skin/i)) }, sur = new Map();
  for (const n of others) if (/^[^ ]+ .*[^ ]+$/.test(n)) { const s = n.split(" ").at(-1); sur.set(s, [...(sur.get(s) ?? []), n]); if (!isCommonWord(n.split(" ")[0]) && n.split(" ")[0].length > 3) aliases[n.split(" ")[0]] ??= n; }
  for (const [s, o] of sur) if (o.length === 1 && !isCommonWord(s) && s.length > 2) aliases[s] ??= o[0];
  return result(source, names, aliases);
}
const cats = async (...c) => (await Promise.all(c.map((x) => category(x, OW)))).flat().map((p) => p.title).filter((t) => !c.includes(t));

// ── maps ─────────────────────────────────────────────────────────────────────
const maps = async () => (await get(`${OF}/maps`)).map((m) => ({ ...m, name: m.name.replace("’", "'") }));

export default {
  OW_ABILITIES: kit("everything but ultimates and perks", (a) => !isPerk(a) && !isUlt(a)),
  OW_TANK_ABILITIES: kit("tank heroes, ultimates too, no perks", (a) => a.role === "tank" && !isPerk(a)),
  OW_DAMAGE_ABILITIES: kit("damage heroes, ultimates too, no perks", (a) => a.role === "damage" && !isPerk(a)),
  OW_SUPPORT_ABILITIES: kit("support heroes, ultimates too, no perks", (a) => a.role === "support" && !isPerk(a)),
  OW_WEAPONS: kit("weapon records", (a) => /weapon/i.test(a.type)),
  OW_PERKS: kit("perks, minor and major, removed ones too", isPerk),
  async OW_HEALS() {
    const page = await tableOf("Healing", /==Ally healing==/, /== Healing modification/);
    const r = await kit("abilities, ultimates and perks with a healing value, plus the Healing page's ally and self-healing tables", (a) => a.heals || page.has(key(a.name)))();
    return r;
  },
  async OW_CONTROL() {
    const w = "Status effect";
    const foes = union(await tableOf(w, /=== Slowed ===/, /===Stunned===/), await tableOf(w, /===Stunned===/, /=== Hinder ===/), await tableOf(w, /=== Hinder ===/, /apply rooted to the user/),
      await tableOf(w, /apply a knockback to enemies/, /apply a knockback to the user/), await tableOf(w, /====Knockup/, /=== Hacked ===/));
    return kit("the Status effect page's slow, stun, knockdown, hinder, root, knockback, knockup and pull tables, plus records tagged stun, sleep, knockdown, displace, hinder, immobilize or hacked",
      (a) => foes.has(key(a.name)) || has(a, /^(stun|sleep|knockdown|displace|hinder|hacked|immobilize)\b/) )();
  },
  async OW_MOVES() {
    const page = union(await tableOf("Movement", /=== List of movement abilities/), await tableOf("Movement", /=== List of movement speed buffs/, /=== List of movement speed penalties/));
    return kit("the Movement page's movement-ability and speed-boost tables, plus records tagged movement or flight", (a) => page.has(key(a.name)) || a.keywords.some((k) => /^(strong |partial |active )?(movement|flight)$/.test(k)))();
  },
  OW_LAUNCH_HEROES: heroes("Overwatch Wiki, Heroes: list by release date, numbers 1-21 (24 May 2016)", async () => (await releases()).filter(([n]) => n <= 21).map(([, h]) => h)),
  OW_NEW_HEROES: heroes("Overwatch Wiki, Heroes: list by release date, number 33 (Sojourn, the first Overwatch 2 hero) and up", async () => (await releases()).filter(([n]) => n >= 33).map(([, h]) => h)),
  OW_40_PLUS: heroes("OverFast API (Blizzard's hero pages): age 40 or more", async () => {
    const ages = await Promise.all((await get(`${OF}/heroes`)).map((h) => get(`${OF}/heroes/${h.key}`)));
    return ages.filter((h) => h.age >= 40).map((h) => h.name);
  }),
  OW_BARRIER_HEROES: heroes("Overwatch Wiki: the Barrier page's list of barriers + ability records tagged barrier or bubble (perks and removed abilities too)", async () => {
    const w = await wikitext("Barrier", OW), all = await heroNames();
    const page = [...section(w, "==List of barriers==", "== Abilities whose").matchAll(/Icon-[^\]]*\]\]\s*\[\[([^\]|]+)/g)].map((m) => m[1]);
    const tagged = (await abilities()).filter((a) => a.keywords.some((k) => /^(barrier|bubble)(;;|$)/.test(k))).map((a) => a.hero);
    return all.filter((h) => page.includes(h) || tagged.includes(h));
  }),
  async OW_ACHIEVEMENTS() {
    const w = await wikitext("Achievements", OW), names = unique([...w.matchAll(/\{\{Achievement\|\s*(?:1=)?([^|{}]+?)\s*\|/g)].map((m) => m[1].replace("Shocking Suprise", "Shocking Surprise")));
    return result("Overwatch Wiki, Achievements: every {{Achievement}} record (general, hero, map and event)", names);
  },
  async OW_CONTROL_POINTS() {
    const names = [], aliases = {};
    for (const map of ["Ilios", "Lijiang Tower", "Nepal", "Oasis", "Busan", "Antarctic Peninsula", "Samoa"]) {
      const part = (await wikitext(map, OW)).match(/(?:three sections of the map|capture three control points):\s*\n([\s\S]*?)\n(?:==|\{\{MapNav)/)?.[1] ?? "";
      const points = part.split("\n").filter((l) => /^\*\s*[^*\s]/.test(l)).map((l) => l.replace(/^\*\s*|\[\[|\]\]/g, "").trim());
      if (points.length !== 3) throw new Error(`${map}: ${points}`);
      for (const p of points) { names.push(p); aliases[`${map} ${p}`] = p; aliases[`${map.split(" ")[0]} ${p}`] = p; }
    }
    return result("Overwatch Wiki: the three sections on each Control map's page (7 maps in Quick Play and Competitive)", names, aliases);
  },
  async OW_PAYLOAD_MAPS() {
    const names = (await maps()).filter((m) => m.gamemodes.some((g) => /^(escort|hybrid|payload-race)$/.test(g))).map((m) => m.name);
    const aliases = Object.fromEntries((await redirectsOf(names, OW)).map(([a, n]) => [a, n]).filter(([a]) => !/\//.test(a)));
    return result("OverFast API /maps: game modes escort, hybrid and payload-race; Overwatch Wiki redirects", names, aliases);
  },
  async OW_MAP_COUNTRIES() {
    const display = new Intl.DisplayNames(["en"], { type: "region" }), out = new Set();
    const add = (c) => { const code = c.trim().toUpperCase().replace(/^(EN|UK|SCOTLAND)$/, "GB"); if (/^[A-Z]{2}$/.test(code) && !["NB", "OW", "HO"].includes(code)) { const n = display.of(code); if (n !== code) out.add(n); } };
    for (const m of await maps()) if (m.country_code) add(m.country_code);
    for (const t of await cats("Maps")) for (const f of (await wikitext(t, OW)).match(/\|\s*location\s*=([^\n]*)/)?.[1].matchAll(/\{\{flag\|([^}|]+)/gi) ?? []) add(f[1]);
    return result("OverFast API /maps (country codes) + the location flag on every Overwatch Wiki map page (Category:Maps)", [...out],
      { USA: "United States", America: "United States", US: "United States", UK: "United Kingdom", England: "United Kingdom", Britain: "United Kingdom", Korea: "South Korea" });
  },
  async OW_TALON() {
    const w = await wikitext("Talon", OW);
    return people("Overwatch Wiki: Category:Talon members + the Talon page's Known Members (former ones too) and units", [...(await cats("Talon members")), ...bullets(section(w, "==Known Members==", "==Trivia==")), "Reaper", "Widowmaker", "Sombra"], /Gladiators$|^Command/);
  },
  async OW_MEMBERS() {
    const w = await wikitext("Overwatch (group)", OW);
    return people("Overwatch Wiki: Category:Overwatch members + the Overwatch (group) page's Known Members, all eras, Blackwatch too", [...(await cats("Overwatch members")), ...bullets(section(w, "==Known Members==", "==Trivia=="))]);
  },
  async OW_ROBOTS() {
    const w = await wikitext("Omnics", OW), n = await wikitext("Null Sector", OW);
    return people("Overwatch Wiki: Category:Omnic characters, Omnic classes, Robots, Efi's robots and Null Sector robots + the Omnics and Null Sector pages",
      [...(await cats("Omnic characters", "Omnic classes", "Robots", "Efi's robots", "Null Sector robots", "Null Sector members")), ...bullets(section(w, "==Notable Omnics==", "==Trivia==")), ...bullets(section(n, "==Types==", "In addition, Null Sector has"))], /^(Null Sector|Colosseo|Null Sector members)$/);
  },
  async OW_SHORTS() {
    const w = await wikitext("Cinematic", OW), cells = [...w.matchAll(/^\|\s*(?:'')?\[\[([^\]|]+)(?:\|([^\]]+))?\]\](?:'')?\s*$/gm)].map((m) => noParen(m[2] ?? m[1]));
    const names = unique([...cells, ...(await cats("Animation")).map(noParen)].filter((n) => !/^(Overwatch( 2)?|Cinematic|GENESIS|Overwatch X Naraka.*|Command carrier|Juno's ship)$/.test(n)));
    const aliases = {};
    for (const n of names) { const g = n.match(/^GENESIS Part (\w+): (\w+)$/); if (g) { aliases[g[2]] = n; aliases[`Genesis ${g[2]}`] = n; aliases[`Genesis Part ${g[1]}`] = n; if (g[1] === "One") aliases.Genesis = n; } }
    return result("Overwatch Wiki: the Cinematic page's tables (trailers, animated shorts, GENESIS, other cinematics) + Category:Animation", names, aliases);
  },
  async OW_EVENTS() {
    const nav = await wikitext("Template:EventNav", OW), links = [...nav.matchAll(/\[\[(?!File)([^\]|#]+)/g)].map((m) => m[1]);
    const names = unique([...(await cats("Seasonal events", "Limited-time events")), ...links].map((t) => noParen(t.replace("One-Punch Man x Overwatch 2", "Overwatch 2 x One-Punch Man")))
      .filter((t) => !/^(Limited-time event|List of .*|Overwatch( 2)?|Pride \d+|Category.*)$/.test(t)));
    const aliases = {};
    for (const n of names) {
      const x = n.match(/^Overwatch(?: 2)? x (.+)$/i)?.[1], o = n.match(/^Overwatch (Archives|Anniversary|Uprising|Retribution|Storm Rising)$/)?.[1], c = n.match(/^\w[\w.]*'s (.+) Challenge$/)?.[1];
      for (const a of [x, o, c]) if (a) aliases[a] ??= n;
    }
    Object.assign(aliases, await wikiRedirects(names, OW, /skin/i));
    return result("Overwatch Wiki: Category:Seasonal events + Category:Limited-time events + the event navigation box (2016 to 2026)", names, aliases);
  },
};
