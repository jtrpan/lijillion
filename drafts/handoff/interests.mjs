// Group interests beyond games: military history (Alex, Berke), Islam (Berke, Sanad), memes (everyone).
// Lists come from Wikidata (sitelinks = familiarity) and Wikipedia's own list pages/categories as a second source; aliases are
// Wikipedia's redirects into each page plus the short forms people type ("Stalingrad", "Spitfire", "Fatiha").
import { api, byQuantile, category, get, isCommonWord, key, noParen, redirectsOf, wikiRedirects, sparql, views, wikidata, wikitext } from "../lib.mjs";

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
  // An entry's own short form beats a redirect to something else: "Imphal" is the Battle of Imphal, not Kohima's joint page.
  for (const e of entries) for (const a of e.own ?? []) if (!names.has(key(a)) && !taken.has(key(a))) taken.add(key(a)), (e.kept ??= []).push(a);
  for (const e of entries) {
    e.aliases = unique(e.aliases.map((a) => a.replace(/\s+/g, " ").trim())).filter((a) => {
      const k = key(a);
      if (!k || names.has(k) || taken.has(k)) return false;
      taken.add(k);
      return true;
    }).concat(e.kept ?? []);
  }
  const r = byQuantile(entries, { cuts, ...(nicknames && { shortForms: "nicknames" }) });
  return { source, ...r, ...(method && { method: `${method} ${r.method}` }), ...(query && { query }) };
}

// ── military history ─────────────────────────────────────────────────────────
/** Wikidata class labels that are fighting: battles, operations, campaigns, sieges, raids, landings... */
const FIGHTS = /^(battle|naval battle|military operation|military campaign|offensive|siege|military raid|liberation|military operation plan|landing operation|combat|cancelled military operation|amphibious warfare|dogfight|military deception|covert operation|air offensive|torpedo attack|evacuation|invasion|conquest|rebellion|revolt|naval operation|airstrike|bombardment|naval gunfire support|skirmish|capture|engagement|ambush|submarine warfare|naval blockade|campaign|cavalry charge|bridgehead|lodgement|military intervention|Pyrrhic victory|decapitation strike|sabotage|armed conflict|conflict|underwater mine warfare|attack|scuttling|military expedition|hostage-rescue mission|withdrawal|salient)$/;
/** Any of these classes keeps an item out: atrocities aren't battles, and neither are convoys, units or city bombings. */
const NOT_FIGHTS = /massacre|war crime|murder|genocide|punitive|Bandenbek|roundup|execution|reprisal|persecution|pogrom|crime|displacement|deportation|bombing of a city|strategic bombing|area bombardment|nuclear|assassination|occupation|unit$|division$|brigade|army$|theater of war|war front|convoy|aspect|history|list article|coup|cultural/i;
/** The same for names (Wikipedia's rows have no class). */
const NOT_NAME = /massacre|genocide|holocaust|\bpogrom|atrocit|war crimes?|(strategic |^the )?(bombing|atomic bombings?) (of|raids?)|blitz$|occupation of|convoys? [A-Z]{2}|mutiny|assassination|famine|deportation|reprisal|executions?|kidnapping|(concentration|transit|extermination) camp|^ghetto|order of battle|^preparations|^aerial (bombings|engagements)|^air raids on|^ops$|^german panzer|air war|^neutralisation|^united states army air|disaster|incident$|holic/i;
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

/** Wikidata items of these fighting classes: flat rows (?item ?n ?cl), then labels, titles and aliases 200 at a time (one big query 502s). */
async function fights(where) {
  const query = `SELECT ?item ?n ?cl WHERE { ${where} ?item wikibase:sitelinks ?n; wdt:P31 ?c. ?c rdfs:label ?cl. FILTER(LANG(?cl) = "en") FILTER(?n >= 1) }`;
  const by = new Map();
  for (const r of await sparql(query)) (by.get(r.item) ?? by.set(r.item, []).get(r.item)).push(r.cl);
  const ids = [...by].filter(([, cl]) => cl.some((c) => FIGHTS.test(c)) && !cl.some((c) => NOT_FIGHTS.test(c))).map(([q]) => q.split("/").pop()).sort();
  const entries = [];
  for (let i = 0; i < ids.length; i += 200) entries.push(...(await wikidata(`VALUES ?item { ${ids.slice(i, i + 200).map((q) => `wd:${q}`).join(" ")} }`)).entries);
  return { entries, query };
}

/**
 * Battles of one war: Wikidata items that are a kind of fighting and part of the war (however deep: battle → campaign →
 * front → war), ranked by sitelinks, + every battle on Wikipedia's list page for the war (second source), + Wikipedia's
 * redirects to them ("Battle of the Bulge", "Ypres") and their short forms.
 */
