// F1 lane: lists from Jolpica (api.jolpi.ca, the Ergast F1 database), the purpose-built F1 source: every classified
// row of every Grand Prix since 1950, checked against Wikipedia's lists (docs in drafts/f1.report.md). Eras: 2019 on (the
// Drive to Survive years) for most prompts, all-time where everybody knows a head (champions, Ferrari drivers).
import { F1_YEARS, category, clean, coreName, get, isCommonWord, key, noParen, redirectsOf, sparql, wikiRedirects, wikitext } from "../lib.mjs";

const J = "https://api.jolpi.ca/ergast/f1", EN = "https://en.wikipedia.org/w";
const SINCE = F1_YEARS()[0];

/** get(), but asked again when Jolpica leaves a request hanging (it does, now and then; get() has no time limit). */
async function ask(url, tries = 5) {
  for (let i = 1; ; i++) {
    const r = await Promise.race([get(url), new Promise((done) => setTimeout(done, 20_000, null).unref())]);
    if (r) return r;
    if (i === tries) throw new Error(`No answer: ${url}`);
  }
}
/** Every row of a Jolpica endpoint, paged 100 at a time. Races split over two pages are merged back together. */
export async function jolpica(path, table = "RaceTable", rows = "Races") {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const d = (await ask(`${J}/${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`)).MRData;
    for (const r of d[table][rows]) {
      const prev = out.at(-1);
      if (rows === "Races" && prev && prev.season === r.season && prev.round === r.round) {
        for (const k of ["Results", "QualifyingResults", "SprintResults", "PitStops", "Laps"]) if (r[k]) prev[k] = [...(prev[k] ?? []), ...r[k]];
      } else out.push(r);
    }
    if (offset + 100 >= Number(d.total)) return out;
  }
}

const once = (fn) => { let p; return () => (p ??= fn()); };
/** Every Grand Prix ever with its results, oldest first (sprints aren't in it). About 330 requests, one at a time (bursts get
 *  429s), season by season: paging the whole table at once hangs past row ~14,000. */
const races = once(async () => {
  const out = [];
  for (let y = 1950; y <= new Date().getFullYear(); y++) out.push(...(await jolpica(`${y}/results/`)));
  return out;
});
const NOT_IN = /did not (pre)?-?qualify|did not start|withdr|excluded before/i; // entered, never raced
/** One row per driver per race he started: { y, r, race, id, name, page, country, team, pos, status, fl }. */
const starts = once(async () => (await races()).flatMap((r) => r.Results.filter((x) => !NOT_IN.test(x.status)).map((x) => ({
  y: Number(r.season), r: Number(r.round), race: r.raceName, id: x.Driver.driverId, name: `${x.Driver.givenName} ${x.Driver.familyName}`, last: x.Driver.familyName,
  page: decodeURIComponent((x.Driver.url ?? "").split("/wiki/")[1] ?? "").replace(/_/g, " "), nat: x.Driver.nationality,
  team: x.Constructor.constructorId, teamName: x.Constructor.name, pos: Number(x.position), text: x.positionText, status: x.status, grid: Number(x.grid), fl: x.FastestLap?.rank === "1",
}))));

/** F1 drivers on Wikidata: Wikipedia title → { n: sitelinks, a: also-known-as names }. */
const fame = once(async () => {
  const m = new Map();
  for (const x of await sparql(`SELECT ?item ?t ?n ?alt WHERE { ?item wdt:P106 wd:Q10841764; wikibase:sitelinks ?n. ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t. OPTIONAL { ?item skos:altLabel ?alt. FILTER(LANG(?alt) IN ("en","mul")) } }`)) {
    const e = m.get(x.t) ?? m.set(x.t, { n: Number(x.n), a: [] }).get(x.t);
    if (x.alt) e.a.push(x.alt.replace(/^.*[“"](\w+)[”"].*$/, "$1")); // Sergio "Checo" Pérez → Checo
  }
  return m;
});
const JUNK = /\d|\b(F1|Formula|car|crash|accident|death|racing|driver|team|page|talk|grand prix|incident|foundation|girlfriend|wife|helmet|number|career|museum|kart)\b/i;

