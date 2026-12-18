// Apex Legends, from the Apex Legends Wiki (apexlegends.wiki.gg): every Legend (including Mobile), Map, and Weapon.
// Unranked: the prompts hand-tier the head (headByHand), the rest is Bar Down.
import { between, category, noParen, wikiRedirects, wikitext } from "../lib.mjs";

const H = "https://apexlegends.wiki.gg";

/** Extract [[Target|Label]] or [[Target]] links from a wikitext block, skipping File:/Image:/Category:. */
function links(text) {
  const out = [];
  for (const m of text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)) {
    const target = m[1].trim();
    if (/^(File|Image|Category):/i.test(target)) continue;
    out.push({ target, label: (m[2] ?? m[1]).replace(/'''|''/g, "").trim() });
  }
  return out;
}

/** Each Legend's infobox realName: "Elliott Rodger Witt" → that and "Elliott Witt" (Mirage). */
async function realNames(legends) {
  const out = {};
  for (const l of legends) {
    let real = (await wikitext(l, H).catch(() => "")).match(/\|\s*realName\s*=\s*([^\n<{|]+)/)?.[1]?.replace(/\[\[([^|\]]+\|)?([^\]]+)\]\]/g, "$2").trim();
    if (!real || /unknown|classified|redacted|\?/i.test(real)) continue;
    const w = (real = noParen(real)).split(" "); // "Kairi Imahara (今原カイリ)"
    out[real] = l;
    if (w.length > 2) out[`${w[0]} ${w.at(-1)}`] = l;
  }
  return out;
}

export default {
  async APEX_LEGENDS() {
    const main = await wikitext("Template:Nav-Legends", H);
    const mobile = await wikitext("Template:Nav-MobileLegends", H);
    const names = new Set(), pages = new Set();
    for (const { target, label } of [...links(main), ...links(mobile)]) {
      if (target === "Legend" || target === "Legends" || target === "Apex Legends" || target === "Apex Legends Mobile") continue;
      pages.add(target);
      if (target.includes("/")) {
        // e.g. [[Bloodhound/Mobile|Bloodhound]] -> Bloodhound
        names.add(noParen(label));
      } else {
        names.add(noParen(target));
      }
    }
    const list = [...names].sort();
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Template:Nav-Legends + Template:Nav-MobileLegends, and the redirects into them",
      method: `Every playable Legend in Apex Legends and Apex Legends Mobile (${list.length}). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
      aliases: { ...Object.fromEntries(Object.entries(await wikiRedirects([...pages], H, /^medic$/i)).filter(([, to]) => names.has(to))), ...await realNames([...pages].filter((t) => names.has(t))) },
    };
  },

  async APEX_MAPS() {
    const cats = await category("Maps", H);
    const names = new Set();
    for (const m of cats) {
      if (m.title === "Map" || m.title.includes("/")) continue;
      names.add(noParen(m.title));
    }
    // Include Mobile-exclusive TDM maps (Marketplace, Pythas Block 0) and Winter Express holiday map
    const mobile = await wikitext("Template:Nav mobileMaps", H);
    const mobileMaps = between(mobile, "| group2", "| group4");
    for (const { target } of links(mobileMaps)) {
      if (/^(Arenas|Map|Team Deathmatch)$/i.test(target)) continue;
      if (target === "Market") names.add("Marketplace");
      else if (target === "Artillery") names.add("Artillery Battery");
      else names.add(noParen(target));
    }
    const list = [...names].sort();
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Category:Maps + Template:Nav mobileMaps",
      method: `Every standalone Apex Legends map across Battle Royale, Arenas, Mixtape, and Mobile (${list.length}). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
      aliases: {
        Estates: "Autumn Estates",
        Fragment: "Fragment East",
        "The Core": "Perpetual Core",
        Market: "Marketplace",
        Artillery: "Artillery Battery",
      },
    };
  },

  async APEX_GUNS() {
    const page = await wikitext("Weapon", H);
    const body = between(page, "== List of Weapons ==", "== Other Weapons ==");
    const names = new Set();
    for (const { target } of links(body)) {
      names.add(noParen(target));
    }
    // Include EPG-1 Launcher (real firearm from Titanfall / Rift Relics / EPG Extreme / Wildcard)
    const nav = await wikitext("Template:Nav-Weapons", H);
    if (/\[\[EPG-1 Launcher\]\]/.test(nav)) names.add("EPG-1 Launcher");
    const list = [...names].sort();
    return {
      source: "Apex Legends Wiki (apexlegends.wiki.gg): Weapon + Template:Nav-Weapons",
      method: `Every firearm in Apex Legends across all 7 weapon classes plus the EPG-1 Launcher (${list.length}). Unranked: the prompt hand-tiers the head.`,
      tiers: { "deep-cut": list },
      aliases: {
        EPG: "EPG-1 Launcher",
        "EPG-1": "EPG-1 Launcher",
        Devo: "Devotion LMG",
      },
    };
  },
};
