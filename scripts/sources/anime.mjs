// Anime casts Matt watches (Frieren, Black Clover, Demon Slayer, JJK), from each series' own fan wiki: every character
// page under Category:Characters. No ranking data: the prompts hand-tier the head (headByHand), the rest is Bar Down.
import { castOf } from "./wikis.mjs";
import { key } from "../lib.mjs";

/** "Satoru Gojo" → also "Gojo", "Satoru" (when no other character has that word) and "Gojo Satoru" (Japanese order). */
function aliases(names) {
  const owners = new Map();
  for (const n of names) for (const w of n.split(" ").filter((w) => w.length >= 3)) owners.set(key(w), owners.has(key(w)) ? null : n);
  const out = {};
  for (const n of names) {
    const ws = n.split(" ");
    if (ws.length < 2) continue;
    for (const w of ws) if (owners.get(key(w)) === n && key(w) !== key(n)) out[w] = n;
    if (ws.length === 2) out[`${ws[1]} ${ws[0]}`] = n;
  }
  return out;
}

const anime = (title, host, { depth = 2, drop } = {}) => async () => {
  const { entries, source } = await castOf([host, ["Characters"], { depth, words: true, drop }])();
  const names = [...new Set(entries.map((e) => e.name))].sort();
  return { source, method: `Every ${title} character page on its fan wiki (Category:Characters and subcategories); one-word names and reversed (Japanese-order) names are aliases. No ranking: the prompt hand-tiers the head.`,
    tiers: { "deep-cut": names }, aliases: aliases(names) };
};

// Category pages that aren't one character ("Cursed Spirit", "Hero Party", "Demons").
const GROUPS = /^(Cursed Spirit|Finger Bearer|Fly Heads|Hero Party|Demons?|Humans?|Elves|Dwarfs?|Characters?|Antagonists?|Hashira|Demon Slayer Corps|Twelve Kizuki)$/i;
export default {
  JJK_CHARACTERS: anime("Jujutsu Kaisen", "https://jujutsu-kaisen.fandom.com", { drop: GROUPS }),
  DEMON_SLAYER_CHARACTERS: anime("Demon Slayer", "https://kimetsu-no-yaiba.fandom.com", { drop: GROUPS }),
  BLACK_CLOVER_CHARACTERS: anime("Black Clover", "https://blackclover.fandom.com", { drop: GROUPS }),
  FRIEREN_CHARACTERS: anime("Frieren", "https://frieren.fandom.com", { drop: GROUPS }),
};
