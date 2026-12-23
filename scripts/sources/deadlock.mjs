// Deadlock lists cut from the game's own data (abilities, items, heroes, map names), one property at a time.
// Sources: the community Deadlock API (api.deadlock-api.com: Valve's files per client version, plus match statistics), the
// game's English text file (SteamDatabase/GameTracking-Deadlock) and Liquipedia's patch notes as the independent check.
// deadlock.wiki is behind a bot check, so nothing here asks it; its item short forms come from the lists it already filled.
import { readFileSync } from "node:fs";
import { api, get, key } from "../lib.mjs";

const API = "https://api.deadlock-api.com/v1", LP = "https://liquipedia.net/deadlock";
const TEXT = "https://raw.githubusercontent.com/SteamDatabase/GameTracking-Deadlock/master/game/citadel/resource/localization/citadel_main/citadel_main_english.txt";
const items = (v) => get(`${API}/assets/items${v ? `?client_version=${v}` : ""}`);
const heroes = (v) => get(`${API}/assets/heroes${v ? `?client_version=${v}` : ""}`);
/** Names Valve never wrote ("ability_drifter_ult") are placeholders. */
const real = (n) => n && !/_|^\s*$|^AOE/.test(n);
/** One of each name, in order. */
const unique = (names) => [...new Map(names.map((n) => [key(n), n]).reverse()).values()].reverse();
const num = (v) => Number(/^-?[\d.]+/.exec(String(v ?? ""))?.[0] ?? 0);
/** Every 26th client version since August 2024 (31 snapshots, about one a month) + the newest: old names and removed things. */
let past;
const history = () => (past ??= (async () => {
  const all = await get(`${API}/assets/client-versions`), out = [];
  for (const v of all.filter((x, i) => i % 26 === 0)) out.push({ v, items: await items(v), heroes: await heroes(v) });
  return out;
})());
const playable = (hs) => hs.filter((h) => h.player_selectable && !h.disabled);

// ── abilities ────────────────────────────────────────────────────────────────
/** Heroes who were playable in Hero Labs (October 2024 to August 2025) and then shelved. */
const LABS = ["Fathom", "Trapper", "Wrecker", "Raven"];
/** Those four and the heroes who left Hero Labs for the roster in January 2025 (Viper and Magician: working names). */
const TESTED = [...LABS, "Calico", "Holliday", "Viper", "Vyper", "Magician"];
/** Abilities the snapshots miss, from Liquipedia's patch notes: Fathom's in Hero Labs, Wraith's before June 2024. */
const NOTED = [["Scalding Spray", 1], ["Breach", 2], ["Reefdweller Harpoon", 3], ["Lurker's Ambush", 4], ["Royal Flush", 0]];
/** Silver's werewolf form swaps in these four. */
const WOLF = ["ability_werewolf_maulingleap", "ability_werewolf_cripplingslash", "ability_werewolf_frenzy", "ability_werewolf_leap"];
/** Renames Liquipedia's patch notes record that fall between two snapshots, or from before the first one. */
const RENAMED = { "Shadow Explosion": "Shadow Transformation", "Blood Bomb": "Essence Bomb", "Life Swap": "Soul Exchange", "Hook Dagger": "Screwjab Dagger", "Immobilizing Trap": "Spirit Snare", Petrify: "Petrifying Bola", "Kudzu Bomb": "Entangling Thorns", "Watcher's Covenant": "Kudzu Connection", Tornado: "Dust Devil", "Conjure Dragon": "Bookwyrm", "Defend and Fight!": "Plot Armor", "Flying Strike": "Flying Slash" };
/** { now: [{ hero, slot, name }], old: [names no longer in the game], aliases: old name → today's }. */
async function abilities() {
  const its = await items(), hs = playable(await heroes()), by = new Map(its.map((i) => [i.class_name, i]));
  const now = hs.flatMap((h) => [1, 2, 3, 4].map((s) => ({ hero: h.name, slot: s, cls: h.items[`signature${s}`], name: by.get(h.items[`signature${s}`])?.name })));
  for (const cls of WOLF) now.push({ hero: "Silver", slot: 0, cls, name: by.get(cls).name });
  const bad = now.filter((a) => !real(a.name));
  if (bad.length) throw new Error(`abilities without a name: ${JSON.stringify(bad)}`);
  const today = new Map(now.map((a) => [a.cls, a.name])), have = new Set(now.map((a) => key(a.name))), aliases = {}, old = [];
  const add = (cls, name, slot) => {
    if (!real(name) || have.has(key(name))) return;
    if (today.has(cls)) aliases[name] = today.get(cls);
    else old.push({ name, slot });
  };
  for (const s of await history()) {
    const at = new Map(s.items.map((i) => [i.class_name, i.name]));
    // Before a hero comes out the files hold working titles ("Rocket Launcher"): only what players could use counts.
    for (const h of [...playable(s.heroes).filter((h) => !h.in_development || h.limited_testing), ...s.heroes.filter((h) => TESTED.includes(h.name) && s.v >= 5138)])
      for (const n of [1, 2, 3, 4]) add(h.items[`signature${n}`], at.get(h.items[`signature${n}`]), n);
  }
  for (const [name, slot] of NOTED) old.push({ name, slot });
  for (const [a, b] of Object.entries(RENAMED)) if (have.has(key(b)) && !have.has(key(a))) aliases[a] = b;
  return { now, old: old.filter((o) => !Object.keys(aliases).some((a) => key(a) === key(o.name))), aliases };
}
const ABILITY_SOURCE = "Deadlock API (api.deadlock-api.com): the four abilities of every playable hero in the game's files today";
/** A hand-checked selection of today's abilities (each one's in-game text says it), plus old names of the same ability. */
const picked = (names, what) => async () => {
  const { now, aliases } = await abilities(), have = new Map(now.map((a) => [key(a.name), a.name]));
  const missing = names.filter((n) => !have.has(key(n)));
  if (missing.length) throw new Error(`renamed since this was written? ${missing}`);
  const list = unique(names.map((n) => have.get(key(n)))), keep = new Set(list);
  return { source: `${ABILITY_SOURCE}; ${what}`, tiers: { "deep-cut": list }, aliases: Object.fromEntries(Object.entries(aliases).filter(([, n]) => keep.has(n))), shortForms: "nicknames" };
};

