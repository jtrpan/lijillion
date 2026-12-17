// Movies and TV from the IMDb datasets (download once; IMDB_DIR=/some/dir reuses a download).
// IMDb familiarity = number of IMDb votes (the way Krillion ranks films); everything else = Wikidata sitelinks
// or the source's own counts. Hand answers in prompts.ts still win over every list here.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { execFileSync } from "node:child_process";
import { CACHE, byQuantile, fetched, isCommonWord, sparql } from "../lib.mjs";
// The matcher's own comparison key ("The Avengers" = "Avengers", "Seven" = "7"), so dedupe agrees with the game.
import { key } from "../../src/lib/match.ts";

// ── IMDb non-commercial datasets (https://datasets.imdbws.com, personal non-commercial use) ──────────────────
// The files are big (title.basics ≈ 230 MB), so they're downloaded once with curl, never through get().
// IMDB_DIR=/some/dir reuses an existing download.
const IMDB_DIR = process.env.IMDB_DIR ?? new URL("imdb/", CACHE).pathname;
function imdbFile(name) {
  const file = `${IMDB_DIR.replace(/\/$/, "")}/${name}.tsv.gz`;
  const url = `https://datasets.imdbws.com/${name}.tsv.gz`;
  if (!existsSync(file)) {
    mkdirSync(IMDB_DIR, { recursive: true });
    execFileSync("curl", ["-sSfL", "-o", file, url]);
  }
  fetched.push(url);
  return file;
}
async function* tsv(file) {
  const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  let head = true;
  for await (const line of rl) {
    if (head) { head = false; continue; }
    yield line.split("\t");
  }
}
const N = (v) => (v === "\\N" ? null : v);
let TITLES;
/** Every IMDb title (not episodes or games) with 20+ votes: { id, type, title, original, year, end, runtime, genres, votes }. Cached as JSON. */
async function imdbTitles() {
  if (TITLES) return TITLES;
  const basics = imdbFile("title.basics"), ratings = imdbFile("title.ratings");
  const cache = `${IMDB_DIR.replace(/\/$/, "")}/titles-20.json`;
  if (existsSync(cache) && statSync(cache).mtimeMs > Math.max(statSync(basics).mtimeMs, statSync(ratings).mtimeMs))
    return (TITLES = JSON.parse(readFileSync(cache, "utf8")));
  const votes = new Map();
  for await (const [id, , n] of tsv(ratings)) if (Number(n) >= 20) votes.set(id, Number(n));
  const out = [];
  for await (const [id, type, title, original, adult, year, end, runtime, genres] of tsv(basics)) {
    if (!votes.has(id) || adult === "1" || /tvEpisode|videoGame|podcast/.test(type)) continue;
    out.push({ id, type, title, original, year: Number(N(year)) || null, end: Number(N(end)) || null, runtime: Number(N(runtime)) || null,
      genres: N(genres)?.split(",") ?? [], votes: votes.get(id) });
  }
  writeFileSync(cache, JSON.stringify(out));
  return (TITLES = out);
}

const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u;
/** "Star Wars: Episode V - The Empire Strikes Back" → its parts: ["Star Wars", "The Empire Strikes Back"]. Also
 *  "Harry Potter and the Chamber of Secrets" → "Chamber of Secrets" (a two-word name, then "and the"). */
const titleParts = (t) => {
  const m = t.match(/^(.+?):\s+(.+)$/);
  const tails = m ? [m[2], ...m[2].split(/\s+-\s+/).slice(1)].filter((x) => !/^(Episode|Part|Chapter|Volume|Vol\.)\s/i.test(x)) : [];
  const and = (m ? m[1] : t).match(/^\p{Lu}\S* \p{Lu}\S* and the (.+)$/u);
  if (and) tails.push(and[1]);
  return { head: m ? m[1] : null, tails };
};

/**
 * IMDb titles → list entries, most votes first. One entry per title (a remake or namesake with fewer votes is
 * folded into the most-voted one), the original title as an alias when it's in Latin script, and the parts of
 * "Franchise: Subtitle" titles as aliases ("The Empire Strikes Back", and "Star Wars" for the most-voted Star Wars
 * film). A subtitle alias also swallows an obscure namesake ("Endgame") with < 1/10 of the votes, so naming a hit
 * by its subtitle never scores as the obscure film. Less-known one-word titles that are common words are dropped
 * (capCommon).
 */
