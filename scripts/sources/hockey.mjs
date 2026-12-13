import { between, flat, wikitext } from "../lib.mjs";

const label = (text) => text
  .replace(/\{\{(?:visible anchor|Anchor)\|([^|}]+)(?:\|[^}]*)?\}\}/gi, "$1")
  .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, "$1")
  .replace(/\[\[([^\]]+)\]\]/g, "$1")
  .replace(/<[^>]*>/g, " ")
  .replace(/'''|''/g, "")
  .replace(/\s+/g, " ")
  .trim();

function arenaCellNames(cell, names, aliases) {
  const links = [...cell.matchAll(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g)];
  if (!links.length) return;
  const targetName = label(links[0][1]);
  const displayName = label(links[0][2] ?? "");
  const canonical = /\([^)]*\)$/.test(targetName)
    ? (displayName || targetName).replace(/\s*\([^)]*\)$/, "")
    : targetName;
  names.add(canonical);
  for (const [, target, display] of links) {
    const alias = label(display ?? target);
    if (alias && alias !== canonical) aliases[alias] = canonical;
    const targetName = label(target);
    if (targetName && targetName !== canonical) aliases[targetName] = canonical;
  }
  for (const [, oldName] of cell.matchAll(/''([^']+)''/g)) {
    const alias = label(oldName);
    if (alias && alias !== canonical) aliases[alias] = canonical;
  }
}

export default {
  async HOCKEY_PENALTIES() {
    const page = await wikitext("Penalty (ice hockey)");
    const typeSection = between(page, "==Types of penalties==", "==Enforcement of penalties==");
    const infractionSection = between(page, "==List of infractions==", "==Penalty records==");
    const names = new Map();
    const addName = (raw) => {
      const name = label(raw);
      if (!name || name === "Quick reference chart") return;
      const key = name.toLocaleLowerCase();
      const existing = names.get(key);
      if (!existing || (existing[0] === existing[0].toLocaleLowerCase() && name[0] !== name[0].toLocaleLowerCase()))
        names.set(key, name);
    };
    for (const [, name] of typeSection.matchAll(/^===\s*([^=]+?)\s*===$/gm)) addName(name);
    for (const line of infractionSection.split("\n")) {
      const raw = line.match(/^;\s*(.*?)\s*:/)?.[1];
      if (!raw) continue;
      const term = label(raw);
      for (const name of term.split(/\s*\/\s*/).flatMap((part) => {
        const base = part.replace(/\s*\((?:or\s+)?["“]?([^)"”]+)["”]?\)\s*$/, "").trim();
        const alternate = part.match(/\(\s*or\s+["“]?([^)"”]+)["”]?\)/i)?.[1];
        return alternate ? [base, label(alternate)] : [base];
      })) addName(name);
    }
    for (const line of infractionSection.split("\n")) {
      const raw = line.match(/^\*\s*(.+)$/)?.[1];
      if (!raw || /^Some major penalties\b/i.test(raw)) continue;
      addName(raw
        .replace(/<ref\b[^>]*\/>|<ref\b[^>]*>[\s\S]*?<\/ref>/gi, "")
        .replace(/\{\{[^{}]*\}\}/g, "")
        .replace(/\s+\*+$/, ""));
    }
    if (names.size < 40) throw new Error(`Expected a full hockey-penalty list, found ${names.size}`);
    return {
      source: "Wikipedia: Penalty (ice hockey), all penalty-type headings and every item in the complete infraction lists",
      method: "All penalty types, named infractions, and listed offenses from the fetched article; hand answers retain the familiar tiers.",
      tiers: flat("deep-cut", [...names.values()]),
      aliases: {
        "Misconduct": "Misconduct penalty",
        "Game misconduct": "Game misconduct penalty",
        "Aggressor": "Aggressor penalty",
        "Goalie leaving the crease": "Goaltender leaving the crease",
        "Throwing objects onto the ice": "Throwing objects onto ice",
      },
    };
  },

  async NHL_ARENAS() {
    const page = await wikitext("List of National Hockey League arenas");
    const names = new Set();
    const aliases = {};
    const current = between(page, "==Current arenas==", "==Future and proposed arenas==");
    const former = between(page, "==Former arenas==", "==Defunct teams==");
    const defunct = between(page, "==Defunct teams==", "==Outdoor venues==");
    for (const table of current.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
      for (const row of table[0].split(/\n\|-\s*\n/)) {
        const arena = row.split("\n").find((line) => /^!\s*scope="row"/i.test(line) && /\[\[/.test(line));
        if (arena) arenaCellNames(arena, names, aliases);
      }
    }
    for (const section of [former, defunct]) {
      for (const table of section.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
        for (const row of table[0].split(/\n\|-\s*\n/)) {
          const arena = row.split("\n").find((line) => /^\|\s*\[\[/.test(line));
          if (arena) arenaCellNames(arena, names, aliases);
        }
      }
    }
    const [duquesne, ottawa] = await Promise.all([
      wikitext("Duquesne Gardens"),
      wikitext("The Arena (Ottawa)"),
    ]);
    if (!/Pittsburgh Pirates[\s\S]*?(?:National Hockey League|\bNHL\b)/i.test(duquesne))
      throw new Error("Duquesne Gardens article no longer verifies its NHL tenant");
    if (!/Dey's Arena[\s\S]*?National Hockey League/i.test(ottawa))
      throw new Error("The Arena (Ottawa) article no longer verifies its NHL use and alternate name");
    for (const [alias, target] of Object.entries(aliases)) {
      if (target === "Duquesne Garden") aliases[alias] = "Duquesne Gardens";
      if (target === "The Arena") aliases[alias] = "The Arena, Ottawa";
    }
    names.delete("Duquesne Garden");
    names.delete("The Arena");
    names.add("Duquesne Gardens");
    names.add("The Arena, Ottawa");
    aliases["Duquesne Garden"] = "Duquesne Gardens";
    aliases["The Arena"] = "The Arena, Ottawa";
    aliases["Dey's Arena"] = "The Arena, Ottawa";
    for (const name of names) delete aliases[name];
    if (names.size < 70) throw new Error(`Expected current and former NHL arenas, found ${names.size}`);
    return {
      source: "Wikipedia: List of National Hockey League arenas; Duquesne Gardens; The Arena (Ottawa)",
      method: "All current, former and defunct-team arena table entries, plus the two early NHL home venues omitted from the table; table-listed alternate names are aliases.",
      tiers: flat("deep-cut", [...names]),
      aliases,
    };
  },
};
