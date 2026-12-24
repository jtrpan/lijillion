// F1 lane. Main source: f1db (every race since 1950), boiled down to f1db.json by scripts/f1db.mjs. Second source: Jolpica
// (api.jolpi.ca, the Ergast database); a build fails when the two disagree. Third: the F1 Wiki (f1.fandom.com).
// The lists only say what counts (all deep-cut); the heads are hand-tiered in prompts.ts, except where a ranking is given.
import { readFileSync } from "node:fs";
import { category, get, isCommonWord, key, wikitext } from "../lib.mjs";

const J = "https://api.jolpi.ca/ergast/f1", WIKI = "https://f1.fandom.com";
const DB = JSON.parse(readFileSync(new URL("./f1db.json", import.meta.url), "utf8"));
const { drivers: D, teams: T, engines: E, circuits: C } = DB;

/** Every row of a Jolpica endpoint, 100 at a time (get() waits a second per request: bursts are answered with 429s). */
async function jolpica(path, table, rows) {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const d = (await get(`${J}/${path}/?limit=100&offset=${offset}`)).MRData;
    out.push(...d[table][rows]);
    if (offset + 100 >= Number(d.total)) return out;
  }
}
/** Jolpica's id for a name both databases spell differently, so sets can be compared. */
const SAME = { andreakimiantonelli: "kimiantonelli", carlossainzjr: "carlossainz", nelsonpiquetjr: "nelsonpiquetjr", ginofarina: "ninofarina", juanfangio: "juanmanuelfangio", alessandrodetomaso: "alejandrodetomaso", hansvonstuck: "hansstuck", jyrkijarvilehto: "jjlehto", };
const id = (n) => { const k = key(n.replace(/ø/g, "o").replace(/ö/g, "o")); return SAME[k] ?? k; };
const jName = (d) => `${d.givenName} ${d.familyName}`;
/** Everyone Jolpica has must be in ours and (exact) the other way round. */
function agree(what, ours, theirs, { exact = true } = {}) {
  const a = new Set(ours.map(id)), b = new Set(theirs.map(id));
  const miss = theirs.filter((n) => !a.has(id(n))), extra = ours.filter((n) => !b.has(id(n)));
  if (extra.length || (exact && miss.length)) throw new Error(`${what}: f1db and Jolpica disagree; only Jolpica: ${miss.join(", ")}; only f1db: ${extra.join(", ")}`);
}

