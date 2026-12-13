// Characters and mobs from each show's or game's own fan wiki (category members, one level of subcategories): the
// complete cast, which a hand list can't be. All Bar Down; the famous head is hand-tiered in prompts.ts, which wins.
import { api, flat, isCommonWord, noParen } from "../lib.mjs";

async function members(host, cats, depth, seen = new Set()) {
  const pages = new Set();
  for (const c of cats) {
    if (seen.has(c)) continue;
    seen.add(c);
    for (let cont = {}; ;) {
      const d = await api(host, { action: "query", list: "categorymembers", cmtitle: `Category:${c}`, cmlimit: "500", cmtype: "page|subcat", ...cont });
      for (const m of d.query.categorymembers) {
        if (m.ns === 14 && depth > 0) for (const p of await members(host, [m.title.replace(/^Category:/, "")], depth - 1, seen)) pages.add(p);
        if (m.ns === 0) pages.add(m.title);
      }
      if (!d.continue) break;
      cont = { cmcontinue: d.continue.cmcontinue };
    }
  }
  return pages;
}

const label = (host, cats, depth) => `${host.replace(/^https:\/\/|\/w$/g, "")}: ${cats.map((c) => `Category:${c}`).join(", ")}${depth ? " (and subcategories)" : ""}`;
async function cast(host, cats, { depth = 0, drop, words = false } = {}) {
  return [...await members(host, cats, depth)]
    .filter((t) => !/^(Portal|List of|Template)|\//.test(t)) // portals, lists, subpages
    .map(noParen)
    // "Animal", "Character": category pages that aren't characters. `words`: the cast really has one-word names (Stark, Panda).
    .filter((n) => (words || !isCommonWord(n)) && !drop?.test(n))
    .filter((n) => !/'s? (father|mother|parents|son|daughter|wife|husband|brother|sister|grand\w+|uncle|aunt|cousin|family|friend|bodyguard|servant|guard|owl|wand)$/i.test(n)); // unnamed
}
const wiki = (host, cats, opts = {}) => async () => [label(host, cats, opts.depth), flat("deep-cut", await cast(host, cats, opts))];
/** For wd()'s `more`: a fan wiki's full cast added under a Wikidata list (whose sitelinks still rank the famous head). */
export const castOf = (...wikis) => async () => {
  const entries = [];
  for (const [host, cats, opts = {}] of wikis) for (const name of await cast(host, cats, opts)) entries.push({ name, score: 0, aliases: [] });
  return { entries, source: wikis.map(([host, cats, opts = {}]) => label(host, cats, opts.depth)).join(" + ") };
};

export default {
  SOUTH_PARK_CHARACTERS: wiki("https://southpark.fandom.com", ["Characters"], { depth: 1 }),
  STRANGER_THINGS_CHARACTERS: wiki("https://strangerthings.fandom.com", ["Characters"], { depth: 1 }),
  AVATAR_CHARACTERS: wiki("https://avatar.fandom.com", ["Avatar: The Last Airbender characters"]),
  BREAKING_BAD_CHARACTERS: wiki("https://breakingbad.fandom.com", ["Breaking Bad Characters"]),
  TOY_STORY_CHARACTERS: wiki("https://pixar.fandom.com", ["Toy Story Characters", "Toy Story 2 Characters", "Toy Story 3 Characters", "Toy Story 4 Characters"]),
  FAMILY_GUY_CHARACTERS: wiki("https://familyguy.fandom.com", ["Major Characters", "Griffin Family", "Pewterschmidt Family", "Quagmire Family", "Spooner Street Neighbors", "Enemy characters", "Bit Characters"]),
  MINECRAFT_MOBS: wiki("https://minecraft.wiki", ["Mobs", "Hostile mobs", "Passive mobs", "Neutral mobs"], { depth: 1, drop: /^Mobs?( |$)|^Character$|^Arthropod$/ }),
};
