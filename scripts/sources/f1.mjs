// F1 lane: lists from Jolpica (api.jolpi.ca, the Ergast F1 database), the purpose-built F1 source. Seasons 2019 on
// (the group knows the Drive to Survive era) unless a prompt is about an all-time list everybody knows (champions).
import { F1_YEARS, aliasMap, get, key, surname, withAliases } from "../lib.mjs";

const J = "https://api.jolpi.ca/ergast/f1";

/** Every row of a Jolpica endpoint, paged 100 at a time. Races split over two pages are merged back together. */
export async function jolpica(path, table = "RaceTable", rows = "Races") {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const d = (await get(`${J}/${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`)).MRData;
    for (const r of d[table][rows]) {
      const prev = out.at(-1);
      if (rows === "Races" && prev && prev.season === r.season && prev.round === r.round) {
        for (const k of ["Results", "QualifyingResults", "SprintResults", "PitStops", "Laps"]) if (r[k]) prev[k] = [...(prev[k] ?? []), ...r[k]];
      } else out.push(r);
    }
    if (offset + 100 >= Number(d.total)) return out;
  }
}

export const driverName = (d) => `${d.givenName} ${d.familyName}`;
/** Grand Prix results (not sprints) for every season 2019 on. */
export async function results(years = F1_YEARS(), kind = "results") {
  const out = [];
  for (const y of years) out.push(...(await jolpica(`${y}/${kind}/`))); // one at a time: Jolpica answers bursts with 429s
  return out;
}

export default {};