// ── drivers ──────────────────────────────────────────────────────────────────
const show = (d) => d.name.replace("Carlos Sainz Jr.", "Carlos Sainz").replace(/,? Sr\.$/, " Sr.").replace(/, Jr\.$/, " Jr.");
// Other names fans use: the F1 Wiki's nickname list, and names in another order or length.
const MORE = {
  "Kimi Antonelli": ["Andrea Kimi Antonelli", "Kimmi Antonelli"], "Carlos Sainz": ["Carlos Sainz Jr", "Sainz Jr"], "Guanyu Zhou": ["Zhou Guanyu"], "Nelson Piquet Jr.": ["Nelsinho Piquet", "Nelson Piquet Junior"],
  "Sergio Pérez": ["Checo", "Checo Perez"], "Nico Hülkenberg": ["Hulk", "The Hulk"], "Kevin Magnussen": ["K-Mag"], "Kimi Räikkönen": ["The Iceman", "Iceman"], "Fernando Alonso": ["Nando", "El Plan"],
  "Giancarlo Fisichella": ["Fisi", "Fisico"], "David Coulthard": ["DC"], "Rubens Barrichello": ["Rubinho"], "Michael Schumacher": ["Schumi"], "Ralf Schumacher": ["Schumi Jr"], "Nick Heidfeld": ["Quick Nick"],
  "James Hunt": ["Hunt the Shunt"], "Jackie Stewart": ["The Flying Scot", "Jacky Stewart"], "Alain Prost": ["The Professor"], "Mika Häkkinen": ["The Flying Finn"], "Jack Brabham": ["Black Jack"], "Niki Lauda": ["The Rat", "Nikki Lauda"],
  "Sebastian Vettel": ["Seb"], "Daniel Ricciardo": ["The Honey Badger", "Honey Badger", "Danny Ric"], "Nino Farina": ["Giuseppe Farina"], "Juan Pablo Montoya": ["JPM"], "Mike Hailwood": ["Mike the Bike"],
  "Wolfgang von Trips": ["Taffy von Trips"], "Alex Zanardi": ["Alessandro Zanardi"], "Daniil Kvyat": ["The Torpedo", "Dany Kvyat"], "Ernesto Brambilla": ["Tino Brambilla"], "Emmanuel de Graffenried": ["Toulo de Graffenried"], "José Froilán González": ["Froilan Gonzalez", "Gonzalez"], "Nyck de Vries": ["Nick de Vries"], "Jean-Éric Vergne": ["JEV"], "JJ Lehto": ["Jyrki Järvilehto"],
  "Pedro de la Rosa": ["PDLR"], "Max Verstappen": ["Mad Max", "Max V"], "Lewis Hamilton": ["Louis Hamilton"], "Juan Manuel Fangio": ["Juan Fangio"], "Romain Grosjean": ["The Phoenix"], "Pastor Maldonado": ["Crashtor", "Crashtor Maldonado"], "Jacques Villeneuve": ["JV"], "Robert Kubica": ["Kubi"],
};
const fame = (d) => d.starts + d.wins * 20 + (d.last > 2005 ? 60 : 0);
/** Drivers as a list: best known first, surnames as short forms (a shared one goes to the best known). */
function driverList(source, method, pick, { atLeast, tiers = (l) => ({ "deep-cut": l }) }) {
  const all = Object.values(D).filter(pick).sort((a, b) => fame(b) - fame(a)), names = all.map(show), have = new Set(names.map(key)), aliases = {};
  if (names.length < atLeast) throw new Error(`${source}: only ${names.length} drivers`);
  const add = (a, n) => { if (a && key(a).length > 1 && !have.has(key(a))) have.add(key(a)), (aliases[a] = n); };
  all.forEach((d, i) => {
    const last = d.lastName.replace(/,? (Jr|Sr)\.$/, "");
    for (const a of [last, ...(MORE[names[i]] ?? [])]) add(a, names[i]);
    if (/^(de la|de|di|da|von|van der|van de|van|d')\s?/i.test(last)) add(last.replace(/^(de la|de|di|da|von|van der|van de|van|d')\s?/i, ""), names[i]); // "Resta"
  });
  // First names, as fans say them ("Fernando", "Keke", "Nyck"): one driver on the list only, never an everyday name ("James").
  const firsts = all.map((d) => key(d.name.split(" ")[0]));
  all.forEach((d, i) => { const f = d.name.split(" ")[0]; if (d.last >= 1980 && key(f).length > 3 && !isCommonWord(f) && firsts.filter((x) => x === key(f)).length === 1) add(f, names[i]); });
  return { source: `${DB.source}: ${source}`, method, tiers: tiers(names), aliases, shortForms: "nicknames" };
}
const raced = (d) => d.starts > 0;
const at = (...teams) => (d) => teams.some((t) => d.teams[t]);
/** Jolpica's drivers for a team also hold people who never started: they may only have more names than we do. */
async function teamDrivers(jolpicaTeams, pick) {
  const theirs = [];
  for (const t of jolpicaTeams) theirs.push(...(await jolpica(`constructors/${t}/drivers`, "DriverTable", "Drivers")).map(jName));
  agree(jolpicaTeams.join("+"), Object.values(D).filter(pick).map(show), theirs, { exact: false });
}
const finishers = async (pos) => (await jolpica(`results/${pos}`, "RaceTable", "Races")).flatMap((r) => r.Results.map((x) => ({ name: jName(x.Driver), race: r.raceName, year: +r.season })));

