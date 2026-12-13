import { flat, wikitext } from "../lib.mjs";

export default {
  async ASSASSINS_CREED_GAMES() {
    const text = await wikitext("Assassin's Creed");
    const start = text.indexOf("==Release history==");
    if (start < 0) throw new Error("Wikipedia's Assassin's Creed release-history section is missing");
    const remaining = text.slice(start + "==Release history==".length);
    const next = remaining.search(/\n==[^=\n].*?==/);
    const end = next < 0 ? text.length : start + "==Release history==".length + next;
    const section = text.slice(start, end);
    const rows = section.split("\n").filter((line) => /^\|\s*\d{4}[a-z]?\s*=/.test(line));
    const names = rows.map((line) => {
      const link = line.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
      if (!link) throw new Error(`Could not parse an Assassin's Creed release row: ${line}`);
      return link[2] ?? link[1];
    }).filter((name) => name !== "Assassin's Creed: Project Legacy");
    if (!names.includes("Assassin's Creed Black Flag Resynced") || !names.includes("Assassin's Creed: Recollection"))
      throw new Error("The Assassin's Creed release history is missing expected current or mobile titles");

    return [
      "Wikipedia: Assassin's Creed release history (released game titles; Project Legacy omitted because it is browser-only)",
      flat("deep-cut", [...new Set(names)]),
    ];
  },
};
