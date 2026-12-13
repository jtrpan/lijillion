// Apex Legends, from the Apex Legends Wiki (apexlegends.wiki.gg): every legend, map and gun.
// Unranked: the prompts hand-tier the head (headByHand), the rest is Bar Down.
import { category, noParen } from "../lib.mjs";

const H = "https://apexlegends.wiki.gg";
const clean = (t) => noParen(t).trim();
const pages = async (cat, drop) => {
  const out = new Set();
  for (const m of await category(cat, H)) {
    if (m.title.includes("/")) continue;
    const n = clean(m.title);
    if (n && !drop?.test(n)) out.add(n);
  }
  return [...out].sort();
};

export default {
  async APEX_LEGENDS() {
    const list = await pages("Legends", /^Legend$/);
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Category:Legends",
      method: `Every playable legend in Apex Legends and Apex Legends Mobile (${list.length}). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
    };
  },
  async APEX_MAPS() {
    const list = await pages("Maps", /^Map$/);
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Category:Maps",
      method: `Every map in Apex Legends (${list.length}, including Mobile). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
    };
  },
  async APEX_GUNS() {
    const NON_GUN = /^(Weapon|April Fools' Weapons|Arc Star|Frag Grenade|Thermite Grenade|Grenade|Fully Kitted Weapon|Supply Drop Weapon|Rampart's Custom Modded Paintball Weapon|Power Sword|Throwing Knife)$/;
    const list = await pages("Weapons", NON_GUN);
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Category:Weapons",
      method: `Every gun in Apex Legends (${list.length}, excluding ordnance, melee and legend abilities). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
      aliases: { "EPG-1": "EPG-1 Launcher", EPG: "EPG-1 Launcher" },
    };
  },
};