// ── teams, engines, tracks, cars ─────────────────────────────────────────────
const TEAM_MORE = {
  Lotus: ["Team Lotus", "Lotus F1", "Lotus F1 Team", "Lotus Racing", "Lotus Renault"], BRM: ["British Racing Motors"], BAR: ["British American Racing", "BAR Honda"], HRT: ["Hispania", "Hispania Racing", "HRT F1"], Brawn: ["Brawn GP"], ATS: ["Automobili Turismo e Sport"], "Toro Rosso": ["Scuderia Toro Rosso", "STR"],
  AlphaTauri: ["Scuderia AlphaTauri", "Alpha Tauri"], Virgin: ["Virgin Racing", "Marussia Virgin"], Manor: ["Manor Racing", "Manor Marussia"], Marussia: ["Marussia F1"], Caterham: ["Caterham F1"], Sauber: ["Kick Sauber", "Stake", "Stake F1", "Sauber F1"], "Racing Point": ["Racing Point Force India"], "Force India": ["Sahara Force India"], "Alfa Romeo": ["Alfa Romeo Racing", "Alfa"], Minardi: ["Minardi F1"], Jordan: ["Jordan Grand Prix", "Eddie Jordan Racing"], Jaguar: ["Jaguar Racing"], Stewart: ["Stewart Grand Prix"], Prost: ["Prost Grand Prix"], Toyota: ["Toyota Racing", "Panasonic Toyota Racing"], Honda: ["Honda Racing F1"], Renault: ["Renault F1"], Benetton: ["Benetton Formula", "Benneton", "Bennetton"], Spyker: ["Spyker F1"], Midland: ["Midland F1", "MF1"], "Super Aguri": ["Super Aguri F1"], Fittipaldi: ["Copersucar", "Fittipaldi Automotive"], "Kurtis Kraft": ["Kurtis"], "BMW Sauber": ["BMW"], Footwork: ["Footwork Arrows"], Wolf: ["Walter Wolf Racing"], Hill: ["Embassy Hill"], "Leyton House": ["Leyton House Racing"], Eagle: ["Anglo American Racers", "AAR"], Larrousse: ["Larrousse Lola"], Tyrrell: ["Tyrrell Racing", "Ken Tyrrell Racing"], Brabham: ["Brabham Racing Organisation"], Dallara: ["Scuderia Italia", "BMS Scuderia Italia"], "Andrea Moda": ["Andrea Moda Formula"], EuroBrun: ["Euro Brun"], Pacific: ["Pacific Grand Prix"], Forti: ["Forti Corse"], Lola: ["MasterCard Lola"],
};
const list = (source, method, names, more = {}, rest = {}) => {
  const have = new Map(names.map((n) => [key(n), n])), taken = new Set(have.keys()), aliases = {};
  for (const [n, al] of Object.entries(more)) for (const a of al) if (have.has(key(n)) && !taken.has(key(a))) taken.add(key(a)), (aliases[a] = have.get(key(n)));
  return { source, method, tiers: { "deep-cut": names }, aliases, shortForms: "nicknames", ...rest };
};
const wikiSeason = async (y) => (await wikitext(`${y} Formula One Season`, WIKI)).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "");
const LAST = Math.max(...Object.values(T).map((t) => t.last));

