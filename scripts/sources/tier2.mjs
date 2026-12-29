// Tier-2 games, second batch: Rainbow Six Siege, Apex Legends and Destiny 2 lists for prompts cut by a property.
// Siege: Rainbow Six Wiki (operator infoboxes, loadouts, the site's navboxes) checked against Liquipedia.
// Apex: Apex Legends Wiki (wiki.gg). Destiny 2: Bungie's own public manifest (the game's item database) + Destinypedia.
import { api, category, clean, flat, get, isCommonWord, key, noParen, wikiRedirects, wikitext } from "../lib.mjs";

const R6 = "https://rainbowsix.fandom.com", LIQ = "https://liquipedia.net/rainbowsix", APEX = "https://apexlegends.wiki.gg";
const DP = "https://www.destinypedia.com", BUNGIE = "https://www.bungie.net";

/** One of each name (first spelling wins). */
const unique = (names) => { const seen = new Set(); return names.filter((n) => n && key(n) && !seen.has(key(n)) && seen.add(key(n))); };
/** Aliases that are nobody's own name and point at one answer only. */
function tidy(pairs, names) {
  const have = new Map(names.map((n) => [key(n), n])), out = {}, owner = new Map();
  for (const [a, to] of pairs) {
    const name = have.get(key(to)), k = key(a ?? "");
    if (!name || k.length < 2 || have.has(k)) continue;
    if (owner.has(k) && owner.get(k) !== name) { owner.set(k, null); continue; }
    if (!owner.has(k)) { owner.set(k, name); out[a] = name; }
  }
  return Object.fromEntries(Object.entries(out).filter(([a]) => owner.get(key(a))));
}
/** Wikitext of many pages, 20 per request: Map title → text. */
async function pages(titles, host) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 20) {
    let cont = {};
    for (;;) {
      const d = await api(host, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: titles.slice(i, i + 20).join("|"), ...cont });
      for (const p of d.query.pages) if (p.revisions) out.set(p.title, p.revisions[0].slots.main.content);
      if (!d.continue) break;
      cont = Object.fromEntries(Object.entries(d.continue).filter(([k]) => k !== "continue"));
    }
  }
  return out;
}
const field = (w, k) => w.match(new RegExp(`\\|[ \\t]*${k}[ \\t]*=[ \\t]*([^\\n]*)`))?.[1].replace(/\[\[File:[^\]]*\]\]/gi, "").trim();
const links = (t) => [...t.matchAll(/\[\[([^\]|#]*)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)].filter((m) => m[1] && !/^:?(File|Image|Category|w|wikipedia):/i.test(m[1]))
  .map((m) => ({ title: m[1].trim(), name: noParen(clean(m[3] ?? m[1])) }));
/** Navbox rows: { "Assault Rifles": text }. */
const groups = (t) => Object.fromEntries([...t.matchAll(/\|\s*group(\d+)\s*=\s*([^\n]*)/g)].map((m) => [clean(m[2]).replace(/\[\[|\]\]/g, ""),
  t.match(new RegExp(`\\|\\s*list${m[1]}\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*(?:group|list)\\d|\\n\\}\\})`))?.[1] ?? ""]));

// ── Siege ────────────────────────────────────────────────────────────────────
const CUT_OPS = /^(Assaulter|Breacher|Pointman|Protector|Trapper|Recruit|Sentry)( \(Operator\))?$/; // roles cut before launch, the old Recruit, a machine
/** Every playable operator: { name, title, w: their page }. */
async function operators() {
  const titles = [...new Set([...await category("Attacker", R6), ...await category("Defender", R6)].map((p) => p.title))].filter((t) => !CUT_OPS.test(t));
  return [...await pages(titles, R6)].map(([title, w]) => ({ title, name: noParen(title), w }));
}
/** Liquipedia's operator pages: Map operator → page text. Its page names drop some accents and add "(Operator)". */
async function liquipedia(ops) {
  const m = await pages(ops.map((o) => ({ Warden: "Warden (Operator)", Tubarão: "Tubarao" })[o.name] ?? o.name), LIQ);
  return new Map([...m].map(([t, w]) => [key(noParen(t)), w]));
}
/** "x4", "/", quotes, "(Removed)" off a gadget's name. */
const gadgetName = (s) => noParen(clean(s.replace(/<br ?\/?>/g, " ").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1"))).replace(/\s+x ?\d+$/i, "").replace(/\s+/g, " ").trim();
/** "ARGUS LAUNCHER" → "Argus Launcher"; real initialisms (HULL, CREM, X-KAIROS) stay. */
const titleCase = (s) => s.replace(/[A-Z]{4,}/g, (w) => (/^(KAIROS|CREM|HULL|SMGL)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
/** The name players know when an ability has several official ones. */
const KNOWN_AS = { Maestro: "Evil Eye", Doc: "Stim Pistol", Tachanka: "Shumikha Launcher", Jackal: "Eyenox", Echo: "Yokai" };
// What players call them when it isn't in the official name. Each is the ordinary word for that device on the operator's own page.
const GADGET_WORDS = {
  Sledge: ["Hammer", "Sledgehammer", "Breaching Hammer"], Thatcher: ["EMP", "EMPs"], Ash: ["Breaching Round", "Breach Rounds"], Thermite: ["Thermite Charge", "Exothermic Charges", "Exothermic"],
  Twitch: ["Drone", "Twitch Drone", "Shock Drones"], Montagne: ["Extendable Shield", "Le Roc", "Full Shield"], Glaz: ["Flip Sight", "Thermal Scope", "Thermal Sight"], Fuze: ["Cluster Charges", "Cluster"],
  Blitz: ["Flash Shield", "Tactical Shield"], IQ: ["Electronics Detector", "Scanner", "Electronic Detector"], Smoke: ["Gas", "Gas Grenade", "Gas Canister", "Toxic Gas"], Mute: ["Jammer", "Signal Jammer", "Mute Jammer", "Signal Disrupter"],
  Castle: ["Barricade", "Castle Barricade", "Armored Panel", "Armor Panels"], Pulse: ["Heartbeat Scanner", "Cardiac Sensor"], Doc: ["Stim", "Stim Pistol", "Stims"], Rook: ["Armor", "Armor Plates", "Armor Plate", "Armor Bag", "Rook Armor", "Plates"],
  Kapkan: ["EDD", "EDDs", "Kapkan Trap", "Tripwire", "Entry Denial"], Tachanka: ["Fire Launcher", "Incendiary Launcher"], Jäger: ["ADS", "Magpie"], Bandit: ["Battery", "Batteries", "Bandit Battery", "Car Battery", "Shock Wires"],
  Buck: ["Underbarrel Shotgun"], Frost: ["Frost Mat", "Bear Trap", "Welcome Mats", "Frost Trap"], Valkyrie: ["Valk Cam", "Black Eye Camera", "Sticky Camera"], Capitão: ["Crossbow"],
  Hibana: ["Kairos", "X-KAIROS Pellets"], Echo: ["Yokai Drone", "Echo Drone"], Jackal: ["Footprint Scanner", "Eyenox"], Mira: ["Mira Window", "Black Mirrors", "Mirror", "Window"],
  Ying: ["Candelas"], Lesion: ["Gu Mines", "Goo Mine"], Ela: ["Grzmot", "Grzmot Mines", "Ela Mine", "Concussion Mine"], Zofia: ["Lifeline", "Grenade Launcher Lifeline"], Vigil: ["Cloak", "ERC-7"], Lion: ["EE-ONE-D Drone", "Lion Scan"],
  Finka: ["Finka Boost", "Adrenaline", "Nanobots", "Boost"], Maestro: ["Evil Eyes", "Maestro Camera", "Maestro Cam"], Alibi: ["Prismas", "Hologram", "Holograms", "Decoy"], Clash: ["Electric Shield", "Shock Shield"],
  Maverick: ["Blowtorch", "Blow Torch", "Torch"], Nomad: ["Airjab", "Airjabs"], Kaid: ["Electroclaw", "Electroclaws", "Rtila", "Claw"], Gridlock: ["Trax", "Trax Stinger"], Mozzie: ["Pest", "Pests"], Nøkk: ["HEL", "Hel Presence"],
  Warden: ["Smart Glasses", "Glasses", "Glance"], Goyo: ["Volcan", "Volcan Shield", "Volcáns", "Volcán"], Amaru: ["Garra", "Grappling Hook", "Grapple Hook"], Kali: ["LV Lance", "Explosive Lance", "Lance"], Wamai: ["Magnet", "Mag-NETs"],
  Oryx: ["Dash", "Remah"], Iana: ["Hologram Iana", "Gemini"], Ace: ["SELMA", "Aqua Breacher", "S.E.L.M.A."], Melusi: ["Banshee", "Banshees"], Zero: ["Argus", "Argus Camera"], Aruni: ["Surya", "Laser Gate", "Surya Gates"],
  Flores: ["Ratero", "Ratero Drone", "RCE-Ratero"], Thunderbird: ["Kona", "Healing Station"], Osa: ["Talon", "Talon Shield", "Clear Shield"], Thorn: ["Razorbloom", "Razorblooms"], Azami: ["Kiba", "Kiba Barriers", "Kunai"],
  Sens: ["ROU", "R.O.U. Projector", "ROU Projector"], Grim: ["Kawan Hive", "Bees", "Bee Launcher"], Solis: ["SPEC-IO"], Brava: ["Kludge", "Kludge Drones"], Fenrir: ["Dread Mine", "F-NATT", "Dread Mines"], Ram: ["BU-GI", "Bugi"],
  Tubarão: ["Zoto", "Zoto Canisters"], Deimos: ["Death Mark", "DeathMark Tracker"], Skopós: ["V10 Pantheon", "Pantheon Shell"], Rauora: ["DOM Panel", "D.O.M. Panel", "DOM Launcher"], Denari: ["TRIP Connector", "T.R.I.P. Connectors", "TRIP"],
  "Solid Snake": ["Soliton Radar", "Soliton Radar Mk. III"], Noor: ["Horus Lance"], Caveira: ["Silent Step"], Blackbeard: ["HULL", "HULL Shield", "H.U.L.L."], 
};
// A second ability of the same operator is its own answer; every other name on the page is another name for the first.
const OWN = /^(E-Heal Monitor|Interrogation|Luison|Mounted LMG|Rifle-Shield|Prosthetic Arm|Withstand|Jegeo Payload|Logic Bomb)$/i;
const NOT_GADGET = /renown|credits|^[\d,.]+$|gadget kit|location revealed|^grenades?$|^impact grenades?$|^concussion grenades?$/i;

/** Weapons in the site's Siege navbox, the Siege weapon category and every operator's loadout. */
async function guns() {
  const nav = groups(await wikitext("Template:Weapons/Siege", R6));
  const cut = new Set(links(nav.Cut ?? "").map((l) => key(l.title)));
  const rows = Object.entries(nav).filter(([g]) => /Rifles|Submachine|Shotguns|Machine|Handguns|Revolvers|Pistols/.test(g)).flatMap(([, t]) => links(t));
  const loadout = (await operators()).flatMap(({ w }) => [...w.matchAll(/^\|?\*?.*?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]<br ?\/?>\s*<small[^>]*>(Assault Rifle|Submachine Gun|Shotgun|Slug Shotgun|Marksman Rifle|Sniper Rifle|Light Machine Gun|Handgun|Revolver|Machine Pistol|Hand Cannon)/gim)]
    .map((m) => ({ title: m[1].trim(), name: clean(m[2] ?? m[1]) })));
  const cat = (await category("Weapons of Tom Clancy's Rainbow Six Siege", R6)).filter((p) => !/Ballistic Shield/.test(p.title));
  const byPage = new Map(), names = new Map();
  for (const l of [...rows, ...loadout, ...cat]) {
    const t = l.title.replace(/_/g, " "), k = key(t);
    if (cut.has(k) || /^:/.test(t)) continue;
    const same = [...byPage.values()].find((v) => v.names.some((n) => key(n) === key(l.name)));
    const e = byPage.get(k) ?? same ?? byPage.set(k, { page: t, names: [] }).get(k);
    e.names.push(l.name, t);
    names.set(key(l.name), e);
  }
  return [...byPage.values()];
}

// ── Destiny 2: Bungie's manifest ─────────────────────────────────────────────
let MANIFEST;
/** A table of the game's own database (public JSON): Object of hash → definition. */
async function manifest(table) {
  MANIFEST ??= (await get(`${BUNGIE}/Platform/Destiny2/Manifest/`)).Response;
  return get(BUNGIE + MANIFEST.jsonWorldComponentContentPaths.en[`Destiny${table}Definition`]);
}
const itemNames = async (re) => unique(Object.values(await manifest("InventoryItemLite")).filter((i) => re.test(i.itemTypeDisplayName ?? "") && !i.redacted).map((i) => i.displayProperties.name.trim())).sort();
const BUNGIE_SRC = "Bungie.net Destiny 2 manifest (the game's own item database)";

export default {
  async SIEGE_GADGETS() {
    const ops = await operators(), liq = await liquipedia(ops), names = [], al = [];
    for (const { name: op, w } of ops) {
      const raw = [...w.matchAll(/\{\{Color\|[^|]*\|([^}]+)\}\}(?:\s*(?:x ?\d+)?\s*<br ?\/?>\s*<small[^>]*>((?:(?!<\/small>).)+))?/g)].flatMap((m) => [m[1], m[2]]);
      const other = [...(liq.get(key(op)) ?? "").matchAll(/\{\{GadgetCard\s*\|\s*name\s*=\s*([^\n]*)/g)].flatMap((m) => [m[1], m[1].match(/\(([^)]+)\)/)?.[1]]);
      const all = unique([...raw, ...other].filter(Boolean).map(gadgetName).map(titleCase).filter((n) => !NOT_GADGET.test(n) && n !== "Removed"));
      const own = all.filter((n) => OWN.test(n)), rest = all.filter((n) => !OWN.test(n)), main = KNOWN_AS[op] ?? rest[0] ?? own.shift();
      if (KNOWN_AS[op] && !all.some((n) => key(n).includes(key(main)))) throw new Error(`${main} isn't on ${op}'s page`);
      if (!main) { if (!/Striker|Sentry/.test(op)) console.warn(`  no gadget for ${op}`); continue; }
      names.push(main, ...own);
      for (const a of [...rest, ...(GADGET_WORDS[op] ?? [])]) al.push([a, main]);
      if (op === "Dokkaebi") for (const a of ["Phone Hack", "Phone Call", "Phone", "Logic Bombs"]) al.push([a, "Logic Bomb"]);
      // "Thatcher EMP", "Lesion mines": the operator in front of any word for it.
      for (const a of [main, ...(GADGET_WORDS[op] ?? [])]) if (!key(a).includes(key(op))) for (const x of [a, a.split(" ").at(-1)]) if (!/^(I+|\d+)$/i.test(x)) al.push([`${op} ${x}`, main]);
      al.push([`${op} ${main.split(" ").at(-1)}`, main], [`${op}'s ${main}`, main], [`${op} Gadget`, main]);
    }
    const list = unique(names);
    return { source: "Rainbow Six Wiki (rainbowsix.fandom.com): the ability in every operator's loadout + Liquipedia's gadget cards",
      method: `The special gadget or ability of every operator (${list.length}). Unranked: the prompt hand-tiers the head.`,
      tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },

  async SIEGE_GUNS() {
    const all = await guns(), names = [], al = [];
    for (const g of all) { names.push(g.names[0]); for (const n of g.names.slice(1)) al.push([n, g.names[0]]); }
    // "Scorpion", "T-5", "RONI", "Bearing": the first or last word when only one gun has it.
    for (const n of names) { const w = n.split(" "); for (const x of [w[0], n.split(/[ .]/)[0], w.length > 1 && /^[A-Za-z]{4,}$/.test(w.at(-1)) ? w.at(-1) : "", n.match(/^([A-Za-z]{3,})-?\d+$/)?.[1] ?? ""]) if (key(x).length >= 3) al.push([x, n]); }
    const list = unique(names), byPage = new Map(all.map((g) => [key(g.page), g.names[0]]));
    for (const [from, to] of Object.entries(await wikiRedirects(all.map((g) => g.page), R6))) al.push([from, byPage.get(key(to))]);
    return { source: "Rainbow Six Wiki: Template:Weapons/Siege, Category:Weapons of Tom Clancy's Rainbow Six Siege and every operator's loadout (+ redirects to them as aliases)",
      method: `Every gun in Siege (${list.length}), cut ones left out. Unranked: the prompt hand-tiers the head.`,
      tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },

  async SIEGE_REAL_NAMES() {
    const ops = await operators(), liq = await liquipedia(ops), names = [], al = [];
    for (const { name: op, w } of ops) {
      const real = clean((field(w, "realname") ?? "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1"));
      if (!real || /undefined|unknown/i.test(real)) continue;
      names.push(real);
      const more = [real, ...[field(liq.get(key(op)) ?? "", "realname")].filter((n) => n && !/undefined|releasedate/.test(n))];
      for (const n of more) { const p = n.split(" "); al.push([n, real]); if (p.length > 1) al.push([p.at(-1), real], [`${p[0]} ${p.at(-1)}`, real]); if (p.length > 1 && !isCommonWord(p[0])) al.push([p[0], real]); if (p.length > 2) al.push([p.slice(1).join(" "), real]); }
      for (const m of w.matchAll(/'''([^'\n]+)''',? codenamed/g)) al.push([m[1], real]);
    }
    const list = unique(names);
    return { source: "Rainbow Six Wiki (rainbowsix.fandom.com): realname in every operator's infobox + Liquipedia's spelling", method: `Every operator's real name (${list.length}); a surname or an unusual first name alone counts. Unranked.`,
      tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "surnames" };
  },

  async SIEGE_UNITS() {
    const nav = groups(await wikitext("Template:Factions/Siege", R6));
    const rows = Object.entries(nav).filter(([g]) => /^(Rainbow|CTU|Organizations)$/.test(g)).flatMap(([, t]) => links(t));
    const orgs = (await operators()).flatMap(({ w }) => {
      const o = field(w, "organization") ?? "";
      return [...o.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]|\{\{w\|([^}|]+)(?:\|([^}]+))?\}\}/gi)].map((m) => ({ title: (m[1] ?? m[3]).replace(/^wikipedia:/i, "").trim(), name: clean(m[2] ?? m[4] ?? m[1] ?? m[3]).replace(/^(wikipedia|w):\s*/i, "") }))
        .map((l) => ({ title: l.title.replace(/^w: ?(c:\w+: ?)?/i, ""), name: l.name.replace(/^c:\w+: ?/, "") })).filter((l) => !/^file:/i.test(l.title) && !/Gerald|Crime Family|Double agents|^U\.S\.$/.test(l.name));
    });
    const by = new Map(), al = [];
    for (const l of [...rows, ...orgs]) { const n = l.name, k = key(l.title); if (!by.has(k)) by.set(k, n); else al.push([n, by.get(k)]); al.push([l.title, by.get(k)]); }
    const list = unique([...by.values()]);
    for (const [from, to] of Object.entries(await wikiRedirects(rows.map((l) => l.title), R6, /^Grim Sky$|Standard$/))) al.push([from, by.get(key(to))]);
    al.push(["SWAT", "FBI SWAT"], ["SEALs", "Navy SEALs"], ["SEAL", "Navy SEALs"], ["Navy SEAL", "Navy SEALs"], ["707", "707th SMB"], ["CBRN", "CBRN Threat Unit"], ["Marines", "U.S. Marine Corps"], ["USMC", "U.S. Marine Corps"], ["Team Rainbow", "Rainbow"], ["Rainbow Six", "Rainbow"], ["USSS", "Secret Service"], ["RCAF", "Royal Canadian Air Force"], ["Met Police", "MPS"], ["Keres", "Keres Legion"], ["CAF", "Canadian Army"]);
    for (const [title, w] of await pages(rows.map((l) => l.title), R6)) for (const m of w.slice(0, 6000).matchAll(/'''(?:\{\{w\|[^}|]*\|)?([^'{}\n]{3,60})(?:\}\})?'''/gi)) if (/^[A-ZÀ-Ý0-9][^,()\[]+$/.test(m[1]) && /[ A-Z]{2}/.test(m[1]) && !/known|Operation|Shells/.test(m[1])) al.push([clean(m[1]), by.get(key(title))]);
    return { source: "Rainbow Six Wiki: Template:Factions/Siege (Rainbow, CTU and Organizations rows) + the organization field of every operator's infobox (+ redirects and full names as aliases)",
      method: `Every unit or team an operator belongs to (${list.length}). Unranked: the prompt hand-tiers the head.`, tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },

  async SIEGE_FAST() {
    const ops = await operators(), liq = await liquipedia(ops);
    const fast = ops.filter(({ name, w }) => /Fast\b/i.test(field(w, "speed") ?? "") || /fast/i.test(field(liq.get(key(name)) ?? "", "speed") ?? ""));
    return opList(fast, "a speed rating of 3 in the Rainbow Six Wiki's infobox (or Liquipedia's), December 2026");
  },
  async SIEGE_WOMEN() {
    const f = new Set((await category("Females", R6)).map((p) => p.title));
    return opList((await operators()).filter((o) => f.has(o.title)), "Category:Females on the Rainbow Six Wiki");
  },
  async SIEGE_SINCE_2020() {
    const roster = await wikitext("Operators (Siege)", R6), late = roster.slice(roster.search(/^=== ?Year 5/m)).split(/^==[^=]/m)[0];
    const ops = await operators(), liq = await liquipedia(ops);
    const since = ops.filter(({ title, name }) => late.includes(`[[${title}|`) || late.includes(`[[${title}]]`) || Number((field(liq.get(key(name)) ?? "", "releasedate") ?? "").slice(0, 4)) >= 2020);
    return opList(since, "released from Year 5 (March 2020) on: the wiki's roster by year + Liquipedia's release dates");
  },

  async SIEGE_SECONDARY_GADGETS() {
    const g = groups(await wikitext("Template:Weapons/Siege", R6)).Gadgets, rows = links(g);
    const by = new Map(rows.map((l) => [key(l.title), l.name])), al = rows.map((l) => [noParen(l.title.replace("/Siege", "")), by.get(key(l.title))]);
    for (const p of await category("Gadgets of Tom Clancy's Rainbow Six Siege", R6)) if (/^(Barricade|CCTV|Reinforcement)$/.test(p.title)) by.set(key(p.title), p.title);
    const list = unique([...by.values()]);
    for (const [from, to] of Object.entries(await wikiRedirects(rows.map((l) => l.title), R6, /^Secondary Breacher$/))) al.push([from.replace("/Siege", ""), by.get(key(to)) ?? by.get(key(`${to}/Siege`))]);
    return { source: "Rainbow Six Wiki: Template:Weapons/Siege, Gadgets row + the generic gadgets of Category:Gadgets of Tom Clancy's Rainbow Six Siege (+ redirects as aliases)", method: `${list.length} gadgets any operator can be given. Unranked.`,
      tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },

  // ── Apex ───────────────────────────────────────────────────────────────────
  APEX_TACTICALS: () => apexAbility("tactical"),
  APEX_ULTIMATES: () => apexAbility("ultimate"),
  async APEX_REAL_NAMES() {
    const names = [], al = [];
    for (const [legend, w] of await pages((await legends()).filter((t) => !t.includes("/")), APEX)) {
      let real = noParen(clean((field(w, "realName") ?? "").replace(/<ref[\s\S]*$/, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")));
      if (!real || /unknown|classified|redacted|\?/i.test(real)) { console.warn(`  no real name for ${legend}`); continue; }
      real = real.replace(/^Dr\. /, "").replace(/,? Jr\.$/, "");
      const p = real.replace(/"[^"]*"\s*/g, "").split(" ");
      names.push(real);
      al.push([p.join(" "), real]);
      if (p.length > 1) al.push([p.at(-1), real], [`${p[0]} ${p.at(-1)}`, real]);
      if (p.length > 1 && !isCommonWord(p[0])) al.push([p[0], real]); // "Xiomara", "Kairi"
    }
    const list = unique(names.filter((n) => !/^(MRVN|Blóðhundr)$/.test(n))); // Pathfinder is a model, Bloodhound's is the same word
    return { source: "Apex Legends Wiki (apexlegends.wiki.gg): realName in every Legend's infobox, Apex Legends Mobile included", method: `${list.length} real names; a surname or an unusual first name alone counts. Unranked.`, tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "surnames" };
  },
  APEX_KINGS_CANYON: () => poi(["Template:Nav-KC"], "Kings Canyon"),
  APEX_WORLDS_EDGE: () => poi(["Template:Nav-WE"], "World's Edge"),
  async APEX_SEASONS() {
    const w = await wikitext("Template:Nav seasons", APEX), rows = [...w.matchAll(/\{\{SeasonLink\|(\d+)\|text=([^}|]+)\}\}/g)].map((m) => ({ n: m[1], name: m[2] }));
    const list = unique(["Preseason", ...rows.map((r) => r.name)]);
    return { source: "Apex Legends Wiki: Template:Nav seasons", method: `${list.length} seasons, oldest first. Unranked: the prompt hand-tiers the head.`, tiers: flat("deep-cut", list), aliases: {}, shortForms: "nicknames" };
  },
  async APEX_ITEMS() {
    const list = [], al = [];
    for (const t of ["Template:Nav-Items", "Template:Nav-MobileItems"]) {
      const w = (await wikitext(t, APEX)).replace(/\{\{#if[\s\S]*$/, "");
      for (const m of w.matchAll(/\{\{ItemLink\|([^}|]+)(?:\|[^}]*?text=([^}|]+))?[^}]*\}\}|\{\{\*\}\}\s*\[\[([^\]|]+)\]\]/g)) { const n = (m[1] ?? m[3]).trim(); list.push(n); if (m[2]) al.push([m[2].trim(), n]); }
    }
    for (const n of ["Weapon"]) while (list.includes(n)) list.splice(list.indexOf(n), 1); // guns have their own prompts
    for (const p of await category("Items", APEX)) if (/Grenade$|^Arc Star$|^Amp$|^Accelerator$|^Extended Mag$/.test(p.title) && p.title !== "Grenade") list.push(p.name);
    const names = unique(list);
    for (const [from, to] of Object.entries(await wikiRedirects(names, APEX, /icon$/i))) al.push([from, to]);
    return { source: "Apex Legends Wiki: Template:Nav-Items, Template:Nav-MobileItems and Category:Items (+ redirects as aliases)", method: `${names.length} items you can loot, removed ones included. Unranked: the prompt hand-tiers the head.`,
      tiers: flat("deep-cut", names), aliases: tidy(al, names), shortForms: "nicknames" };
  },

  // ── Destiny 2 ──────────────────────────────────────────────────────────────
  async DESTINY_PERKS() {
    // Everything that goes in a gun's perk columns: traits, barrels, magazines, scopes, frames and exotic perks. 610365472 = the
    // manifest's "Weapon Mods" category, which also holds armour intrinsics (exotic class item "Spirit of ...", "... Armor").
    const COLUMN = /^(Enhanced )?(Trait|Origin Trait|Intrinsic|Barrel|Launcher Barrel|Magazine|Battery|Arrow|Bowstring|Blade|Guard|Haft|Grip|Stock|Sight|Scope|Bolt|Rail)$/;
    // Exotic perks Bungie left without a type label (each one is the first socket of an exotic gun).
    const UNLABELLED = /^(Atomizing Rounds|Bolt Thrower|Coronal Culmination|Dichotomous Thinking|Latent Power|Quantum Nova|Ranged Weapon|Resurgence Directive|Soulburn|Temporal Manipulation|Tri-Planar Mass Driver)$/;
    const names = unique(Object.values(await manifest("InventoryItemLite")).filter((i) => (i.itemCategoryHashes?.includes(610365472) && COLUMN.test(i.itemTypeDisplayName ?? "")) || (!i.itemTypeDisplayName && UNLABELLED.test(i.displayProperties?.name ?? "")))
      .map((i) => i.displayProperties.name.replace(/ (II|III|IV|V|Refit|Enhanced)$/, "").trim()).filter((n) => !/^Spirit of|Armor$|^Enhanced |\[|^Base |Empty/.test(n))).sort();
    return { source: `${BUNGIE_SRC}: every weapon plug typed Trait, Origin Trait, Intrinsic, Barrel, Magazine, Battery, Scope, Grip...`, method: `${names.length} weapon perks. Unranked: the prompt hand-tiers the head.`, tiers: flat("deep-cut", names), aliases: {}, shortForms: "nicknames" };
  },
  async DESTINY_ASPECTS() {
    const names = await itemNames(/Aspect/);
    return { source: `${BUNGIE_SRC}: every subclass plug typed Aspect`, method: `${names.length} aspects. Unranked.`, tiers: flat("deep-cut", names), aliases: {}, shortForms: "nicknames" };
  },
  async DESTINY_FRAGMENTS() {
    const names = await itemNames(/^(Arc|Solar|Void|Stasis|Strand|Prismatic) Fragment$/);
    return { source: `${BUNGIE_SRC}: every subclass plug typed Fragment`, method: `${names.length} fragments. Full names only: a bare "Hope" or "Justice" would be a lucky guess. Unranked.`, tiers: flat("deep-cut", names), aliases: {}, shortForms: "nicknames" };
  },
  async DESTINY_RAID_WEAPONS() {
    const items = await manifest("InventoryItemLite"), names = [], al = [];
    for (const c of Object.values(await manifest("Collectible"))) {
      if (!/raid/i.test(c.sourceString) || /dungeon/i.test(c.sourceString) || items[c.itemHash]?.itemType !== 3) continue;
      names.push(noParen(c.displayProperties.name));
    }
    // Four raid exotics the game now files elsewhere (the Exotic Archive, or "an Exotic quest"): their Destinypedia pages name the raid.
    for (const [gun, raid] of [["Anarchy", "Scourge of the Past"], ["Tarrabah", "Crown of Sorrow"], ["Divinity", "Garden of Salvation"], ["Legend of Acrius", "Leviathan"]]) {
      if (!(await wikitext(gun, DP)).includes(raid)) throw new Error(`${gun}: no ${raid} on its page`);
      names.push(gun);
    }
    return { source: `${BUNGIE_SRC}: every weapon in Collections whose source is a raid or raid lair; + four raid exotics from their Destinypedia pages`, method: "Adept, Timelost and Harrowed versions are folded into the gun. Unranked: the prompt hand-tiers the head.",
      tiers: flat("deep-cut", unique(names).sort()), aliases: tidy(al, unique(names)), shortForms: "nicknames" };
  },
  async DESTINY_LOST_SECTORS() {
    const nav = groups(await wikitext("Template:Lost Sectors", DP)), wiki = Object.values(nav).flatMap(links).map((l) => l.name);
    const types = await manifest("ActivityType");
    const game = Object.values(await manifest("Activity")).filter((a) => types[a.activityTypeHash]?.displayProperties.name === "Lost Sector").map((a) => a.displayProperties.name.replace(/: (Expert|Legend|Master)$/, "")).filter((n) => !/^The Message/.test(n));
    const list = unique([...wiki, ...game]);
    return { source: "Destinypedia Template:Lost Sectors + Bungie.net Destiny 2 manifest (activities typed Lost Sector)", method: `${list.length} Lost Sectors, vaulted ones included. Unranked.`, tiers: flat("deep-cut", list),
      aliases: tidy(Object.entries(await wikiRedirects(list, DP)), list), shortForms: "nicknames" };
  },
  async DESTINY_ENEMIES() {
    // Second source: the boss navboxes (they had a few bosses filed as characters, not enemies: Savathûn, Xivu Arath).
    const boxes = (await Promise.all(["Template:Bosses/D1", "Template:Bosses/D2"].map((t) => wikitext(t, DP)))).flatMap((t) => Object.values(groups(t))).flatMap(links);
    const all = [...await category("Enemies", DP), ...boxes.map((l) => ({ title: l.title, name: noParen(l.title) }))], names = unique(all.map((p) => p.name).filter((n) => !/^(List.*|Template.*|Dungeon)$/.test(n)));
    return { source: "Destinypedia Category:Enemies + Templates Bosses/D1 and Bosses/D2 (+ redirects as aliases)", method: `${names.length} enemy types and named enemies. Unranked: the prompt hand-tiers the head.`, tiers: flat("deep-cut", names),
      aliases: { ...firsts(names), ...tidy(Object.entries(await wikiRedirects([...new Set(all.map((p) => p.title))], DP)), names) }, shortForms: "names" };
  },
  async DESTINY_RELEASES() {
    const cats = (await Promise.all(["Expansions", "Seasons", "Episodes"].map((c) => category(c, DP)))).flat().map((p) => p.name).filter((n) => !/^Comet$/.test(n));
    const game = Object.values(await manifest("Season")).map((s) => s.displayProperties.name).filter(Boolean);
    const extra = [...(await pages(["Into the Light", "Ash & Iron", "Age of Triumph"], DP)).keys()]; // big free updates, on their own pages
    const list = unique([...cats, ...game, ...extra, "The Red War"].map((n) => n.replace(/^(Episode|Season): /, ""))); // the 2017 launch campaign
    const al = list.flatMap((n) => (/^(Echoes|Heresy|Revenant)$/.test(n) ? [[`Episode: ${n}`, n], [`Episode ${n}`, n]] : /^Season of /.test(n) ? [[n.replace(/^Season of (the )?/, ""), n]] : /^(Lawless|Reclamation)$/.test(n) ? [[`Season: ${n}`, n], [`Season of ${n}`, n]] : []));
    al.push(["Joker's Wild", "Season of the Drifter"], ["Destiny 2 vanilla", "The Red War"]);
    for (const [from, to] of Object.entries(await wikiRedirects([...cats, ...extra], DP, /^(SKP|D1|D2|Season \d+|S\d+|Expansion \S+)$/i))) al.push([from, to]);
    return { source: "Destinypedia Categories Expansions, Seasons and Episodes, its pages for the big free updates + Bungie.net Destiny 2 manifest (seasons)", method: `${list.length} releases. Unranked: the prompt hand-tiers the head.`, tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },
  async DESTINY_VENDORS() {
    const bare = (n) => key(n.replace(/^the /i, ""));
    const vendor = await wikitext("Vendor", DP);
    const page = [...vendor.matchAll(/^\*+'*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/gm)].map((m) => ({ title: m[1], name: noParen(m[2] ?? m[1]) }));
    const cat = (await category("Vendors", DP)).map((p) => p.title).filter((n) => !/^(Vendor|Xûr\/.*)$/.test(n));
    // Every name once, under the wiki's own page title: "Speaker" and "The Speaker", "The Crow" and Uldren are one page.
    const target = async (titles) => {
      const out = new Map(titles.map((t) => [t, t]));
      for (let i = 0; i < titles.length; i += 50) for (const r of (await api(DP, { action: "query", redirects: "1", titles: titles.slice(i, i + 50).join("|") })).query.redirects ?? []) out.set(r.from, r.to);
      return out;
    };
    const to = await target([...new Set(page.map((p) => p.title))]);
    const chars = new Set((await Promise.all(["Characters", "Female characters", "Male characters"].map((c) => category(c, DP)))).flat().map((p) => p.title));
    const game = Object.values(await manifest("Vendor")).map((v) => v.displayProperties.name).filter((n) => chars.has(n));
    const titles = [...new Set([...cat, ...page.map((p) => to.get(p.title)), ...game])];
    const seen = new Map(), al = [];
    for (const t of titles) { const n = noParen(t); if (!seen.has(bare(n))) seen.set(bare(n), n); }
    // The raid caches ("Cache of the Crypt") have no page of their own: bold, not linked.
    for (const [, n] of vendor.matchAll(/^\*+'''([^[\]]+?)'''/gm)) if (!seen.has(bare(n))) seen.set(bare(n), n);
    const list = [...seen.values()];
    for (const p of page) al.push([p.name, seen.get(bare(noParen(to.get(p.title))))]);
    for (const [from, t] of Object.entries(await wikiRedirects(titles, DP))) al.push([from, seen.get(bare(t))]);
    const RANK = /^(Lord|Lady|Master|Executor|Commander|Brother|Armorer|Mechanic|Reformancer|Arach|The)$/;
    for (const n of list) { const w = n.split(" "); if (w.length === 2) for (const x of RANK.test(w[0]) ? [w[1]] : [w[0], w[1]]) if (!isCommonWord(x)) al.push([x, n]); }
    for (const n of list) if (/ ?-?\d[\d-]*$/.test(n)) al.push([n.replace(/ ?-?\d[\d-]*$/, ""), n]); // "Lakshmi", "Shiro"
    return { source: "Destinypedia: Category:Vendors + the lists on the Vendor page (+ redirects as aliases) + Bungie.net Destiny 2 manifest (vendors that are characters)", method: `${list.length} vendors. Unranked: the prompt hand-tiers the head.`,
      tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
  },
};

/** "Oryx, the Taken King" → "Oryx" and "Taken King". Two with one name ("Nokris") go to the first: they pay the same. */
function firsts(names) {
  const have = new Set(names.map(key)), out = {};
  for (const part of [0, 1]) for (const n of names) {
    const x = n.split(", ")[part]?.replace(/^the /i, "");
    if (!n.includes(", ") || !x || have.has(key(x)) || key(x).length < 3 || (part && (isCommonWord(x) || !x.includes(" ")))) continue;
    have.add(key(x)); out[x] = n;
  }
  return out;
}
/** A list of operators: their codenames, with the redirects SIEGE_OPERATORS uses (real names, spellings). */
async function opList(ops, why) {
  const list = ops.map((o) => o.name).sort();
  const al = Object.entries(await wikiRedirects(ops.map((o) => o.title), R6, /extraction|mobile|^(Lara Croft|Kaoru Sayama|Huk Sztuk|Operation .*|Fireworks|Splinter Cell|Dengoso|Joao Pereira|Scout)$/i));
  return { source: `Rainbow Six Wiki (rainbowsix.fandom.com): operators with ${why} (+ redirects to them as aliases)`, method: `${list.length} operators. Unranked: the prompt hand-tiers the head.`,
    tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
}
/** Every Legend page, Apex Legends Mobile versions included. */
async function legends() {
  const t = [await wikitext("Template:Nav-Legends", APEX), await wikitext("Template:Nav-MobileLegends", APEX)].join("\n").replace(/\|\s*title[^\n]*/g, "");
  return [...new Set(links(t).map((l) => l.title))].filter((n) => !/^(Legends?|Apex Legends( Mobile)?)$/.test(n) && !/icon/i.test(n));
}
async function apexAbility(type) {
  const names = [], al = [];
  const Type = type[0].toUpperCase() + type.slice(1);
  const add = (n, legend) => { n = clean(n); if (!n) return; names.push(n); if (/^List/.test(legend)) return; al.push([`${legend} ${n}`, n], [`${legend}'s ${n}`, n]); };
  // Lifeline's Care Package and Combat Revive, Revenant's old kit: their own page.
  const all = [...await pages(await legends(), APEX), ...await pages(["List of removed abilities"], APEX)];
  for (const [title, w] of all) {
    const legend = noParen(title.split("/")[0]), f = field(w, `${type}Ability`);
    if (f) add(f.replace(/<br ?\/?>.*/, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1"), legend);
    for (const m of w.matchAll(/\{\{Ability\s*\|\s*name\s*=\s*([^\n]+)\n\s*\|\s*type\s*=\s*([^\n]+)/g)) if (m[2].trim().startsWith(Type)) add(m[1], legend);
  }
  const list = unique(names);
  for (const [from, to] of Object.entries(await wikiRedirects(list, APEX))) al.push([from, to]);
  return { source: `Apex Legends Wiki (apexlegends.wiki.gg): the ${type} of every Legend's page, Apex Legends Mobile and List of removed abilities included`, method: `${list.length} ${type} abilities. Unranked: the prompt hand-tiers the head.`,
    tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
}
/** Named places in a map's navbox: Locations and Removed areas, not the "Features" row (flyers, ziplines). */
async function poi(templates, what) {
  const rows = [];
  for (const t of templates) rows.push(...Object.entries(groups(await wikitext(t, APEX))).filter(([g]) => /^(Locations|Removed areas)$/.test(g)).flatMap(([, x]) => links(x)));
  // The map's own page has a table of every named spot, the small ones without a page included ("Two Spines", "Hot Springs").
  const page = (await wikitext(what, APEX)).split(/^==+ ?Locations ?==+/m)[1]?.split(/^== ?(Map features|History|Layouts) ?==/mi)[0] ?? "";
  for (const m of page.matchAll(/^\| ?'*(?:\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|([^|'\[\n]+(?:'[a-z][^|'\[\n]*)*))'* *(?:\|\||$)/gm)) { const n = (m[1] ?? m[3]).trim(); if (/[a-z]/i.test(n) && n !== "Hydra") rows.push({ title: n, name: noParen(n) }); }
  const list = unique(rows.map((r) => r.name.replace(/^Cage$/, "The Cage"))), by = new Map(rows.map((r) => [key(noParen(r.title)), r.name]));
  const al = Object.entries(await wikiRedirects(rows.map((r) => r.title), APEX, /\(map\)/i)).map(([f, to]) => [f, by.get(key(to)) ?? to]);
  return { source: `Apex Legends Wiki (apexlegends.wiki.gg): locations and removed areas in ${templates.join(", ")} + the location tables of the ${what} page (+ redirects as aliases)`, method: `${list.length} named places on ${what}, removed ones included. Unranked: the prompt hand-tiers the head.`,
    tiers: flat("deep-cut", list), aliases: tidy(al, list), shortForms: "nicknames" };
}
