// More prompts for thin tier-3 games: Halo Reach, Mario Kart, Hearthstone, Valorant. Everything is Bar Down (deep-cut) here;
// the heads are hand-tiered in prompts.ts. Sources: Halopedia, Super Mario Wiki, HearthstoneJSON (+ hsdata's old card files,
// hs-history.json, written by scripts/hs-history.mjs), Hearthstone Wiki, valorant-api.com and the VALORANT Wiki.
import { readFileSync } from "node:fs";
import { api, category, get, isCommonWord, key, noParen, redirectsOf, wikitext } from "../lib.mjs";
import { unique } from "./inside.mjs";

const HALO = "https://www.halopedia.org", MARIO = "https://www.mariowiki.com", HSW = "https://hearthstone.wiki.gg", VAL = "https://valorant.fandom.com";
const VAPI = "https://valorant-api.com/v1", CARDS = "https://api.hearthstonejson.com/v1/latest/enUS/cards.json";
const plain = (s) => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").replace(/\{\{[^{}]*\}\}|<[^>]*>|'''?/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** The list object. Aliases: [short, full] pairs; never another answer's name, the first owner of a short form keeps it. */
function build(source, method, names, pairs = [], more = {}) {
  const list = unique(names.filter((n) => n && key(n))), full = new Map(list.map((n) => [key(n), n])), taken = new Set(), aliases = {};
  for (const [a, n] of pairs) {
    const to = full.get(key(n)), k = key(a ?? "");
    if (!to || k.length < 2 || full.has(k) || taken.has(k)) continue;
    taken.add(k);
    aliases[a] = to;
  }
  return { source, method, tiers: { "deep-cut": list }, aliases, shortForms: "nicknames", ...more };
}
const section = (t, from, to) => {
  const i = t.search(from);
  if (i < 0) throw new Error(`no section ${from}`);
  const rest = t.slice(i), j = rest.slice(1).search(to);
  return j < 0 ? rest : rest.slice(0, j + 1);
};
const atLeast = (names, n, what) => { if (unique(names).length < n) throw new Error(`${what}: only ${unique(names).length} names, expected ${n}`); return names; };

