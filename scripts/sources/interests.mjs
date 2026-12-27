// Group interests beyond games: military history and Islam.
// Wikidata's query service and Wikipedia's API refuse this machine, so military lists come from DBpedia (the database made
// from English Wikipedia: categories, redirects, how many languages have a page) and are checked against a second site, the
// Military Wiki (military-history.fandom.com). Familiarity = number of language editions (the same idea as sitelinks).
import { api, category, get, key, noParen, redirectsOf, wikitext } from "../lib.mjs";

const MIL = "https://military-history.fandom.com";
const unique = (l) => [...new Set(l)];
const RES = "http://dbpedia.org/resource/";

// ── DBpedia ──────────────────────────────────────────────────────────────────
const dbp = async (q) => (await get("https://dbpedia.org/sparql?format=application%2Fsparql-results%2Bjson&query=" + encodeURIComponent(q))).results.bindings
  .map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
const iri = (t) => `<${RES}${t.replace(/ /g, "_").replace(/"/g, "%22").replace(/`/g, "%60")}>`;
const titleOf = (u) => u.replace(RES, "").replace(/%22/g, '"').replace(/%60/g, "`").replace(/_/g, " ");
const okTitle = (t) => t && !/[<>{}|\\^\[\]\n]/.test(t);
async function batched(titles, q, size = 40) {
  const out = [], l = unique(titles.filter(okTitle));
  for (let i = 0; i < l.length; i += size) out.push(...await dbp(q(l.slice(i, i + size).map(iri).join(" "))));
  return out;
}
/** Every category up to `depth` hops under these ones (a skipped category's own children are skipped too). */
async function catTree(roots, depth, skip = /$^/, only = /./) {
  const seen = new Set(roots);
  let level = roots;
  for (let d = 0; d < depth && level.length; d++) {
    const rows = await batched(level.map((c) => `Category:${c}`), (v) => `SELECT DISTINCT ?c WHERE { VALUES ?p { ${v} } ?c skos:broader ?p }`);
    level = unique(rows.map((r) => titleOf(r.c).replace(/^Category:/, ""))).filter((c) => !seen.has(c) && !skip.test(c) && only.test(c));
    level.forEach((c) => seen.add(c));
  }
  return [...seen];
}
const members = async (cats) => unique((await batched(cats.map((c) => `Category:${c}`), (v) => `SELECT DISTINCT ?x WHERE { VALUES ?c { ${v} } ?x dct:subject ?c }`)).map((r) => titleOf(r.x)));
/** Old and other titles → the page they lead to. */
const targets = async (titles) => new Map((await batched(titles, (v) => `SELECT DISTINCT ?s ?t WHERE { VALUES ?s { ${v} } ?s dbo:wikiPageRedirects ?t }`)).map((r) => [titleOf(r.s), titleOf(r.t)]));
/** Number of other-language DBpedias with a page about it: how known a thing is. */
const languages = async (titles) => new Map((await batched(titles, (v) => `SELECT ?s (COUNT(DISTINCT ?o) AS ?n) WHERE { VALUES ?s { ${v} } ?s owl:sameAs ?o . FILTER(REGEX(STR(?o), "^http://[a-z-]+[.]dbpedia[.]org/")) } GROUP BY ?s`)).map((r) => [titleOf(r.s), Number(r.n)]));
const redirectsTo = async (titles) => (await batched(titles, (v) => `SELECT DISTINCT ?r ?t WHERE { VALUES ?t { ${v} } ?r dbo:wikiPageRedirects ?t }`, 25)).map((r) => [titleOf(r.r), titleOf(r.t)]);

