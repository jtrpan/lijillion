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
    const terms = row.slice(0, row.indexOf("'''")).replace(/\[Drop\]|\[Tac\]/g, "").replace("Mine(s)", "Mine or Mines").replace("Re(call)", "").replace("Rail(ed)", "Rail").replace("Anti'd", "Anti").split(/ or /).map((t) => t.trim()).filter((t) => t && !/^(Coom|Purple|Gold|Golden)$/.test(t));
    let hero = "";
    for (const m of row.matchAll(/\]\] \[\[([^\]|]+)\]\]|\{\{al\|([^}|]+)/gi)) if (m[1]) hero = m[1]; else for (const t of terms) out.push([t, hero, cleanAbility(m[2]), row.slice(0, m.index).split("\n").at(-1).includes("rarely")]);
  }
  // Several heroes share a callout ("dash", "wall"): the oldest hero's comes first, rare uses last.
  const age = new Map((await releases()).map(([n, h]) => [h, n]));
  return out.sort((a, b) => a[3] - b[3] || (age.get(a[1]) ?? 99) - (age.get(b[1]) ?? 99));
}
/** Short forms for these abilities: callouts (the oldest hero's wins), the hero in front ("Mei wall"; the prompts trap bare hero names, or "Winston" would be half of "Winston leap"),
 *  the wiki's redirects to hero-page sections, and a first or last word only one of them has ("Suzu", "Javelin"). */