// ── Halo: Reach ──────────────────────────────────────────────────────────────
const NAME_CELL = (row) => row.split("\n").filter((l) => /^\|/.test(l) && !/\[\[File:/i.test(l) && !/^\|[-}]/.test(l))[0];
async function reachMedals() {
  const t = section(await wikitext("List of Halo: Reach medals", HALO), /==\s*List of medals/, /\n==[^=]/), names = [], pairs = [];
  for (const row of t.split(/\n\|-/)) {
    if (!/\[\[File:/i.test(row)) continue;
    const cell = NAME_CELL(row), l = cell?.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/), name = plain(l ? l[2] ?? l[1] : (cell ?? "").replace(/^\|/, ""));
    if (!name) continue;
    names.push(name.replace("SIdekick", "Sidekick"));
    if (l && l[1] !== "Bone Cracker") pairs.push([noParen(l[1]).replace(/^.*#/, ""), name]); // that one is Halo 3's name
  }
  // Second source: the other Halo wiki's category; its different names for the same medal.
  names.push(...(await category("Halo: Reach Medals", "https://halo.fandom.com")).map((p) => p.name.replace(/ medal$/i, ""))
    .filter((n) => !/^(Medals|Credit Bounty|Needler Kill|Unstoppable|Oddball Carrier|(Bomb|Flag) Carrier Kill|Carjacking|Death from the Grave|Skyjacker|Stick It|Assassination)$|Medal Credit|Reach Medals/.test(n)));
  pairs.push(["Carjacking", "Hijack"], ["Death from the Grave", "Kill from the Grave"], ["Skyjacker", "Skyjack"], ["Carjack", "Hijack"], ["Flag Captured", "Flag Score"], ["Stick It", "Grenade Stick"], ["Needler Kill", "Needle Combine Kill"], ["Supercombine", "Needle Combine Kill"],
    ["Brains", "Mmmm... Brains"], ["Beatdown", "Beat Down"], ["Assassination", "Assassin"], ["From the Grave", "Kill from the Grave"]);
  return build("Halopedia: List of Halo: Reach medals", "Every medal row in the article's tables, the beta-only one included, checked against halo.fandom.com Category:Halo: Reach Medals; its other names are aliases.", atLeast(names, 110, "Reach medals"), pairs);
}
async function reachRanks() {
  const t = section(await wikitext("Rank (Halo: Reach)", HALO), /==\s*List of ranks/, /\n==[^=]/);
  const names = [...t.matchAll(/^\|\s*([^|[\]\n]+?)\s*\|\|\s*\[\[File:/gm)].map((m) => plain(m[1]).replace("Marshall", "Marshal")); // the wiki's typo
  const pairs = names.flatMap((n) => { const m = n.match(/^(.*) Grade (\d)$/); return m ? [[`${m[1]} ${m[2]}`, n], [`${m[1]} G${m[2]}`, n]] : []; });
  for (const [a, n] of [...pairs, ...names.map((x) => [x, x])]) if (/^Lt\. Colonel/.test(a)) pairs.push([a.replace("Lt.", "Lieutenant"), n]);
  pairs.push(["Brigadier General", "Brigadier"]);
  return build("Halopedia: Rank (Halo: Reach), List of ranks", "Every row of the 50-rank table. \"Grade 1\" also answers to \"1\" and \"G1\".", atLeast(names, 50, "Reach ranks"), pairs);
}
async function reachSkulls() {
  const t = section(await wikitext("Reach:Skulls", HALO), /==\s*Campaign scoring/, /\n==[^=]/);
  const names = [...t.matchAll(/^\|\s*\[\[#([^\]|]+)\|([^\]]+)\]\]/gm)].map((m) => plain(m[2]));
  return build("Halopedia: Skulls (Halo: Reach)", "Every skull in the campaign scoring table.", atLeast(names, 13, "Reach skulls"),
    [...names.map((n) => [`${n} Skull`, n]), ["I Would Have Been Your Daddy", "IWHBYD"], ["Birthday Party", "Grunt Birthday Party"], ["Grunt Birthday", "Grunt Birthday Party"]]);
}
/** Lore name → the name players use, both ways round ("Unggoy Major" = Grunt Major). */
const SPECIES = { Unggoy: "Grunt", Sangheili: "Elite", Jiralhanae: "Brute", "Kig-Yar": "Jackal", "Yanme'e": "Drone", Mgalekgolo: "Hunter", Huragok: "Engineer", "T'vaoan": "Skirmisher" };
const common = (n) => Object.entries(SPECIES).reduce((s, [lore, us]) => s.replace(lore, us), noParen(n)).replace(/^Special Operations (.*)$/, "Spec Ops $1").replace(/^Suicide (.*)$/, "Suicide $1");
async function reachEnemies() {
  const feature = section(await wikitext("Halo: Reach", HALO), /\|title-2=Species and entities/, /\|title-3=/);
  const from = [...feature.matchAll(/^\*+\s*\[\[([^\]|]+)/gm)].map((m) => m[1]).filter((n) => !/^(Human|Civilian|UNSC|Augmentation|Spartans|Moa)/.test(n));
  // Second source: every page in the Covenant ranks category whose appearances list has Halo: Reach.
  const ranks = (await category("Covenant ranks", HALO)).map((p) => p.title);
  for (let i = 0; i < ranks.length; i += 50) {
    const d = await api(HALO, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: ranks.slice(i, i + 50).join("|") });
    for (const p of d.query.pages) {
      const t = p.revisions?.[0]?.slots?.main?.content ?? "", a = t.search(/==\s*List of appearances/);
      if (a >= 0 && /\[\[Halo: Reach\]\]/.test(t.slice(a)) && /Unggoy|Sangheili|Jiralhanae|Kig-Yar|Yanme'e|Skirmisher/.test(p.title)) from.push(p.title);
    }
  }
  const names = from.map(common), pairs = [];
  for (const raw of from) {
    const n = common(raw), species = n.match(/\b(Grunt|Elite|Brute|Jackal|Drone|Skirmisher)\b/)?.[1], rank = species && n.replace(species, "").trim();
    pairs.push([noParen(raw), n]);
    if (rank) pairs.push([`${rank} ${species}`, n], [`${species} ${rank}`, n], [`${rank} ${species}`.replace("Spec Ops", "Special Ops"), n], [`${species} ${rank}`.replace("Spec Ops", "SpecOps"), n]);
  }
  for (const [n] of [...new Map(names.map((x) => [x, 1]))]) if (/^(Grunt|Elite|Brute|Jackal|Drone|Hunter|Engineer|Skirmisher)$/.test(n)) pairs.push([`${n}s`, n]);
  return build("Halopedia: Halo: Reach featurelist (Species and entities) + Category:Covenant ranks (pages that list Halo: Reach as an appearance)",
    "Every Covenant species and rank in the game, plus Gúta. Lore names (Unggoy, Sangheili...) are aliases of the names players use.", atLeast(names, 35, "Reach enemies"), pairs);
}
/** The Halo: Reach part of a gametype or playlist page (the whole page when it's only about Reach). */
const reachPart = (t) => {
  const tab = t.indexOf('<div class="tab">Halo: Reach</div>');
  if (tab >= 0) return t.slice(tab).split('<div class="tabbox">')[0];
  const i = t.search(/^=+\s*'*\s*(?:\[\[)?Halo: Reach/m);
  if (i < 0) return t;
  const level = t.slice(i).match(/^=+/)[0].length, rest = t.slice(i + level), end = rest.search(new RegExp(`\\n={2,${level}}[^=]`));
  return end < 0 ? rest : rest.slice(0, end);
};
const PLAYLISTS = ["Big Team Battle", "Team Objective", "Rumble Pit", "Squad Slayer", "Double Team", "Team Arena", "MLG (playlist)", "Firefight Arcade", "Firefight Doubles", "Firefight Limited", "Score Attack (playlist)", "Multi Team", "Action Sack", "Team Slayer", "Team SWAT", "Snipers", "Co-op Campaign"];
const VARIANTS = ["Slayer", "Race", "King of the Hill", "Oddball", "Assault", "Capture the Flag", "Juggernaut", "Territories", "Stockpile", "Headhunter (game variant)", "Infection", "Invasion", "Insane"];
async function reachGametypes() {
  const names = [], pairs = [];
  const add = (raw) => {
    // "Hockey - Hit or push golf ball" → Hockey; the title-update copies (TU Assault) are the same gametypes.
    let n = plain(raw.split(/ [-–] /)[0].replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1")).replace(/^[*!]+\s*/, "").replace(/[:.]$/, "").replace(/\s*\([^)]*\)$/, "").replace(/Netural/, "Neutral").replace(/^TU /, "").replace(/^(One|1) Bomb Assault$/, "1 Bomb Assault").replace(/^(One|1) Flag CTF$/, "1 Flag CTF").replace(/^Neutral Bomb$/, "Neutral Bomb Assault").replace(/^SWAT$/, "Team SWAT").trim();
    if (n && n.length < 40 && !/\b(removed|added|updated?|weight|played on|games? go|time limit|map|removing)\b/i.test(n)) names.push(n);
  };
  for (const page of PLAYLISTS) {
    names.push(noParen(page));
    const t = reachPart(await wikitext(page, HALO));
    let on = false;
    for (const l of t.split("\n")) {
      if (/^(=+|''')\s*(Game ?types?|Gametypes)/i.test(l) || /'''Gametypes'''/i.test(l)) on = true;
      else if (/^(=|''')|<div|\{\{col|^\{\|/i.test(l)) on = false;
      else if (on && /^\*(?!\*)/.test(l)) add(l);
    }
  }
  for (const page of VARIANTS) {
    names.push(noParen(page));
    for (const m of reachPart(await wikitext(page, HALO)).matchAll(/^!(?!\s*(?:style|scope|Title|Description|colspan|width))\s*(.+)$/gm)) add(m[1]);
  }
  if (/Living Dead as a standard playlist/.test(await wikitext("Infection", HALO).then(plain).then((t) => t.replace(/\[\[|\]\]/g, "")))) names.push("Living Dead");
  names.push("Doubles Arena"); // named on Halopedia's Double Team page as the Reach playlist it replaced
  for (const c of ["Halo: Reach gametypes", "Halo: Reach playlists"]) names.push(...(await category(c, HALO)).map((p) => p.name));
  for (const m of (await wikitext("Invasion", HALO)).matchAll(/^'''(Invasion [A-Z]\w+)'''$/gm)) names.push(m[1]);
  names.push(...[...(await wikitext("Reach:Firefight", HALO)).matchAll(/^===\s*([^=]+?)\s*===$/gm)].map((m) => plain(m[1])).filter((n) => /fight|defense/i.test(n)), "Firefight");
  pairs.push(["One Bomb Assault", "1 Bomb Assault"], ["Neutral Bomb", "Neutral Bomb Assault"], ["1 Bomb", "1 Bomb Assault"], ["CTF", "Capture the Flag"], ["KOTH", "King of the Hill"], ["King", "King of the Hill"], ["BTB", "Big Team Battle"], ["Zombies", "Infection"], ["FFA", "Rumble Pit"], ["Free for All", "Rumble Pit"], ["SWAT", "Team SWAT"], ["Gen Defense", "Generator Defense"], ["Team Doubles", "Double Team"], ["Doubles", "Double Team"], ["Bomb", "Assault"], ["Boom Ball", "BOOM! Ball"], ["Safe Havens", "Infection"], ["Arcade", "Firefight Arcade"], ["Versus", "Firefight Versus"], ["Neutral Flag", "Neutral Flag CTF"]);
  for (const n of names) {
    if (/^(Multi ?flag|1 Flag|One Flag|Multi Flag) CTF$/i.test(n)) pairs.push([n.replace(/ CTF$/i, ""), n]);
    if (/^Team /.test(n)) pairs.push([n.slice(5), n]);
    pairs.push([n.replace(/^FF /, "Firefight ").replace(/\bLTD$/, "Limited"), n], [n.replace(/^Genny /, "Generator "), n]);
  }
  return build("Halopedia: Category:Halo: Reach gametypes + Halo: Reach playlists, and the Reach gametype lists on the playlist and gametype pages",
    "Every gametype, variant and matchmaking playlist those pages list for Halo: Reach.", atLeast(names, 70, "Reach gametypes"), pairs);
}

// ── Mario Kart ───────────────────────────────────────────────────────────────
const CONSOLE = { SNES: ["Super Nintendo"], N64: ["Nintendo 64"], GBA: ["Game Boy Advance"], GCN: ["GameCube", "GC"], DS: ["Nintendo DS"], "3DS": [], Wii: [], Tour: [] };
/** Names in gallery lines and table cells: links, {{classic link|N64|...}}, and the regional names under them. */
function mkNames(text, { skip = /$^/, aka = [] } = {}) {
  const names = [], pairs = [], pages = [];
  for (const raw of text.split("\n")) {
    if (!/^[|!]|^[^|=;*{]+\.(png|jpg|svg)\|/i.test(raw) || /^\|[-}]/.test(raw) || skip.test(raw)) continue;
    const line = raw.replace(/\[\[(File|Image):[^\]]*\]\]/gi, "").replace(/^[^|]*\.(png|jpg|svg)\|/i, "");
    let name;
    const c = line.match(/\{\{classic link\|([^|{}]+)\|([^|{}]+)(?:\|([^{}]+))?\}\}/), l = line.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
    if (c) {
      const [, sys, page, shown] = c, base = noParen(shown ?? page);
      name = `${sys} ${base}`;
      names.push(name);
      pairs.push([base, name], [`${base} ${sys}`, name], ...(CONSOLE[sys] ?? []).map((s) => [`${s} ${base}`, name]));
      if (sys === "Tour") pairs.push([base.replace(/ \w+$/, ""), name]); // "Paris" = Paris Promenade
      pages.push([page, name]);
    } else if (l && !/ Cup$/.test(l[2] ?? l[1])) {
      name = noParen(plain(l[2] ?? l[1]));
      names.push(name);
      pages.push([l[1], name]);
    } else continue;
    for (const m of line.matchAll(/<br>\s*(?:<small>)?''([^']+?(?:'[^']+?)*)''/g)) if (!/^Mario Kart|^Super Mario Kart/.test(m[1])) pairs.push([m[1], name]);
    for (const m of line.matchAll(/<br>\s*<small>([^<(']+(?:'s?[^<(']+)*)<\/small>/g)) pairs.push([m[1], name]);
    for (const m of line.matchAll(/Titled "(?:\{\{classic\|[^|]*\|([^}]+)\}\}|([^"]+))"/g)) pairs.push([m[1] ?? m[2], name]);
  }
  // Number dropped: "Donut Plains" = SNES Donut Plains 3; "Ghost Valley" = the first one in the game.
  const bare = names.map((n) => n.replace(/^(SNES|N64|GBA|GCN|DS|3DS|Wii|Tour) /, "").replace(/ \d$/, ""));
  names.forEach((n, i) => { if (/ \d$/.test(n)) pairs.push([bare[i], n]); });
  return { names, pairs: [...pairs, ...aka], pages };
}
/** The wiki's redirects to those pages ("Toad Harbour"), minus subpages, other languages and descriptions. */
async function marioRedirects(pages, junk = /$^/) {
  const owner = new Map(pages.map(([p, n]) => [p, n]).reverse());
  return (await redirectsOf([...owner.keys()], MARIO)).map(([from, to]) => [noParen(from), owner.get(to)])
    .filter(([a, n]) => n && !/[/:]|(?<!Bowser's Castle|Bowser Castle|Koopa Beach|Circuit|Valley|Island|Course) \d$|^(LM|Y Maze|YF|DH|CCB|NYM|F8C)|Hauptbahnhof|Skytrain|North Shore|Ice Building|Coast Station|Kinopio|Noko|Hyuu?doro|Kara Kara|Chutes|Toadstool Turnpike|N64 Dry Dry|Moh Moh|Frappesuno|Block Hiroba|Lagoon City|[^\u0000-\u024F’'–—-]|\b(unknown|unnamed|music|theme|soundtrack)\b/i.test(a) && !junk.test(a));
}
/** One page per name only: "Rainbow Road" points at seven courses, so shared pages keep their own names. */
const mk = async (source, method, parts, min, { junk, aka = [], more } = {}) => {
  const names = parts.flatMap((p) => p.names), pages = parts.flatMap((p) => p.pages);
  // The aliases on the page first, then the wiki's redirects.
  return build(source, method, atLeast(names, min, source), [...aka, ...parts.flatMap((p) => p.pairs), ...await marioRedirects(pages, junk)], more);
};
const courses = (t, from, to = /\n==[^=]/) => section(t, from, to);

const mk64 = async () => { const t = await wikitext("Mario Kart 64", MARIO); return mk("Super Mario Wiki: Mario Kart 64 (race and battle courses)", "Every race and battle course.", [mkNames(section(t, /===\s*Race courses/, /\n===\s*Staff ghosts/))], 20, { aka: [["DK Jungle", "D.K.'s Jungle Parkway"], ["Bowser Castle", "Bowser's Castle"]] }); };
const mkds = async () => { const t = await wikitext("Mario Kart DS", MARIO); return mk("Super Mario Wiki: Mario Kart DS (Nitro, Retro and battle courses)", "Every Nitro, Retro and battle course; the console prefix is optional.", [mkNames(section(t, /===\s*Nitro Grand Prix/, /\n===\s*Staff ghosts/))], 38, { aka: [["Bowser's Castle", "Bowser Castle"], ["Koopa Beach", "SNES Koopa Beach 2"], ["Koopa Troopa Beach", "SNES Koopa Beach 2"]] }); };
const mk8 = async () => {
  const t = await wikitext("Mario Kart 8 Deluxe", MARIO), pass = await wikitext("Mario Kart 8 Deluxe – Booster Course Pass", MARIO);
  return mk("Super Mario Wiki: Mario Kart 8 Deluxe + Booster Course Pass (every course)", "All 96 race courses and the 8 battle courses; the console prefix is optional.",
    [mkNames(section(t, /\n==Courses==/, /\n===''Booster Course Pass''/)), mkNames(section(pass, /<onlyinclude>/, /<\/onlyinclude>/)), mkNames(section(t, /\n===Battle courses===/, /\n===Staff Ghosts/))], 104,
    { aka: [["DK's Snowboard Cross", "Wii DK Summit"], ["Alpine Pass", "3DS Rock Rock Mountain"], ["Bowser Castle", "Bowser's Castle"], ["Excitebike", "Excitebike Arena"], ["LA", "Tour Los Angeles Laps"], ["LA Laps", "Tour Los Angeles Laps"], ["Yoshi Island", "Yoshi's Island"], ["Ninja", "Ninja Hideaway"]] });
};
const world = async () => {
  const t = await wikitext("Mario Kart World", MARIO);
  return mk("Super Mario Wiki: Mario Kart World (Grand Prix courses, sub-courses, battle courses)", "The 30 main courses, the 18 sub-courses and the battle courses.",
    [mkNames(section(t, /\n===Grand Prix===\nThe cups/, /\n===Knockout Tour===/), { skip: /Character Card/ }), mkNames(section(t, /\n===Battle courses===/, /\n===Staff ghosts/))], 48,
    { aka: [["Question Block Ruins", "Great ? Block Ruins"], ["Great Question Block Ruins", "Great ? Block Ruins"], ["Great Block Ruins", "Great ? Block Ruins"], ["Question Ruins", "Great ? Block Ruins"], ["Bowser Castle", "Bowser's Castle"], ["Spaceport", "DK Spaceport"]] });
};
async function worldDrivers() {
  const t = await wikitext("Mario Kart World", MARIO), p = mkNames(section(t, /\n===Default drivers===/, /\n===Character outfits/));
  // Not the wiki's redirects: Mario's page has hundreds, most of them other characters and forms.
  return build("Super Mario Wiki: Mario Kart World (default and unlockable drivers)", "Every driver in both rosters; outfits don't count.", atLeast(p.names, 50, "MK World drivers"),
    [["Princess Peach", "Peach"], ["Princess Daisy", "Daisy"], ["DK", "Donkey Kong"], ["Koopa", "Koopa Troopa"], ["Bowser Junior", "Bowser Jr."], ["Biddybud", "Para-Biddybud"], ["Ladybug", "Para-Biddybud"], ["Moo Moo", "Cow"], ["Chuck", "Chargin' Chuck"],
      ["Mole", "Monty Mole"], ["Crab", "Sidestepper"], ["Bee", "Stingby"], ["Bat", "Swoop"], ["Bird", "Conkdor"], ["Hammer Brother", "Hammer Bro"], ["Fishbone", "Fish Bone"], ["Lady Bug", "Para-Biddybud"], ["Princess Rosalina", "Rosalina"], ...p.pairs]);
}
async function wiiVehicles() {
  const t = section(await wikitext("Mario Kart Wii", MARIO), /\n==Vehicles==/, /\n==[^=]/), names = [], pairs = [], pages = [];
  for (const m of t.matchAll(/^\|data-sort-value=[^\n]*$/gm)) {
    const ls = [...m[0].replace(/\[\[File:[^\]]*\]\]/g, "").matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)];
    if (!ls.length) continue;
    const name = noParen(ls[0][2] ?? ls[0][1]);
    names.push(name);
    pages.push([ls[0][1], name]);
    for (const l of ls.slice(1)) pairs.push([noParen(l[2] ?? l[1]), name]); // the European name
    if (/ [SML]$/.test(name)) pairs.push([name.replace(/ [SML]$/, ""), name], ...[["S", "Small"], ["M", "Medium"], ["L", "Large"]].filter(([s]) => name.endsWith(` ${s}`)).map(([s, w]) => [name.replace(new RegExp(` ${s}$`), ` ${w}`), name]));
  }
  return build("Super Mario Wiki: Mario Kart Wii (Vehicles table)", "All 36 karts and bikes; the European names count too.", atLeast(names, 36, "MK Wii vehicles"), [...pairs, ...await marioRedirects(pages)]);
}
async function battleCourses() {
  const t = section(await wikitext("Course (Mario Kart series)", MARIO), /\n==Battle courses==/, /\n===Table of returning battle courses/);
  const parts = t.split(/\n(?====[^=])/).map((s) => {
    const p = mkNames(s, { skip: /\|\[\[\{\{Tour|^\|\[\[File/ }), sys = /^===.*Super Circuit/.test(s) ? "GBA" : /^===''\[\[Super Mario Kart\]\]/.test(s) ? "SNES" : null;
    if (!sys) return p;
    return { names: p.names.map((n) => `${sys} ${n}`), pairs: p.names.map((n) => [n, `${sys} ${n}`]), pages: [] };
  });
  // "N64 Big Donut" in Mario Kart 7 is the same place as "Big Donut": one answer, both names.
  const all = parts.flatMap((p) => p.names), bare = new Set(all.filter((n) => !/^(SNES|N64|GBA|GCN|DS|3DS|Wii) /.test(n)));
  const strip = (n) => n.replace(/^(N64|GCN|DS|3DS|Wii) /, "");
  const same = (n) => (bare.has(strip(n)) ? strip(n) : n);
  return build("Super Mario Wiki: Course (Mario Kart series), Battle courses", "Every battle course of Super Mario Kart to Mario Kart World, races turned into battles included.", atLeast(all.map(same), 45, "battle courses"),
    [...parts.flatMap((p) => [...p.pairs.map(([a, n]) => [a, same(n)]), ...p.names.map((n) => [n, same(n)])]), ...await marioRedirects(parts.flatMap((p) => p.pages.map(([a, n]) => [a, same(n)])))]);
}
async function marioKartGames() {
  const t = section(await wikitext("Mario Kart (series)", MARIO), /\n==List of games==/, /\n===Unreleased games/);
  const names = [...t.matchAll(/^!colspan="2"\s*style="[^"]*"\|''\[\[([^\]]+)\]\]''/gm)].map((m) => m[1].replace(/\{\{excl\|2\}\}/, "!!"));
  const out = atLeast(names, 16, "Mario Kart games"), pairs = [];
  for (const n of out) if (/^Mario Kart:? /.test(n)) { const s = n.replace(/^Mario Kart:? /, ""); pairs.push([s, n], [`MK ${s}`, n], [`MK${s}`, n]); }
  for (const [a, n] of [["SMK", "Super Mario Kart"], ["Mario Kart SNES", "Super Mario Kart"], ["Mario Kart Super Nintendo", "Super Mario Kart"], ["Mario Kart 1", "Super Mario Kart"], ["Mario Kart GBA", "Mario Kart: Super Circuit"], ["Mario Kart Advance", "Mario Kart: Super Circuit"],
    ["MKDD", "Mario Kart: Double Dash!!"], ["Mario Kart GameCube", "Mario Kart: Double Dash!!"], ["Mario Kart 3DS", "Mario Kart 7"], ["Mario Kart Wii U", "Mario Kart 8"], ["Mario Kart Switch", "Mario Kart 8 Deluxe"], ["Mario Kart 8 Switch", "Mario Kart 8 Deluxe"], ["MK8D", "Mario Kart 8 Deluxe"], ["MK8DX", "Mario Kart 8 Deluxe"],
    ["Mario Kart Switch 2", "Mario Kart World"], ["Mario Kart 9", "Mario Kart World"], ["MKW", "Mario Kart World"], ["Mario Kart Mobile", "Mario Kart Tour"], ["Mario Kart Live", "Mario Kart Live: Home Circuit"], ["Home Circuit", "Mario Kart Live: Home Circuit"], ["Mario Kart Arcade", "Mario Kart Arcade GP"], ["Mario Kart VR", "Mario Kart Arcade GP VR"], ["Mario Kart Arcade GP 1", "Mario Kart Arcade GP"], ["Mario Kart DX", "Mario Kart Arcade GP DX"]]) pairs.push([a, n]);
  return build("Super Mario Wiki: Mario Kart (series), List of games", "Main games, the Mario Kart 8 port, the RC game and the arcade games; unreleased games are left out.", out, pairs);
}

// ── Hearthstone ──────────────────────────────────────────────────────────────
const OLD = JSON.parse(readFileSync(`${import.meta.dirname}/hs-history.json`, "utf8"));
const HSRC = `HearthstoneJSON (${CARDS.slice(8)}) + hsdata's old card files (${OLD.builds.length} builds since 2014: hs-history.json)`;
/** Collectible cards that pass, oldest first. Short forms: "Aluneth" , "Ashbringer"; "Cairne" for "Cairne, the ...". Old names → today's. */
async function cards(what, keep, method, { more = [], pairs = [] } = {}) {
  const all = (await get(CARDS)).filter((c) => c.collectible && ["MINION", "SPELL", "WEAPON", "LOCATION"].includes(c.type) && keep(c)).sort((a, b) => a.dbfId - b.dbfId);
  const names = unique([...all.map((c) => c.name.replace(/’/g, "'").replace(/^\[.*?\]\s*|\s*\(Rank \d\)$/g, "")), ...more]);
  const old = Object.entries(OLD.renamed).filter(([, o]) => o.now).map(([n, o]) => [n, o.now]);
  const short = names.flatMap((n) => { const s = n.split(/,| the /)[0]; return s !== n && s.length > 3 && !isCommonWord(s) && !/ (of|in|on|to|at|for|from|with|by)$/i.test(s) ? [[s, n]] : []; });
  // Everyday words ("Rampage" the spell, "Charge") count only when typed exactly.
  const plainWord = names.filter((n) => isCommonWord(n));
  const r = build(`${HSRC}: ${names.length} ${what}`, method, names.filter((n) => !isCommonWord(n)), [...pairs, ...old, ...short], { shortForms: undefined });
  return { ...r, ...(plainWord.length && { exact: plainWord }) };
}
const words = (c) => (c.text ?? "").replace(/\[x\]|\n/g, " ");
async function keywords() {
  const t = await wikitext("Keyword", HSW), names = [], pairs = [];
  for (const m of section(t, /\n==Evergreen keywords==/, /\n==Other abilities==/).matchAll(/^;\s*<big>(.*)<\/big>/gm)) {
    const n = plain(m[1].replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1"));
    names.push(n);
  }
  names.push("Choose Twice", "Choose Thrice", "Enrage"); // under "Choose multiple"; Enrage was a keyword until patch 11.0
  const cat = (await category("Keywords", HSW)).map((p) => p.name).filter((n) => !/^Mercenaries\//.test(n));
  names.push(...cat.map((n) => n.replace(/^Battlegrounds\//, "")).filter((n) => !/^(Mission|Adapt)$/.test(n)));
  // Second source: the words the cards themselves print in bold, where at least five cards do and the wiki has no page.
  const bold = new Map();
  for (const c of await get(CARDS)) if (c.type !== "LETTUCE_ABILITY" && c.set !== "LETTUCE")
    for (const m of words(c).matchAll(/<b>([^<]+)<\/b>/g)) for (const w of m[1].split(/[,.:]/)) { const k = w.replace(/\s+/g, " ").trim(); if (k) (bold.get(k) ?? bold.set(k, new Set()).get(k)).add(c.name); }
  for (const w of ["Avenge", "Timewarp", "Pass", "Casts When Bought", "Reward", "Buddy", "Trinket", "Lorebook", "Hero Power", "Starship Piece"]) if (bold.get(w)?.size >= 5 || [...bold].some(([k, v]) => k.startsWith(w) && v.size >= 5)) names.push(w);
  for (const n of [...names]) if (/^\w+$/.test(n)) for (const f of [`${n}s`, `${n}ed`, `${n}d`, n.replace(/y$/, "ies")]) if (bold.has(f)) pairs.push([f, n]);
  pairs.push(["Magnetize", "Magnetic"], ["Traded", "Tradeable"], ["Shattered", "Shatter"], ["Spell Power", "Spell Damage"], ["Battle Cry", "Battlecry"], ["Mechanized", "Magnetic"], ["Quests", "Quest"], ["Trade", "Tradeable"], ["Frozen", "Freeze"], ["Mega Windfury", "Mega-Windfury"], ["Cast When Drawn", "Casts When Drawn"], ["Fabled+", "Fabled"], ["Life Steal", "Lifesteal"], ["Corpses", "Corpse"], ["Bloodgem", "Blood Gem"], ["Poison", "Poisonous"], ["Untargetable", "Elusive"]);
  return build("Hearthstone Wiki (hearthstone.wiki.gg): Keyword (evergreen, class, expansion and bold-word sections) + Category:Keywords (Battlegrounds words too), checked against the bold words on every card (HearthstoneJSON)",
    "Every keyword the page or category lists; Mercenaries words and abilities with no keyword are left out.", atLeast(names, 75, "keywords"), pairs);
}

// ── Valorant ─────────────────────────────────────────────────────────────────
const agents = async () => (await get(`${VAPI}/agents?isPlayableCharacter=true`)).data;
const title = (s) => (s === s.toUpperCase() && !/^[A-Z]{1,4}$/.test(s) ? s.toLowerCase().replace(/(^|[\s-])\w/g, (c) => c.toUpperCase()) : s);
/** What players call them. The agent's name + "smoke" etc. comes from what the ability is on its wiki page. */
const CALLED = [["Dash", "Tailwind"], ["Jett Dash", "Tailwind"], ["Jett Smoke", "Cloudburst"], ["Satchel", "Blast Pack"], ["Satchels", "Blast Pack"], ["Raze Nade", "Paint Shells"], ["Boombot", "Boom Bot"], ["Sage Wall", "Barrier Orb"], ["Ice Wall", "Barrier Orb"], ["Heal", "Healing Orb"], ["Sage Heal", "Healing Orb"], ["Slow", "Slow Orb"], ["Slows", "Slow Orb"],
  ["Sova Dart", "Recon Bolt"], ["Recon Dart", "Recon Bolt"], ["Recon", "Recon Bolt"], ["Drone", "Owl Drone"], ["Sova Drone", "Owl Drone"], ["Shock Dart", "Shock Bolt"], ["Cypher Cam", "Spycam"], ["Cypher Camera", "Spycam"], ["Camera", "Spycam"], ["Tripwire", "Trapwire"], ["Trip", "Trapwire"], ["Cage", "Cyber Cage"], ["Viper Wall", "Toxic Screen"], ["Viper Orb", "Poison Cloud"], ["Viper Molly", "Snake Bite"], ["Phoenix Wall", "Blaze"], ["Phoenix Flash", "Curveball"], ["Phoenix Molly", "Hot Hands"],
  ["Skye Dog", "Trailblazer"], ["Skye Bird", "Guiding Light"], ["Skye Heal", "Regrowth"], ["Kayo Knife", "ZERO/point"], ["Knife", "ZERO/point"], ["Kayo Flash", "FLASH/drive"], ["Kayo Molly", "FRAG/ment"], ["Breach Flash", "Flashpoint"], ["Breach Stun", "Fault Line"], ["Omen Teleport", "Shrouded Step"], ["Omen Flash", "Paranoia"], ["Omen Smoke", "Dark Cover"], ["Brimstone Molly", "Incendiary"], ["Brim Molly", "Incendiary"], ["Brimstone Smoke", "Sky Smoke"], ["Brim Smoke", "Sky Smoke"], ["Stim", "Stim Beacon"],
  ["Killjoy Turret", "Turret"], ["Killjoy Molly", "Nanoswarm"], ["Neon Wall", "Fast Lane"], ["Neon Stun", "Relay Bolt"], ["Yoru TP", "Gatecrash"], ["Yoru Teleport", "Gatecrash"], ["Yoru Flash", "Blindside"], ["Yoru Clone", "Fakeout"], ["Chamber Teleport", "Rendezvous"], ["Chamber TP", "Rendezvous"], ["Chamber Trip", "Trademark"], ["Reyna Flash", "Leer"], ["Astra Smoke", "Nebula"], ["Astra Suck", "Gravity Well"], ["Astra Stun", "Nova Pulse"], ["Gekko Flash", "Dizzy"], ["Iso Shield", "Double Tap"], ["Clove Smoke", "Ruse"], ["Fade Eye", "Haunt"], ["Prowlers", "Prowler"], ["Bolt", "Shock Bolt"], ["Shock Darts", "Shock Bolt"], ["Alarm Bot", "Alarmbot"], ["Dart", "Recon Bolt"], ["Raze Bot", "Boom Bot"], ["Roomba", "Boom Bot"],
  ["Cypher Trip", "Trapwire"], ["KJ Turret", "Turret"], ["KJ Molly", "Nanoswarm"], ["KJ Bot", "Alarmbot"], ["Omen Blind", "Paranoia"], ["Omen TP", "Shrouded Step"], ["Reyna Eye", "Leer"], ["Eye", "Leer"], ["Dog", "Trailblazer"], ["Mosh", "Mosh Pit"], ["Gekko Molly", "Mosh Pit"], ["Chamber Trap", "Trademark"], ["Harbor Wall", "High Tide"], ["Deadlock Net", "GravNet"], ["Deadlock Wall", "Barrier Mesh"], ["Vyse Wall", "Shear"], ["Vyse Flash", "Arc Rose"], ["Viper Smoke", "Poison Cloud"], ["Tejo Drone", "Stealth Drone"], ["KAY/O Knife", "ZERO/point"],
  ["Grenade", "Paint Shells"], ["Nade", "Paint Shells"], ["Relay", "Relay Bolt"], ["Iso Wall", "Contingency"], ["Iso Ult", "Kill Contract"], ["Waylay Dash", "Lightspeed"], ["Waylay Ult", "Convergent Paths"], ["Rocket Launcher", "Showstopper"], ["Rocket", "Showstopper"]];
async function abilities(filter, slots, source, min, { old = false } = {}) {
  const all = await agents(), names = [], owned = [];
  for (const a of all.filter(filter)) for (const x of a.abilities ?? []) if (x.displayName && slots.test(x.slot)) { const n = title(x.displayName); names.push(n); for (const w of new Set([a.displayName, a.displayName.replace(/\W/g, "")])) owned.push([`${w} ${n}`, n], [`${w}'s ${n}`, n]); } // "Jett Updraft"
  if (old) { // removed or renamed abilities the wiki still has (Harbor's Cascade)
    const ults = new Set(all.flatMap((a) => a.abilities.filter((x) => x.slot === "Ultimate").map((x) => key(x.displayName))));
    for (const p of await category("Abilities", VAL)) for (const n of p.name.split(" / ")) if (!ults.has(key(n)) && !/^(Abilities|Deployment types|Passive Effects|Stars)$/.test(n)) names.push(n.replace(/^(FLASH|FRAG|ZERO|NULL)-/, "$1/"));
  }
  return build(source, "Ability names from the game's data" + (old ? ", plus old ones the wiki keeps a page for" : "") + "; what players call them are aliases.", atLeast(names, min, "abilities"), [...CALLED, ...owned]);
}
async function modes() {
  const names = (await category("Game Modes", VAL)).map((p) => p.title).filter((n) => !/^Game Modes$/.test(n)).map((n) => n.split("/").pop());
  const data = (await get(`${VAPI}/gamemodes`)).data.map((m) => m.displayName).filter((n) => !/^(Standard|Onboarding|PRACTICE|Basic Training)$/i.test(n)).map(title);
  return build(`valorant.fandom.com: Category:Game Modes + ${VAPI}/gamemodes`, "Every mode either source lists, limited-time ones included.", atLeast([...names, ...data], 15, "Valorant modes"),
    [["TDM", "Team Deathmatch"], ["DM", "Deathmatch"], ["Comp", "Competitive"], ["Ranked", "Competitive"], ["Standard", "Unrated"], ["Normal", "Unrated"], ["Casual", "Unrated"], ["Swift Play", "Swiftplay"], ["Snowball", "Snowball Fight"], ["Spike", "Spike Rush"], ["AROS", "All Random One Site"], ["Bots", "Bot Match"], ["Gun Game", "Escalation"], ["Gauntlet", "Gauntlet: Glitched"], ["Free For All", "Deathmatch"], ["2v2", "Skirmish"]]);
}

export default {
  REACH_MEDALS: reachMedals,
  REACH_RANKS: reachRanks,
  REACH_SKULLS: reachSkulls,
  REACH_ENEMIES: reachEnemies,
  REACH_GAMETYPES: reachGametypes,
  MK_GAMES: marioKartGames,
  MK64_TRACKS: mk64,
  MKDS_TRACKS: mkds,
  MK8D_TRACKS: mk8,
  MKWORLD_TRACKS: world,
  MKWORLD_DRIVERS: worldDrivers,
  MKWII_VEHICLES: wiiVehicles,
  MK_BATTLE_COURSES: battleCourses,
  HS_KEYWORDS: keywords,
  HS_WEAPONS: () => cards("weapons", (c) => c.type === "WEAPON", "Every weapon card you can put in a deck, any set, oldest first."),
  HS_SPELLS: () => cards("spells", (c) => c.type === "SPELL", "Every spell card you can put in a deck, any set, oldest first."),
  HS_SECRETS: () => cards("Secrets", (c) => c.mechanics?.includes("SECRET") && c.type === "SPELL", "Every collectible spell with the Secret keyword, any set, oldest first."),
  HS_FREE_CARDS: () => cards("cards that cost 0 mana", (c) => c.cost === 0 && !/^Zilliax/.test(c.name), "Every collectible minion, spell, weapon and location printed at 0 mana today (not Zilliax Deluxe 3000, whose cost is what you build), plus cards that cost 0 in an older build.", { more: Object.keys(OLD.zero) }),
  HS_CHARGE: () => cards("minions with Charge", (c) => c.type === "MINION" && /<b>[^<]*Charge/i.test(words(c)), "Every collectible minion whose text has the Charge keyword (it has Charge or gives it), any set, plus minions that had it in an older build (Patches the Pirate).", { more: Object.keys(OLD.charge) }),
  VALORANT_ABILITIES: () => abilities(() => true, /^(Ability1|Ability2|Grenade|Passive)$/, `${VAPI}/agents (every playable agent's abilities except ultimates) + valorant.fandom.com Category:Abilities`, 90, { old: true }),
  VALORANT_DUELIST_ABILITIES: () => abilities((a) => a.role?.displayName === "Duelist", /./, `${VAPI}/agents: every ability of the Duelists`, 36),
  VALORANT_MODES: modes,
};
