// Call of Duty, from the Call of Duty Wiki's own categories (callofduty.fandom.com): every gun, perk, streak, map,
// Zombies map, Perk-a-Cola and Wonder Weapon. Unranked: the prompts hand-tier the head (headByHand), the rest is Bar Down.
import { category, noParen, wikiRedirects } from "../lib.mjs";

const H = "https://callofduty.fandom.com";
const BO = { 1: "Call of Duty: Black Ops", 2: "Call of Duty: Black Ops II", 3: "Call of Duty: Black Ops III", 4: "Call of Duty: Black Ops 4", cw: "Call of Duty: Black Ops Cold War", 6: "Call of Duty: Black Ops 6", 7: "Call of Duty: Black Ops 7" };
// "M1911/Black Ops" → "M1911", "Thompson (weapon)" → "Thompson", "Nuketown (map)" → "Nuketown", '"Five"' → "Five"
// but "Elemental Staffs/Staff of Fire" is the staff itself.
const clean = (t) => noParen(t.replace(/^Elemental Staffs\//, "").replace(/\/.*$/, "")).replace(/^"(.*)"$/, "$1").trim();

const cats = (label, names, { drop, fragments } = {}) => async () => {
  const out = new Set(), titles = [];
  for (const c of names) for (const m of await category(c, H)) { const n = clean(m.title); if (n && !drop?.test(n)) { out.add(n); titles.push(m.title); } }
  const list = [...out].sort();
  // The wiki's redirects ("Wunderwaffe", "Baby Gun", "AK47") for names we kept.
  // Not areas inside a map or other items that redirect there.
  const aliases = Object.fromEntries(Object.entries(await wikiRedirects(titles, H, /^(Survive|Receiving Area|Purgatory Point|Great Leap Forward|Bus Stop|Lighting bolt|Silver Spoon|Combat Shotgun|DG-2 Turret)$/i, { fragments })).map(([a, t]) => [clean(a), clean(t)]).filter(([a, t]) => a && out.has(t) && !out.has(a)));
  return { source: `Call of Duty Wiki: ${names.map((c) => `Category:${c}`).join(", ")} (+ redirects)`, method: `${label}: every page in those categories (${list.length}). Unranked: the prompt hand-tiers the head.`, tiers: { "deep-cut": list }, aliases };
};
const GUNS = ["Assault Rifles", "Submachine Guns", "Light Machine Guns", "Sniper Rifles", "Shotguns", "Handguns", "Launchers", "Specials"];
const allBO = (what) => Object.values(BO).map((g) => `${g} Zombies ${what}`);

export default {
  // "multiplayer, campaign or Zombies": the Zombies Wonder Weapons that are guns too (not the QED, a grenade).
  BO1_GUNS: cats("Every Black Ops 1 gun", [...GUNS.map((g) => `${BO[1]} ${g}`), `${BO[1]} Zombies Wonder Weapons`], { drop: /^Quantum Entanglement/ }),
  BO2_GUNS: cats("Every Black Ops 2 gun", [...GUNS.map((g) => `${BO[2]} ${g}`), `${BO[2]} Zombies Wonder Weapons`, `${BO[2]} Zombies Weapons`], { drop: /^(Galvaknuckles|One Inch Punch|Golden Spork|G-Strike|Time Bomb|Elemental Staffs)$/ }),
  BO1_PERKS: cats("Every Black Ops 1 multiplayer perk", ["Tier 1 Perks", "Tier 2 Perks", "Tier 3 Perks"].map((t) => `${BO[1]} ${t}`)),
  BO1_KILLSTREAKS: cats("Every Black Ops 1 killstreak", [`${BO[1]} Killstreaks`]),
  BO2_SCORESTREAKS: cats("Every Black Ops 2 scorestreak", [`${BO[2]} Scorestreaks`], { drop: /^Scorestreak$/ }),
  BO1_MAPS: cats("Every Black Ops 1 multiplayer map", [`${BO[1]} Multiplayer Maps`]),
  BO2_MAPS: cats("Every Black Ops 2 multiplayer map", [`${BO[2]} Multiplayer Maps`]),
  BO_ZOMBIES_MAPS: cats("Every Zombies map in every Black Ops game", allBO("Maps"), { drop: /^Tutorial$/ }),
  ZOMBIES_PERKS: cats("Every Perk-a-Cola in every Zombies game", ["Call of Duty: World at War Zombies Perk-a-Colas", ...allBO("Perk-a-Colas"), "Call of Duty: Modern Warfare III Zombies Perk-a-Colas", "Call of Duty: Mobile Zombies Perk-a-Colas", "Call of Duty: Zombies Perk-a-Colas"]),
  WONDER_WEAPONS: cats("Every Wonder Weapon in every Zombies game", ["Wonder Weapons", ...allBO("Wonder Weapons"), "Call of Duty: Infinite Warfare Zombies Wonder Weapons", "Call of Duty: WWII Nazi Zombies Wonder Weapons", "Call of Duty: Vanguard Zombies Wonder Weapons", "Call of Duty: Modern Warfare III Zombies Wonder Weapons"], { fragments: true }), // upgraded names: Acid Gat, Chaos Theory, Wunderwaffe DG-3 JZ
};