async function shortNames(names) {
  const byKey = new Map(names.map((n) => [key(n), n])), out = {}, calls = (await callouts()).filter(([, , a]) => byKey.has(key(a)));
  for (const [t, hero, a] of calls) { out[t] ??= byKey.get(key(a)); out[`${hero} ${t}`] ??= byKey.get(key(a)); }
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
const kit = (what, keep, more = []) => async () => {
  const all = (await abilities()).filter((a) => a.name !== "Zoom"), extra = new Set(more.map(key)); // `more`: the record's own description says so
  const lost = more.filter((n) => !all.some((a) => key(a.name) === key(n)));
  if (lost.length) throw new Error(`no ability record: ${lost}`);
  const names = unique(all.filter((a) => keep(a) || extra.has(key(a.name))).map((a) => a.name));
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
const releases = async () => [...(await wikitext("Heroes", OW)).matchAll(/^\|(?:'''''(\d+)'''''|(\d\d)\s*$)[\s\S]*?^\|(?:''')?\[\[([^\]|]+)\]\]/gm)].map((m) => [Number(m[1] ?? m[2]), m[3]]);

// ── factions, robots ─────────────────────────────────────────────────────────
const bullets = (w) => w.split("\n").filter((l) => /^\*/.test(l)).flatMap((l) => l.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[File:[^\]]*\]\]/g, "").match(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/)?.[1] ?? []);
const section = (w, from, to) => { const i = w.indexOf(from), j = w.indexOf(to, i + 1); if (i < 0 || j < 0) throw new Error(`no ${from}…${to}`); return w.slice(i, j); };
/** Pages outside those categories that a scan of every page's infobox and first line turned up (Dec 2026); fails if one goes. */
async function existing(...titles) {
  const pages = (await api(OW, { action: "query", titles: titles.join("|") })).query.pages, lost = pages.filter((p) => p.missing).map((p) => p.title);
  if (lost.length) throw new Error(`no page: ${lost}`);
  return titles;
}
/** Names from category pages and wiki links, heroes under their hero name; surnames of the others count too. */
async function people(source, raw, drop = /$^/) {
  const known = list("OVERWATCH_HEROES"), real = new Map(Object.entries(known.aliases).map(([a, n]) => [key(a), n]));
  const names = unique(raw.map(noParen).filter((n) => !drop.test(n)).map((n) => real.get(key(n)) ?? n));
  const others = names.filter((n) => !known.tiers["deep-cut"].includes(n));
  const aliases = { ...(await heroAliases(names)), ...(await wikiRedirects(others, OW, /skin/i)) }, sur = new Map();
  for (const n of others) if (/^[^ ]+ .*[^ ]+$/.test(n)) { const s = n.split(" ").at(-1); sur.set(s, [...(sur.get(s) ?? []), n]); if (!isCommonWord(n.split(" ")[0]) && n.split(" ")[0].length > 3 && !/^(Talon|Omnic|Bastion)$/.test(n.split(" ")[0])) aliases[n.split(" ")[0]] ??= n; }
  for (const [s, o] of sur) if (o.length === 1 && !isCommonWord(s) && s.length > 2) aliases[s] ??= o[0];
  return result(source, names, aliases);
}
const cats = async (...c) => (await Promise.all(c.map((x) => category(x, OW)))).flat().map((p) => p.title).filter((t) => !c.includes(t));

// ── maps ─────────────────────────────────────────────────────────────────────
const maps = async () => (await get(`${OF}/maps`)).map((m) => ({ ...m, name: m.name.replace("’", "'") }));

// Records no table or tag covers, whose own description says it (read one by one, Dec 2026).
const HEAL_TEXT = ["Saving Grace", "Sanguine Siphon", "Quick Fix", "Field Medicine", "Field Emergency", "Overstrike", "Angelic Recovery", "Swift Recovery", "Inspiring Strike", "Ravenous Wraith", "Craftsman",
  "Pack Rat", "Fortune Teller", "Spotter", "Temporal Regen", "CTRL ALT ESC", "Crusader's Resolve", "Amplification Matrix"];
const CONTROL_TEXT = ["Local Anesthetic", "Sidewinder", "Whiplash", "Magnetic Grenade", "Power Move", "Seismic Slam", "Rising Uppercut", "Frost Bolts", "Weatherproof", "Roughhouse", "Outburst", "Bass Blowout", "Deep Chill",
  "Biting Cold", "Heavy Javelin", "Halt!", "Concussive Implosion", "Vengeful Vortex", "Toxic Exhaust", "Pig Pen", "Massive Impact", "Zenith Kick", "Stack Overflow"];
const MOVE_TEXT = ["Teleporter", "Advanced Teleportation", "Petal Platform", "Life Grip", "Inspiring Strike", "Barrier Restoration", "Giddy Up", "Shrouded Momentum", "High Line", "Roughhouse", "Lights Out", "Summer Solstice",
  "Glacial Propulsion", "Divine Momentum", "Uprush", "Invigorate", "Agility Training", "Rising Uppercut", "Sidewinder", "Drift Thrusters", "Rising Winds", "Hyper Boost"];
/** Heroes whose infobox lists this group, former members too. */
async function affiliated(re) {
  const out = [];
  for (const h of await heroNames()) if (re.test((await wikitext(h, OW)).match(/\|\s*affiliation\s*=([\s\S]*?)\n\|/)?.[1] ?? "")) out.push(h);
  return out;
}

export default {
  OW_ABILITIES: kit("everything but ultimates and perks", (a) => !isPerk(a) && !isUlt(a)),
  OW_TANK_ABILITIES: kit("tank heroes, ultimates too, no perks", (a) => a.role === "tank" && !isPerk(a)),
  OW_DAMAGE_ABILITIES: kit("damage heroes, ultimates too, no perks", (a) => a.role === "damage" && !isPerk(a)),
  OW_SUPPORT_ABILITIES: kit("support heroes, ultimates too, no perks", (a) => a.role === "support" && !isPerk(a)),
  async OW_WEAPONS() {
    const page = await tableOf("Weapon", /==List of weapons==/);
    return kit("weapon records + the Weapon page's list of weapons (perks and ultimates left out, except Genji's sword)", (a) => !isPerk(a) && !isUlt(a) && (/weapon/i.test(a.type) || page.has(key(a.name))) && !/^(Onslaught|Overload|Restorative Stream)$/.test(a.name), ["Dragonblade"])();
  },
  OW_PERKS: kit("perks, minor and major, removed ones too", isPerk),
  async OW_HEALS() {
    const page = await tableOf("Healing", /==Ally healing==/, /== Healing modification/);
    const r = await kit("abilities, ultimates and perks with a healing value, plus the Healing page's ally and self-healing tables", (a) => a.heals || page.has(key(a.name)), HEAL_TEXT)();
    return r;
  },
  async OW_CONTROL() {
    const w = "Status effect";
    const foes = union(await tableOf(w, /=== Slowed ===/, /===Stunned===/), await tableOf(w, /===Stunned===/, /=== Hinder ===/), await tableOf(w, /=== Hinder ===/, /apply rooted to the user/),
      await tableOf(w, /apply a knockback to enemies/, /apply a knockback to the user/), await tableOf(w, /====Knockup/, /=== Hacked ===/));
    return kit("the Status effect page's slow, stun, knockdown, hinder, root, knockback, knockup and pull tables, plus records tagged stun, sleep, knockdown, displace, hinder, immobilize or hacked",
      (a) => foes.has(key(a.name)) || has(a, /^(stun|sleep|knockdown|displace|hinder|hacked|immobilize)\b/), CONTROL_TEXT)();
  },
  async OW_MOVES() {
    const page = union(await tableOf("Movement", /=== List of movement abilities/), await tableOf("Movement", /=== List of movement speed buffs/, /=== List of movement speed penalties/), await tableOf("Status effect", /apply a knockback to the user/, /amount of knockback received/));
    return kit("the Movement page's movement-ability and speed-boost tables, plus records tagged movement or flight", (a) => page.has(key(a.name)) || a.keywords.some((k) => /^(strong |partial |active )?(movement|flight)(;;self|$)/.test(k)), MOVE_TEXT)();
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
    const w = await wikitext("Achievements", OW), wiki = [...w.matchAll(/\{\{Achievement\|\s*(?:1=)?([^|{}]+?)\s*\|/g)].map((m) => m[1].replace("Shocking Suprise", "Shocking Surprise"));
    // Orisa's, Pharah's and Doomfist's first ones left the page when Overwatch 2 came out: read them off the page as it was in 2020.
    const then = (await api(OW, { action: "query", prop: "revisions", titles: "Achievements", rvlimit: "1", rvstart: "2021-01-01T00:00:00Z", rvdir: "older", rvprop: "content", rvslots: "main" })).query.pages[0].revisions[0].slots.main.content;
    for (const m of then.matchAll(/\{\{Achievement\|\s*(?:1=)?([^|{}]+?)\s*\|/g)) if (!wiki.some((n) => key(n) === key(m[1]))) wiki.push(m[1]);
    // Steam's own list, with how many players have each one: the second source, and the order.
    const html = (await get("https://steamcommunity.com/stats/2357570/achievements/?l=english", { text: true })).replace(/\\+"/g, '"');
    const share = new Map((await get("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/?gameid=2357570")).achievementpercentages.achievements.map((a) => [a.name, Number(a.percent)]));
    const steam = [...html.matchAll(/"api_name":"([^"]+)","name":"([^"]+)"/g)].map((m) => ({ name: m[2], pct: share.get(m[1]) ?? 0 })).sort((a, b) => b.pct - a.pct);
    if (steam.length < 50) throw new Error(`Steam: ${steam.length} achievements`);
    const known = new Set(steam.map((a) => key(a.name))), rest = wiki.filter((n) => !known.has(key(n)) && n !== "Adaption"); // the wiki misspells Adaptation
    return { ...result(`Overwatch Wiki, Achievements: every {{Achievement}} record (general, hero, map, event), plus the page's July 2020 version for the ones since removed + Steam's achievement list (${steam.length})`, [...steam.map((a) => a.name), ...rest]),
      method: "Steam's own list in order of the share of players who have each one, then the ones only on the wiki.", tiers: { schooler: steam.map((a) => a.name), "deep-cut": unique(rest) } };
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
    const w = await wikitext("Common Terms", OW);
    for (const m of w.slice(w.indexOf("== Map Nicknames ==")).matchAll(/^\|([^|\n-][^|\n]*)\n\|([^|\n]+)$/gm)) for (const a of m[1].split(/\/|, | or /)) if (names.includes(m[2])) aliases[a.trim()] ??= m[2];
    return result("OverFast API /maps: game modes escort, hybrid and payload-race; Overwatch Wiki redirects and map nicknames (Common Terms)", names, aliases);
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
    return people("Overwatch Wiki: Category:Talon members + the Talon page's Known Members (former ones too) and units", [...(await cats("Talon members")), ...bullets(section(w, "==Known Members==", "==Trivia==")).map((n) => (/^(Trooper|Enforcer|Assassin|Sniper|Heavy Assault)$/.test(n) ? `Talon ${n}` : n)), ...(await affiliated(/Talon/)), "Reaper", "Widowmaker", "Sombra", "Gladiator"], /Gladiators$|^Command/);
  },
  async OW_MEMBERS() {
    const w = await wikitext("Overwatch (group)", OW);
    return people("Overwatch Wiki: Category:Overwatch members + the Overwatch (group) page's Known Members, all eras, Blackwatch too", [...(await cats("Overwatch members")), ...bullets(section(w, "==Known Members==", "==Trivia==")), ...(await affiliated(/Overwatch|Blackwatch/)), ...(await existing("Athena", "Snowball"))], /^Fio$/);
  },
  async OW_ROBOTS() {
    const w = await wikitext("Omnics", OW), n = await wikitext("Null Sector", OW);
    return people("Overwatch Wiki: Category:Omnic characters, Omnic classes, Robots, Efi's robots and Null Sector robots + the Omnics and Null Sector pages",
      [...(await cats("Omnic characters", "Omnic classes", "Robots", "Efi's robots", "Null Sector robots", "Null Sector members")), ...bullets(section(w, "==Notable Omnics==", "==Trivia==")), ...bullets(section(n, "==Types==", "In addition, Null Sector has")),
        ...(await existing("Training bot", "Rocket bot", "Sniper bot", "Tank bot", "Orb Tactical Drone", "Surveillance drone", "Satellite Drone XR-9", "A. I. Schylus", "Gwishin"))], /^(Null Sector|Colosseo|Null Sector members|Orbiter)$/);
  },
  async OW_SHORTS() {
    const w = await wikitext("Cinematic", OW), cells = [...w.matchAll(/^\|\s*(?:'')?\[\[([^\]|]+)(?:\|([^\]]+))?\]\](?:'')?\s*$/gm)].map((m) => noParen(m[2] ?? m[1]));
    const wp = await wikitext("Overwatch animated media"), more = ["Trace & Bake", "Cookiewatch"]; // on Blizzard's channel, not on the wiki's page
    for (const n of more) if (!wp.includes(`''${n}''`)) throw new Error(`Wikipedia no longer lists ${n}`);
    const names = unique([...cells, ...(await cats("Animation")).map(noParen), ...more].filter((n) => !/^(Overwatch( 2)?|Cinematic|GENESIS|Overwatch X Naraka.*|Command carrier|Juno's ship|150px)$/.test(n)));
    const aliases = {};
    for (const n of names) { const g = n.match(/^GENESIS Part (\w+): (\w+)$/); if (g) { aliases[g[2]] = n; aliases[`Genesis ${g[2]}`] = n; aliases[`Genesis Part ${g[1]}`] = n; if (g[1] === "One") aliases.Genesis = n; } }
    return result("Overwatch Wiki: the Cinematic page's tables (trailers, animated shorts, GENESIS, other cinematics) + Category:Animation + en.wikipedia.org: Overwatch animated media (Trace & Bake, Cookiewatch)", names, aliases);
  },
  async OW_EVENTS() {
    const nav = await wikitext("Template:EventNav", OW), links = [...nav.matchAll(/\[\[(?!File)([^\]|#]+)/g)].map((m) => m[1]);
    const partner = (t) => t.replace(/^Overwatch(?: 2)? x /i, "").replace(/ x Overwatch 2$/, ""); // "Overwatch 2 x Porsche" is the Porsche event
    const names = unique([...(await cats("Seasonal events", "Limited-time events")), ...links].map((t) => partner(noParen(t)))
      .filter((t) => !/^(Limited-time event|Seasonal events|List of .*|Overwatch( 2)?|Pride \d+|Category.*)$/.test(t)));
    const aliases = {};
    for (const n of names) {
      const o = n.match(/^Overwatch (Archives|Anniversary|Uprising|Retribution|Storm Rising)$/)?.[1], c = n.match(/^\w[\w.]*'s (.+) Challenge$/)?.[1];
      for (const a of [o, c]) if (a) aliases[a] ??= n;
    }
    Object.assign(aliases, Object.fromEntries(Object.entries(await wikiRedirects([...names, ...links.filter((l) => / x /i.test(l))], OW, /skin|^Seasonal/i)).map(([a, n]) => [partner(a), partner(n)])));
    return result("Overwatch Wiki: Category:Seasonal events + Category:Limited-time events + the event navigation box (2016 to 2026)", names, aliases);
  },
};