const battles = (wars, warName, listPages, rows, { drop = /$^/ } = {}) => async () => {
  const { entries, query } = await fights(`VALUES ?w { ${wars.map((w) => `wd:${w}`).join(" ")} } ?item wdt:P361+ ?w.`);
  for (const e of entries) {
    if (e.title && key(e.title) !== key(e.name)) { e.aliases.push(e.name); e.name = e.title; }
    e.page = e.title || e.name;
  }
  const byKey = new Map(entries.map((e) => [key(e.name), e]));
  let added = 0;
  for (const page of listPages) for (const { title, text } of rows(await wikitext(page, WP))) {
    const name = noParen(title), k = key(name);
    const e = byKey.get(k) ?? (added++, byKey.set(k, { name, aliases: [], score: 0, page: title }).get(k)); // "Battle of Guam (1941)" and "(1944)" are one answer
    if (text && key(text) !== k) e.aliases.push(noParen(text));
  }
  const info = await known([...byKey.values()].filter((e) => !e.score).map((e) => e.page));
  for (const e of byKey.values()) if (!e.score && info.has(e.page)) e.score = info.get(e.page).score, e.aliases.push(...info.get(e.page).aliases.map(noParen));
  const all = [...byKey.values()].filter((e) => !NOT_NAME.test(e.name) && !drop.test(e.name) && !/^(List|Timeline|Outline|Bibliography) of|theat(re|er)( of|$)|in World War|^World War|^(Western|Eastern|Italian|Home) Front$/i.test(e.name));
  const pageOf = new Map(all.map((e) => [e.page, e]));
  for (const [al, to] of Object.entries(await redirects([...pageOf.keys()], { fragments: true, junk: NOT_NAME }))) pageOf.get(to)?.aliases.push(al);
  for (const e of all) {
    e.own = unique(shortForms(e.name));
    e.aliases = unique([...e.aliases.filter((a) => !NOT_NAME.test(a)), ...e.aliases.flatMap(shortForms)]);
  }
  return result(`Wikidata (query.wikidata.org): ${entries.length} battles, operations, campaigns, sieges and raids that are part of ${warName} (ranked by sitelinks) + ${added} more from Wikipedia: ${listPages.join(" + ")}, with Wikipedia's redirects to every page as aliases`,
    all, { query, nicknames: true });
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

/** Sitelinks and Wikidata's English aliases for English Wikipedia titles: Map title → { score, aliases }. */
async function known(titles) {
  const out = new Map(), all = unique(titles.map((t) => t[0].toUpperCase() + t.slice(1)));
  for (let i = 0; i < all.length; i += 150) {
    const rows = await sparql(`SELECT ?t ?n ?alt WHERE { VALUES ?t { ${all.slice(i, i + 150).map((t) => `${JSON.stringify(t)}@en`).join(" ")} }
  ?art schema:name ?t; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?item. ?item wikibase:sitelinks ?n.
  OPTIONAL { ?item skos:altLabel ?alt. FILTER(LANG(?alt) = "en") } }`);
    for (const r of rows) {
      const e = out.get(r.t) ?? out.set(r.t, { score: Number(r.n), aliases: [] }).get(r.t);
      if (r.alt) e.aliases.push(r.alt);
    }
  }
  return out;
}
/** Entries { name, aliases, page } → the same with sitelinks as score, Wikidata aliases and Wikipedia redirects. A page two entries share gives them to one. */
async function enrich(entries, { junk = /$^/, fragments = false } = {}) {
  const byPage = new Map(); // the page belongs to the entry named like it, else to the first one that links it
  for (const e of entries) for (const p of e.pages) if (!byPage.has(p) || key(e.name) === key(noParen(p))) byPage.set(p, e);
  const info = await known([...byPage.keys()]);
  for (const e of entries) e.score = 0;
  for (const [p, e] of byPage) {
    const k = info.get(p[0].toUpperCase() + p.slice(1));
    e.score = Math.max(e.score, k?.score ?? 0); // USS Missouri is BB-63's fame, not BB-11's
    e.aliases.push(...(k?.aliases ?? []), noParen(p));
  }
  for (const [al, to] of Object.entries(await redirects([...byPage.keys()], { fragments, junk }))) byPage.get(to)?.aliases.push(al);
  for (const e of entries) e.aliases = e.aliases.map(noParen).filter((a) => a && !junk.test(a) && a.length < 50);
  return entries;
}
/** One entry per name; the same name twice merges. */
const merge = (rows) => {
  const by = new Map();
  for (const r of rows) {
    const e = by.get(key(r.name));
    if (e) e.aliases.push(...r.aliases), e.pages.push(...(r.page && !e.pages.includes(r.page) ? [r.page] : []));
    else if (key(r.name)) by.set(key(r.name), { name: r.name, aliases: [...r.aliases], pages: r.page ? [r.page] : [] });
  }
  return [...by.values()];
};

// WWII code names: Wikipedia's lists by theatre, each a bullet "''[[Operation Dynamo|Dynamo]]'' ("translation") (1940) – what it was".
const OP_PAGES = ["List of World War II military operations", "List of military operations on the Eastern Front of World War II",
  "List of military operations in the West European Theater during World War II by year", "List of naval and land-based operations in Mediterranean Sea area during World War II",
  "List of naval and land-based operations in Pacific Theater during World War II", "List of Special Operations Executive operations in World War II"];
/** Mass murder, deportation and terror had code names too. They are not answers in a game. */
const ATROCITY = /massacre|genocid|holocaust|extermination|murder|mass (kill|execution|shoot)|ethnic cleansing|deport|jews|jewish|ghetto|concentration camp|death camp|death march|reprisal|war crime|euthanasia|roundup|round-up|civilians|villages|anti-partisan|Bandenbek/i;
async function operations() {
  const rows = [];
  for (const page of OP_PAGES) {
    const w = (await wikitext(page, WP)).replace(/==\s*(Propaganda, war crimes, and genocide|Anti-partisan operations)\s*==[\s\S]*?(?=\n==[^=])/g, "").replace(/<!--[\s\S]*?-->|<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "");
    for (const l of w.split("\n").filter((x) => /^\*/.test(x))) {
      if (ATROCITY.test(l)) continue;
      const head = l.replace(/^\*+\s*/, "").split(/\{\{(?:flagicon|flag)|\s+(?:[–—-]|&mdash;|&ndash;)|\((?:19|\?)/)[0];
      const lk = head.match(/\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/), it = head.match(/''([^'[\]]+)''/);
      const raw = (lk ? lk[3] ?? lk[1] : it?.[1] ?? head.match(/^((?:Operation|Fall|Case|Plan) [\w -]+)/)?.[1] ?? "").replace(/'''?|''/g, "").replace(/[\[\]"]/g, "").replace(/\s*\(.*\)?$/, "").trim();
      if (!raw || raw.length > 40 || /,|^(see|also|first|second|third) | and /i.test(raw)) continue;
      const bare = raw.replace(/^(Operation|Unternehmen)s? /i, "");
      const name = /^(Fall|Case|Plan|Battle|Exercise|Aktion|Manhattan) |^\w+-(Go|Gō)$|(Raid|Project|Plan|Uprising|Convoy|campaign)$/i.test(bare) ? bare : `Operation ${bare}`;
      const said = [...head.matchAll(/[("“]+([A-Z][\w' -]{2,30})["”]/g)].map((m) => m[1]).flatMap((t) => [t, /^(Case|Operation|Plan) /.test(t) ? t.replace(/^\w+ /, "Operation ") : `Operation ${t}`]);
      rows.push({ name, page: lk && !lk[2] ? lk[1].trim() : "", aliases: [bare, `Operation ${bare}`, ...said] });
    }
  }
  // Wikidata: everything called "Operation X" that is part of the war (however deep), minus atrocities by class or description.
  const query = `SELECT DISTINCT ?item ?l ?n ?d ?t ?cl WHERE { ?item wdt:P361+ wd:Q362; wikibase:sitelinks ?n; rdfs:label ?l. FILTER(LANG(?l) = "en" && REGEX(?l, "^(Operation|Case|Plan|Fall|Unternehmen) "))
  OPTIONAL { ?item schema:description ?d. FILTER(LANG(?d) = "en") } OPTIONAL { ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }
  OPTIONAL { ?item wdt:P31 ?c. ?c rdfs:label ?cl. FILTER(LANG(?cl) = "en") } }`;
  const by = new Map(), bad = new Set();
  for (const r of await sparql(query)) {
    if (ATROCITY.test(`${r.d} ${r.cl}`) || NOT_FIGHTS.test(r.cl ?? "") && /massacre|punitive|murder|crime|execution|displacement|roundup|genocide/i.test(r.cl)) bad.add(key(r.l));
    by.set(r.item, { name: noParen(r.l), page: r.t ?? "", aliases: [r.l.replace(/^\w+ /, "")] });
  }
  const all = merge([...rows, ...by.values()]).filter((e) => !bad.has(key(e.name)) && !NOT_NAME.test(e.name) && !DROP_OPS.test(e.name));
  await enrich(all, { junk: new RegExp(`${NOT_NAME.source}|\\bbattle\\b|\\(|^(Attack|Raid|Invasion|Siege|Capture)\\b`, "i") });
  // "Overlord" from every spelling: the bare code name of each "Operation X" alias
  for (const e of all) e.aliases = unique(e.aliases.flatMap((a) => [a, a.replace(/^(Operation|Unternehmen|Case|Fall) /i, "")]));
  return result(`Wikipedia: ${OP_PAGES.join(" + ")} (${rows.length} rows) + Wikidata: ${by.size} items named "Operation …" that are part of World War II; Wikipedia redirects as aliases. Code names for massacres, deportations and reprisals are left out`, all, { query, nicknames: true });
}
/** Atrocities whose list entry doesn't say so plainly. */
const DROP_OPS = /\b(Reinhard|Reinhardt|Harvest Festival|Erntefest|T4|Höss|Hoss|Hummingbird|Tannenberg|Bamberg|Hornung|Cottbus|Zamo|Intelligenz|Heuaktion|Swamp Fever|Himmler|Night and Fog|Bagration massacre|Old Man|Priboi|Osoaviakhim|Lentil|Ulusy)\b/i;

/** Tanks: Wikipedia's A-Z list of WWII armoured vehicles, the rows its own description calls a tank, tankette, tank destroyer, assault or self-propelled gun. */
async function tanks() {
  const w = (await wikitext("List of armoured fighting vehicles of World War II", WP)).split(/^== 0–9 ==$/m)[1].split(/^==\s*References/m)[0];
  const rows = [];
  for (const l of w.split("\n").filter((x) => /^\*/.test(x))) {
    if (!/tank|self-propelled|assault gun|assault howitzer|SPG|Jagd|Sturm|flakpanzer/i.test(l) || /armou?red car|scout car|personnel carrier|half-?track(?! .*(gun|destroyer))/i.test(l) && !/tank destroyer|self-propelled|tankette/i.test(l)) continue;
    const ls = links(l), first = l.replace(/^\*+\s*/, "").match(/^(\[\[.+?\]\][^\s,(]*(?: [A-Z0-9][\w./-]*)*)/)?.[1]?.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
    if (!ls[0] || /transporter|tractor|recovery vehicle|variants and prototypes/i.test(l)) continue;
    const name = noParen((first ?? ls[0].text ?? ls[0].title).replace(/'''?|''/g, "")).replace(/^Cruiser,? (Mk [IVX]+ )?(?=[A-Z][a-z]{3})/, "").replace(/^Skink anti-aircraft tank$/, "Skink");
    rows.push({ name, page: /^\*+\s*\[\[[^\]|]*#/.test(l) ? "" : ls[0].title, aliases: [noParen(ls[0].title), ...[...l.matchAll(/["'“]([A-Z][\w. ]{2,20})["'”]/g)].map((m) => m[1])] });
  }
  return rows;
}
/** The word people say: "M4 Sherman" → Sherman, "Churchill tank" → Churchill, "Panzerkampfwagen VI Tiger" → Tiger. */
const tankShort = (n) => {
  const m = n.replace(/\s+(heavy |light |medium |infantry |cruiser |amphibious )?(tank|tank destroyer|tankette|self-propelled gun|assault gun|gun motor carriage)$/i, "");
  return [m, m.replace(/^(M\d+\w*|A\d+\w*|Cruiser,?( Mk \w+)?,?|Infantry( tank)?( Mk \w+)?,?|Type \d+|Sd\.? ?Kfz\.? ?[\d/]+) (?=[A-Z][a-z]|[A-Z]\w+-)/, "")].filter((x) => key(x).length > 1);
};

const PLANES = "List of aircraft of World War II";
/** Every aircraft on Wikipedia's list (service, prototypes, gliders, rotorcraft, blimps), minus missiles and drones. */
async function planes() {
  const w = (await wikitext(PLANES, WP)).replace(/^={2,3}\s*(Rockets and drones|Missile prototypes)\s*={2,3}$[\s\S]*?(?=^={2,3}[^=])/gm, "").split(/^==\s*See also/m)[0];
  return w.split(/\n\|-/).map((row) => row.split("\n").find((l) => /^\|+\s*(''')?\[\[/.test(l))).filter(Boolean).map((l) => links(l)[0]).filter(Boolean)
    .map(({ title, text }) => ({ name: noParen(text ?? title), page: title, aliases: [noParen(title)] }));
}
/** Aircraft makers with two or more words, so "de Havilland Mosquito" → Mosquito and "North American P-51 Mustang" → P-51 Mustang → Mustang / P-51. */
const MAKERS = /^(de Havilland( Canada| Australia)?|North American|Armstrong Whitworth|Commonwealth( Aircraft Corporation)?|Blackburn|General Aircraft( Limited)?|Naval Aircraft Factory|Focke-Wulf|Focke-Achgelis|Blohm (&|und) Voss|Consolidated(-Vultee)?|Republic|Lockheed( Martin)?|Junkers|Messerschmitt|Heinkel|Dornier|Henschel|Arado|Fieseler|Gotha|Horten|Bachem|Supermarine|Hawker|Bristol|Avro( Canada)?|Fairey|Gloster|Handley Page|Short|Vickers|Westland|Boulton Paul|Miles|Airspeed|Percival|Taylorcraft|Curtiss(-Wright)?|Grumman|Boeing(-Stearman)?|Douglas|Bell|Brewster|Martin|Northrop|Vought|Vultee|Sikorsky|Ryan|Fairchild|Beechcraft|Beech|Cessna|Noorduyn|Fleet|Stinson|Waco|Piper|Mitsubishi|Nakajima|Kawasaki|Kawanishi|Aichi|Yokosuka|Kyushu|Tachikawa|Kokusai|Macchi|Fiat|Reggiane|Savoia-Marchetti|SIAI-Marchetti|Caproni( Bergamaschi| Vizzola)?|CANT|CRDA|Breda|Cantieri|Piaggio|IMAM|Ilyushin|Yakovlev|Lavochkin(-Gorbunov-Gudkov)?|Lavochkin-Gorbunov|Mikoyan-Gurevich|Petlyakov|Polikarpov|Tupolev|Sukhoi|Beriev|Lisunov|Antonov|Morane-Saulnier|Dewoitine|Bloch|Breguet|Potez|Latécoère|Loire|Caudron|Amiot|Farman|Fokker|Koolhoven|Avia|Letov|Aero|PZL|RWD|Lublin|IAR|Rogožarski|Ikarus|Weiss|VL|Stearman)\s+/i;
const planeShort = (n) => {
  const m = n.replace(MAKERS, ""), p = m.match(/^([A-Z][\w./-]*\d[\w./-]*)\s+["“]?([A-Z][A-Za-z' -]{2,})["”]?$/); // P-51 Mustang, A6M Zero, Ju 87 is two words
  return [m, ...(p ? [p[1], p[2]] : []), ...(m.match(/^([A-Z][a-z]\.? ?\d+)\s+([A-Z][A-Za-z' -]{2,})$/)?.slice(1) ?? [])].filter((x) => key(x).length > 1);
};

/** {{HMS|Africa|1905|2}}, {{ship|Japanese battleship|Aki||2}}, {{USS|Texas|BB-35|2}} → [name with prefix, bare name, page]. */
function ship(cell) {
  const t = cell.match(/\{\{\s*(HMS|USS|SMS|HMAS|HDMS|HNLMS|HSwMS|ORP)\s*\|([^|}]+)\|?([^|}]*)/i), s = cell.match(/\{\{\s*ship\s*\|([^|}]*)\|([^|}]+)\|?([^|}]*)/i);
  if (t) return { pre: t[1].toUpperCase(), bare: t[2].trim(), page: `${t[1].toUpperCase()} ${t[2].trim()}${t[3] ? ` (${t[3].trim()})` : ""}` };
  if (s) return { pre: s[1].trim(), bare: s[2].trim(), page: `${s[1].trim()} ${s[2].trim()}${s[3] ? ` (${s[3].trim()})` : ""}`.trim() };
  const l = links(cell)[0];
  return l && { pre: "", bare: (l.text ?? noParen(l.title)).replace(/^(HMS|USS|SMS|.* battleship) /, ""), page: l.title };
}
async function battleships() {
  const w = (await wikitext("List of battleships", WP)).split(/^==\s*List\s*==$/m)[1].split(/^==\s*(See also|Notes|References)/m)[0];
  const rows = [];
  for (const row of w.split(/\n\|-/)) {
    const c = row.split("\n").find((l) => /^[|!]/.test(l) && !/^\|[}+]/.test(l)), s = c && ship(c.replace(/<ref[\s\S]*$|\{\{sfn[^}]*\}\}/g, ""));
    if (!s) continue;
    rows.push({ name: /^(HMS|USS|SMS)$/.test(s.pre) ? `${s.pre} ${s.bare}` : s.bare, page: s.page, aliases: [s.bare, `${s.pre} ${s.bare}`.trim(), ...(/Imperial Japanese|Empire of Japan/.test(row) ? [`IJN ${s.bare}`] : []), ...(/\{\{navy\|(Nazi Germany|Kriegsmarine)/i.test(row) ? [`KMS ${s.bare}`] : [])] });
  }
  if (rows.length < 300) throw new Error(`battleships: only ${rows.length}`);
  return rows;
}
const SHIP_JUNK = /class|BB-?\d+$|^(HMS|USS|SMS)$|incident|sinking|explosion|memorial|museum|wreck/i;

/** Wars on Wikipedia's "List of wars involving Canada": the bold link that opens each table row. */
async function canadaWars() {
  const w = await wikitext("List of wars involving Canada", WP);
  return [...w.matchAll(/^\|\s*(?:rowspan="?\d+"?\s*\|\s*)?'''\s*\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/gm)].map(([, title, text]) => ({ name: noParen((text ?? title).replace(/<br ?\/?>/g, " ").replace(/\s+/g, " ")), page: title.trim(), aliases: [noParen(title)] }))
    .filter((e) => !NOT_WARS.test(e.name));
}
/** On that page but not a war: peoples in the infobox cells, strikes, riots and police standoffs. */
const NOT_WARS = /^(Indigenous|Colonists|Canadian Labour|Battle at|FLQ|Oka )/;

const NAPOLEON_PAGES = ["First Coalition", "Second Coalition", "Third Coalition", "Fourth Coalition", "Fifth Coalition", "Sixth Coalition"].map((c) => `List of battles of the War of the ${c}`).concat("List of battles of the Hundred Days");
/** Battle tables: the cell that links a battle, siege, action or capture. */
const battleRows = (w) => w.split(/\n\|-/).flatMap((row) => links(row.replace(/\{\{efn[\s\S]*?\}\}/g, "")).filter((l) => /^(First |Second |Third )?(Battles?|Siege|Sieges|Action|Combat|Capture|Fall|Raid|Skirmish|Blockade|Bombardment|Assault|Attack|Invasion|Storming|Crossing) (of|at|off|on)\b/i.test(l.title)).slice(0, 1));

// ── Islam ────────────────────────────────────────────────────────────────────
/** Muslim states and dynasties, Wikipedia's list: the first link of each bullet (dates follow it). */
async function dynasties() {
  const w = (await wikitext("List of Muslim states and dynasties", WP)).split(/^==By land area==$/m).pop().split(/^==\s*See also/m)[0];
  return w.split("\n").filter((l) => /^\*/.test(l)).map((l) => links(l.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ""))[0]).filter(Boolean)
    .map(({ title, text }) => ({ name: noParen(text ?? title), page: title, aliases: [noParen(title)] }))
    .filter((e) => !NOT_DYN.test(e.name));
}
/** Headings and present-day cities the list links first, movements of this century, and rulers rather than states. */
const NOT_DYN = /^(In |Dynasties of|Wali of|Pashas? of|Datu of|Nawabs? of$|Kingdom of Cambodia|Islamic (Emirate|Revolutionary|Wilaya)|Daular|Chechen|North Caucasian Emirate|Autonomous|Abbasid Caliph$|Umayyad Caliph )|^(Emirate|Sultanate|Kabul|Peshawar|Herat|Ghazni|Kunduz|Ibadan|Turpan|Maymana|Andkhoy|Nanpara|Swat|Kharan|Makran|Dibba|Bassar|Mande|Teke|Bafilo|Auchi|Agbede|Khoja|Hira|Banda|Zainabad|Ladik|Amida|Khulm|Shiberghan|Sar-e Pol|Ghuriyan|Badakshan|Qandahar|Las Bela|Lafia Emirate|Fulani|Mamprusi|Nanumba|Bashkirs|Al Mukalla|Ash Shihr|Sind|Northern dynasties|Hamriyya|Kalba|Mewat|Bukey Horde|Erzincan)$/;
const DYN_TAIL = /\s+(Caliphate|Empire|Dynasty|Sultanate|Emirate|Khanate|Kingdom|Imamate|Beylik|State|dynasty|confederacy)s?$/i;
/** "Umayyad Caliphate" → Umayyad, Umayyads; "Sultanate of Delhi" ↔ Delhi Sultanate. */
const dynShort = (n) => {
  const b = n.replace(DYN_TAIL, ""), of = n.match(/^(Sultanate|Emirate|Kingdom|Khanate|Caliphate|Imamate|Beylik|Principality) of (.+)$/i);
  return [...(b !== n ? [b, /s$/.test(b) ? b : `${b}s`, `${b} Empire`, `${b} dynasty`] : [`${n} dynasty`]), ...(of ? [`${of[2]} ${of[1]}`] : [])];
};

/** One Arabic name, the ways people write it in English: with and without the article, "aa"/"ee"/"oo", a final -h, no apostrophes, k for q. */
export function spellings(name) {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f'’‘ʿʾ`ʼ]/g, "").replace(/\s+/g, " ").trim();
  const bare = plain.replace(/^(al|an|ar|as|ash|at|ath|az|ad|adh)[- ]/i, "");
  const out = new Set([bare]);
  const each = (f) => { for (const s of [...out]) for (const t of [f(s)].flat()) out.add(t); };
  each((s) => [s.replace(/aa/g, "a"), s.replace(/ee|ii/g, "i"), s.replace(/oo|uu/g, "u")]);
  each((s) => (/ah$/.test(s) ? s.slice(0, -1) : /a$/.test(s) ? `${s}h` : s)); // Baqara / Baqarah
  each((s) => [s.replace(/i(?=[bdfghjklmnqrstz]+$)/, "ee"), s.replace(/u(?=[bdfghjklmnqrstz]+$)/, "oo"), s.replace(/a(?=[bdfghjklmnqrstz]+$)/, "aa")]); // Yasin / Yaseen, Nur / Noor, Ikhlas / Ikhlaas
  each((s) => [s.replace(/q/g, "k").replace(/Q/g, "K"), s.replace(/dh/g, "z").replace(/Dh/g, "Z")]);
  if (bare === plain) return [...out];
  const art = plain.slice(0, plain.length - bare.length - 1);
  return [...out].flatMap((s) => [s, `${art} ${s}`, `Al ${s}`]);
}
const unmark = (s) => s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\{\{lang\|[^}]*\}\}/g, "").replace(/\{\{transliteration\|ar\|(?:DIN\|)?([^}]*)\}\}/gi, "«$1»").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/<br ?\/?>/g, ", ").replace(/''+/g, "");
/** The 114 surahs: quran.com's and alquran.cloud's transliterations and English names, Wikipedia's second names (Bani Isra'il, Ad-Dahr) and
 *  redirects; every Arabic name in its usual spellings, and all of them after "Surah". */
export async function surahs() {
  const a = (await get("https://api.quran.com/api/v4/chapters")).chapters, b = (await get("https://api.alquran.cloud/v1/surah")).data;
  const w = await wikitext("List of chapters in the Quran", WP), rows = new Map();
  for (const m of w.matchAll(/^\|\s*(\d+)\s*(?:\|\||\n\|)\s*(\[\[[\s\S]*?)(?=^\|\s*\d+\s*(?:\|\||\n\|)\s*\[\[|^\|\})/gm)) rows.set(Number(m[1]), m[2]);
  if (a.length !== 114 || b.length !== 114 || rows.size !== 114) throw new Error(`surahs: ${a.length}/${b.length}/${rows.size}`);
  const red = new Map();
  const pageOf = new Map([...rows].map(([n, t]) => [n, t.match(/\[\[([^\]|#]+)/)[1].trim()]));
  for (const [al, to] of Object.entries(await redirects([...pageOf.values()], { fragments: false, junk: /verse|ayat|\d{2}|chapter|pickthall|translation|night journey|event/i }))) (red.get(to) ?? red.set(to, []).get(to)).push(al);
  return a.map((x, i) => {
    const t = rows.get(x.id), cells = unmark(t).split("||"), head = cells[0].split(/\n\|/);
    const arabic = [x.name_simple, b[i].englishName, ...[...unmark(t).matchAll(/«([^»]+)»/g)].slice(0, 4).map((m) => m[1]), ...[...cells[0].matchAll(/\(([^)]+)\)/g)].map((m) => m[1]), head[0].split(/[\n(]/)[0], ...(red.get(pageOf.get(x.id)) ?? [])];
    const english = [x.translated_name.name, b[i].englishNameTranslation, ...(head[2] ?? "").split(/,|\n/)].map((s) => s.trim()).filter((s) => /^[A-Z][\w' -]{2,40}$/.test(s));
    return { n: x.id, name: x.name_simple, place: x.revelation_place, verses: x.verses_count, english: unique(english), arabic: unique(arabic.map((s) => s.trim().replace(/^(surah?|surat|sūrat?|soorah?)[- ]+(?=\w)/i, "")).filter((s) => /^[\p{L}' ʿʾ’‘`ʼ-]{2,40}$/u.test(s) && !NOT_SURAH.test(s))) };
  });
}
/** Redirects that are numbers, other subjects or God's names rather than the surah's. */
const NOT_SURAH = /^([IVXL]+|God|Badr|Second surah|Seven .*|(Koran|Quran|Qur'an) .*|Al-Aqsa Mosque|Ababil.*|All-merciful|of the .*)$/i;

/** Month names from the calendar's own table, Wikipedia's redirects, in their usual spellings. */
async function islamicMonths() {
  const w = await wikitext("Islamic calendar", WP), t = w.split(/^==Months/m)[1].split(/^===/m)[0], out = [];
  for (const row of t.split(/\n\|-/)) {
    const m = row.match(/\|\s*(\d+)\s*\|\|/), l = row.match(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/);
    if (m && l) out.push({ n: Number(m[1]), page: l[1], said: [...row.split("lang|ar")[0].matchAll(/transliteration\|ar\|(?:\[\[)?([^}\]]+)/g)].map((x) => x[1]) });
  }
  if (out.length !== 12) throw new Error(`months: ${out.length}`);
  const red = await redirects(out.map((o) => o.page));
  return out.map((o) => ({ name: noParen(o.page), aliases: unique([...o.said, ...Object.entries(red).filter(([, p]) => p === o.page).map(([a]) => a)].filter((s) => /^[\p{L}' ʿʾ’‘`ʼ-]{2,40}$/u.test(s)).flatMap((s) => [s, ...spellings(s)])) }));
}

/** Pew Research Center's estimates by country (the data behind its interactive table): share of Muslims in 2020. */
async function muslimShare() {
  const h = await get("https://www.pewresearch.org/religion/feature/religious-composition-by-country-2010-2020/", { text: true });
  const by = new Map();
  for (const m of h.matchAll(/"Country":"([^"]+)","Year":"2020","isRegion":"false","Total":"100","Christians":"[^"]*","Muslims":"([\d.]+)"/g)) by.set(m[1], Number(m[2]));
  if (by.size < 150) throw new Error(`Pew: ${by.size} countries`);
  return [...by].filter(([, p]) => p > 50).sort((x, y) => y[1] - x[1]);
}

/** Scholars and scientists of the medieval Islamic world: Wikipedia's list + everyone in its categories by century and field. */
async function goldenAge() {
  const w = (await wikitext("List of scientists in medieval Islamic world", WP)).split(/^== Astronomers ==$/m)[1].split(/^==\s*See also/m)[0];
  const rows = w.split("\n").filter((l) => /^\*/.test(l)).map((l) => links(l.replace(/<ref[\s\S]*?(<\/ref>|\/>)|\[\[File:[\s\S]*$/g, ""))[0]).filter(Boolean).map(({ title, text }) => ({ name: noParen(text ?? title), page: title, aliases: [noParen(title)] }));
  const cats = ["Astronomers", "Mathematicians", "Physicians", "Chemists", "Geographers", "Philosophers", "Physicists"].map((f) => `${f} of the medieval Islamic world`).concat("Alchemists of the medieval Islamic world", "Scientists of the medieval Islamic world", "Inventors of the medieval Islamic world", "Botanists of the medieval Islamic world", "Astrologers of the medieval Islamic world", "Pharmacologists of the medieval Islamic world");
  const more = [];
  for (const c of cats) more.push(...(await subcats(c)));
  return [...rows, ...more.map((t) => ({ name: noParen(t), page: t, aliases: [] }))];
}
/** Pages in a Wikipedia category and its subcategories (two levels). */
async function subcats(cat, depth = 2, host = WP) {
  const out = [];
  let cont = {};
  for (;;) {
    const d = await api(host, { action: "query", list: "categorymembers", cmtitle: `Category:${cat}`, cmlimit: "500", cmnamespace: "0|14", ...cont });
    for (const m of d.query.categorymembers) m.ns === 14 ? depth && out.push(...(await subcats(m.title.replace(/^Category:/, ""), depth - 1, host))) : out.push(m.title);
    if (!d.continue) return unique(out);
    cont = { cmcontinue: d.continue.cmcontinue };
  }
}

// ── memes ────────────────────────────────────────────────────────────────────
const MEME = "https://meme.fandom.com", RAGE = "https://rage-comic.fandom.com";
/** Never in a list: slurs, hate, sex, abuse, death hoaxes, private people. */
const FOUL = /n[i1*]gg|\bn\*|f[a4]gg?|retard|tranny|\bchink|\bspic\b|\brape|nazi|hitler|holocaust|jew|heil|osama|isis|9\/11|suicide|hentai|ahegao|porn|\bsex|boob|tidd|\bass\b|shit|fuck|f\*|bitch|cunt|whore|slut|dick|penis|cum\b|naked|nude|nsfw|r(ule)? ?34|pedo|incest|kill|murder|shoot|terror|corona|covid|ebola|lynch|stabbing|decapitat|epstein|charlie kirk|kirkif|crash|serbia|kebab|hamas|israel|palest|allah|muslim|islam|jesus|god\b|happy merchant|chris-?chan|sonichu|schlick/i;
async function wikiPages(host, cats) {
  const out = [];
  for (const c of cats) out.push(...(await category(c, host)).map((x) => x.title));
  return unique(out);
}
/** A wiki's pages, clean: no galleries, translations or foul names; its redirects (not section ones) as aliases. */
async function wikiMemes(host, titles) {
  const ok = titles.filter((t) => !/\/|:|^(List|Rage Comics|Rage Maker|Meme Generator|Stoner Comics)/.test(t) && !FOUL.test(t));
  const by = new Map(ok.map((t) => [t, { name: noParen(t), aliases: [], page: "" }]));
  for (const [al, to] of await redirectsOf(ok, host)) if (!FOUL.test(al) && !/\//.test(al)) by.get(to)?.aliases.push(noParen(al));
  return [...by.values()];
}

export default {
  WW2_BATTLES: battles(["Q362"], "World War II", ["List of World War II battles"], ww2Rows),
  WW1_BATTLES: battles(["Q361"], "World War I", ["List of military engagements of World War I"], ww1Rows),
  NAPOLEONIC_BATTLES: battles(["Q78994", "Q83085"], "the French Revolutionary and Napoleonic Wars", NAPOLEON_PAGES, battleRows),
  WW2_OPERATIONS: operations,
  WW2_TANKS: async () => {
    const all = await enrich(merge(await tanks()), { junk: /class|variants|history/i });
    for (const e of all) e.own = unique(tankShort(e.name)), (e.aliases = unique(e.aliases.flatMap(tankShort)));
    return result("Wikipedia: List of armoured fighting vehicles of World War II (every tank, tankette, tank destroyer, assault gun and self-propelled gun on it), ranked by Wikidata sitelinks, redirects as aliases", all, { nicknames: true });
  },
  WW2_PLANES: async () => {
    const all = await enrich(merge(await planes()), { junk: /variants|operators|squadron|specifications/i });
    for (const e of all) e.own = unique(planeShort(e.name)), (e.aliases = unique(e.aliases.flatMap(planeShort).concat(e.aliases)));
    return result(`Wikipedia: ${PLANES} (all sections but rockets, drones and missiles), ranked by Wikidata sitelinks, redirects as aliases`, all, { nicknames: true });
  },
  BATTLESHIPS: async () => result("Wikipedia: List of battleships (every battleship built or laid down from the late 1880s to 1946), ranked by Wikidata sitelinks, redirects as aliases",
    await enrich(merge(await battleships()), { junk: SHIP_JUNK }), { nicknames: true }),
  CANADA_WARS: async () => result("Wikipedia: List of wars involving Canada (before and after 1867), ranked by Wikidata sitelinks, redirects as aliases", await enrich(merge(await canadaWars()), { junk: /casualt|battle|raid on|genocide|attack|^U\.?S\.?\b|American (occup|inva|bomb)|aggression|against|strikes|deaths|^(Iraq|Iraqi|Civil) War$|native|financial|rise to power|involvement|spillover/i }), { nicknames: true }),
  MUSLIM_DYNASTIES: async () => {
    const all = await enrich(merge(await dynasties()), { junk: /history|list|culture|architecture|flag|army|military|economy|rulers|terror/i });
    for (const e of all) e.own = unique(dynShort(e.name)), (e.aliases = unique([...e.aliases, ...e.aliases.flatMap(dynShort)]));
    return result("Wikipedia: List of Muslim states and dynasties, ranked by Wikidata sitelinks, redirects as aliases", all, { nicknames: true });
  },
  QURAN_SURAHS: async () => {
    const all = (await surahs()).map((x) => {
      const said = unique(x.arabic.flatMap((n) => [n, ...spellings(n)]));
      return { name: x.name, score: 0, own: unique([...spellings(x.name), ...x.english]), aliases: unique([...said, ...said.flatMap((n) => [`Surah ${n}`, `Surat ${n}`, `Sura ${n}`]), `Surah ${x.n}`, `Surah ${x.english[0]}`]) };
    });
    return { ...result("Quran.com API (api.quran.com/api/v4/chapters) + AlQuran.cloud API (api.alquran.cloud/v1/surah): all 114 surahs, their transliterations and English names; second names and spellings from Wikipedia: List of chapters in the Quran and its redirects", all, { cuts: { plankton: 0, schooler: 0, rare: 0 }, nicknames: true }), method: "The complete set of 114. No ranking: the prompt hand-tiers the best-known ones. Aliases: every transliteration in its usual English spellings, with and without the article and \"Surah\"." };
  },
  ISLAMIC_MONTHS: async () => ({ ...result("Wikipedia: Islamic calendar (the 12 months), redirects to each month's page and their usual English spellings", (await islamicMonths()).map((e) => ({ ...e, score: 0 })), { cuts: { plankton: 0, schooler: 0, rare: 0 }, nicknames: true }), method: "The complete set of 12, tiered by hand in the prompt." }),
  MUSLIM_COUNTRIES: async () => {
    const all = (await muslimShare()).map(([name]) => ({ name, page: name, aliases: [] }));
    const byName = await wikiRedirects(all.map((e) => e.page), WP, /history|people|demograph|econom|politic|geograph|government|name|culture|language|\d|^List|of the|flag|\bin\b|tourism|climate/i);
    for (const e of all) e.score = 0, (e.aliases = Object.entries(byName).filter(([, p]) => p === e.name).map(([a]) => a).filter((a) => a.length < 45));
    return { ...result("Pew Research Center, Religious Composition by Country (2025 release): every country and territory it estimates was more than half Muslim in 2020; Wikipedia's redirects as aliases", all, { cuts: { plankton: 0, schooler: 0, rare: 0 }, nicknames: true }), method: "The whole set over 50%, tiered by hand in the prompt." };
  },
  GOLDEN_AGE_SCHOLARS: async () => result("Wikipedia: List of scientists in medieval Islamic world + the categories of astronomers, mathematicians, physicians, chemists, geographers, philosophers, physicists and inventors of the medieval Islamic world, ranked by Wikidata sitelinks, redirects as aliases", await enrich(merge(await goldenAge()), { junk: /list|book|school|theory|works|canon|theorem|problem|crater/i }), { nicknames: true }),
  RAGE_COMICS: async () => {
    const all = merge([...(await wikiMemes(RAGE, await wikiPages(RAGE, ["Rage Comics", "Characters"]))), ...(await wikiMemes(MEME, await wikiPages(MEME, ["Rage Faces", "Rage Comics"])))].map((e) => ({ ...e })).filter((e) => !NOT_RAGE.test(e.name)));
    for (const e of all) e.score = 0;
    return { ...result("Rage Comics Wiki (rage-comic.fandom.com): Category:Rage Comics + Category:Characters + Meme Wiki (meme.fandom.com): Category:Rage Faces + Category:Rage Comics, minus galleries, Trollge horror stories and foul names; both wikis' redirects as aliases", all, { cuts: { plankton: 0, schooler: 0, rare: 0 }, nicknames: true }), method: "Unranked: the prompt hand-tiers the famous faces." };
  },
};

/** On those wikis but not a rage comic face: Trollge horror stories, other memes, websites. */
const NOT_RAGE = /Trollge|Acid Refuge|Alone World|Ancient Darkness|Anti-ruler|Boiling Stars|Carlos Ramirez|Clockwork|Eldritch|ExpertDeath|HeadBanger|Malicious Bunny|Maw Troll|Nature's Corruption|Nikocado|Old Man On|Omniversal|Redphoenix|cherry demon|The Ruler|Weeping God|Trickedface|Void Troll|Yellowman|Stiltman|^(Chad|Doge|NPC|German|Pepe the Frog|Sanic|Spingebab|Wojak|Psycho Wojak|Polandball|Cat .*|Clever Girl|Doodpool|Raven Corella|Troll Science|Genius)$|[\u0400-\u04ff]/i;