function imdbEntries(rows) {
  rows = [...rows].sort((a, b) => b.votes - a.votes);
  const byKey = new Map();
  const entries = [];
  for (const r of rows) {
    const k = key(r.title);
    if (!k) continue;
    const cur = byKey.get(k);
    if (cur) { cur.namesakes++; continue; }
    const e = { name: r.title, aliases: [], score: r.votes, id: r.id, year: r.year, namesakes: 0 };
    if (r.original && r.original !== r.title && LATIN.test(r.original) && r.original.length <= 60) e.aliases.push(r.original);
    byKey.set(k, e);
    entries.push(e);
  }
  // franchise heads and subtitles, owned by the most-voted film that has them
  const owner = new Map();
  for (const e of entries) {
    const { head, tails } = titleParts(e.name);
    for (const a of [head, ...tails]) {
      if (!a || key(a).length < 3) continue;
      const k = key(a);
      const named = byKey.get(k);
      if (named && named !== e && named.score * 10 > e.score) continue; // a real film by that name, not obscure: it keeps the name
      if (owner.has(k)) continue;
      owner.set(k, e);
      if (named && named !== e) { byKey.delete(k); named.drop = true; }
      e.aliases.push(a);
    }
  }
  return uniqueAliases(entries.filter((e) => !e.drop));
}
/** Drop aliases shared by two entries or equal to an entry's name before byQuantile (whose owner check throws
 *  when three entries share one alias). */
function uniqueAliases(entries) {
  const names = new Set(entries.map((e) => key(e.name)));
  const count = new Map();
  for (const e of entries) for (const k of new Set((e.aliases ?? []).map(key))) count.set(k, (count.get(k) ?? 0) + 1);
  return entries.map((e) => ({ ...e, aliases: [...new Set(e.aliases ?? [])].filter((a) => key(a) && count.get(key(a)) === 1 && !names.has(key(a))) }));
}
/**
 * After byQuantile: a one-word title that's a common word or first name ("Karen", "House", "The Glass") stays only if
 * it's famous: a Wrister, or 50,000+ IMDb votes (Network, Roma, Bolt, Sing). Otherwise typing any ordinary word would
 * score: Krillion's "James method" with real titles.
 */
const FAMOUS = 50000;
function capCommon(result, entries) {
  const t = result.tiers, votes = new Map(entries.map((e) => [key(e.name), e.score]));
  let dropped = 0;
  for (const tier of ["rare", "deep-cut"]) {
    const keep = (t[tier] ?? []).filter((n) => !isCommonWord(key(n)) || votes.get(key(n)) >= FAMOUS); // "Angel-A" is "angela" too
    dropped += (t[tier]?.length ?? 0) - keep.length;
    t[tier] = keep;
  }
  const names = new Set(Object.values(t).flat().map(key));
  result.aliases = Object.fromEntries(Object.entries(result.aliases ?? {}).filter(([, full]) => names.has(key(full))));
  result.method += ` ${dropped} one-word titles that are common words or first names with < ${FAMOUS.toLocaleString("en")} votes were left out.`;
  return result;
}

const FILM_FLOOR = 6000;
const FILM = ["movie", "tvMovie", "video"];
/** A films list: IMDb films with FILM_FLOOR+ votes that pass `keep`, ranked by votes. */
// cap: drop less-known common-word titles (big lists only: a studio's or director's list is small and hand-checkable).
const films = (what, keep, cuts = { plankton: 0, schooler: 0.08, rare: 0.35 }, cap = true) => async () => {
  if (keep.length === 0) keep = await keep(); // a genre() filter loads its Wikidata ids first
  const entries = imdbEntries((await imdbTitles()).filter((r) => FILM.includes(r.type) && r.votes >= FILM_FLOOR && keep(r)));
  return { source: `IMDb non-commercial datasets (title.basics + title.ratings): ${entries.length} ${what} with ${FILM_FLOOR.toLocaleString("en")}+ votes; familiarity = IMDb votes`,
    ...(cap ? (r) => capCommon(r, entries) : (r) => r)(byQuantile(entries, { cuts })) };
};
/** A TV list: IMDb series and miniseries with `floor`+ votes that pass `keep`, ranked by votes. */
const shows = (what, keep, floor = 4000, cap = true) => async () => {
  if (keep.length === 0) keep = await keep();
  const all = (await imdbTitles()).filter((r) => /^tv(Series|MiniSeries)$/.test(r.type) && keep(r));
  const entries = imdbEntries(all.filter((r) => r.votes >= floor));
  // Every other real series counts too, down to 20 votes: typed exactly, Bar Down (a common-word title only as a Wrister, via second.json's rule).
  const exact = [...new Set(all.sort((a, b) => b.votes - a.votes).flatMap((r) => [r.title, ...(r.original && LATIN.test(r.original) ? [r.original] : [])]))];
  return { exact, source: `IMDb non-commercial datasets (title.basics + title.ratings): ${entries.length} ${what} with ${floor.toLocaleString("en")}+ votes (the rest, down to 20 votes, count when typed exactly); familiarity = IMDb votes`,
    ...(cap ? (r) => capCommon(r, entries) : (r) => r)(byQuantile(entries, { cuts: { plankton: 0, schooler: 0.08, rare: 0.35 } })) };
};
/**
 * IMDb's data file keeps only the first 3 genres in alphabetical order, so late-alphabet genres (Sport, Sci-Fi, War)
 * fall off big films (Schindler's List is "Biography,Drama,History"). So a film also counts
 * when Wikidata gives it that genre (P136, or a subgenre of it).
 */