/** Drivers → a list file's body, best known first (Wikidata sitelinks, or `score`). A shared surname goes to the best known. */
async function drivers(rows, source, { score, extra = [], shortForms = "surnames" } = {}) {
  const f = await fame(), by = new Map();
  for (const r of rows) if (!by.has(r.id)) by.set(r.id, { name: r.name, last: r.last, page: r.page, score: score?.get(r.id) ?? 0 });
  const have = new Set([...by.values()].flatMap((e) => [key(e.page), key(e.name)]));
  for (const { title, name } of extra) if (!have.has(key(title)) && !have.has(key(name))) by.set(title, { name, last: name.split(" ").slice(1).join(" "), page: title, score: 0 });
  const list = [...by.values()].sort((a, b) => b.score - a.score || (f.get(b.page)?.n ?? 0) - (f.get(a.page)?.n ?? 0));
  const names = new Set(list.map((e) => key(e.name))), owner = new Map();
  const want = new Map(list.map((e) => [e.page, e]));
  const redirects = Object.entries(Object.fromEntries((await redirectsOf([...want.keys()].filter(Boolean), EN)).filter(([a]) => !JUNK.test(a))));
  const add = (a, e, shared) => {
    const k = key(a);
    if (k.length < 3 || names.has(k) || a.length > 32 || a.includes(",")) return;
    if (!owner.has(k)) owner.set(k, { a, e }); // the list is sorted: the best known has first claim to a surname
    else if (!shared && owner.get(k)?.e !== e) owner.set(k, null);
  };
  for (const e of list) for (const a of new Set([e.last, e.last.split(/[ -]/).at(-1), noParen(e.page).replace(/ Jr\.$/, ""), noParen(e.page)])) if (a.length > 2) add(a, e, true);
  for (const e of list) for (const a of f.get(e.page)?.a ?? []) if (!JUNK.test(a)) add(a, e);
  for (const [a, page] of redirects) if (want.has(page)) add(noParen(a), want.get(page));
  return { source, tiers: { schooler: list.map((e) => e.name) }, shortForms, aliases: Object.fromEntries([...owner.values()].filter(Boolean).map(({ a, e }) => [a, e.name])),
    method: score ? "Ordered by the count in the source, then Wikidata sitelinks." : "Ordered by Wikidata sitelinks (how many wikis cover the driver)." };
}
const count = (rows) => rows.reduce((m, r) => m.set(r.id, (m.get(r.id) ?? 0) + 1), new Map());
const recent = async () => (await starts()).filter((r) => r.y >= SINCE);
/** Everyone who drove the same team's car as `ids` in the same Grand Prix. */
async function teammates(...ids) {
  const all = await starts(), at = new Set(all.filter((r) => ids.includes(r.id)).map((r) => `${r.y}/${r.r}/${r.team}`));
  return all.filter((r) => !ids.includes(r.id) && at.has(`${r.y}/${r.r}/${r.team}`));
}
const wins = async () => (await starts()).filter((r) => r.pos === 1);
/** All-time drivers of a team: everyone who started for it, plus Wikipedia's category (it files the same people). */
const team = (ids, label, cats) => async () => {
  const rows = (await starts()).filter((r) => ids.includes(r.team));
  const extra = (await Promise.all(cats.map((c) => category(`${c} Formula One drivers`, EN)))).flat();
  return drivers(rows, `Jolpica F1 API: everyone who started a Grand Prix for ${label}, 1950-${new Date().getFullYear()} + Wikipedia's driver categories (${cats.join(", ")})`, { extra });
};

// ── cars ─────────────────────────────────────────────────────────────────────
/** Chassis column of every season's entries table since 2019 ("RB16B", "SF-23") → { name, team }. */
async function cars() {
  const out = new Map();
  for (const y of F1_YEARS()) {
    const w = (await wikitext(`${y} Formula One World Championship`, EN)).replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "");
    const t = w.slice(w.search(/rowspan="?2"?\s*\|\s*Entrant/)), n0 = out.size;
    for (const row of t.slice(0, t.indexOf("\n|}")).split("\n|-").slice(1)) {
      const lines = row.trim().split("\n").filter((l) => /^[|!]/.test(l));
      const con = lines[1]?.match(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/), label = (con?.[2] ?? con?.[1] ?? "").replace(/ Racing$/, "").trim();
      for (const m of (lines[2] ?? "").matchAll(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g)) if (!/^(File|Image):/.test(m[1])) {
        const name = clean(m[2] ?? m[1]);
        if (!out.has(name)) out.set(name, { name, page: m[1].split("#")[0], team: label, y });
      }
    }
    if (out.size - n0 < 8) throw new Error(`${y}: only ${out.size - n0} new cars parsed`);
  }
  return [...out.values()];
}