export default {
  async F1_CHAMPIONS() {
    const theirs = (await category("World Championship Winning Drivers", WIKI)).map((p) => p.name);
    const [now] = (await jolpica(`${LAST}/driverstandings/1`, "StandingsTable", "StandingsLists")).map((l) => jName(l.DriverStandings[0].Driver));
    agree("champions", Object.values(D).filter((d) => d.titles).map(show), [...theirs.map((n) => n.replace("Giuseppe Farina", "Nino Farina")), now]);
    return driverList("season standings, position 1", `Every World Drivers' Champion 1950-${LAST}, the same names as the F1 Wiki's champions category plus Jolpica's ${LAST} champion.`, (d) => d.titles, { atLeast: 36 });
  },
  async F1_ROOKIES() {
    return driverList("first Grand Prix start in 2019 or later", "Every driver whose first Grand Prix start was in 2019 or later. Practice-only drivers don't count.", (d) => raced(d) && +d.first.slice(0, 4) >= 2019, { atLeast: 23 });
  },
  async RED_BULL_F1_DRIVERS() {
    await teamDrivers(["red_bull"], at("red-bull"));
    return driverList("race results, Red Bull", "Every driver who started a Grand Prix for Red Bull (2005 on); all of them are in Jolpica's list for the team too.", at("red-bull"), { atLeast: 15 });
  },
  async RED_BULL_JUNIOR_DRIVERS() {
    const pick = at("toro-rosso", "alphatauri", "rb", "racing-bulls");
    await teamDrivers(["toro_rosso", "alphatauri", "rb"], pick);
    return driverList("race results, Toro Rosso + AlphaTauri + RB + Racing Bulls", "Every driver who started a Grand Prix for Red Bull's second team (2006 on), checked against Jolpica.", pick, { atLeast: 19 });
  },
  async FERRARI_F1_DRIVERS() {
    await teamDrivers(["ferrari"], at("ferrari"));
    return driverList("race results, Ferrari", "Every driver who started a championship Grand Prix in a Ferrari, private entries included; all of them are in Jolpica's list too.", at("ferrari"), { atLeast: 95 });
  },
  async ALONSO_TEAM_MATES() {
    return driverList("race results", "Every driver who started a Grand Prix for the same team as Fernando Alonso in the same race.", (d) => DB.alonsoTeamMates[Object.keys(D).find((k) => D[k] === d)], { atLeast: 14 });
  },
  async CANADIAN_GP_WINNERS() {
    const won = (d) => DB.canadaWinners[Object.keys(D).find((k) => D[k] === d)];
    agree("Canadian GP winners", Object.values(D).filter(won).map(show), (await finishers(1)).filter((r) => r.race === "Canadian Grand Prix").map((r) => r.name));
    return driverList("race results, Canadian Grand Prix", "Every winner of a championship Canadian Grand Prix, the same names as Jolpica's.", won, { atLeast: 34 });
  },
  async F1_WINNERS_NO_TITLE() {
    agree("race winners", Object.values(D).filter((d) => d.wins).map(show), (await finishers(1)).map((r) => r.name));
    return driverList("race results, position 1, minus the champions", "Every race winner who never won the title (as of December 2026), best known first. The same winners as Jolpica's; the Indy 500 counted 1950-60.", (d) => d.wins && !d.titles, { atLeast: 80 });
  },
  async F1_PODIUM_NO_WIN() {
    const top = [...(await finishers(1)), ...(await finishers(2)), ...(await finishers(3))].map((r) => r.name);
    agree("podium finishers", Object.values(D).filter((d) => d.podiums).map(show), top);
    return driverList("race results, positions 1-3", "Every driver with a podium finish and no win (as of December 2026), best known first. The same podium finishers as Jolpica's; the Indy 500 counted 1950-60.", (d) => d.podiums && !d.wins, { atLeast: 100 });
  },
  async F1_FAMILIES() {
    return driverList("family relationships of drivers", "Every driver who entered a Grand Prix and has a relative (in-laws included) who did too.", (d) => d.family, { atLeast: 60 });
  },
  async F1_GONE_TEAMS() {
    const NOW = new Set(Object.values(T).filter((t) => t.last === LAST).map((t) => t.name));
    const skip = /^(RB|Kick Sauber|Lotus Racing)$/; // renamed, or a second spelling of a team in the list
    const gone = Object.values(T).filter((t) => !NOW.has(t.name) && !skip.test(t.name)).sort((a, b) => b.starts + (b.last > 2000 ? 300 : 0) - a.starts - (a.last > 2000 ? 300 : 0));
    const theirs = new Set((await jolpica("constructors", "ConstructorTable", "Constructors")).map((c) => key(c.name).replace(/f1team$|racing$|^team/g, "")));
    const known = gone.filter((t) => theirs.has(key(t.name))).length;
    if (known < 120) throw new Error(`only ${known} of ${gone.length} teams are in Jolpica`);
    // One-off and Indy 500-only names (Hall, Moore, Adams) count typed exactly, so they can't catch typos.
    for (const t of gone) if (t.starts >= 10) for (const f of ["F1", "F1 Team", "GP", "Racing"]) (TEAM_MORE[t.name] ??= []).push(`${t.name} ${f}`);
    const big = [...new Set(gone.filter((t) => t.gp && t.starts >= 10).map((t) => t.name))], small = [...new Set(gone.map((t) => t.name))].filter((n) => !big.includes(n));
    return list(`${DB.source}: constructors in race results, minus the ${LAST} grid`, `Every constructor that entered a race and isn't on the ${LAST} grid; ${known} of ${gone.length} have the same name in Jolpica. Fewer than 10 starts or Indy 500 only: exact names.`, big, TEAM_MORE, { exact: small });
  },
  async F1_ENGINES() {
    const more = { "Honda RBPT": ["Honda Red Bull Powertrains"], RBPT: ["Red Bull Powertrains"], "Red Bull Ford": ["Red Bull Ford Powertrains", "RBPT Ford", "Ford Red Bull"], Climax: ["Coventry Climax"], "Mugen-Honda": ["Mugen"], Mercedes: ["Mercedes-Benz", "Mercedes AMG", "Mercedes AMG HPP"], Ford: ["Ford Cosworth", "Cosworth DFV"], BRM: ["British Racing Motors"], Offenhauser: ["Offy"], ATS: ["Automobili Turismo e Sport"], TAG: ["TAG Porsche", "Techniques d'Avant Garde"], Lamborghini: ["Lambo"], "Alfa Romeo": ["Alfa"], "BWT Mercedes": ["BWT"], "Mugen Honda": ["Mugen"] };
    return list(`${DB.source}: engine manufacturers in race results`, "Every engine badge that entered a championship race, 1950 on.", Object.values(E).sort((a, b) => b.starts - a.starts).map((e) => e.name), more);
  },
  async F1_OLD_TRACKS() {
    const old = Object.values(C).filter((c) => c.last < 2019).sort((a, b) => b.last - a.last);
    const theirs = (await jolpica("circuits", "CircuitTable", "Circuits")).length;
    if (theirs < Object.keys(C).length) throw new Error(`Jolpica has ${theirs} circuits, f1db ${Object.keys(C).length}`);
    const NAMES = { "Juan y Oscar Gálvez": "Buenos Aires", "Nelson Piquet": "Jacarepaguá", Korea: "Korea International Circuit", Buddh: "Buddh International Circuit", Indianapolis: "Indianapolis Motor Speedway", Bugatti: "Bugatti Circuit", Valencia: "Valencia Street Circuit", Adelaide: "Adelaide Street Circuit", Phoenix: "Phoenix Street Circuit", Detroit: "Detroit Street Circuit", "Fair Park": "Fair Park, Dallas", Aida: "Okayama International Circuit", Boavista: "Boavista, Porto", Charade: "Charade Circuit", Monsanto: "Monsanto Park", "Prince George": "Prince George Circuit", Fuji: "Fuji Speedway" };
    const name = (c) => NAMES[c.name] ?? c.name, uses = {};
    for (const c of old) uses[c.place] = (uses[c.place] ?? 0) + 1;
    const extra = { "Korea International Circuit": ["Korea", "Yeongam", "Mokpo"], "Buddh International Circuit": ["Buddh", "India", "Noida", "New Delhi", "Delhi"], "Indianapolis Motor Speedway": ["Indy", "Indianapolis", "The Brickyard"], "Magny-Cours": ["Magny Cours", "Nevers"], "Buenos Aires": ["Argentina"], Jacarepaguá: ["Rio de Janeiro", "Rio", "Autódromo Nelson Piquet"], "Brands Hatch": ["Brands"], "Okayama International Circuit": ["TI Aida", "Okayama", "TI Circuit", "Aida", "TI Circuit Aida"], "Valencia Street Circuit": ["Valencia"], "Adelaide Street Circuit": ["Adelaide"], "Caesars Palace": ["Caesar's Palace", "Las Vegas Caesars Palace"], "Mont-Tremblant": ["Saint-Jovite", "St Jovite", "Tremblant"], Mosport: ["Mosport Park", "Bowmanville", "Canadian Tire Motorsport Park"], "Fair Park, Dallas": ["Dallas", "Fair Park"], "Boavista, Porto": ["Porto", "Boavista", "Oporto"], "Charade Circuit": ["Charade", "Clermont-Ferrand"], "Bugatti Circuit": ["Le Mans", "Bugatti"], "Monsanto Park": ["Monsanto", "Lisbon"], "Prince George Circuit": ["East London", "Prince George"], "Donington Park": ["Donington"], Kyalami: ["South Africa"], "Dijon-Prenois": ["Dijon"], "Nivelles-Baulers": ["Nivelles"], Montjuïc: ["Montjuic Park"], "Reims-Gueux": ["Reims"], "Rouen-Les-Essarts": ["Rouen"], "Ain-Diab": ["Casablanca", "Morocco"], AVUS: ["Berlin"], Bremgarten: ["Bern", "Berne"], "Anderstorp Raceway": ["Anderstorp", "Scandinavian Raceway"], Jerez: ["Jerez de la Frontera"], "Phoenix Street Circuit": ["Phoenix"], "Detroit Street Circuit": ["Detroit"], "Fuji Speedway": ["Fuji", "Mount Fuji"], Zeltweg: ["Zeltweg Airfield"], "Watkins Glen": ["The Glen", "Watkins"], Zolder: ["Heusden-Zolder"] };
    const more = Object.fromEntries(old.map((c) => [name(c), [c.fullName, c.name, ...(extra[name(c)] ?? []), ...(uses[c.place] === 1 && c.place !== "Las Vegas" && c.place !== "Madrid" ? [c.place] : [])]]));
    return list(`${DB.source}: circuits of every race, minus the tracks raced since 2019`, `Every track that held a championship race before 2019 and none since, most recent first.`, old.map(name), more);
  },
  async F1_HOST_COUNTRIES() {
    const by = {};
    for (const c of Object.values(C)) by[c.country] = (by[c.country] ?? 0) + c.races;
    const theirs = new Set((await jolpica("circuits", "CircuitTable", "Circuits")).map((c) => key(c.Location.country)));
    const J2 = { unitedkingdom: "uk", unitedstatesofamerica: "usa", southkorea: "korea", unitedarabemirates: "uae" };
    const off = Object.keys(by).filter((n) => !theirs.has(key(n)) && !theirs.has(J2[key(n)]) && !(n === "United States of America" && theirs.has("unitedstates")));
    if (off.length) throw new Error(`not in Jolpica: ${off.join(", ")} (${[...theirs].join(", ")})`);
    const more = { "United Kingdom": ["UK", "Britain", "Great Britain", "England"], "United States": ["USA", "US", "America", "United States of America"], "United Arab Emirates": ["UAE", "Emirates", "Abu Dhabi"], Netherlands: ["Holland"], "South Korea": ["Korea"], Turkey: ["Türkiye"] };
    return list(`${DB.source}: the country of every race's circuit`, `Every country a championship race was held in, 1950-${LAST}, most races first; Jolpica's circuits agree.`, Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n]) => n.replace(" of America", "").replace("Türkiye", "Turkey")), more);
  },
  async F1_CARS() {
    const cars = Object.values(DB.cars), aliases = {}, taken = new Set();
    for (const c of cars) {
      if (c.name === "CA01") (c.name = "MAC-26"), (c.fullName = c.fullName.replace("CA01", "MAC-26")); // f1db's working name for the 2026 Cadillac
      const short = c.name.replace(/^F1 /, ""), team = c.fullName.replace(c.name, "").replace(/ EQ.*/, "").trim(); // "W11", "Mercedes"
      c.show = `${team} ${short}`;
      const forms = [short, c.name, c.fullName, `${team} ${c.name}`, short.replace(/ 0/, "0"), short.replace(/ 0/, " ")];
      if (/^W\d/.test(short)) forms.push(`${short} EQ Performance`, `${short} EQ Power`, `${short} EQ Power+`, `F1 ${short} EQ Performance`, `${team} F1 ${short} EQ Performance`, `${team} ${short} EQ Performance`);
      if (/^VCARB/.test(short)) forms.push(`Racing Bulls ${short}`, `RB ${short}`, `Visa Cash App RB ${short}`);
      if (/^C4[4-6]/.test(short)) forms.push(`Sauber ${short}`, `Stake ${short}`);
      if (short === "SF1000") forms.push("SF 1000");
      if (/^R\.S\./.test(short)) forms.push(short.replace(/\./g, ""));
      for (const f of forms) if (!taken.has(key(f)) && key(f) !== key(c.show)) taken.add(key(f)), (aliases[f] = c.show);
    }
    // The F1 Wiki's season pages list the cars too.
    const pages = {};
    for (const y of new Set(cars.map((c) => c.year))) pages[y] = key(await wikiSeason(y));
    const missing = cars.filter((c) => !pages[c.year].includes(key(c.name.replace(/^F1 /, ""))));
    if (missing.length > 6) throw new Error(`cars not on the F1 Wiki: ${missing.map((c) => c.show).join(", ")}`);
    return { source: `${DB.source}: chassis of every entrant 2019-${LAST}`, method: `Every car raced since 2019, checked against the F1 Wiki's season pages (${cars.length - missing.length} of ${cars.length} are named there).`, tiers: { "deep-cut": cars.map((c) => c.show) }, aliases, shortForms: "nicknames" };
  },
};
/** For checks: entrant names per season from the F1 Wiki. */
export async function entrantNames(y) {
  return [...(await wikiSeason(y)).matchAll(/\|\s*team\s*=\s*(.*)/g)].map((m) => m[1].replace(/\{\{[^}]*\}\}/g, "").replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1").trim());
}