const genre = (g, wd) => async () => {
  const ids = new Set(wd ? (await sparql(`SELECT DISTINCT ?i WHERE { ?f wdt:P136/wdt:P279* wd:${wd}; wdt:P345 ?i }`)).map((r) => r.i) : []);
  return (r) => r.genres.includes(g) || ids.has(r.id);
};
const years = (a, b) => (r) => r.year >= a && r.year <= b;
/** Only titles Wikidata puts in `where` (binding ?f), e.g. made by Pixar, that also pass `and`. */
const only = (where, and = () => true) => async () => {
  const ids = new Set((await sparql(`SELECT DISTINCT ?i WHERE { ${where} ?f wdt:P345 ?i }`)).map((r) => r.i));
  return (r) => ids.has(r.id) && and(r);
};

export default {
  MOVIES_HORROR: films("horror films (IMDb genre Horror, or Wikidata horror film Q200092)", genre("Horror", "Q200092")),
  MOVIES_ANIMATED: films("animated films (IMDb genre Animation)", genre("Animation")),
  MOVIES_COMEDY: films("comedies (IMDb genre Comedy, or Wikidata comedy film Q157443)", genre("Comedy", "Q157443")),
  MOVIES_SCIFI: films("sci-fi films (IMDb genre Sci-Fi, or Wikidata science fiction film Q471839)", genre("Sci-Fi", "Q471839")),
  MOVIES_SPORT: films("sports films (IMDb genre Sport, or Wikidata sport film Q1339864)", genre("Sport", "Q1339864")),
  MOVIES_WAR: films("war films (IMDb genre War, or Wikidata war film Q369747)", genre("War", "Q369747")),
  MOVIES_CHRISTMAS: films("Christmas films (Wikidata Christmas film Q28026639)", only("?f wdt:P136/wdt:P279* wd:Q28026639."), { plankton: 0, schooler: 0.15, rare: 0.5 }),
  MOVIES_SUPERHERO: films("superhero films (Wikidata superhero film Q1535153)", only("?f wdt:P136/wdt:P279* wd:Q1535153."), { plankton: 0, schooler: 0.15, rare: 0.5 }),
  MOVIES_PIXAR: films("Pixar films (Wikidata production company Pixar Q127552)", only("?f wdt:P272 wd:Q127552."), { plankton: 0, schooler: 0.35, rare: 0.7 }),
  MOVIES_DISNEY: films("Disney animated films (Wikidata production company Walt Disney Animation Studios / Pictures / Productions / Company, not Pixar; IMDb genre Animation)",
    only("?f wdt:P272 ?c. VALUES ?c { wd:Q1047410 wd:Q191224 wd:Q7414 wd:Q122950077 } FILTER NOT EXISTS { ?f wdt:P272 wd:Q127552 }", (r) => r.genres.includes("Animation")),
    { plankton: 0, schooler: 0.3, rare: 0.65 }, false),
  MOVIES_DREAMWORKS: films("DreamWorks Animation films (Wikidata production company Q500088)", only("?f wdt:P272 wd:Q500088."), { plankton: 0, schooler: 0.3, rare: 0.65 }, false),
  MOVIES_GHIBLI: films("Studio Ghibli films (Wikidata production company Q182950)", only("?f wdt:P272 wd:Q182950."), { plankton: 0, schooler: 0.3, rare: 0.65 }, false),
  MOVIES_MCU: films("Marvel Cinematic Universe films (Wikidata part of the series / universe Q642878)", only("{ ?f wdt:P179 wd:Q642878 } UNION { ?f wdt:P1434 wd:Q642878 } UNION { ?f wdt:P361 wd:Q642878 }"), { plankton: 0, schooler: 0.3, rare: 0.65 }, false),
  MOVIES_NOLAN: films("films directed by Christopher Nolan (Wikidata P57 Q25191)", only("?f wdt:P57 wd:Q25191."), { plankton: 0, schooler: 0.4, rare: 0.75 }, false),
  MOVIES_SPIELBERG: films("films directed by Steven Spielberg (Wikidata P57 Q8877)", only("?f wdt:P57 wd:Q8877."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_TARANTINO: films("films directed by Quentin Tarantino (Wikidata P57 Q3772)", only("?f wdt:P57 wd:Q3772."), { plankton: 0, schooler: 0.4, rare: 0.75 }, false),
  MOVIES_CAMERON: films("films directed by James Cameron (Wikidata P57 Q42574)", only("?f wdt:P57 wd:Q42574."), { plankton: 0, schooler: 0.4, rare: 0.75 }, false),
  MOVIES_SCORSESE: films("films directed by Martin Scorsese (Wikidata P57 Q41148)", only("?f wdt:P57 wd:Q41148."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_KUBRICK: films("films directed by Stanley Kubrick (Wikidata P57 Q2001)", only("?f wdt:P57 wd:Q2001."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_BURTON: films("films directed by Tim Burton (Wikidata P57 Q56008)", only("?f wdt:P57 wd:Q56008."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_VILLENEUVE: films("films directed by Denis Villeneuve (Wikidata P57 Q548823)", only("?f wdt:P57 wd:Q548823."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_CRONENBERG: films("films directed by David Cronenberg (Wikidata P57 Q55422)", only("?f wdt:P57 wd:Q55422."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_JACKSON: films("films directed by Peter Jackson (Wikidata P57 Q4465)", only("?f wdt:P57 wd:Q4465."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_RIDLEY_SCOTT: films("films directed by Ridley Scott (Wikidata P57 Q56005)", only("?f wdt:P57 wd:Q56005."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_WES_ANDERSON: films("films directed by Wes Anderson (Wikidata P57 Q223687)", only("?f wdt:P57 wd:Q223687."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_ZEMECKIS: films("films directed by Robert Zemeckis (Wikidata P57 Q187364)", only("?f wdt:P57 wd:Q187364."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_BAY: films("films directed by Michael Bay (Wikidata P57 Q59259)", only("?f wdt:P57 wd:Q59259."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_DEL_TORO: films("films directed by Guillermo del Toro (Wikidata P57 Q219124)", only("?f wdt:P57 wd:Q219124."), { plankton: 0, schooler: 0.35, rare: 0.7 }, false),
  MOVIES_80S: films("films released 1980-1989", years(1980, 1989)),
  MOVIES_90S: films("films released 1990-1999", years(1990, 1999)),
  MOVIES_2000S: films("films released 2000-2009", years(2000, 2009)),
  TV_SHOWS: shows("TV series", (_r) => true, 8000),
  TV_COMEDY: shows("comedy series (IMDb genre Comedy, or Wikidata sitcom Q170238)", genre("Comedy", "Q170238"), 3000),
  TV_ANIME: shows("anime series (Wikidata anime television series Q63952888, or IMDb Animation from a Wikidata anime)", only("{ ?f wdt:P31 wd:Q63952888 } UNION { ?f wdt:P136 wd:Q1107 }"), 2000),
  TV_NETFLIX: shows("Netflix original series (Wikidata original broadcaster Netflix Q907311)", only("?f wdt:P449 wd:Q907311."), 3000),
  TV_HBO: shows("HBO series (Wikidata original broadcaster HBO Q23633)", only("?f wdt:P449 wd:Q23633."), 3000, false),
  TV_CARTOONS: shows("animated TV series (IMDb genre Animation)", genre("Animation")),
  TV_REALITY: shows("reality TV series (IMDb genre Reality-TV, or Wikidata reality television Q182415)", genre("Reality-TV", "Q182415"), 1500),
  async MOVIES() {
    const rows = (await imdbTitles()).filter((r) => ["movie", "tvMovie", "video"].includes(r.type) && r.votes >= FILM_FLOOR);
    const entries = imdbEntries(rows);
    return {
      source: `IMDb non-commercial datasets (title.basics + title.ratings): ${entries.length} films (movie, TV movie, direct-to-video) with ${FILM_FLOOR.toLocaleString("en")}+ votes; familiarity = IMDb votes`,
      ...capCommon(byQuantile(entries, { cuts: { plankton: 0, schooler: 0.08, rare: 0.35 } }), entries),
    };
  },
};
