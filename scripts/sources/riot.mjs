// League champions (Riot Data Dragon), ranked by how often pros picked them since 2019 (Leaguepedia ScoreboardPlayers):
// what a LoL esports fan has actually seen. build-data then cuts that order to Krillion's tier sizes. The famous head
// (Teemo is popular but rarely picked by pros) is hand-tiered in each prompt, which always wins.
import { api, category, get, wikitext } from "../lib.mjs";
import { cargo } from "./esports.mjs";

let PICKS;
const picks = async () => (PICKS ??= new Map((await cargo({ tables: "ScoreboardPlayers", fields: "Champion, COUNT(*)=N",
  where: 'DateTime_UTC >= "2019-01-01"', group_by: "Champion", order_by: "COUNT(*) DESC" })).map((r) => [r.Champion, Number(r.N)])));

// What players call them in chat. Every League prompt gets these, so they live here, not in each prompt.
const NICKS = { Panth: "Pantheon", Mumu: "Amumu", Shyv: "Shyvana", Sej: "Sejuani", Mord: "Mordekaiser", J4: "Jarvan IV",
  Jarvan: "Jarvan IV", TF: "Twisted Fate", MF: "Miss Fortune", Ez: "Ezreal", GP: "Gangplank", Heimer: "Heimerdinger",
  Donger: "Heimerdinger", Fiddle: "Fiddlesticks", Cass: "Cassiopeia", Blitz: "Blitzcrank", Morg: "Morgana", Malph: "Malphite",
  Noc: "Nocturne", Kat: "Katarina", Trynd: "Tryndamere", Zil: "Zilean", Voli: "Volibear", Naut: "Nautilus", Ali: "Alistar",
  Kass: "Kassadin", ASol: "Aurelion Sol", WW: "Warwick", Cait: "Caitlyn", Kog: "Kog'Maw", Aph: "Aphelios", Trist: "Tristana",
  Liss: "Lissandra", Mundo: "Dr. Mundo", Yi: "Master Yi", Xin: "Xin Zhao", Lee: "Lee Sin", Tahm: "Tahm Kench", TK: "Tahm Kench",
  Vlad: "Vladimir", Ori: "Orianna", Leo: "Leona", Raka: "Soraka", Nid: "Nidalee", Hec: "Hecarim", Eve: "Evelynn",
  "Monkey King": "Wukong", "Jarvan Lightshield": "Jarvan IV", Nunu: "Nunu & Willump", Renata: "Renata Glasc", Kha: "Kha'Zix", Mao: "Maokai",
  LB: "LeBlanc", Morde: "Mordekaiser", Renek: "Renekton", Cho: "Cho'Gath", Sera: "Seraphine", Malz: "Malzahar", Heca: "Hecarim",
  Tris: "Tristana", Irel: "Irelia", Cam: "Camille", Grag: "Gragas", Rhaast: "Kayn" };