// ── items ────────────────────────────────────────────────────────────────────
/** The short forms and old names deadlock.wiki redirects to each item, already saved in the three shop lists. */
const wikiAliases = () => Object.assign({}, ...["WEAPON", "VITALITY", "SPIRIT"].map((s) => JSON.parse(readFileSync(new URL(`../../src/data/lists/DEADLOCK_${s}_ITEMS.json`, import.meta.url), "utf8")).aliases));
const shop = async () => (await items()).filter((i) => i.type === "upgrade" && i.shopable && real(i.name));
/** Items in today's shop, most bought first (matches in the last 30 days; Street Brawl's own numbers for the legendary tier). */
async function byPicks(list) {
  const rows = [...(await get(`${API}/analytics/item-stats`)), ...(await get(`${API}/analytics/item-stats?game_mode=street_brawl`)).map((r) => ({ ...r, matches: r.matches / 1e6 }))];
  const n = new Map();
  for (const r of rows) n.set(r.item_id, (n.get(r.item_id) ?? 0) + r.matches);
  return [...list].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0));
}
/** Old names of an item (same file entry, other name) from the snapshots. */
async function oldNames() {
  const now = new Map((await shop()).map((i) => [i.class_name, i.name])), out = {};
  for (const s of await history()) for (const i of s.items) if (i.type === "upgrade" && now.has(i.class_name) && real(i.name) && key(i.name) !== key(now.get(i.class_name))) out[i.name] = now.get(i.class_name);
  return out;
}
/** Shop items passing `test`, most bought first, with the wiki's short forms and every old name. */
const itemsWhere = (test, what) => async () => {
  const list = (await byPicks((await shop()).filter(test))).map((i) => i.name), keep = new Set(list);
  const aliases = Object.fromEntries(Object.entries({ ...wikiAliases(), ...(await oldNames()) }).filter(([a, n]) => keep.has(n) && !keep.has(a)));
  return { source: `Deadlock API (api.deadlock-api.com): items in today's shop ${what}; short forms from deadlock.wiki's redirects, old names from past client versions`,
    method: "Every matching item, most bought in the last 30 days first (the head is hand-tiered from that order in prompts.ts).", tiers: { "deep-cut": list }, aliases, shortForms: "nicknames" };
};
const tier = (t) => itemsWhere((i) => i.item_tier === t, t === 5 ? "of the legendary tier (Street Brawl)" : `costing ${[0, 800, 1600, 3200, 6400][t]} souls`);
/** Has one of these properties above zero. */
const has = (rx, not = /$^/) => (i) => Object.entries(i.properties ?? {}).some(([p, v]) => rx.test(p) && !not.test(p) && num(v?.value) > 0);
const says = (rx, i) => rx.test(JSON.stringify(i.description ?? "").replace(/<[^>]+>/g, ""));

