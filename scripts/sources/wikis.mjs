// Characters and mobs from each show's or game's own fan wiki (category members, one level of subcategories): the
// complete cast, which a hand list can't be. All Bar Down; the famous head is hand-tiered in prompts.ts, which wins.
import { aliasMap, api, category, clean, dictionary, flat, isCommonWord, key, noParen, redirectsOf, wikitext, withAliases } from "../lib.mjs";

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
/** A description, not a name: "Zuko's mother", "Unnamed fire Avatar", "Incidental 87" (James: you need to know the name). */
const DESCRIBES = /['’]s\b|\b(unnamed|unknown|incidental)\b/i;
/** The wiki's own other names for the cast: redirects into their pages ("Pam Beesly" → Pam Beesly-Halpert, "Krusty"). */
async function nicknames(host, titles, names) {
  const have = new Map(names.map((n) => [key(n), n])), out = {};
  for (const [from, to] of await redirectsOf(titles, host).catch(() => [])) {
    const name = have.get(key(noParen(to))), short = noParen(from);
    if (name && !have.has(key(short)) && key(short).length > 1 && !/\/|[^\u0000-\u024F’'“”–—…]/.test(short) && !DESCRIBES.test(short) && !isCommonWord(short)) out[short] = name;
  }
  return out;
}
const titlesOf = new Map(); // host+cats → page titles, for nicknames()
async function cast(host, cats, { depth = 0, drop, words = false } = {}) {
  const pages = [...await members(host, cats, depth)];
  titlesOf.set(host + cats.join("|"), pages);
  return pages
    .filter((t) => !/^(Portal|List of|Template)|\//.test(t)) // portals, lists, subpages
    .map(noParen)
    // "Animal", "Character": category pages that aren't characters. `words`: the cast really has one-word names (Stark, Panda).
    .filter((n) => (words || !isCommonWord(n)) && !drop?.test(n))
    .filter((n) => !/'s? (father|mother|parents|son|daughter|wife|husband|brother|sister|grand\w+|uncle|aunt|cousin|family|friend|bodyguard|servant|guard|owl|wand|handmaiden|squire|lover)$/i.test(n)); // unnamed
}
function mobIcons(page, heading, nextHeading) {
  const start = page.indexOf(heading), end = page.indexOf(nextHeading, start + heading.length);
  if (start < 0 || end < 0) throw new Error(`Missing Minecraft Wiki mob section: ${heading}`);
  return [...page.slice(start, end).matchAll(/^\{\{Mob icon\|([^\n]+)$/gm)].map(([, line]) => {
    const raw = line.replace(/^\{\{Mob icon\|/, "");
    const wrapped = raw.match(/^\{\{nowrap\|([^}]+)\}\}\s*([^|]*)/);
    return (wrapped ? `${wrapped[1]} ${wrapped[2].trim()}` : raw.split("|")[0].replace(/\}\}$/, "")).trim();
  }).filter(Boolean);
}
/** Characters go by first name ("Astrid" = Astrid Levinson) or surname: each counts when only one character has it. */
const NOT_A_NAME = /^(the|mr|mrs|ms|miss|dr|doctor|uncle|aunt|captain|officer|king|queen|lord|lady|sir|prince|princess|general|big|little|old|young|baby|mister|agent|detective|professor|chief|jr|sr|ii|iii)\.?$/i;
const byName = (n) => DESCRIBES.test(n) ? [] : byName_(n); // not "Angela's" for Angela's cats
const byName_ = (n) => { const w = noParen(n).split(" ").filter((x) => !NOT_A_NAME.test(x)); return w.length > 1 ? [w[0], w.at(-1)] : w.length === 1 && w[0] !== noParen(n) ? w : []; }; // "Mr. Krabs" → Krabs
const isCast = (cats) => cats.some((c) => /character|family/i.test(c));
/** A character's unique first name or surname, unless it's a common dictionary word ("Kenny" yes, "Pirate" for Patchy the Pirate no). */
const castNames = (names, cats) => {
  if (!isCast(cats)) return names.map((name) => ({ name, aliases: [] }));
  const all = withAliases(names.map((name) => ({ name })), byName), words = dictionary(all.flatMap((e) => e.aliases));
  return all.map((e) => ({ ...e, aliases: e.aliases.filter((a) => !(words.has(a) && isCommonWord(a))) })); // rare words stay: "Chow" (Duane Chow)
}; // not "Capture" for Capture the Flag
const wiki = (host, cats, opts = {}) => async () => {
  const names = await cast(host, cats, opts);
  const redirects = await nicknames(host, titlesOf.get(host + cats.join("|")), names);
  // A cast's aliases are names, not words (filtered above): a common first name counts as a Wrister ("Val" = Val Johnson).
  return [label(host, cats, opts.depth), { ...flat("deep-cut", names), aliases: { ...redirects, ...aliasMap(castNames(names, cats)) }, ...(isCast(cats) && { shortForms: "names" }) }];
};
/** For wd()'s `more`: a fan wiki's full cast added under a Wikidata list (whose sitelinks still rank the famous head). */
export const castOf = (...wikis) => async () => {
  const entries = [];
  for (const [host, cats, opts = {}] of wikis) {
    const names = await cast(host, cats, opts), redirects = await nicknames(host, titlesOf.get(host + cats.join("|")), names);
    const extra = Object.entries(redirects).reduce((m, [a, n]) => m.set(n, [...(m.get(n) ?? []), a]), new Map());
    for (const e of castNames(names, cats)) entries.push({ ...e, aliases: [...e.aliases, ...(extra.get(e.name) ?? [])], score: 0 });
  }
  return { entries, source: wikis.map(([host, cats, opts = {}]) => label(host, cats, opts.depth)).join(" + ") };
};

export default {
  async BLIZZARD_GAMES() {
    const page = await wikitext("List of Blizzard Entertainment games");
    const names = new Set([...page.matchAll(/^\|\s*title\s*=\s*(.+?)\s*$/gim)]
      .map((m) => clean(m[1]).replace(/<[^>]*>/g, "").trim()).filter(Boolean));
    // Blizzard expansions are enumerated in prose on the fetched list page, outside its main title fields.
    for (const line of page.split("\n")) if (/expansion pack/i.test(line))
      for (const [, target, display] of line.matchAll(/''\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]''/g)) names.add(clean(display ?? target));
    // Collect remaster/collection titles as well; they often appear only in the game's notes.
    for (const line of page.split("\n")) if (/remastered version|remastered versions|StarCraft: Remastered/i.test(line))
      for (const [, target, display, plain] of line.matchAll(/''(?:\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]|([^']+))''/g))
        names.add(clean(display ?? target ?? plain));
    return { source: "Wikipedia: List of Blizzard Entertainment games (all Silicon & Synapse, Blizzard, ports, and canceled-game tables)",
      method: "Fetched every title field plus italicized linked expansion titles from all game records; hand answers in prompts.ts tier the head and provide aliases.",
      tiers: { "deep-cut": [...names] } };
  },
  async SC2_UNITS() {
    const host = "https://starcraft.fandom.com";
    const page = await wikitext("List of StarCraft II units", host);
    const names = new Set();
    for (const [, section] of page.matchAll(/====Units====([\s\S]*?)(?=\n====|$)/g)) {
      for (const row of section.split(/\n\|-\s*\n/)) {
        const cells = row.split(/\n\|/);
        if (cells.length < 3) continue;
        const cell = cells[1];
        const link = cell.match(/\[\[(?:[^\]|#]+\|)?([^\]#]+)(?:#[^\]]*)?\]\]/);
        if (link) {
          const label = link[1].replace(/\s*\([^)]*\)$/, "").trim();
          if (label && !/^(?:Unit|Icon|Details)$/i.test(label)) names.add(label);
        }
      }
    }
    const list = [...names].sort((a, b) => a.localeCompare(b));
    return { source: `${host}/wiki/List_of_StarCraft_II_units: complete multiplayer unit list, unit rows only`,
      method: "Canonical unit names from the Unit rows under each race and expansion section; buildings excluded. Famous head is tiered in prompts.ts.",
      tiers: { "deep-cut": list } };
  },
  // The Office, Friends, SpongeBob: the wiki's whole Characters category. Personas (Prison Mike, Regina Phalange) are hand answers.
  OFFICE_CHARACTERS: wiki("https://theoffice.fandom.com", ["Characters"], { drop: /^(Background|Clients of|Dunder Mifflin family|Mentioned|Voiced|Camera crew|Unnamed|Dawn Tinsley|Tim Canterbury|Gareth Keenan|Chris Finch|Keith Bishop)/ }),
  FRIENDS_CHARACTERS: wiki("https://friends.fandom.com", ["Characters"], { drop: /^(Unnamed|The female guest)/ }),
  SPONGEBOB_CHARACTERS: wiki("https://spongebob.fandom.com", ["Characters"], { drop: /incidental|^ESB:|fish-types|^Unknown|\d+$/i }),
  COD_GAMES: async () => {
    const host = "https://callofduty.fandom.com";
    const cancelled = new Set((await category("Cancelled Games", host)).map((p) => p.title));
    const names = (await category("Games", host)).map((p) => p.title).filter((t) => !cancelled.has(t) && !/\//.test(t)).map(noParen);
    const short = (n) => n.replace(/^Call of Duty: /, ""); // the hand answers' spelling, so both forms score the same
    return { source: `${host}: Category:Games minus Category:Cancelled Games`, tiers: flat("deep-cut", [...new Set(names.map(short))]),
      aliases: Object.fromEntries(names.filter((n) => short(n) !== n).map((n) => [n, short(n)])) };
  },
  ZELDA_GAMES: async () => {
    const host = "https://zelda.fandom.com";
    // Guest appearances (Smash, Soulcalibur, Skyrim, NES Remix) sit in the same category; only titles naming the series or its spin-offs count.
    const own = (await category("Games", host)).map((p) => p.title).filter((t) => /Zelda/.test(t) && !/\(series\)/.test(t));
    const spin = (await category("Spin-Offs", host)).map((p) => p.title).filter((t) => t !== "Vermin");
    const names = [...new Set([...own, ...spin].map(noParen))];
    const short = (n) => n.replace(/^The Legend of Zelda: |: Crypt of the NecroDancer.*$/g, "");
    return { source: `${host}: Category:Games (titles with Zelda) + Category:Spin-Offs`, tiers: flat("deep-cut", [...new Set(names.map(short))].filter((n) => n !== "Zelda")),
      aliases: Object.fromEntries(names.filter((n) => short(n) !== n).map((n) => [n, short(n)])) };
  },
  POKEMON_PROFESSORS: async () => {
    const host = "https://pokemon.fandom.com";
    const names = [...new Set((await category("Pokémon Professors", host)).map((p) => p.name).filter((n) => !/^Pokémon Professor$|grandmother/.test(n)))];
    return { source: `${host}: Category:Pokémon Professors (games, anime, manga)`, tiers: flat("deep-cut", names),
      aliases: Object.fromEntries(names.filter((n) => /^Professor \w{2,}/.test(n)).map((n) => [n.replace(/^Professor /, ""), n])) };
  },
  POKEMON_STARTERS: wiki("https://pokemon.fandom.com", ["First partner Pokémon"], { words: true, drop: /partner Pokémon$|^(Marill|Ralts)$/i }),
  LEAGUE_REGIONS: async () => {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const d = await api(host, { action: "query", list: "categorymembers", cmtitle: "Category:Geopolitical factions", cmlimit: "500" });
    return { source: `${host}: Category:Geopolitical factions (nations, regions and city-states of Runeterra)`,
      tiers: flat("deep-cut", d.query.categorymembers.filter((m) => /^Universe:/.test(m.title)).map((m) => m.title.replace(/^Universe:/, ""))) };
  },
  OVERWATCH_GAME_MODES: wiki("https://overwatch.fandom.com", ["Game Modes", "Playlists"], { words: true, drop: /^(Game Modes|Playlist|Event Missions|Training|Experimental)$/ }),
  POKEMON_REGIONS: wiki("https://pokemon.fandom.com", ["Regions"], { words: true, drop: /^Region$|Biome$|^Chargestone Cavern$|^Torchlit Labyrinth$/ }),
  SOUTH_PARK_CHARACTERS: wiki("https://southpark.fandom.com", ["Characters"], { depth: 1 }),
  STRANGER_THINGS_CHARACTERS: wiki("https://strangerthings.fandom.com", ["Characters"], { depth: 1 }),
  AVATAR_CHARACTERS: wiki("https://avatar.fandom.com", ["Avatar: The Last Airbender characters"]),
  BREAKING_BAD_CHARACTERS: wiki("https://breakingbad.fandom.com", ["Breaking Bad Characters"]),
  TOY_STORY_CHARACTERS: wiki("https://pixar.fandom.com", ["Toy Story Characters", "Toy Story 2 Characters", "Toy Story 3 Characters", "Toy Story 4 Characters"]),
  FAMILY_GUY_CHARACTERS: wiki("https://familyguy.fandom.com", ["Major Characters", "Griffin Family", "Pewterschmidt Family", "Quagmire Family", "Spooner Street Neighbors", "Enemy characters", "Bit Characters"]),
  async MINECRAFT_MOBS() {
    const host = "https://minecraft.wiki";
    const page = await wikitext("Mob", host);
    const names = [
      ...mobIcons(page, "=== Passive mobs ===", "=== Neutral mobs ==="),
      ...mobIcons(page, "=== Neutral mobs ===", "=== Hostile mobs ==="),
      ...mobIcons(page, "=== Hostile mobs ===", "=== Upcoming mobs ==="),
    ];
    const unused = mobIcons(page, "=== Unused mobs ===", "=== Similar entities ===");
    const summonable = new Set(["Elder Guardian Ghost", "Giant", "Illusioner"]);
    const inaccessible = new Set(["Old Villager", "Old Zombie Villager"]);
    const unknownUnused = unused.filter((name) => !summonable.has(name) && !inaccessible.has(name));
    if (unknownUnused.length || [...summonable].some((name) => !unused.includes(name)))
      throw new Error(`Review Minecraft Wiki unused mobs: ${[...unknownUnused, ...[...summonable].filter((name) => !unused.includes(name))].join(", ")}`);

    const jokes = mobIcons(page, "=== Joke mobs ===", "=== Unimplemented mobs ===");
    const jockeys = (await category("Jockeys", host)).map(({ title }) => title).filter((title) => title !== "Jockey");
    if (!jockeys.includes("Chicken Jockey")) throw new Error("Minecraft Wiki Category:Jockeys is incomplete");
    const rabbit = await wikitext("Rabbit", host);
    if (!rabbit.includes("RabbitType:99") || !rabbit.includes("can only be spawned by"))
      throw new Error("Minecraft Wiki Rabbit article no longer verifies the command-only Killer Bunny");
    const humanoids = await category("Humanoid mobs", host);
    if (!humanoids.some(({ title }) => title === "Illager"))
      throw new Error("Minecraft Wiki Category:Humanoid mobs no longer contains Illager");

    return {
      source: "Minecraft Wiki: Mob (Passive, Neutral, Hostile, Unused and Joke mobs); Category:Jockeys; Category:Humanoid mobs; Rabbit article",
      method: "Parsed the current Java/Bedrock mob lists, all listed joke mobs, command-spawnable unused mobs, and specific jockeys; added Illager and the Rabbit article's command-only Killer Bunny. Excluded the old villager variants that cannot be summoned, removed/unimplemented/upcoming mobs, and non-Java/Bedrock spin-offs. The famous head is hand-tiered in prompts.ts.",
      tiers: flat("deep-cut", [...new Set([...names, ...unused.filter((name) => summonable.has(name)), ...jokes, ...jockeys, "Killer Bunny", "Illager"])]),
    };
  },
};
