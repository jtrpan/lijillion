// Group interests beyond games: military history (Alex, Berke), Islam (Berke, Sanad), memes (everyone).
// Lists come from Wikidata (sitelinks = familiarity) and Wikipedia's own list pages/categories as a second source; aliases are
// Wikipedia's redirects into each page plus the short forms people type ("Stalingrad", "Spitfire", "Fatiha").
import { byQuantile, category, get, isCommonWord, key, noParen, redirectsOf, sparql, views, wikidata, wikitext } from "../lib.mjs";

const WP = "https://en.wikipedia.org/w";
const unique = (l) => [...new Set(l)];
/** Every [[link]] target on a page, with its piped text: [{ title, text }]. */
const links = (w) => [...w.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)]
  .filter((m) => !/^(File|Image|Category|wikt|:)/i.test(m[1].trim()))
  .map((m) => ({ title: m[1].trim().replace(/_/g, " "), text: m[2]?.replace(/'''?|''/g, "").trim() }));
/** {{ill|Name|de|...}}: a battle with no English page yet, named in English. */
const ills = (w) => [...w.matchAll(/\{\{ill\|([^|}]+)/g)].map((m) => m[1].trim());
/** Redirect titles that are descriptions or other things, not names someone would type. */
const JUNK_REDIRECT = /\/|\b(unnamed|unknown|mother|father|wife|husband|son of|daughter|battles? in|order of battle|casualties|aftermath|background|history of|timeline|wiki|template)\b|^(List|Lists|Index|Outline) of/i;

/** Wikipedia's redirects to these titles: { alias: title }. Section redirects too when `fragments` (D-Day → Normandy landings#...). */
async function redirects(titles, { fragments = false, junk = /$^/ } = {}) {
  const have = new Set(titles.map((t) => key(noParen(t)))), out = {};
  for (const [from, to] of await redirectsOf(unique(titles), WP, { fragments })) {
    const s = noParen(from);
    if (!have.has(key(s)) && key(s).length > 1 && !JUNK_REDIRECT.test(s) && !junk.test(s)) out[s] ??= to;
  }
  return out;
}

/**
 * Entries { name, aliases, score } (best known first) → a list result. Every alias is given to ONE entry: the best-known one
 * that has it ("El Alamein" → Second Battle of El Alamein, not the first), never one that's another entry's own name.
 */
function result(source, entries, { cuts = { plankton: 0, schooler: 0.04, rare: 0.15 }, method, query, nicknames = false } = {}) {
  entries.sort((a, b) => b.score - a.score);
  const names = new Set(entries.map((e) => key(e.name))), taken = new Set();
  for (const e of entries) {
    e.aliases = unique(e.aliases.map((a) => a.replace(/\s+/g, " ").trim())).filter((a) => {
      const k = key(a);
      if (!k || names.has(k) || taken.has(k)) return false;
      taken.add(k);
      return true;
    });
  }
  const r = byQuantile(entries, { cuts, ...(nicknames && { shortForms: "nicknames" }) });
  return { source, ...r, ...(method && { method: `${method} ${r.method}` }), ...(query && { query }) };
}

// ── military history ─────────────────────────────────────────────────────────
/** Wikidata classes that are fighting: battles, operations, campaigns, sieges, raids, landings, bombings. Not convoys, massacres, units. */
const FIGHTS = ["Q178561", "Q645883", "Q831663", "Q4688003", "Q1261499", "Q2380335", "Q2001676", "Q678146", "Q467011", "Q188055", "Q476807",
  "Q24238946", "Q350604", "Q149377", "Q646740", "Q650711", "Q114350932", "Q348120", "Q830494", "Q2832578", "Q1546073", "Q4698343",
  "Q17912683", "Q50295027", "Q606332", "Q1361229", "Q198", "Q180684"]
  .map((q) => `wd:${q}`).join(" ");
/** "Battle of the Somme" → "Somme", "Operation Overlord" → "Overlord", "Guadalcanal campaign" → "Guadalcanal". */
const SHORT = [/^(the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd|\d+th) battle (of|for|at) (the )?/i,
  /^(the )?(battles?|siege|sieges|defence|defense|liberation|capture|fall|relief|bombing|bombardment|raid|raids|attack|attacks|action|actions|landings?) (of|on|at|for|off|in) (the )?/i,
  /^operations? /i, /^(unternehmen|fall|case|plan) /i];
const SUFFIX = / (campaign|offensive|operation|landings?|raid|pocket|incident|uprising|evacuation|offensive operation|strategic offensive|defensive operation)$/i;
const YEAR = /\s*\((\d{3,4}|[^)]*\d{4}[^)]*)\)$/;
function shortForms(name) {
  const n = name.replace(YEAR, ""), out = [n];
  for (const re of SHORT) if (re.test(n)) out.push(n.replace(re, ""));
  for (const s of [...out]) if (SUFFIX.test(s)) out.push(s.replace(SUFFIX, ""));
  // "Battle of Kursk" → also "Kursk"; "Second Battle of El Alamein" → "El Alamein" (the best-known owner keeps it)
  return out.filter((s) => s.length > 2 && !/^(the|of|and|in)\b/i.test(s));
}

/**
 * Battles of one war: Wikidata items that are a kind of fighting and part of the war (up to 5 "part of" hops: battle →
 * campaign → front → theatre → war), ranked by sitelinks, + every battle on Wikipedia's list page for the war (second
 * source), + Wikipedia's redirects to them ("D-Day", "Battle of the Bulge", "Stalingrad") and their short forms.
 */
const battles = (war, warName, listPage, rows) => async () => {
  const where = `{ ?item wdt:P361/wdt:P361?/wdt:P361?/wdt:P361?/wdt:P361? wd:${war} } UNION { ?item wdt:P607 wd:${war} }
  ?item wdt:P31 ?c. VALUES ?c { ${FIGHTS} } FILTER(?item != wd:${war})`;
  const { entries, query } = await wikidata(where, { min: 1 });
  for (const e of entries) {
    if (e.title && key(e.title) !== key(e.name)) { e.aliases.push(e.name); e.name = e.title; }
    e.page = e.title || e.name;
  }
  const byKey = new Map(entries.map((e) => [key(e.name), e]));
  const w = await wikitext(listPage, WP);
  let added = 0;
  for (const { title, text } of rows(w)) {
    const name = title;
    const e = byKey.get(key(name)) ?? (added++, byKey.set(key(name), { name, aliases: [], score: 0, page: title }).get(key(name)));
    if (text && key(text) !== key(name)) e.aliases.push(text);
  }
  const all = [...byKey.values()].filter((e) => !/^(List|Timeline|Outline|Bibliography) of|theat(re|er) of|in World War|^World War|^(Western|Eastern|Italian|Home) Front$/i.test(e.name));
  // Wikipedia's redirects to each page: "D-Day", "Battle of the Bulge" → Ardennes Offensive, "Stalingrad" spellings
  const pageOf = new Map(all.map((e) => [e.page, e]));
  for (const [al, to] of Object.entries(await redirects([...pageOf.keys()], { fragments: true }))) pageOf.get(to)?.aliases.push(al);
  for (const e of all) e.aliases = unique([...e.aliases, ...[e.name, ...e.aliases].flatMap(shortForms)]);
  return result(`${"Wikidata (query.wikidata.org)"}: ${entries.length} battles, operations, campaigns, sieges and raids that are part of ${warName} (ranked by sitelinks) + ${added} more from Wikipedia: ${listPage}, with Wikipedia's redirects to every page as aliases`,
    all, { query });
};
/** WWII list rows: the first cell of each table row is the battle, the next ones the campaign ([[Battle of Westerplatte|Westerplatte]]). */
const ww2Rows = (w) => w.split(/\n\|-/).flatMap((row) => {
  const cells = row.split("\n").filter((l) => /^\|/.test(l) && !/^\|\}/.test(l)).slice(0, 2);
  return cells.flatMap(links).filter((l) => !/government|armed forces|resistance|^(Nazi Germany|United Kingdom|United States|Canada|Australia|New Zealand|Free France|Royal Air Force)$|in exile|Kingdom of|Republic|Partisans|Chetniks|militia|Home Guard|Army$|Corps|Line$|line$|Holocaust|theatre|theater|World War|^Pacific War$/i.test(l.title));
});
/** WWI list: the first link on every bullet, and {{ill|...}} names. "also called the [[Battle of Guise]]" is the same battle. */
const ww1Rows = (w) => w.split("\n").filter((l) => /^\*/.test(l)).flatMap((l) => {
  const ls = links(l.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "")), out = ls.slice(0, 1);
  if (/also (called|known as)/i.test(l) && ls[1]) out.push({ title: ls[0].title, text: ls[1].title });
  const ill = ills(l);
  if (!ls.length && ill.length) out.push({ title: ill[0] });
  return out;
}).filter((l) => !/^(List|Timeline) of|theatre|Front \(|^(German Empire|France|United Kingdom|Russian Empire)$/i.test(l.title));

export default {
  WW2_BATTLES: battles("Q362", "World War II", "List of World War II battles", ww2Rows),
  WW1_BATTLES: battles("Q361", "World War I", "List of military engagements of World War I", ww1Rows),
};
