import { category, flat, wikitext } from "../lib.mjs";

const HALOPEDIA = "https://www.halopedia.org";
const CORE_RELEASES = [
  "Halo: Combat Evolved", "Halo 2", "Halo 3", "Halo 4", "Halo 5: Guardians", "Halo Infinite",
  "Halo Wars", "Halo 3: ODST", "Halo: Reach", "Halo: Combat Evolved Anniversary",
  "Halo: Spartan Assault", "Halo: The Master Chief Collection", "Halo: Spartan Strike", "Halo Wars 2",
  "Halo: Fireteam Raven", "Halo: Campaign Evolved",
];
const ADDITIONAL_RELEASES = [
  "Halo 2: Anniversary", "Halo 5: Forge", "Halo Custom Edition", "Halo Recruit", "Halo Wars: Definitive Edition",
];
const PORT_ALIASES = {
  "Halo: Combat Evolved for Macintosh": "Halo: Combat Evolved",
  "Halo: Combat Evolved (PC port)": "Halo: Combat Evolved",
  "Halo 2 (Windows Vista)": "Halo 2",
  "Halo 3: Mythic": "Halo 3",
};

function gameRows(section, heading, nextHeading) {
  const table = section.split(heading, 2)[1]?.split(nextHeading, 1)[0];
  if (!table) throw new Error(`Missing ${heading} table on List of Halo media`);
  return [...table.matchAll(/^\|\s*''\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/gm)].map(([, title]) => title);
}

export default {
  async HALO_GAMES() {
    const page = await wikitext("List of Halo media");
    const games = page.split("==Games==", 2)[1]?.split("==Soundtracks==", 1)[0];
    if (!games) throw new Error("Missing Games section on List of Halo media");
    const listed = [
      ...gameRows(games, "===Mainline games===", "===Other games==="),
      ...gameRows(games, "===Other games===", "===Related games==="),
    ];
    const absent = CORE_RELEASES.filter((title) => !listed.includes(title));
    if (absent.length) throw new Error(`Missing Halo game table entries: ${absent.join(", ")}`);

    const halopedia = new Set((await category("Halo games", HALOPEDIA)).map(({ title }) => title));
    const missing = ADDITIONAL_RELEASES.filter((title) => !halopedia.has(title));
    if (missing.length) throw new Error(`Missing Halopedia Halo game entries: ${missing.join(", ")}`);
    const missingPorts = Object.keys(PORT_ALIASES).filter((title) => !halopedia.has(title));
    if (missingPorts.length) throw new Error(`Missing Halopedia Halo release variants: ${missingPorts.join(", ")}`);

    const names = [...new Set([...listed, ...ADDITIONAL_RELEASES])];
    return {
      source: "Wikipedia: List of Halo media (Mainline games + Other games); Halopedia Category:Halo games for additional released titles and port variants",
      method: "Fetched every title row in both video-game tables and verified additional releases and port variants against Halopedia. Included separately released Custom Edition, Forge, and Recruit; treated ports and Halo 3: Mythic as aliases; excluded canceled projects, map packs, tabletop games, and in-game-only modes. The famous head is hand-tiered in prompts.ts.",
      aliases: PORT_ALIASES,
      tiers: flat("deep-cut", names),
    };
  },
};