// Full names from the League wiki's champion data (["fullname"]): Luxanna Crownguard, Jarvan Lightshield IV, Mel Medarda, Powder.
for (const block of (await wikitext("Module:ChampionData/data", "https://wiki.leagueoflegends.com/en-us")).split(/\n  \["/).slice(1)) {
  const name = block.slice(0, block.indexOf('"')), full = block.match(/\["fullname"\]\s*=\s*"([^"]+)"/)?.[1];
  if (full && full !== name && !NICKS[full]) NICKS[full.replace(/^'(.*)'(.*)$/, "$1$2").replace(/ \(.*?\)/, "")] = name; // "'Doctor' Mundo"
}
export const NICKNAMES = NICKS, proPicks = picks;
const ranked = (tag) => async () => {
  const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
  const champs = Object.values((await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`)).data).filter((c) => !tag || c.tags.includes(tag));
  const n = await picks();
  const names = champs.map((c) => c.name).sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0));
  return { source: `Riot Data Dragon v${v}: ${champs.length} champions${tag ? ` tagged ${tag} (first or second tag)` : ""}`,
    method: "Ranked by pro picks since 2019 (Leaguepedia ScoreboardPlayers, COUNT per champion).", tiers: { schooler: names },
    aliases: Object.fromEntries(Object.entries(NICKS).filter(([nick, name]) => nick !== name && names.includes(name))), shortForms: "nicknames" };
};

export default {
  async RIOT_GAMES() {
    // The article's Games tables cover released titles, Riot Forge, minigames, tabletop and card games.
    const raw = await wikitext("Riot Games");
    const section = raw.match(/== Games ==([\s\S]*?)(?=\n== Notes ==|\n== References ==|$)/)?.[1] ?? "";
    const names = new Set();
    for (const [table] of section.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
      for (const row of table.split(/\n\|-\s*\n/)) {
        const titleCell = row.split(/\n(?=[|!])/).find((cell) => cell.startsWith("|") && !cell.startsWith("|}"));
        if (!titleCell) continue;
        const content = titleCell.slice(1).replace(/^\s*''|''\s*$/g, "").trim();
        const link = content.match(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/);
        const name = (link?.[2] ?? link?.[1] ?? content.replace(/'''?/g, "")).trim();
        if (name && !/^(?:Title|Year|Developer|Game)$/i.test(name) && !/^Untitled/i.test(name)) names.add(name);
      }
    }
    const list = [...names].sort((a, b) => a.localeCompare(b));
    return { source: "Wikipedia: Riot Games article, all tables in the Games section (including Riot Forge and minigames)",
      method: "Fetched game title cells from all Games-section tables; hand answers in prompts.ts tier the head and supply aliases.",
      tiers: { "deep-cut": list } };
  },
  LEAGUE_CHAMPIONS: ranked(),
  LEAGUE_ASSASSINS: ranked("Assassin"),
  LEAGUE_MARKSMEN: ranked("Marksman"),
  LEAGUE_TANKS: ranked("Tank"),
  LEAGUE_SUPPORTS: ranked("Support"),
  LEAGUE_MAGES: ranked("Mage"),
  LEAGUE_FIGHTERS: ranked("Fighter"),
  async LEAGUE_NO_MANA() {
    const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
    const data = (await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`)).data;
    const names = Object.values(data).filter((c) => c.partype && c.partype !== "Mana").map((c) => c.name).sort();
    return { source: `Riot Data Dragon v${v} champion.json: ${names.length} champions with a non-Mana resource`,
      method: "Filtered the complete champion catalog by Riot's partype field; hand answers in prompts.ts tier the head.",
      tiers: { "deep-cut": names }, aliases: Object.fromEntries(Object.entries(NICKS).filter(([a, n]) => names.includes(n) && a !== n)) };
  },
  async LEAGUE_TWO_PART_NAME() {
    const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
    const data = (await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`)).data;
    const names = Object.values(data).map((c) => c.name).filter((n) => /[ ']/.test(n)).sort();
    return { source: `Riot Data Dragon v${v} champion.json: ${names.length} names containing a space or apostrophe`,
      method: "Filtered the complete current champion catalog by the exact prompt rule.", tiers: { "deep-cut": names },
      aliases: Object.fromEntries(Object.entries(NICKS).filter(([a, n]) => names.includes(n) && a !== n)) };
  },
  async LEAGUE_GAME_MODES() {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const members = async (cat, namespace) => {
      const out = [];
      let cont = {};
      for (;;) {
        const page = await api(host, { action: "query", list: "categorymembers", cmtitle: `Category:${cat}`,
          cmlimit: "500", cmnamespace: String(namespace), ...cont });
        out.push(...page.query.categorymembers.map((m) => m.title.replace(/^(?:Category|File):/, "")));
        if (!page.continue) return out;
        cont = { cmcontinue: page.continue.cmcontinue };
      }
    };
    const categories = ["League of Legends game modes", "Temporary game modes"];
    // Only the categories' own pages: their subcategories hold each mode's items, audio, champions and shops.
    const modePages = [...(await Promise.all(categories.map((cat) => members(cat, 0)))).flat(), "Clash"];
    const [gameModes, queues] = await Promise.all([
      get("https://static.developer.riotgames.com/docs/lol/gameModes.json"),
      get("https://static.developer.riotgames.com/docs/lol/queues.json"),
    ]);
    const excluded = /\/|^(?:User:|League Classic$|Featured game mode$|Rotating Game Mode$|WR:)/i;
    const queueNames = queues.map((q) => q.description?.replace(/\s+games?$/i, "")).filter(Boolean);
    const names = [...new Set([
      ...modePages.map((n) => n.replace(/\s+\(game\)$/i, "")).filter((n) => !excluded.test(n)),
      ...gameModes.map((m) => m.description.replace(/\s+games?$/i, "")).filter((n) => n && !/ and /.test(n)),
      ...queueNames,
    ])].sort();
    const aliases = {};
    for (const full of queueNames) {
      const short = full.replace(/^\d+v\d+\s+/, "");
      if (short !== full && !names.includes(short)) aliases[short] ??= full;
    }
    if (names.includes("Ranked game")) aliases.Ranked = "Ranked game";
    return { source: `${host} mode and temporary-mode categories + Riot gameModes.json (${gameModes.length}) and queues.json (${queues.length})`,
      method: "Union of all main-namespace pages in the game-mode and temporary-mode categories (their subcategories hold items and audio, not modes), every official Riot game-mode description, and every official queue name.",
      tiers: { "deep-cut": names }, aliases };
  },
  async LEAGUE_SUMMONER_SPELLS() {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const raw = await wikitext("Summoner spell", host);
    const dominion = await wikitext("Dominion", host);
    const main = raw.split("== Featured Game Mode summoner spells ==")[0];
    const removed = raw.split("== Removed summoner spells ==")[1]?.split("== Trivia ==")[0] ?? "";
    const names = [...new Set([main, removed, dominion.match(/\{\{si\|Enhanced Recall\}\}/)?.[0] ?? ""]
      .join("\n").matchAll(/\{\{si\|([^|}]+)/g))]
      .map((m) => m[1].trim()).filter((n) => n && !/^(?:size|link|variant)$/i.test(n)).sort();
    return { source: `${host}/Summoner_spell: standard, upgraded, and removed summoner-spell tables (${names.length} names)`,
      method: "Fetched the game wiki page and extracted spell names only from its standard/upgrades and explicitly removed summoner spell sections; mode-only spells are excluded by the prompt hint.",
      tiers: { "deep-cut": names } };
  },
  async LEAGUE_EPIC_MONSTERS() {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const raw = await wikitext("Monster", host);
    const current = raw.slice(raw.indexOf(";Epic"), raw.indexOf(";Large"));
    const history = raw.split("== Patch History ==")[1]?.split("==")[0] ?? "";
    const currentNames = [...current.matchAll(/\{\{ui\|([^|}]+)/g)].map((m) => m[1].trim());
    const newEpicLines = history.split("\n").filter((line) => /New epic monster:/i.test(line));
    const added = newEpicLines.flatMap((line) => [...line.matchAll(/\{\{ui\|([^|}]+)/g)].map((m) => m[1].trim()));
    const epicTokens = new Set([...currentNames, ...added].flatMap((n) => n.toLowerCase().split(/\s+/)));
    const removed = history.split("\n").filter((line) => /Removed:/i.test(line))
      .flatMap((line) => [...line.matchAll(/\{\{ui\|([^|}]+)/g)].map((m) => m[1].trim()))
      .filter((name) => name.toLowerCase().split(/\s+/).some((token) => epicTokens.has(token)));
    // The historical page records the old generic Dragon epic camp by name in its Rift monster patch history.
    const historicDragon = /\{\{ui\|Dragon\}\}/i.test(history) ? ["Dragon"] : [];
    const historicNames = [...added, ...removed, ...historicDragon];
    const names = [...new Set([...currentNames, ...historicNames])].sort();
    return { source: `${host}/Monster: complete Epic list plus patch history (${names.length} current and historical names)`,
      method: "Fetched the game wiki's explicit Epic monster section and historical patch entries for added or removed epic monsters on Summoner's Rift.",
      tiers: { "deep-cut": names }, aliases: names.includes("Voidgrub") ? { Voidgrubs: "Voidgrub", "Void Grubs": "Voidgrub" } : {} };
  },
  async LEAGUE_KEYSTONES() {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const paths = ["Domination", "Inspiration", "Precision", "Resolve", "Sorcery"];
    const pages = await Promise.all(paths.map((page) => wikitext(page, host)));
    const names = [...new Set(pages.flatMap((raw) => raw.split("\n")
      .filter((line) => /keystone rune/i.test(line))
      .flatMap((line) => [...line.matchAll(/\{\{ri\|([^|}]+)/gi)].map((m) => m[1].trim()))))].sort();
    return { source: `${host}: all five Rune path pages' Keystone lists and Keystone Rune patch-history rows (${names.length} names)`,
      method: "Fetched the five official game-wiki rune-path pages and extracted only current keystone rows plus lines explicitly labeled as keystone changes, including removed keystones.",
      tiers: { "deep-cut": names } };
  },
  async LEAGUE_WORLDS_ANTHEMS() {
    const host = "https://wiki.leagueoflegends.com/en-us";
    const raw = await wikitext("Music", host);
    const names = [...raw.matchAll(/\{\{ccib\|[^|]*\|[^|]*\|([^|}]+): Worlds \d{4}\}\}/g)]
      .map((m) => m[1].trim()).filter(Boolean);
    return { source: `${host}/Music: all annual Worlds anthem entries (${names.length} songs, 2014–2026)`,
      method: "Fetched the game wiki Music page and extracted every song explicitly labeled as a Worlds year.",
      tiers: { "deep-cut": [...new Set(names)] } };
  },
};