// ── heroes ───────────────────────────────────────────────────────────────────
/** Heroes, most played first (last 30 days). */
async function heroesByPicks(list) {
  const n = new Map((await get(`${API}/analytics/hero-stats`)).map((r) => [r.hero_id, r.matches]));
  return [...list].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0)).map((h) => h.name);
}

/** The game's English text: { token: text }. */
const text = async () => Object.fromEntries([...(await get(TEXT, { text: true })).matchAll(/^\s*"([^"]+)"\s+"((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], m[2]]));

export default {
  async DEADLOCK_ABILITIES() {
    const { now, old, aliases } = await abilities();
    return { source: `${ABILITY_SOURCE}, Silver's werewolf form, and abilities players had in past versions (${old.length} replaced or from the shelved Hero Labs heroes)`,
      tiers: { "deep-cut": unique([...now, ...old].map((a) => a.name)) }, aliases, shortForms: "nicknames" };
  },
  async DEADLOCK_ULTIMATES() {
    const { now, old, aliases } = await abilities(), list = unique([...now, ...old].filter((a) => a.slot === 4).map((a) => a.name)), keep = new Set(list);
    return { source: `${ABILITY_SOURCE}: the 4th one, plus ultimates players had in past versions and the shelved Hero Labs heroes'`,
      tiers: { "deep-cut": list }, aliases: Object.fromEntries(Object.entries(aliases).filter(([, n]) => keep.has(n))), shortForms: "nicknames" };
  },
  // Stuns, sleeps, holds, pulls, launches, silences, disarms or transforms an enemy (tier upgrades included). Slows alone don't.
  DEADLOCK_STOP_ABILITIES: picked(["Concussive Combustion", "Static Charge", "Stake", "Soul Exchange", "Shoulder Charge", "Seismic Impact", "Telekinesis", "Time Wall", "Kinetic Carbine", "Paradoxical Swap",
    "Kinetic Pulse", "Singularity", "Sleep Dagger", "Powder Keg", "Bounce Pad", "Spirit Lasso", "Exploding Uppercut", "Grapple Arm", "Spirit Snare", "Guided Owl", "Burrow", "Sand Blast", "Combo",
    "Entangling Thorns", "Stone Form", "Air Drop", "Binding Word", "Ground Strike", "Death Slam", "The Cube", "Puddle Punch", "Goo Ball", "Dust Devil", "Djinn's Mark", "Petrifying Bola", "Rabbit Hex",
    "Nox Nostra", "Rend", "Gutshot", "Hex-Lined Snap Trap", "Shocking Reanimation", "Captivating Read", "Rallying Charge", "Luggage Cart", "Hotel Guest", "Bashdown", "Rising Ram", "Chain Gang",
    "Grasping Hands", "Borrowed Decree", "Riposte", "Itani Lo Sahn", "Chimera Mk1", "Close The Deal", "Pillow Toss", "Naptime", "Boot Kick", "Entangling Bola", "Dazzling Trick", "Rook Battery",
    "Develop Queen", "Still Life", "Abstract Landscape", "Lurking Terrors", "Threadsap", "Granny Long Legs", "Baba's Brew", "Feed The Birds", "Tail Whack", "Crushing Leap"],
  "the ones whose text (or upgrades) stuns, sleeps, holds, pulls, knocks, silences, disarms or transforms an enemy"),
  // Moves you: a dash, leap, flight or teleport, or a move speed bonus (tier upgrades included).
  DEADLOCK_MOVE_ABILITIES: picked(["Flame Dash", "Power Surge", "Flight", "Storm Cloud", "Shoulder Charge", "Seismic Impact", "Project Mind", "Kinetic Carbine", "Paradoxical Swap", "Quantum Entanglement", "Rejuvenating Aurora",
    "Ice Path", "Smoke Bomb", "Bounce Pad", "Sticky Bomb", "Leaping Slash", "Ava", "Return to Shadows", "Rain of Arrows", "Burrow", "Slice and Dice", "Killing Blow", "Kudzu Connection", "Stone Form",
    "Air Drop", "Willpower", "Flying Slash", "Shadow Transformation", "Ground Strike", "Grapple", "The Cube", "Puddle Punch", "Goo Ball", "Barrage", "Flying Cloak", "Dust Devil", "Traveler", "Slither",
    "Spectral Assistant", "Sanguine Retreat", "Stalker's Mark", "Bloodscent", "Eternal Night", "Ira Domini", "Jumpstart", "Doorway", "Blasted", "Rising Ram", "Disengaging Sigil", "Riposte",
    "Flawless Advance", "Chimera Mk1", "Jettison Fuel", "Close The Deal", "Tag Along", "Lil Helpers", "Lycan Curse", "Mauling Leap", "Crushing Leap", "Rule, Ratannia!", "Kingside Knight", "Flow State",
    "Still Life", "Wretched Vapors", "Granny Long Legs", "Bullet Dance"], "the ones whose text (or upgrades) moves you: dash, leap, fly, teleport, slide or a move speed bonus"),

  DEADLOCK_800_ITEMS: tier(1),
  DEADLOCK_1600_ITEMS: tier(2),
  DEADLOCK_3200_ITEMS: tier(3),
  DEADLOCK_6400_ITEMS: tier(4),
  async DEADLOCK_LEGENDARY_ITEMS() {
    const r = await tier(5)();
    // Still in the files with full names, never seen in the draft since Street Brawl came out: count, don't rank.
    const spare = (await items()).filter((i) => i.type === "upgrade" && i.item_tier === 5 && !i.shopable && real(i.name)).map((i) => i.name);
    return { ...r, tiers: { "deep-cut": [...r.tiers["deep-cut"], ...spare] } };
  },
  DEADLOCK_ACTIVE_ITEMS: itemsWhere((i) => i.is_active_item, "with an active (a button to press)"),
  DEADLOCK_FIRE_RATE_ITEMS: itemsWhere(has(/FireRate/i, /Slow/i), "that raise your fire rate"),
  // Heals, regen or lifesteal for you or an ally, out-of-combat regen included. "Incoming healing" cuts and thresholds are negative or not heals.
  DEADLOCK_HEAL_ITEMS: itemsWhere(has(/Lifesteal|Lifestrike|HealthRegen|HealPer|HealFrom|HealOn|HealAmp(Cast|Regen)Percent|HealLife|HealingPer|ParrySuccessHeal|^Regeneration$|HealthSteal|HealAmount|HealPercent|MinHeal$|^LifestealHeal/i, /NonHero/i), "that heal, regenerate or give lifesteal"),
  DEADLOCK_SPEED_ITEMS: itemsWhere(has(/^(Active)?Bonus(Move|Sprint)Speed$|FervorMovespeed|InvisMoveSpeedMod|FlyMoveSpeed|BuffMoveSpeedBonus|FloatMoveSpeed/), "that give move speed or sprint speed"),
  DEADLOCK_CONTROL_ITEMS: itemsWhere((i) => i.name !== "Enduring Speed" && (has(/Slow|Stun|Silence|Freeze|Tether/i, /Resist|MoveWhile/i)(i) || says(/(Silences?|Disarms?|Curses?) (an |them|enem)|targets? to Silence|Disarm\b(?!\.? Cannot)/i, i)) && !["Unstoppable", "Fleetfoot", "Cloak of Opportunity", "Reactive Barrier", "Dispel Magic", "Glass Cannon"].includes(i.name), "that slow, stun, silence or disarm enemies"),
  async DEADLOCK_OLD_ITEM_NAMES() {
    const now = new Set((await items()).filter((i) => i.type === "upgrade" && i.shopable).map((i) => key(i.name))), seen = new Set(), last = new Map();
    for (const s of await history()) for (const i of s.items) {
      // The shop flag only exists from spring 2025; before that "disabled" marks what players couldn't buy.
      const inShop = i.type === "upgrade" && real(i.name) && !i.disabled && (i.shopable || s.v < 5579) && i.item_tier < 5;
      if (inShop && !now.has(key(i.name)) && !/Disabled| v2$/.test(i.name)) seen.add(i.name), last.set(i.name, s.v);
    }
    // Liquipedia patch notes: "X renamed to Y" in the shop rework and the playtest notes before the API's first snapshot.
    const d = await api(LP, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: ["Patch/Playtest/2024-06-13", "Patch/Playtest/2024-07-04", "Patch/Playtest/2025-05-08", "Patch 2026-01-30", "Patch 2026-03-06"].join("|") });
    const notes = d.query.pages.map((p) => p.revisions?.[0].slots.main.content ?? "").join("\n").replace(/\{\{IT\|I\|([^}]+)\}\}/g, "$1");
    for (const m of notes.matchAll(/(?:text=|\* )([A-Z][\w' -]+?)(?: are|: Now|: Renamed)? (?:renamed) to ([A-Z][\w' -]+)/g)) if (!now.has(key(m[1])) && !m[1].startsWith("Spirit stat")) seen.add(m[1]);
    const removed = notes.match(/Removed Items:\n\*\* (.+)/)?.[1].replace(/\.$/, "").split(", ") ?? [];
    for (const n of removed) seen.add(n);
    // Names the wiki still redirects that lived between snapshots.
    for (const n of ["Armor Piercing Rounds", "Spirit Shredder Bullets", "Enchanted Holsters"]) seen.add(n);
    return { source: `Deadlock API (${last.size} item names players could buy in past client versions that today's shop doesn't have) + Liquipedia patch notes (renames; removed: ${removed.join(", ")})`, tiers: { "deep-cut": unique([...seen]) }, aliases: {}, shortForms: "nicknames" };
  },

  async DEADLOCK_WOMEN() {
    // The files' gender field, except Calico (a leftover default: her own lore says "she").
    const list = playable(await heroes()).filter((h) => h.gender === "female" || h.name === "Calico");
    return { source: "Deadlock API: heroes whose gender is female in the game's files + Calico (\"living her best life\" in her in-game lore)", tiers: { "deep-cut": await heroesByPicks(list) }, aliases: {} };
  },
  async DEADLOCK_NEW_HEROES() {
    const first = new Set();
    for (const s of (await history()).slice(0, 3)) for (const h of playable(s.heroes)) if (!h.in_development && !h.limited_testing) first.add(h.id);
    if (first.size !== 21) throw new Error(`the first roster was 21 heroes, got ${first.size}`);
    const list = playable(await heroes()).filter((h) => !first.has(h.id));
    return { source: `Deadlock API: heroes playable today who weren't among the ${first.size} playable in the first client versions (August 2024) + the four Hero Labs heroes since removed (Liquipedia, patch 2025-08-18)`, tiers: { "deep-cut": [...(await heroesByPicks(list)), ...LABS] }, aliases: {} };
  },

  async DEADLOCK_TARGETS() {
    const t = await text();
    const haunts = unique(Object.entries(t).filter(([k]) => /^neutral_\w+_\d$/.test(k)).map(([, v]) => v.replace(/ I+$/, "")));
    const listed = ["trooper", "guardian_unit", "walker_unit", "titan_unit", "shrine_unit", "boss_barracks_unit", "neutral_sinners", "Citadel_AttackerClass_CLASS_TROOPER_MEDIC", "Objective_MidBoss", "npc_male_patron", "npc_female_patron"].map((k) => (k === "trooper" ? "Trooper" : t[k]));
    if (listed.some((x) => !x)) throw new Error(`text file changed: ${listed}`);
    return { source: "Deadlock's English text file (SteamDatabase/GameTracking-Deadlock): every named unit, objective and jungle Haunt", tiers: { "deep-cut": [...listed, ...haunts, "Haunt"] }, aliases: {}, shortForms: "nicknames" };
  },
  async DEADLOCK_PLACES() {
    const t = await text();
    const now = unique(Object.entries(t).filter(([k]) => /^map_district_/.test(k)).map(([, v]) => v.replace(/ ?: ?$/, ""))).filter((n) => !/^(Hidden King|Archmother)$/.test(n));
    // Buildings Liquipedia's patch notes name on the map as it was before the September 2026 rework.
    const old = ["Garage", "Nightclub", "Fish Market", "Nursery", "Radio Station", "Apartment Complex", "Police Station", "Garment Building", "Department Store", "New York Oracle", "Subway", "Port Authority", "Jazz Club", "Speakeasy",
      "Bodega", "Drug Store", "Market", "Pharmacy", "Hotel", "Warehouse", "Armory", "Record Store", "Comedy Club", "Apothecary", "Imports", "Mansion", "Underground Shop", "Curiosity Shop", "Temple", "Museum", "Sewers", "Tunnel", "Courtyard", "Cab Stand", "Financial District"];
    const have = new Set(now.map(key));
    return { source: "Deadlock's English text file (SteamDatabase/GameTracking-Deadlock): every map district and building name + the buildings named in Liquipedia's patch notes (2024-26)", tiers: { "deep-cut": [...now, ...old.filter((n) => !have.has(key(n)))] }, aliases: {}, shortForms: "nicknames" };
  },
};