// ── corners ──────────────────────────────────────────────────────────────────
// Named corners and straights at nine tracks: [name, ...other names | "=short form"]. Every name must be on the track's
// OpenStreetMap ways (Overpass) or in one of its Wikipedia articles, else the build stops; only "=" short forms (an English word order, no
// "Curva") are typed by hand.
const CORNERS = {
  monaco: { at: [43.7347, 7.42056], wiki: ["en:Circuit de Monaco", "fr:Circuit de Monaco", "de:Circuit de Monaco", "it:Circuito di Monte Carlo"], names: [
    ["Sainte-Dévote", "Sainte Dévote", "=Saint Devote", "=St Devote", "=Ste Devote"], ["Beau Rivage"], ["Massenet"], ["Casino Square", "Casino", "=Casino corner", "=Place du Casino"],
    ["Mirabeau", "Mirabeau Haute", "=Mirabeau Upper"], ["Mirabeau Bas", "=Lower Mirabeau", "=Mirabeau Lower"], ["Fairmont Hairpin", "Grand Hotel Hairpin", "Station Hairpin", "Loews Hairpin", "Loews", "Fairmont", "Grand Hotel", "=Monaco hairpin", "=Hotel hairpin", "=Hairpin"],
    ["Portier"], ["Tunnel", "=Monaco tunnel", "=The Tunnel"], ["Nouvelle Chicane", "=Harbour Chicane", "=Monaco chicane"], ["Tabac"], ["Louis Chiron"], ["Piscine", "=Swimming Pool", "=Swimming Pool chicane"], ["La Rascasse", "Rascasse"],
    ["Antony Noghès", "Anthony Noghes", "=Noghes"], ["Gasometer", "Gasometro"]] },
  silverstone: { at: [52.0786, -1.01694], wiki: ["en:Silverstone Circuit"], names: [
    ["Abbey"], ["Farm Curve", "Farm"], ["Village"], ["The Loop"], ["Aintree"], ["Wellington Straight", "=Wellington"], ["Brooklands"], ["Luffield"], ["Woodcote"], ["Copse", "=Copse Corner"], ["Maggotts", "Maggots"], ["Becketts", "=Beckett"],
    ["Chapel Curve", "Chapel"], ["Hangar Straight", "=Hangar"], ["Stowe"], ["Vale"], ["Club"], ["Hamilton Straight"], ["National Pit Straight", "Old Pit Straight", "=National Straight"], ["Bridge"], ["Priory"], ["Ireland"]] },
  spa: { at: [50.4372, 5.97139], wiki: ["en:Circuit de Spa-Francorchamps", "de:Circuit de Spa-Francorchamps", "it:Circuito di Spa-Francorchamps", "fr:Circuit de Spa-Francorchamps"], names: [
    ["La Source"], ["Eau Rouge"], ["Raidillon", "Raidillon de l'Eau Rouge"], ["Kemmel", "=Kemmel Straight"], ["Les Combes"], ["Malmedy"], ["Bruxelles", "=Rivage", "=Brussels"], ["Speaker's Corner"], ["Pouhon", "Double Gauche"], ["Fagnes", "=Pif-Paf"], ["Campus"], ["Stavelot"],
    ["Courbe Paul Frère", "=Paul Frere", "=Curve Paul Frere"], ["Blanchimont"], ["Bus Stop", "=Bus Stop Chicane"], ["Jacky Ickx"], ["Masta Kink", "Masta", "=Masta Straight"], ["Hollowell"], ["Burnenville"]] },
  monza: { at: [45.6156, 9.28111], wiki: ["en:Monza Circuit", "it:Autodromo nazionale di Monza"], names: [
    ["Variante del Rettifilo", "Rettifilo", "=Prima Variante"], ["Curva Grande", "Curva Biassono", "=Biassono"], ["Variante della Roggia", "Roggia", "=Seconda Variante"], ["Lesmo", "Curva di Lesmo", "Lesmo 1", "Lesmo 2", "Lesmos"], ["Serraglio", "Curva del Serraglio"],
    ["Variante Ascari", "Ascari", "=Ascari Chicane", "Vialone", "Curva Vialone"], ["Parabolica", "Curva Parabolica", "Curva Alboreto", "Alboreto"], ["Sopraelevata", "Sopraelevata Nord", "Sopraelevata Sud", "=Monza banking", "=The Banking"]] },
  suzuka: { at: [34.8431, 136.541], wiki: ["en:Suzuka International Racing Course", "it:Circuito di Suzuka"], names: [
    ["S Curves", "'S' Curves", "Esses", "Snake", "=S Curve", "=Snake Curves", "=Suzuka Esses"], ["Gyaku Curve", "=Gyaku Bank", "=Reverse Bank", "=Anti-Banked Curve"], ["Dunlop", "Dunlop Curve", "NIPPO Corner"], ["Degner", "Degner Curve", "Degner Curve 1", "Degner Curve 2", "=Degners", "=Degner 1", "=Degner 2"],
    ["Suzuka Hairpin=", "NISSIN Brake Hairpin"], ["200R"], ["Spoon", "Spoon Curve"], ["130R", "=130 R"], ["Casio Triangle", "Casio Chicane", "Hitachi Automotive Systems Chicane", "Hitachi Astemo Chicane", "=Casio"], ["West straight"]] },
  interlagos: { at: [-23.7036, -46.6997], wiki: ["en:Interlagos Circuit"], names: [
    ["Senna S", "S do Senna", "Senna 'S'", "=Senna Esses"], ["Curva do Sol"], ["Reta Oposta"], ["Descida do Lago"], ["Ferradura"], ["Laranjinha", "Curva do Laranjinha"], ["Pinheirinho"], ["Bico de Pato"], ["Mergulho"], ["Junção"], ["Café"], ["Subida dos Boxes"], ["Arquibancadas"], ["Tribunas"]] },
  imola: { at: [44.3439, 11.7167], wiki: ["en:Imola Circuit", "it:Autodromo Enzo e Dino Ferrari"], names: [
    ["Tamburello", "Variante Tamburello"], ["Villeneuve", "Variante Villeneuve"], ["Tosa"], ["Piratella"], ["Acque Minerali", "Acqua Minerali"], ["Variante Alta", "Curva Gresini", "Gresini"], ["Rivazza"], ["Variante Bassa"]] },
  zandvoort: { at: [52.3888, 4.54092], wiki: ["en:Circuit Zandvoort", "nl:Circuit Zandvoort"], names: [
    ["Tarzan", "Tarzanbocht", "Tarzan corner", "Hoek van Tarzan"], ["Gerlach", "Gerlachbocht"], ["Hugenholtz", "Hugenholtzbocht"], ["Hunserug"], ["Slotemaker", "Slotemakerbocht", "Rob Slotemaker"], ["Scheivlak"], ["Masters", "Mastersbocht", "Masters corner", "Marlborobocht"], ["Hans Ernst", "Hans Ernst chicane", "Ernstbocht"],
    ["Luyendyk", "Arie Luyendyk", "Luyendykbocht", "Arie Luyendijkbocht", "Bos Uit"]] },
  montreal: { at: [45.5, -73.5228], wiki: ["en:Circuit Gilles Villeneuve", "fr:Circuit Gilles-Villeneuve", "de:Circuit Gilles-Villeneuve"], names: [["Wall of Champions", "Quebec Wall", "Mur du Québec"], ["L'Épingle", "L'Epingle", "=Montreal hairpin", "=Epingle"], ["Pont de la Concorde", "Concorde"]] },
};
async function corners() {
  const tiers = { "deep-cut": [] }, aliases = {}, missing = [];
  for (const [track, { at: [lat, lon], wiki, names }] of Object.entries(CORNERS)) {
    const q = `[out:json][timeout:60];(nwr[name][highway=raceway](around:3500,${lat},${lon});node[name][sport~"motor"](around:3500,${lat},${lon});node[name][~"^(corner|turn|raceway|hazard|motor_racing)"~"."](around:3500,${lat},${lon}););out tags;`;
    let text = (await get(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`)).elements.map((e) => Object.values(e.tags).join(" ; ")).join(" ; ");
    for (const w of wiki) text += (await wikitext(w.slice(3), `https://${w.slice(0, 2)}.wikipedia.org/w`)).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
    const flat = key(text);
    for (const [name, ...more] of names) {
      for (const n of [name, ...more]) if (!/^=|=$/.test(n) && !flat.includes(key(n))) missing.push(`${track}: ${n}`);
      tiers["deep-cut"].push(name.replace(/=$/, ""));
      for (const a of more) aliases[a.replace(/^=/, "")] = name.replace(/=$/, "");
    }
  }
  if (missing.length) throw new Error(`not in any source: ${missing.join(", ")}`);
  return { source: "OpenStreetMap raceway names (Overpass) + each circuit's Wikipedia articles: named corners and straights at Monaco, Silverstone, Spa, Monza, Suzuka, Interlagos, Imola, Zandvoort and Montreal", tiers, aliases, shortForms: "nicknames", method: "Unranked: the famous ones are hand-picked in the prompt." };
}

export { cars, drivers, races, starts, fame, count, teammates };

const COUNTRY = { UK: "United Kingdom", USA: "United States", UAE: "United Arab Emirates", Korea: "South Korea" };
const COUNTRY_AKA = { "United Kingdom": ["UK", "Britain", "Great Britain", "England"], "United States": ["USA", "US", "America", "United States of America", "The States"], "United Arab Emirates": ["UAE", "Abu Dhabi", "Emirates"],
  "South Korea": ["Korea", "Republic of Korea"], Netherlands: ["Holland", "The Netherlands"], "Saudi Arabia": ["Saudi", "KSA"], Turkey: ["Türkiye"], Russia: ["Russian Federation"] };

export default {
  F1_CORNERS: corners,
  async F1_PODIUMS() {
    const rows = (await recent()).filter((r) => r.pos <= 3);
    return drivers(rows, `Jolpica F1 API: every Grand Prix podium since ${SINCE}, most podiums first`, { score: count(rows), shortForms: "nicknames" });
  },
  async F1_CHAMPIONS() {
    const ids = new Set();
    for (const s of await jolpica("driverStandings/1/", "StandingsTable", "StandingsLists")) if (Number(s.season) <= new Date().getFullYear()) ids.add(s.DriverStandings[0].Driver.driverId);
    return drivers((await starts()).filter((r) => ids.has(r.id)), `Jolpica F1 API: the driver at the top of every season's final standings, 1950-${new Date().getFullYear()}`);
  },
  async F1_ONE_WIN() {
    const w = await wins(), c = count(w);
    return drivers(w.filter((r) => c.get(r.id) === 1), "Jolpica F1 API: drivers with exactly one Grand Prix win (1950-2026, Indianapolis 500s of the 1950s in, as in F1's own records)");
  },
  async F1_WINNERS_BEFORE_2019() {
    return drivers((await wins()).filter((r) => r.y < SINCE), `Jolpica F1 API: every Grand Prix winner, 1950-${SINCE - 1}`);
  },
  async F1_NEVER_WON() {
    const winners = new Set((await wins()).map((r) => r.id)), rows = (await recent()).filter((r) => !winners.has(r.id));
    return drivers(rows, `Jolpica F1 API: everyone who started a Grand Prix since ${SINCE} and has never won one, most starts first`, { score: count(rows), shortForms: "nicknames" });
  },
  async F1_ROOKIES() {
    const all = await starts(), first = new Map();
    for (const r of all) if (!first.has(r.id)) first.set(r.id, r.y);
    const rows = all.filter((r) => first.get(r.id) >= SINCE);
    return drivers(rows, `Jolpica F1 API: everyone whose first Grand Prix start was in ${SINCE} or later, most starts first`, { score: count(rows), shortForms: "nicknames" });
  },
  async F1_FASTEST_LAPS() {
    const rows = (await recent()).filter((r) => r.fl);
    return drivers(rows, `Jolpica F1 API: the fastest lap of every Grand Prix since ${SINCE}, most first`, { score: count(rows), shortForms: "nicknames" });
  },
  async F1_DISQUALIFIED() {
    const rows = (await recent()).filter((r) => /disqualified/i.test(r.status) || r.text === "D");
    return drivers(rows, `Jolpica F1 API: everyone disqualified from a Grand Prix since ${SINCE}`, { score: count(rows), shortForms: "nicknames" });
  },
  F1_FERRARI_DRIVERS: team(["ferrari"], "Ferrari", ["Ferrari"]),
  F1_MCLAREN_DRIVERS: team(["mclaren", "mclaren-alfa_romeo", "mclaren-brm", "mclaren-ford", "mclaren-seren"], "McLaren", ["McLaren"]),
  F1_WILLIAMS_DRIVERS: team(["williams"], "Williams", ["Williams"]),
  F1_RED_BULL_FAMILY: team(["red_bull", "toro_rosso", "alphatauri", "rb"], "Red Bull, Toro Rosso, AlphaTauri or Racing Bulls", ["Red Bull", "Toro Rosso", "AlphaTauri", "Racing Bulls"]),
  async F1_ALONSO_TEAMMATES() {
    return drivers(await teammates("alonso"), "Jolpica F1 API: everyone who drove for Fernando Alonso's team in the same Grand Prix as him, 2001-2026", { shortForms: "nicknames" });
  },
  async F1_HULKENBERG_TEAMMATES() {
    return drivers(await teammates("hulkenberg"), "Jolpica F1 API: everyone who drove for Nico Hülkenberg's team in the same Grand Prix as him, 2010-2026", { shortForms: "nicknames" });
  },
  async F1_HAMILTON_VERSTAPPEN_TEAMMATES() {
    return drivers(await teammates("hamilton", "max_verstappen"), "Jolpica F1 API: everyone who drove for Lewis Hamilton's or Max Verstappen's team in the same Grand Prix, 2007-2026", { shortForms: "nicknames" });
  },
  async F1_HOST_COUNTRIES() {
    const n = new Map(), aliases = {};
    for (const r of await races()) { const c = COUNTRY[r.Circuit.Location.country] ?? r.Circuit.Location.country; n.set(c, (n.get(c) ?? 0) + 1); }
    for (const c of n.keys()) for (const a of COUNTRY_AKA[c] ?? []) aliases[a] = c;
    return { source: "Jolpica F1 API: the country of every World Championship race, 1950-2026, most races first", tiers: { schooler: [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c) }, aliases, shortForms: "nicknames" };
  },
  async F1_DROPPED_CIRCUITS() {
    const all = await races(), last = all.at(-1).season, now = new Set(all.filter((r) => r.season === last).map((r) => r.Circuit.circuitId)), m = new Map();
    for (const r of all) if (!now.has(r.Circuit.circuitId)) { const e = m.get(r.Circuit.circuitId) ?? m.set(r.Circuit.circuitId, { ...r.Circuit, n: 0 }).get(r.Circuit.circuitId); e.n++; e.last = r.season; }
    const list = [...m.values()].sort((a, b) => b.n - a.n), aliases = {}, name = new Map(list.map((c) => [decodeURIComponent(c.url.split("/wiki/")[1]).replace(/_/g, " "), c.circuitName]));
    const city = new Map(); for (const c of list) city.set(c.Location.locality, (city.get(c.Location.locality) ?? 0) + 1);
    for (const c of list) for (const a of [...(city.get(c.Location.locality) === 1 ? [c.Location.locality] : []), ...coreName(c.circuitName).filter((x) => !isCommonWord(x))]) if (a && a !== c.circuitName) aliases[a] ??= c.circuitName;
    for (const [from, to] of Object.entries(await wikiRedirects([...name.keys()], EN, /corner|straight|chicane|courbe|grand prix|karting|\d{4}/i))) if (name.has(to) && !aliases[from]) aliases[from] = name.get(to);
    return { source: `Jolpica F1 API: every circuit that has held a World Championship race but not in ${last}, most races first`, tiers: { schooler: list.map((c) => c.circuitName) }, aliases, shortForms: "nicknames" };
  },
};