// ── Military Wiki ────────────────────────────────────────────────────────────
/** Every [[link]] on a line of wikitext: { title, text }. */
const links = (w) => [...w.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").matchAll(/\[\[([^\]|#]*)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)]
  .filter((m) => m[1].trim() && !/^(File|Image|Category|wikt|:|[a-z]{2}:)/i.test(m[1].trim()))
  .map((m) => ({ title: cap(m[1].trim().replace(/_/g, " ")), section: !!m[2], text: (m[3] ?? m[1]).replace(/'''?|<[^>]+>/g, "").replace(/\s+/g, " ").trim() }));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** First link of every bullet / table row of a list page. */
const firstLinks = (w) => w.split(/\n(?=[*#|!])/).filter((l) => /^([*#]+|\|(?![-}+]))/.test(l)).map((l) => links(l)[0]).filter(Boolean);
async function milTree(roots, depth, skip = /$^/) {
  const seen = new Set(roots), pages = [];
  let level = roots;
  for (let d = 0; d <= depth && level.length; d++) {
    const next = [];
    for (const c of level) {
      let cont = {};
      for (;;) {
        const r = await api(MIL, { action: "query", list: "categorymembers", cmtitle: `Category:${c}`, cmlimit: "500", cmnamespace: "0|14", ...cont });
        for (const m of r.query.categorymembers) if (m.ns === 0) pages.push(m.title); else next.push(m.title.replace(/^Category:/, ""));
        if (!r.continue) break;
        cont = { cmcontinue: r.continue.cmcontinue };
      }
    }
    level = unique(next).filter((c) => !seen.has(c) && !skip.test(c));
    level.forEach((c) => seen.add(c));
  }
  return unique(pages);
}

// ── building a list ──────────────────────────────────────────────────────────
const JUNK = /\b(unnamed|unknown|order of battle|casualties|aftermath|background|history of|timeline|wiki|template|disambiguation|in popular culture|in fiction)\b|^(List|Lists|Index|Outline|Timeline|Bibliography|Comparison|History|Order of battle|User|Draft) (of|for|:)?/i;
/**
 * pages: Wikipedia titles from both sources. → a list result: names (the page's own title without brackets), best known first, with every
 * redirect and short form as an alias. A shared alias goes to the best-known owner ("El Alamein" = the second battle).
 *   extra: [{ name, aliases }] answers without a page of their own; short(name) → short forms; alias(a, name) → keep this alias?
 */
async function build({ source, method, pages, extra = [], keep = () => true, short = () => [], shortAlias = short, alias = () => true, rename = (n) => n, cuts = [0.04, 0.2], prior = [], exact }) {
  pages = unique(pages.filter(okTitle)).filter((t) => !JUNK.test(t) && keep(t));
  extra = [...extra];
  const to = await targets([...pages, ...extra.map((x) => x.page).filter(Boolean), ...prior.map((x) => x[1])]), byPage = new Map();
  for (const t of pages) {
    const page = to.get(t) ?? t;
    if (page !== t && (!keep(page) || JUNK.test(page))) { extra.push({ name: rename(noParen(t)) }); continue; } // a redirect into something broader: still a real name
    const e = byPage.get(page) ?? byPage.set(page, { name: rename(noParen(page)), page, aliases: [], score: 0 }).get(page);
    if (page !== t) e.aliases.push(noParen(t));
  }
  const n = await languages([...byPage.keys(), ...extra.map((x) => to.get(x.page) ?? x.page).filter(Boolean)]);
  for (const [p, e] of byPage) e.score = n.get(p) ?? 0;
  for (const [r, t] of await redirectsTo([...byPage.keys()])) if (!JUNK.test(r)) byPage.get(t)?.aliases.push(noParen(r));
  for (const [r, t] of await redirectsOf([...byPage.keys()], MIL).catch(() => [])) if (!JUNK.test(r)) byPage.get(t)?.aliases.push(noParen(r));
  const byName = new Map(), owner = new Map();
  const put = (e) => {
    const o = byName.get(key(e.name));
    if (o) o.aliases.push(...e.aliases);
    else byName.set(key(e.name), { ...e, aliases: [...e.aliases] });
  };
  const ranked = [...byPage.values()].sort((a, b) => b.score - a.score);
  ranked.forEach(put);
  for (const e of ranked) for (const a of e.aliases) if (!owner.has(key(a))) owner.set(key(a), byName.get(key(e.name)));
  // Answers without a page: another name of a page we have, or a new answer.
  for (const x of extra) {
    const page = to.get(x.page) ?? x.page, o = byPage.has(page) ? byName.get(key(byPage.get(page).name)) : byName.get(key(x.name)) ?? owner.get(key(x.name));
    if (o) o.aliases.push(x.name, ...(x.aliases ?? []));
    else put({ aliases: [], ...x, score: x.score ?? n.get(page) ?? 0 });
  }
  const list = [...byName.values()].filter((e) => key(e.name)).sort((a, b) => b.score - a.score), aliases = {}, taken = new Set(byName.keys());
  const give = (e, a) => { a = a.replace(/\s+/g, " ").trim(); const k = key(a); if (k.length > 1 && a.length < 60 && !taken.has(k) && alias(a, e.name)) { taken.add(k); aliases[a] = e.name; } };
  // Names a source gives outright ("Frank" = Ki-84) beat every guess.
  for (const [a, page] of prior) { const o = byPage.get(to.get(page) ?? page), e = byName.get(key(o?.name ?? page)); if (e) give(e, a); }
  for (const e of list) for (const a of short(e.name)) give(e, a);
  for (const e of list) for (const a of unique(e.aliases)) give(e, a);
  for (const e of list) for (const a of unique(e.aliases)) for (const s of shortAlias(a, e.name)) give(e, s);
  const [s, r] = cuts.map((c) => Math.round(list.length * c)), names = list.map((e) => e.name);
  return { source, method: `${method} Ranked by how many language editions have a page (DBpedia).`, shortForms: "surnames",
    tiers: { schooler: names.slice(0, s), rare: names.slice(s, r), "deep-cut": names.slice(r) }, aliases, ...(exact && { exact }) };
}

// ── battles ──────────────────────────────────────────────────────────────────
/** "Battle of the Somme" → "Somme", "Operation Overlord" → "Overlord", "Guadalcanal campaign" → "Guadalcanal". */
const NTH = /^(the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|1st|2nd|3rd|\d+th) /i;
const HEAD = [/^(the )?(\w+ )?(naval |air |aerial |tank )?(battles?|siege|sieges|defen[cs]e|liberation|capture|fall|relief|evacuation|bombardment|raids?|attacks?|actions?|landings?|invasion|occupation|recapture|encirclement|crossing|storming|surrender|blockade|combat|assault) (of|on|at|for|off|in) (the )?/i, /^(operations?|unternehmen|fall|case|plan) /i];
const TAIL = / (campaign|offensive|counter-?offensive|operation|landings?|raid|pocket|incident|uprising|evacuation|(strategic |defensive |offensive )+operation|expedition|airlift|salient)$/i;
export function shortBattle(name) {
  const n = name.replace(/\s*\([^)]*\)/g, "").trim(), out = [];
  if (NTH.test(n)) out.push(n.replace(NTH, ""));
  for (const s of [n, ...out]) for (const re of HEAD) if (re.test(s)) out.push(s.replace(re, ""));
  for (const s of [n, ...out]) if (TAIL.test(s)) out.push(s.replace(TAIL, ""));
  // "Battle of Crete" also as "Crete battle"
  return out.filter((s) => s.length > 2 && !/^(the|of|and|in|first|second|third|soviet|german|allied|japanese|british|american|italian|battle|naval|air)$/i.test(s));
}
const FIGHT = /\b(battles?|sieges?|operations?|campaigns?|offensives?|landings?|raids?|invasions?|defen[cs]e of|fall of|capture|liberation|relief|evacuation|pocket|uprising|line|attack|assault|crossing|counter-?attack|conquest|incident|action|blitz|drive|crusade|march|mutiny|skirmish|combat|bulge|blockade|expedition|airlift|sortie|dash|convoy|case|plan|front|war)\b|^(Fall|Unternehmen|Aktion|Plan|D-Day)/i;
const GRIM = /massacre|holocaust|genocid|atrocit|pogrom|reprisal|extermination|deportation|concentration camp|war crime|executions?|ghetto action|rape of|expulsion|murder|killing|famine|bombing of|bombings? of|air raids? on|firebomb|air raids|Operation (Reinhard|Harvest Festival|Tannenberg|Meetinghouse)\b|Aktion (T4|Erntefest|Reinhard)|Aktion$|Intelligenzaktion|Grossaktion|Großaktion|Human experiment/i;
const NOTFIGHT = /^(Aftermath|Effects|Legacy|Military history|Naval history|Prelude|Allied technological|Axis and|German prisoners|World War I|World War II|Napoleonic Wars|Peninsular War|Hundred Days)$|\b(order of battle|theatre|theater|museum|memorial|monument|cemetery|film|novel|book|game|medal|award|division|brigade|regiment|battalion|squadron|corps|command|treaty|conference|declaration|occupation of|government|resistance|strategy|people|casualties|painting|class|badge|clasp|honou?rs|day of|prisoners|museum|society|collaboration|ship|weapons|equipment|clandestine|diplomatic|economy|home front|commander|Tactics|Propaganda|codenames)\b|^(HM|US|RM)S /i;
const fight = (t) => FIGHT.test(t) && !GRIM.test(t) && !NOTFIGHT.test(t);
const isPart = async (w) => (await dbp(`SELECT DISTINCT ?s WHERE { ?s dbo:isPartOfMilitaryConflict+ dbr:${w} }`)).map((r) => titleOf(r.s));

const FIGHT_CATS = /order of battle|orders of battle|people|personnel|memorial|monument|award|medal|film|book|fiction|works|cultur|music|massacre|crime|ship|shipwreck|aircraft|\bunits?\b|formation|weapon|equipment|holocaust|bombing|museum|cemeter|novel|game|painting|intelligence|deception|mutinies|cancelled|treat|conference|occup|prisoner|veteran|recipient/i;
async function ww2() {
  const cats = await catTree(["Battles_and_operations_of_World_War_II", "Battles and operations of World War II by theatre", "Conflicts in 1940"].filter((c) => c !== "Conflicts in 1940").map((c) => c.replace(/_/g, " ")), 4, FIGHT_CATS);
  const lists = [await wikitext("List of World War II battles", MIL)];
  const ops = await operations();
  const pages = [...await isPart("World_War_II"), ...await members(cats), ...lists.flatMap(firstLinks).filter((l) => !l.section).map((l) => l.title), ...await milTree(["Battles and operations of World War II"], 3, FIGHT_CATS)];
  return { pages: pages.filter((t) => !/^(Spanish Civil|Winter War$)/.test(t)), ops };
}
const OP_LISTS = ["List of World War II military operations", "List of military operations on the Eastern Front of World War II",
  "List of naval and land-based operations in Mediterranean Sea area during World War II", "List of naval and land-based operations in Pacific Theater during World War II",
  "List of military operations in the West European Theater during World War II by year", "List of Special Operations Executive operations in World War II",
  "List of military operations in the Nordic countries during World War II"];
async function opPages() {
  const out = [];
  for (const p of OP_LISTS) out.push(await wikitext(p, MIL).catch((e) => (console.warn(`  ${p}: ${e.message}`), "")));
  return out;
}
/** Code names from the Military Wiki's (Wikipedia's) lists of WWII operations: { text, title }. Holocaust and killing operations are left out. */
async function operations() {
  const out = [];
  for (const w of await opPages()) {
    let section = "";
    for (const line of w.split("\n")) {
      const h = line.match(/^=+\s*(.*?)\s*=+$/);
      if (h) section = h[1];
      if (!/^\*/.test(line) || /genocide|see also|references|external|notes|bibliography/i.test(section) || GRIM.test(line) || /exterminat|\bjew|holocaust|murder|mass kill|bombing of|air raid|firebomb/i.test(line)) continue;
      const plain = line.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").replace(/&mdash;|&ndash;/g, "—"), l = links(plain)[0];
      // The code name is the italic/first link at the start of the line: "* ''[[Operation Aster|Aster]]'' (1944) ..."
      const m = plain.match(/^\*+\s*'*\s*\[\[([^\]]+)\]\]/), section_ = m && /#/.test(m[1]) && !/\|/.test(m[1]);
      const text = (m && l && !section_ ? l.text : plain.replace(/^\*+\s*/, "").split(/\s?\(|—|–|\{\{|\[|\s-\s|:|,|;/)[0]).replace(/'{2,}|"/g, "").replace(/\s*\([^)]*\)/g, "").trim();
      if (text && text.length < 40 && !/^http|^\d+$/.test(text)) out.push({ text: text.replace(/^Operation /, ""), title: m && l && !l.section ? l.title : "", line });
    }
  }
  return out;
}

async function operationList() {
  const { pages, ops } = await ww2(), own = /^(Operation|Unternehmen|Fall|Plan|Case) (?!of\b)/, codes = pages.filter((t) => own.test(t) && !GRIM.test(t) && !/^Operation Reinhard/.test(t));
  // "Citadel" leads to the Battle of Kursk: every "Operation X" that redirects to a battle is a code name too.
  const battlePages = unique([...pages.filter((t) => fight(t) && !own.test(t)), ...ops.map((o) => o.title).filter(Boolean)]), to = await targets(battlePages);
  const real = unique(battlePages.map((t) => to.get(t) ?? t)), n = await languages(real), extra = [];
  const more = (await redirectsTo(real)).filter(([r]) => /^(Operation|Unternehmen|Case) [A-Z]/.test(r) && !GRIM.test(r) && !/ [a-z]+$| and |\d{4}/.test(r.replace(/ \(.*/, "")));
  for (const o of ops) extra.push({ name: opName(o.text), aliases: [o.text], score: n.get(to.get(o.title) ?? o.title) ?? 0 });
  for (const [r, t] of more) extra.push({ name: noParen(r), score: Math.round((n.get(t) ?? 0) / 2) });
  return build({
    source: `${MW}: List of World War II military operations and its six sub-lists (Eastern Front, Mediterranean, Pacific, Western Europe, SOE, Nordic) + ${DB}: every "Operation ..." page or redirect that is part of World War II`,
    method: "Code names of military operations, plans and missions, 1939-45. Holocaust and massacre operations are left out.",
    pages: codes, keep: (t) => own.test(t) || fight(t), extra, short: (t) => (own.test(t) ? [t.replace(own, "")] : []), alias: (a, name) => own.test(name) || a.length > 2,
  });
}

// ── tanks, planes, ships, guns ───────────────────────────────────────────────
const KIND = /^([\d.,\/-]+|[ivx]+|[a-z]|the|of|to|in|on|and|de|by|with|a?tanks?|light|medium|heavy|super-heavy|main|battle|amphibious|flame|command|type|model|mod|mark|mk\.?|ausf\.?|class|aircraft|airplane|plane|fighter|bomber|interceptor|trainer|transport|glider|jet|gun|guns|machine|submachine|anti-tank|anti-aircraft|rifle|rifles|pistol|revolver|carbine|shotgun|launcher|rocket|grenade|flamethrower|automatic|semi-automatic|infantry|cruiser|series|project|object|prototype|experiment(al)?|family|variants?|models|vehicle|fighting|armou?red|combat|system|platform|service|evolution|machine|war|world|soviet|german|american|british|french|japanese|italian|indian|chinese|australian|modern|weight|ground|future|ready|number|special|universal|support|training|general|purpose|multi-role|multirole|tactical|advanced|attack|strike|naval|flying|boat|air|force|company|corporation|engine|single|twin|personnel|shield|roller|cm|mm)$/i;
const isShort = (s) => s.length > 1 && !s.split(/\s+/).every((w) => KIND.test(w)) && !KIND.test(s);
/** Every way to drop leading words: "North American P-51 Mustang" → "P-51 Mustang", "Mustang"; and the bare designation, "P-51". */
function tails(name) {
  const w = name.split(" "), out = [];
  for (let i = 1; i < w.length; i++) out.push(w.slice(i).join(" "));
  for (const t of w) if (/\d/.test(t) && /[A-Za-z]/.test(t)) out.push(t);
  return out.filter((s) => isShort(s) && !/^(and|of|the|on|in|for|to|de)\b/i.test(s));
}
/** Short forms of an old name: only when it opens with the same maker ("Nakajima Kate" → Kate, not "Whistling Death" → Death); else just the designation. */
const tailsOfAlias = (a, name) => (a.split(" ")[0] === name.split(" ")[0] || /\d/.test(a.split(" ")[0]) ? tails(a) : a.split(" ").filter((t) => /\d/.test(t) && /[A-Za-z]/.test(t) && isShort(t)));
const WORDY = (a) => a.split(" ").length < 7 && !/\b(crash|accident|service|variants|operators|experimental|crew|serial)\b/i.test(a);
/** "Sherman tank", "Lee–Enfield rifle" → without the last, general word. */
const noKind = (n) => n.replace(/\s+(main battle tank|(light|medium|heavy|cruiser|infantry|super-heavy) tank|tank|submachine gun|machine gun|machine pistol|anti-tank rifle|anti-materiel rifle|rifle|carbine|pistol|revolver|shotgun|assault rifle|sniper rifle|gun|flamethrower|rocket launcher)$/i, "");
const gear = (n) => { if (n.includes("/")) return unique(n.split("/").flatMap((x) => [x.trim(), ...gear(x.trim())])).filter(isShort); const b = noKind(n); return unique([...(b !== n && key(b).length > 2 && !KIND.test(b) ? [b] : []), ...[...tails(b), ...(b !== n ? tails(n) : [])].filter(isShort)]); };
const NOTGEAR = /^(Tanks (in|of)|Tank (in|classification)|History|Development|List|Comparison|Variants|Operators|Lend-Lease|Combat history|Post-|Interwar|Cold War|Soviet tank|German tank|British|French tanks|Italian tanks|American tank|Japanese tank)|\b(order of battle|Battalion|Regiment|Division|Brigade|Museum|operators|Military|Company|Factory|battle of|Corps|Committee|Program|Programme|variants|production|design|losses|problems|ammunition|cartridge|armou?r|engine|in service|camouflage|gun sight|manufacturer|doctrine|history)\b/i;

/** On the tank categories but not a tank: factories, parts, tools, groups and people. */
const NOT_TANK = /^(Nahverteidigungswaffe|Alfred-Ingemar Berndt|Nahkampfkanone 1|Bomb|Nibelungenwerk|Vertical volute.*|Minenabwurf.*|Nebelkerzen.*|OKMO|KMT 5 M|.*replacement process|Nazir rocket.*|Continental AV1790|Nuffield.*|Chrysler A57.*|M32 tank recovery.*|Mobile personnel.*|.*fire control.*|M250.*|Schmalturm|Carro armato|Panzer|Zielfahrzeug 68|Tiger tank|Challenger tank|Patton tank|(Light|Heavy|Medium|Cruiser|Infantry|Super-heavy|Female|Male|Amphibious|Steam|Steam Wheel)? ?tanks?( of .*)?|Tigerfibel|Tanks Break Through!|Battle sled|Mobile Protected Firepower|FV300 Series)$/i;
async function tanks() {
  const cats = await catTree(["Tanks by country"], 5, /battle(s)? involving|Factory|history|personnel|museum|films|regiment|warfare|variants/i, /tanks\b/i);
  const pages = [...await members(cats), ...await milTree(["Tanks by country"], 3, /battles|history|regiment|\bunits?\b|warfare|gun|formation|self-propelled|destroyer|^(?!.*tank)/i)];
  return build({
    source: `${DB}: category tree "Tanks by country" + ${MW}: the same category tree`, method: "Tank models of every country, from 1915 to today, prototypes included.",
    pages, keep: (t) => !NOTGEAR.test(t) && !NOT_TANK.test(noParen(t)) && !/\b(howitzer|self-propelled|tank destroyer|armou?red (car|personnel|recovery)|bridgelayer|mine|bulldozer|Trench|Ltd|Works|gun|mm|Funnies|Vickers-Armstrongs|service|models|encounter|monument|KwK|Post–World|experiment)\b/i.test(t), short: gear, shortAlias: (a, n) => [...tailsOfAlias(a, n), ...(noKind(a) !== a && !KIND.test(noKind(a)) ? [noKind(a)] : [])], alias: WORDY,
  });
}
const PLANE_SECTIONS = /Glider|Rockets|Lighter|Missile/i;
async function planes() {
  const w = await wikitext("List of aircraft of World War II", MIL), pages = [];
  let sec = "", top = "";
  for (const line of w.split("\n")) {
    const h2 = line.match(/^==([^=]+)==$/), h = line.match(/^={2,4}\s*([^=]+?)\s*=+$/);
    if (h2) top = h2[1];
    if (h) sec = h[1];
    if (/See also|References|External|Experimental/i.test(top) || /missile|rocket|lighter|engine research|misc research|behaviour/i.test(sec) || !/^\|(?![-}+])/.test(line)) continue;
    const l = links(line.split("||")[0])[0];
    if (l) pages.push(l.title);
  }
  const cats = ["1930s", "1940s"].flatMap((d) => ["British", "German", "Soviet and Russian", "Soviet", "United States", "Japanese", "Italian", "French", "Polish", "Dutch", "Czechoslovakian", "Romanian", "Australian", "Canadian", "Hungarian", "Finnish", "Swedish", "Yugoslav"].flatMap((c) => ["fighter", "bomber", "attack", "patrol", "military transport", "military reconnaissance", "military trainer", "ground attack"].map((k) => `${d} ${c} ${k} aircraft`)));
  // The categories run 1930-49: keep a plane from them only if it also is in a World War II category or first flew by 1945.
  const flown = new Set(await members(Array.from({ length: 11 }, (_, i) => `Aircraft first flown in ${1935 + i}`))), extraPages = (await members(cats)).filter((t) => flown.has(t));
  // "Zeke", "Betty", "Frank": what the Allies called Japanese planes.
  const codes = [...(await wikitext("World War II Allied names for Japanese aircraft", MIL)).matchAll(/^\|\s*([A-Z][a-z]+)\s*\|\|\s*\[\[([^\]|]+)(?:\|[^\]]*)?\]\][^\n]*/gm)].filter((m) => !/fictional/i.test(m[0])).map((m) => [m[1], m[2]]);
  if (codes.length < 80) throw new Error(`Allied names: ${codes.length}`);
  extraPages.push("Vought V-173", "Vought XF5U", "Piper J-3 Cub", "Hughes H-4 Hercules"); // experimental or civil types the lists skip; all being built or flying by 1945
  return build({
    prior: codes,
    source: `${MW}: List of aircraft of World War II (service aircraft and prototypes) + ${DB}: military aircraft of the 1930s and 1940s that first flew in 1935-45 + ${MW}: World War II Allied names for Japanese aircraft`,
    method: "Military aircraft of World War II: service types and prototypes, no missiles or balloons.",
    pages: [...pages, ...extraPages], keep: (t) => !NOTGEAR.test(t) && !/family$|\bvariants\b|^(United Kingdom|Kingdom of|Germany|Soviet Union|Night fighter)/i.test(t), short: tails, shortAlias: tailsOfAlias, alias: WORDY,
  });
}
async function jets() {
  const gens = await catTree(["Jet fighters"], 3, /pilot|unit|film|squadron|museum|incident/i);
  const fighterCats = ["1940s", "1950s", "1960s", "1970s", "1980s", "1990s", "2000s", "2010s", "2020s"].flatMap((d) => ["United States", "Soviet", "Soviet and Russian", "Russian", "British", "French", "German", "Swedish", "Chinese", "Indian", "Italian", "Japanese", "Israeli", "International", "Canadian", "South Korean", "Turkish", "Taiwanese", "Argentine", "Swiss", "Spanish", "Egyptian", "Iranian", "Pakistani", "Yugoslav", "South African", "Australian"].map((c) => `${d} ${c} fighter aircraft`));
  const jet = new Set(await members(["Single-engined jet aircraft", "Twinjets", "Trijets", "Stealth aircraft", "Second-generation jet fighters", "Supersonic aircraft", "Mixed-power aircraft", "Rocket-powered aircraft"]));
  // Strike versions and test planes the categories file elsewhere, but everyone calls them fighters.
  const more = ["Lockheed F-117 Nighthawk", "Boeing X-32", "Lockheed Martin X-35", "Panavia Tornado", "British Aerospace Sea Harrier", "General Dynamics F-111 Aardvark"];
  const pages = [...more, ...(await members(gens)), ...(await members(fighterCats)).filter((t) => jet.has(t))];
  return build({
    source: `${DB}: category tree "Jet fighters" + fighter aircraft by country and decade that are also in a jet category`, method: "Jet fighters of every country, 1939 to today, prototypes included.",
    pages, keep: (t) => !NOTGEAR.test(t) && !/generation|\bfamily\b|competition|incident|accident|\bcrash|engagement|shootdown|^Fighter|Air Combat Fighter|unmanned/i.test(t), short: tails, shortAlias: tailsOfAlias, alias: WORDY,
  });
}
const NAVY = /^(USS|HMS|HMCS|HMAS|SMS|SM|USSR|ARA|ORP|(Austro-Hungarian|Japanese|French|German|Italian|Russian|Soviet|Spanish|Greek|Turkish|Ottoman|Chilean|Brazilian|Argentine|Danish|Dutch|Swedish|Norwegian|Chinese|Portuguese)( (dreadnought|fast|ironclad|coastal defen[cs]e))? (battleship|ironclad|ship|warship|battlecruiser|cruiser)) /;
async function battleships() {
  const cats = await catTree(["Battleships"], 5, /ironclad|monitor|squadron|unit|sunk by|List|museum|film|people|battlecruiser|class of|Coastal defen|gun|book|model|Naval battle/i);
  const w = await wikitext("List of battleships", MIL);
  const pages = [...await members(cats), ...w.split("\n").flatMap(links).map((l) => l.title)].filter((t) => NAVY.test(t) || /^(Brazilian|Greek|Turkish|Chilean) .*battleship|^(Yavuz|Mikasa|TCG)/.test(t));
  return build({
    source: `${DB}: category tree "Battleships" + ${MW}: List of battleships`, method: "Every navy's battleships, pre-dreadnoughts and dreadnoughts, ships that were never finished included.",
    pages, keep: (t) => !/-class|battlecruiser|\bclass\b/i.test(t), short: (n) => { const s = n.replace(NAVY, ""); return s !== n && s.length > 2 ? [s] : []; },
  });
}
async function guns() {
  const w = await wikitext("List of World War II infantry weapons", MIL), pages = [];
  let sec = "";
  for (const line of w.split("\n")) {
    const h = line.match(/^={3,4}\s*([^=]+?)\s*=+$/);
    if (h) sec = h[1];
    if (/^\*/.test(line) && !/edged|blade|grenades?$|mines?$|mortar|obstacle|guided|vehicle|discharger|explosives$/i.test(sec)) { const l = links(line)[0]; if (l) pages.push(l.title); }
  }
  const cats = (await catTree(["World War II infantry weapons", "World War II firearms", "World War II small arms"], 3, /grenade|mortar|mine|knive|blade|bayonet|ammunition/i));
  const all = (await members(cats)).filter((t) => !/grenade(?! launcher)|mortar|\bmine\b|bayonet|sword|knife|dagger|bangalore|ammunition|cartridge|magazine|helmet|bomb\b|gunto|satchel|cocktail|charge|howitzer|\d\s?(mm|cm)\b.*(gun|howitzer|cannon)|field gun|mountain gun|anti-tank gun|Suicide|Hafthohlladung|Panzerwurfmine|Teller|Schu-mine/i.test(t));
  return build({
    source: `${MW}: List of World War II infantry weapons (pistols, submachine guns, rifles, shotguns, machine guns, anti-tank weapons, flamethrowers) + ${DB}: category tree "World War II infantry weapons"`,
    method: "Guns one or a few soldiers carried in World War II. Grenades, mortars, mines, blades and artillery are left out.",
    pages: [...pages, ...all], keep: (t) => !NOTGEAR.test(t) && !/^(RPG-|RG-4|Brixia|Captured )/.test(t) && !/^(Grenade|Bayonet|Mortar|Mauser|Beretta|Colt|Submachine gun|Rifle|Machine gun|Pistol|Molotov)$|grenade$|cocktail|mine$|bayonet|\bknife|sword|\bbomb$/i.test(t), short: gear, shortAlias: (a, n) => [...tailsOfAlias(a, n), ...(noKind(a) !== a && !KIND.test(noKind(a)) ? [noKind(a)] : [])], alias: WORDY,
  });
}

// ── ranks ────────────────────────────────────────────────────────────────────
async function rankNames() {
  const who = { Armies: ["Canada", "United States", "United Kingdom"], Navies: ["Canada", "United States", "United States (USMC)", "United States (USCG)", "United Kingdom", "United Kingdom (RM)"], "Air Forces": ["Canada", "United States", "United States (USSF)", "United Kingdom"] };
  const out = [];
  for (const [branch, cs] of Object.entries(who)) for (const c of cs) for (const lvl of ["OF", "OR", "WO"]) {
    const w = await wikitext(`Template:Ranks and Insignia of NATO ${branch}/${lvl}/${c}`, MIL).catch(() => "");
    for (const line of w.split("\n")) if (/^\|.*\[\[/.test(line) && !/File:|lang\|fr|\[\[Template|flagicon/.test(line)) for (const l of links(line)) out.push(l.text.replace(/<br.*|\s*\(.*\)/g, "").replace(/^Staff$/, "Staff sergeant"));
  }
  return out;
}
/** On the category pages but not a rank someone holds: groups, jobs, appointments of one person, foreign and lists. */
const NOT_RANK = /^Master$|^Leading rating$|^Air Specialist \(class|\blists?\b|\branks?\b|insignia|seniority|comparison|other ranks|\bmember|armou?rer|frocking|^(platoon|military training) leader|\bservice\b|\bofficers\b|promotion|executive|maximum|subaltern|direct commission|six-star|under officer|^air officer|-in-chief|captain lieutenant|fireworker|acting rank|rough rider|admirals? (of (cornwall|cheshire|cumber|the (coast|west)|lanca|linc|essex|glou|kent|orkney|hamp|conn|lein|muns|north|south|uls))|lord high|general at sea|military|^Officer$|RAF Regiment|ship-of-the-line|corporal of the field|second corporal|^Chief of|general officers|speciality|wings|gentlemen|entrants|workshops|observer officer|royal colonel|brigade major|troop commander|flag captain|port admiral|post-captain|captain general|apprentice$|^candidate|lead petty|platoon guide|war eagles|clerk|captain.s |surgeon|army staff senior|instructor$|sergeant major signals|major general$(?<!^major general)|^Template|^Category|Signaller\)|extraordinary|midshipman ordinary|quarter gunner|general of the armed forces|drum major general/i;
async function ranks() {
  const cats = ["Military ranks of Canada", "Military ranks of the United Kingdom", "Military ranks of the United States", "Military ranks of the British Army", "Military ranks of the Royal Air Force"];
  const milCats = ["Military ranks of the British Army", "Military ranks of Canada", "Military ranks of the United States Army", "Military ranks of the Royal Navy", "Military ranks of the Royal Air Force", "United States military enlisted ranks", "Military ranks of the United Kingdom", "Military ranks of the Royal Marines"], extra = [];
  for (const c of milCats) extra.push(...(await category(c, MIL)).map((x) => x.title));
  // "Electrical and Mechanical Engineers – craftsman": what Canadian corps call a private or corporal.
  for (const m of (await wikitext("Former ranks of the Canadian Forces", MIL)).matchAll(/^\*[^*\n]+? [–-] (?:\[\[(?:[^\]|]*\|)?)?([a-z][a-z ]+)/gm)) extra.push(m[1].trim());
  const names = new Map();
  for (const n of [...await rankNames(), ...[...await members(cats), ...extra].map((t) => noParen(t).replace(/,/g, ""))]) if (!NOT_RANK.test(n) || /^(Warrant officer 1|Seaman apprentice)$/.test(n)) if (!names.has(key(n))) names.set(key(n), sentence(n));
  const list = [...names.values()], aliases = {}, put = (a, n) => { const t = names.get(key(n)); if (t && !names.has(key(a))) aliases[a] ??= t; };
  // Old names and everyday short forms of ranks on the list.
  for (const [a, n] of [["Lieutenant junior grade", "Lieutenant"], ["Rear admiral lower half", "Rear-admiral"], ["Master seaman", "Master sailor"], ["Leading hand", "Leading seaman"], ["Senior aircraftman technician", "Air specialist technician"], ["Air marshall", "Air marshal"], ["Five star general", "General of the Army"], ["One star general", "Brigadier-general"], ["Two star general", "Major-general"], ["Three star general", "Lieutenant-general"], ["Four star general", "General"], ["Full bird colonel", "Colonel"], ["Light colonel", "Lieutenant-colonel"], ["Buck sergeant", "Sergeant"], ["Gunny", "Gunnery sergeant"], ["Top", "Master sergeant"], ["Buck private", "Private"], ["Lance jack", "Lance corporal"],
    ["PFC", "Private first class"], ["Pte", "Private"], ["Pvt", "Private"], ["Cpl", "Corporal"], ["MCpl", "Master corporal"], ["LCpl", "Lance corporal"], ["Sgt", "Sergeant"], ["SSgt", "Staff sergeant"], ["MSgt", "Master sergeant"], ["Sgt Major", "Sergeant major"], ["RSM", "Regimental sergeant major"], ["WO", "Warrant officer"], ["MWO", "Master warrant officer"], ["CWO", "Chief warrant officer"], ["2LT", "Second lieutenant"], ["1LT", "First lieutenant"], ["Lt", "Lieutenant"], ["LtCol", "Lieutenant-colonel"], ["Lt Colonel", "Lieutenant-colonel"], ["Lt General", "Lieutenant-general"], ["Lt Commander", "Lieutenant-commander"], ["Maj", "Major"], ["Col", "Colonel"], ["Capt", "Captain"], ["Gen", "General"], ["Adm", "Admiral"], ["Cdr", "Commander"], ["CPO", "Chief petty officer"], ["PO", "Petty officer"], ["Spec", "Specialist"], ["Signalman", "Signaller"], ["Leading aircraftwoman", "Leading aircraftman"], ["Aircraftwoman", "Aircraftman"], ["Master seaman", "Master sailor"], ["CSM", "Company sergeant major"], ["Lance bomber", "Lance bombardier"], ["Leading hand", "Leading rate"], ["Lieutenant commander", "Lieutenant-commander"], ["Sergeant 1st class", "Sergeant first class"], ["Private 1st class", "Private first class"]]) put(a, n);
  return { source: `${MW}: the rank tables of the armed forces of Canada, the United States and the United Kingdom (its "Ranks and Insignia of NATO" templates, which cite canada.ca, army.mil, army.mod.uk and raf.mod.uk) + ${DB}: the rank categories of the three countries (older ranks, and the regiments' names for a private)`,
    method: "Every rank in the tables, plus historical ones that have a page. Appointments held by one person and rank groups are left out. Unranked: the prompt tiers the famous ones by hand.", shortForms: "nicknames", tiers: { "deep-cut": list }, aliases };
}
const sentence = (s) => { const t = s.replace(/_/g, " ").replace(/\b(Class|First|Second|Third|Rank|Sergeant|Officer|Warrant|Marshal|Lieutenant|Commander|Major|Colonel|Corporal|Commodore|Captain|Leader|Vice|Chief|Pilot|Cadet)\b/g, (x) => x.toLowerCase()); return cap(t); };

// ── castles ──────────────────────────────────────────────────────────────────
const GLOSSARY = "https://www.castlesontheweb.com/glossary.html", LAYOUT = "https://www.exploring-castles.com/castle_designs/medieval_castle_layout/", MANORS = "http://www.castlesandmanorhouses.com/life.htm";
// The glossary's page has a broken character in one entry, which is dropped.
const terms = async () => [...(await get(GLOSSARY, { text: true })).matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1].replace(/&amp;/g, "&").trim()).filter((t) => !/[\x80-\x9f]/.test(t));
/** Glossary words that aren't a part of a castle: materials, styles, adjectives, shapes, church parts, other buildings. */
const NOT_PART = /^(Abacus|Aisle|Ambulatory|Apse|Arcade|Ashlar|Aumbry|Baluster|Bay|Belvedere|Bivalate|Bond|Bonnet|Boss|Bressumer|Broch|Burg|Burh|Capital.*|Carotid|Chamfer|Chancel|Chevron|Choir|Clasping|Clunch|Cob|Concentric|Coping|Corinthian|Cornice|Course|Crannog|Creasing|Crocket|Cross-and-orb|Cupola|Cushion|Cusp|Cyclopean|Daub|Dead-ground|Diaper work|Diaphragm|Dog-legged|Dogtooth|Dormer|Double-splayed|Dressing|Drystone|Embattled|Fascine|Fillet|Finial|Fluting|Foliated|Footings|Freestone|Fresco|Gable|Groined|Half-shaft|Half-timber|Herringbone|Hillfort|Hood|Impost|Jamb|Joggled|Joist|Keystone|Lancet|Lattice|Lias|Light|Lintel|Louvre|Lozenge|Moline|Mortar|Moulding|Mullion|Mural|Nailhead|Narthex|Nave|Necking|Newel|Nookshaft|Offset|Olite|Open joint|Order|Palmette|Pediment|Pellet|Perpendicular|Petit appareil|Pilaster|Pinnacle|Piscina|Pitch|Pitching|Plinth|Prow|Puddled|Quirk|Quoin|Rath|Rear-arch|Reeded|Re-entrant|Relieving arch|Respond|Retirata|Rib|Roll|Romanesque|Roofridge|Rubble|Rustication|Saltire|Scaffolding|Scale|Scallop|Scappled|Segmental|Set back.*|Shaft|Sill|Sleeper|Soffit|Spandrel|Splay|Spring|Squint|Stepped|Steyned|Stringcourse|Tau cross|Tooth-in|Tracery|Transom|Trefoil|Truss|Tufa|Tympanum|Vitrified.*|Voussoir|Wattle.*|Weathering|Wave|Wing-wall|Wicker.*|Volute|Pier|Motte-&-bailey|Putlog Hole.*|Lantern|Salient|Peel|Ringwork|Gallo-.*|List of.*|.*[Ll]icen[cs]e.*|Castle|Removable roof|Enclosure castle|Boulder wall|Stone wall|Jersey barrier|Hesco bastion|Razor wire|Barbed tape|Blast wall|Gun turret|Cointet-element|Sangar|Twydall Profile|Pfostenschlitzmauer|Châteauneuf Enclosure|Polygonal fort|Shush Castle|Chamber gate|Pincer gate|Observation post|Casern|Zone|Earthworks|Entrenchment|Retrenchment|Place-of-arms|Frontier Wire|Citadel|City wall|Tunnel warfare|Parodos|Olite|Water-leaf|Cascan)$/i;
async function castle() {
  // Rooms and yards the layout pages name; each is checked to be on the page, so nothing here is from memory.
  const pages = (await get(LAYOUT, { text: true })) + (await get(MANORS, { text: true })) + (await get(GLOSSARY, { text: true }))
    + (await wikitext("Castle", MIL)) + (await wikitext("Medieval fortification", MIL)) + (await wikitext("Tower of London", MIL)) + (await wikitext("Dover Castle", MIL)), said = (w) => new RegExp(`\\b${w}`, "i").test(pages);
  const rooms = [["Kitchen", "kitchen"], ["Stables", "stables"], ["Bakehouse", "bake-?house"], ["Brewery", "brewery"], ["Courtyard", "courtyard"], ["Tower", "tower"], ["Chapel", "chapel"], ["Great hall", "great hall"], ["Bedchamber", "bed ?chamber"], ["Pantry", "pantr"], ["Larder", "larder"], ["Storeroom", "store ?room"], ["Undercroft", "undercroft"], ["Cellar", "cellar"], ["Gate", "gate"], ["Wall", "wall"], ["Roof", "roof"], ["Fireplace", "fireplace"], ["Hayloft", "hay-?loft"], ["Dovecote", "dovecote"], ["Ice house", "ice ?house"], ["Apartment", "apartment"], ["Well", "\\bwells?\\b"], ["Window", "window"], ["Staircase", "staircase"], ["Spiral staircase", "spiral stair"], ["Garden", "garden"], ["Armoury", "armou?ry"], ["Guardroom", "guard ?room"], ["Library", "librar"], ["Boudoir", "boudoir"], ["Minstrels' gallery", "minstrel"], ["Hall", "\\bhall\\b"], ["Door", "\\bdoors?\\b"], ["Bathroom", "bathroom|bath ?house"], ["Scullery", "sculler"], ["Lodging", "lodging"], ["Oven", "\\boven"], ["Chimney", "chimney"], ["Smithy", "smithy|blacksmith"], ["Dam", "\\bdam\\b"], ["Trapdoor", "trap ?door"], ["Stairs", "stair"], ["Bridge", "bridge"], ["Floor", "\\bfloor"], ["Spire", "spire"], ["Latrine", "latrine"], ["Prison", "prison"], ["Treasury", "treasury"], ["Watchtower", "watch ?tower"], ["Barracks", "barracks"], ["Workshop", "workshop"], ["Tunnel", "tunnels?"], ["Crypt", "crypt"], ["Balcony", "balcon"], ["Granary", "granar"], ["Ditch", "ditch"]];
  const extra = rooms.filter(([, w]) => said(w)).map(([n]) => ({ name: n }));
  const cats = await members(["Castle architecture", "Fortification (architectural elements)"]);
  const mil = (await Promise.all(["Castle architecture", "Fortification (architectural elements)"].map((c) => category(c, MIL)))).flat().map((x) => x.title);
  const PLURAL = { Casemates: "Casemate", Orillons: "Orillon", Machicolations: "Machicolation", "Murder Holes": "Murder hole", "Peel": "Peel tower" };
  const fromGlossary = (await terms()).filter((t) => !NOT_PART.test(t)).map((t) => ({ name: sentence2(PLURAL[t] ?? t) }));
  const r = await build({
    source: `Castles on the Web: Glossary of Castle Terms (${GLOSSARY}) + ${DB}: categories Castle architecture and Fortification (architectural elements) + ${MW}: the same two categories + rooms and yards named by the Military Wiki (Castle, Medieval fortification, Tower of London, Dover Castle), Exploring Castles (${LAYOUT}) and Castles and Manor Houses (${MANORS})`,
    method: "Parts, rooms and defences of a castle. Building materials, decoration, church parts, whole buildings and modern army works are left out.",
    pages: [...cats, ...mil].filter((t) => !NOT_PART.test(noParen(t)) && !/^(Castle|Dungeon)$/.test("")), extra: [...fromGlossary, ...extra], keep: (t) => !NOT_PART.test(noParen(t)),
    alias: (a) => !/[^\x00-\u024f]/.test(a) && !/\b(licen[cs]e|castles?|history|rac(e|ing)|toilet cistern|armou?r|plate|fictional|swiss|national|irish|border|vehicle|mining|mines?|city|town|cities|sea-gate|antiquity|studiolo|bank)\b/i.test(a),
  });
  return { ...r, shortForms: "nicknames" };
}
const sentence2 = (s) => cap(s.toLowerCase());

// ── Islam ────────────────────────────────────────────────────────────────────
/** One Arabic name, the ways people write it in English: with and without the article, "aa"/"ee"/"oo", a final -h, k for q, z for dh. */
export function spellings(name) {
  const plain = name.replace(/Đ/g, "Dh").replace(/đ/g, "dh").normalize("NFD").replace(/[\u0300-\u036f'’‘ʿʾ`ʼʽꜤ]/g, "").replace(/\s+/g, " ").trim();
  const bare = plain.replace(/^(al|an|ar|as|ash|at|ath|az|ad|adh)[- ]/i, ""), out = new Set([bare]);
  const each = (f) => { for (const s of [...out]) for (const t of [f(s)].flat()) out.add(t); };
  each((s) => [s.replace(/aa/g, "a"), s.replace(/ee|ii/g, "i"), s.replace(/oo|uu/g, "u")]);
  each((s) => (/ah$/.test(s) ? s.slice(0, -1) : /a$/.test(s) ? `${s}h` : s)); // Baqara / Baqarah
  each((s) => [s.replace(/i(?=[bdfghjklmnqrstz]+$)/, "ee"), s.replace(/u(?=[bdfghjklmnqrstz]+$)/, "oo"), s.replace(/a(?=[bdfghjklmnqrstz]+$)/, "aa")]); // Yasin / Yaseen, Nur / Noor
  each((s) => [s.replace(/q/g, "k").replace(/Q/g, "K"), s.replace(/dh/g, "z").replace(/Dh/g, "Z")]);
  if (bare === plain) return [...out];
  const art = plain.slice(0, plain.length - bare.length - 1);
  return [...out].flatMap((s) => [`${art} ${s}`, `Al ${s}`, s]);
}
async function pageSpellings(pages, junk) {
  const to = await targets(pages), real = new Map(pages.map((p) => [p, to.get(p) ?? p])), by = new Map(pages.map((p) => [p, []]));
  for (const [r, t] of await redirectsTo([...real.values()])) for (const p of pages) if (real.get(p) === t && !junk.test(r)) by.get(p).push(noParen(r));
  for (const p of pages) by.get(p).push(noParen(real.get(p)));
  return by;
}
const ARABIC = /^[\p{Script=Latin}\p{M}' ʿʾ’‘`ʼʽ-]{2,40}$/u;
async function surahs() {
  const a = (await get("https://api.quran.com/api/v4/chapters?language=en")).chapters, b = (await get("https://api.alquran.cloud/v1/surah")).data;
  if (a.length !== 114 || b.length !== 114) throw new Error(`surahs: ${a.length}/${b.length}`);
  // DBpedia: "Chapters in the Quran" pages, matched to a surah by the redirect "Surah 36" / "Quran 36".
  const pages = await members(["Chapters in the Quran"]), byNum = new Map(), red = await redirectsTo(pages);
  for (const [r, t] of red) { const m = r.match(/^(?:Surah?|Quran|Qur'an|Koran) (\d+)$/i); if (m) byNum.set(Number(m[1]), t); }
  // The few without a numbered redirect: any redirect that spells the surah its own way.
  for (const [i, x] of a.entries()) if (!byNum.has(x.id)) {
    const want = new Set([x.name_simple, b[i].englishName].flatMap(spellings).map(key)), hit = [...red.map(([r, t]) => [r, t]), ...pages.map((p) => [p, p])].find(([r]) => want.has(key(noParen(r).replace(/^s[uū]ra[ht]? /i, ""))));
    if (hit) byNum.set(x.id, hit[1]); else console.warn(`  no page for ${x.name_simple}`);
  }
  console.warn(`  pages found for ${byNum.size} of 114 surahs`);
  const names = new Set(a.map((x) => key(x.name_simple))), taken = new Map(), aliases = {};
  const give = (n, al) => { const k = key(al); if (k.length > 1 && !names.has(k) && !taken.has(k)) { taken.set(k, n); aliases[al] = n; } };
  const rows = a.map((x, i) => {
    const t = byNum.get(x.id), wiki = t ? [noParen(t), ...red.filter(([, p]) => p === t).map(([r]) => noParen(r))] : [];
    const arabic = unique([x.name_simple, b[i].englishName, x.name_complex, ...wiki].map((s) => s.replace(/^(s[uū]rah?|s[uū]rat|soorah?|surat[- ]?ul|sooratul)[- ]+(?=\p{L})/iu, "").trim()).filter((s) => ARABIC.test(s) && !NOT_SURAH.test(s)));
    return { n: x.id, name: x.name_simple, arabic, english: unique([x.translated_name.name, b[i].englishNameTranslation]) };
  });
  for (const r of rows) for (const s of spellings(r.name)) give(r.name, s);
  for (const r of rows) for (const e of r.english) for (const s of e.split(/,\s*/)) give(r.name, s.replace(/"/g, "")), give(r.name, s.replace(/^The /, ""));
  for (const r of rows) for (const s of r.arabic) for (const v of /^the /i.test(s) ? [s, s.slice(4)] : [s, ...spellings(s)]) give(r.name, v);
  for (const r of rows) { give(r.name, `Surah ${r.n}`); for (const s of unique([r.name, ...r.arabic].flatMap(spellings))) for (const w of ["Surah", "Surat", "Sura"]) give(r.name, `${w} ${s}`); give(r.name, `Surah ${r.english[0].replace(/"/g, "")}`); }
  return { source: "Quran.com API (api.quran.com/api/v4/chapters) + AlQuran.cloud API (api.alquran.cloud/v1/surah): all 114 surahs with their transliterations and English names; more spellings from DBpedia's redirects to each surah's page",
    method: "The complete set of 114. Unranked: the prompt tiers the best-known ones by hand. Aliases: each source's spelling in its usual English variants, with and without the article and the word Surah.", shortForms: "nicknames", tiers: { "deep-cut": rows.map((r) => r.name) }, aliases };
}
/** Redirects that are numbers, other subjects or God's names rather than the surah's. */
const NOT_SURAH = /^(God|Allah|Badr|First.*|Second.*|Seven .*|(Chapter|Koran|Quran|Qur'an) .*|.*\b(verse|ayat|ayah|chapter|event|translation|mosque|lillahi|lillaahi)\b.*|Ababil.*|All-merciful|of the .*|.*Ꜥ.*)$/i;
const MONTHS = ["Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Awwal", "Jumada al-Thani", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"];
async function months() {
  const api_ = (await get("https://api.aladhan.com/v1/islamicMonths")).data, cat = (await members(["Months of the Islamic calendar"])).map(noParen);
  if (Object.keys(api_).length !== 12 || !MONTHS.every((m) => cat.includes(m))) throw new Error(`months: ${cat.join(", ")}`);
  const by = await pageSpellings(MONTHS, /\d|ashura|arba|battle|month|fast|umrah|moon|day|festival|hussein|calendar|islam/i), aliases = {}, seen = new Set(MONTHS.map(key));
  MONTHS.forEach((m, i) => { for (const s of [api_[i + 1].en, ...by.get(m)]) if (ARABIC.test(s)) for (const v of [s, ...(s.includes(" ") || s.includes("-") ? [s.replace(/-/g, " ")] : spellings(s))]) if (key(v).length > 2 && !seen.has(key(v))) { seen.add(key(v)); aliases[v] = m; } });
  return { source: "AlAdhan API (api.aladhan.com/v1/islamicMonths) + DBpedia: category Months of the Islamic calendar and the redirects to each month", method: "The complete set of 12, in the prompt's own tiers.", shortForms: "nicknames", tiers: { "deep-cut": MONTHS }, aliases };
}

/** Religious figures and founders of law schools or orders (not for a game), ancient people and groups the lists also hold. */
const NOT_SCHOLAR = /^(Rabia of Basra|Mu'min al-Taq|Sayyida Nafisa|Ja'far al-Sadiq|Abu Hanifa|Abu Yusuf|Al-Hallaj|Al-Tabarani|Baha' al-Din Naqshband|Ibn Taymiyyah|Abu Darda|Nadr ibn al-Harith|Saints Cosmas and Damian|Iamblichus|Apollodorus of Damascus|Banu Tamim|Jamasp|Bubares|Al-Nawawi|Abdul Qadir Gilani|Muhammad al-Bukhari)$/;
/** Scientists, doctors, mathematicians and philosophers of the medieval Islamic world, any faith. */
async function scholars() {
  const cats = await catTree(["Astronomers", "Mathematicians", "Physicians", "Chemists", "Geographers", "Philosophers", "Physicists", "Alchemists", "Scientists", "Inventors", "Botanists", "Astrologers", "Pharmacologists", "Engineers"].map((f) => `${f} of the medieval Islamic world`), 2, /theolog|jurist|mystic|poet|caliph|ruler/i, /medieval Islamic|th-century/i);
  // Second source: Wikipedia's lists. The Arab and Iranian ones also hold religious scholars, so only rows that say a science or philosophy, before 1600.
  const WPA = "https://en.wikipedia.org/w", rows = (w) => w.split("\n").filter((l) => /^\*/.test(l)).map((l) => [links(l.replace(/\[\[File:[\s\S]*$/, ""))[0], l]).filter(([l]) => l);
  const listed = rows((await wikitext("List of scientists in medieval Islamic world", WPA)).split(/^==\s*See also/m)[0]).filter(([, l]) => !/(?:1[6-9]|20)\d\d/.test(l.replace(/<ref[\s\S]*/, "")));
  for (const l of ["List of pre-modern Iranian scientists and scholars", "List of pre-modern Arab scientists and scholars"]) for (const [k, t] of rows(await wikitext(l, WPA))) {
    const d = t.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[[^\]]*\]\]/, "");
    if (/astronom|mathemat|physicia|physicist|chemist|geograph|engineer|invent|philosoph|botan|pharma|optic|geolog|surgeon|cartograph/i.test(d) && !/theolog|imam|caliph|exeges|islamic scholar|jurist|hadith|[6-9]\d\d BC|1[6-9]\d\d|(?:1[6-9]|20)th/i.test(d)) listed.push([k, t]);
  }
  return build({
    source: `Wikipedia: List of scientists in medieval Islamic world, and the science and philosophy rows of List of pre-modern Arab / Iranian scientists and scholars + ${DB}: the categories of astronomers, mathematicians, physicians, chemists, geographers, philosophers, physicists, inventors and botanists of the medieval Islamic world, with every redirect to each page`,
    method: "Scientists, doctors, mathematicians, geographers and philosophers, about 700 to 1500, whatever their own faith.",
    pages: [...await members(cats), ...listed.map(([l]) => l.title)], keep: (t) => !NOT_SCHOLAR.test(t) && !(/^(List|Physics|Astronomy|Science|Alchemy|Medicine|House of|Islamic|Book of|Kitab|Yad |Tomb|Dar al|Astrolabe)|\b(school|family|astronomy|medicine|philosophy|problem|center|campus|synagogue|principles|exhibition|inventions)\b/i.test(t)),
    alias: (a) => !/^(al-)?(din|optics|asrar|ard|jawhar|salt|algor|alam|faqih|farid|harith)$/i.test(a),
    short: (n) => { const m = n.match(/\b(?:al|ad|an|ar|as|at|az|ash|el)-([A-Z][\p{L}'’-]+)$/iu); return m ? [m[0], m[1]] : []; },
  });
}

export const _dev = { build, ww2, operations, catTree, members, milTree, fight, isPart, dbp, targets, languages, firstLinks, links, terms, redirectsTo, rankNames };
const DB = "DBpedia (dbpedia.org)", MW = "Military Wiki (military-history.fandom.com)";
const opName = (t) => (/^(Operation|Unternehmen|Fall|Plan|Case|Aktion|Project|Exercise|Convoy|Dervish)\b/.test(t) ? t : `Operation ${t}`);
// Not exported: the battle and operation lists (ww2(), operationList(), WW1 and Napoleonic). DBpedia's "part of the war" also returns prison camps,
// people, books and bombed cities, so they need more filtering before they can be a prompt. Notes were in docs/lanes/interests.md (git history).
export default {
  TANKS: tanks,
  WW2_PLANES: planes,
  JET_FIGHTERS: jets,
  BATTLESHIPS: battleships,
  WW2_GUNS: guns,
  MILITARY_RANKS: ranks,
  CASTLE_PARTS: castle,
  SURAHS: surahs,
  ISLAMIC_MONTHS: months,
  GOLDEN_AGE_SCHOLARS: scholars,
};
