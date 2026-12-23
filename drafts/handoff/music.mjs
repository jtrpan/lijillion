// Music prompts. Songs: Deezer (every album, EP and single, rank = plays) + Wikipedia's "List of songs recorded by X"
// + the artist's own fan wiki (Category:Songs), so features, solo songs, demos and new singles are all in.
// Artists: Wikidata genres + Wikipedia/fan-wiki lists, ranked by sitelinks.
import { api, category, clean, get, isCommonWord, noParen, sparql, wikiRedirects, wikitext, WP } from "../lib.mjs";

/** Compare titles in any script (Hangul keeps its letters): "Suicide & Redemption" = "Suicide and Redemption". */
const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/\bn\b/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
const fandom = (h) => `https://${h}.fandom.com`;
/** Bracket text that names a version, not part of the title: (Live), (feat. X), [Remastered], (Japanese ver.). */
const VERSION = /\b(live|remix|re-?mastere?d?|remaster|demo|instrumental|inst|version|ver|mix|edit|feat|ft|featuring|with|acoustic|sped|slowed|speed|explicit|clean|bonus|mono|stereo|take|session|outtake|rough|writing|radio|karaoke|acapella|a cappella|english|japanese|korean|chinese|jp|kr|en|eng|medley|interview|riff|prod|from|for|edition|clip|excerpt|reprise|rehearsal|reanimation|extended|single|album|original|solo|cover|dub|vip|re-?work|re-?recorded|bootleg|recorded|soundtrack|ost|vol|pt|orchestral?|unplugged|commentary|voice|video|performance|audition|vocal|idea|fan recording|jam|take \d+|w|rarities|film|contains|reboot|ep|short|sung by|piano by|mixed|\d{4})\b|^(by|at|in the) |^(tv|cd|ep|lp)$/i;
const tidy = (s) => clean(s.replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑]/g, "-")).replace(/^["']+(?=\S+.*["']$)|(?<=\S)["]$/g, "").trim();

/** "Welcome Home (Sanitarium) [Live]" → { name: "Welcome Home (Sanitarium)", aliases: ["Welcome Home", "Sanitarium"] }. */
function title(raw, skip) {
  let s = tidy(raw).replace(/^Spotify Singles - /i, "").replace(/\s*-[^-]*\b(ver\.?|version|remix)-$/i, "").replace(/\s*[-–~]\s*(japanese|english|korean|chinese|jp|kr|en|eng|inst\.?|instrumental)( ver(sion|\.)?)?\s*[-–~]?$/i, ""), prev;
  do { prev = s; s = s.replace(/\[([^()[\]]*)\]/g, "($1)").replace(/\s*\(([^()]*)\)/g, (all, x) => (VERSION.test(x) || skip?.test(x) || !x.trim() ? "" : all)); } while (s !== prev);
  s = s.replace(/\s*\((?=[^()]*$)[^()]*$/, "") // a bracket never closed
    .replace(/\s+[-–]\s+(?=.*\b(live|remaster|remastered|remix|version|ver|mix|demo|edit|instrumental|soundtrack|from|sped|slowed|english|japanese|korean|acoustic|outtake|\d{4})\b).*$/i, "").trim();
  s = s.replace(/^[-–]\s*(?=\w)/, "");
  const parts = [...s.matchAll(/\(([^()]*)\)/g)].map((m) => m[1].trim());
  s = s.replace(/\s+(feat|ft)\. .*$/i, "").replace(/\s+-?\s*(sped up|slowed down|inst\.?|instrumental|acoustic|(JP|KR|EN|Japanese|Korean|English|Chinese)( ver(sion|\.)?))$/i, "").trim();
  const bare = parts.length ? s.replace(/\s*[([][^()[\]]*[)\]]\s*/g, " ").trim() : "";
  // 빨간 맛 Red Flavor, 해야 (HEYA), เมฆขาว (white clouds): the Latin title is the name, the other script an alias
  const other = /\d*[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]+/gu, latin = clean(s.replace(other, " ").replace(/\(\s*\)/g, " ")).replace(/^[\s/~～,，-]+|[\s/~～,，-]+$/g, "").replace(/^\((.*)\)$/, "$1");
  if (other.test(s) && (latin.match(/[a-z]/gi) ?? []).length > 2) return { name: latin, aliases: [s, clean(s.match(/[^\p{Script=Latin}]+/gu).join(" ")).replace(/[()]/g, "").trim()] };
  return { name: s, aliases: bare && key(bare) ? [bare, ...parts.filter((p) => key(p).length > 3)] : [] };
}

/** Not songs: solos, jams, album openers without a title, OST album pages. */
const JUNK = /^(songs|intro|outro|interlude|untitled.*|.*\b(guitar|bass|drum) solo\b.*|.*\bsolos\b.*|.*\bjams?|.*\bdoodle|riff tape.*|.*\bjam #\d|.*\binterview\b.*|.*\bOST Part.*|.*\bmedley|.*\baudience\b.*)$/i;

async function deezer(id) {
  const albums = [], out = [];
  for (let u = `https://api.deezer.com/artist/${id}/albums?limit=100`; u; ) { const d = await get(u); albums.push(...d.data); u = d.next; }
  for (const a of albums)
    for (let u = `https://api.deezer.com/album/${a.id}/tracks?limit=100`; u; ) {
      const d = await get(u);
      for (const t of d.data ?? []) if (t.artist.id === id) out.push({ raw: t.title, rank: t.rank });
      u = d.next;
    }
  // Songs filed under another artist (features): the artist's top 100 lists those too.
  for (const t of (await get(`https://api.deezer.com/artist/${id}/top?limit=100`)).data ?? []) out.push({ raw: t.title, rank: t.rank });
  return { out, n: albums.length };
}

/** Titles in a Wikipedia song table: the quoted text of each row's title cell. */
/** Track names in a Wikipedia album page's {{Track listing}} templates (title1 = ...), or numbered lists of quoted titles. */
async function wpTracks(page) {
  const w = (await wikitext(page)).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  return [...[...w.matchAll(/\|\s*title\d+\s*=\s*([^\n|]+)/g)].map((m) => m[1]), ...[...w.matchAll(/^#+\s*"([^"\n]+)"/gm)].map((m) => m[1])].map((t) => clean(t)).filter(Boolean);
}
async function wpSongs(page, { host = WP, from, bare } = {}) {
  let w = (await wikitext(page, host)).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "");
  if (from) w = w.slice(Math.max(0, w.indexOf(from)));
  const out = [];
  for (const row of w.split(/\n\|-/)) {
    const cells = row.split(/\n(?=[!|])/).slice(1);
    const c = bare ? cells.find((x) => !/rowspan="?\d+"?[^|]*\|[^|]*\d{4}\s*$|^\|\s*(align="center"\s*\|)?\s*(\{\{anchor[^}]*\}\})?\s*\d{4}\s*$/.test(x.trim())) : cells.find((x) => /"[^=]*"/.test(x.replace(/\b[\w-]+\s*=\s*"[^"]*"/g, "")));
    if (!c) continue;
    const t = c.replace(/\b[\w-]+\s*=\s*"[^"]*"/g, "").replace(/\{\{sort\|(?:[^|{}[\]]|\[\[[^\]]*\]\])*\|((?:[^{}])*)\}\}/gi, "$1").replace(/\{\{(?:lang|nihongo|korean)\|[^|}]*\|([^}]*)\}\}/gi, "$1").replace(/\{\{[^{}]*\}\}/g, "").replace(/\{\{[\s\S]*$/, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
    if (bare) { const b = clean(t.replace(/^[!|]+/, "").split("|").pop()); if (b) /^\d{4}$|^footer/.test(b) || out.push(b); continue; }
    for (const m of t.matchAll(/"([^"]+)"/g)) out.push(m[1]);
  }
  return out;
}

/**
 * A song list. ids: Deezer artists (the act first, then members) · wp: [page, opts] Wikipedia lists · wiki: [host, [categories]]
 * drop: titles that aren't songs of theirs (skits, interviews, covers the hint rules out) · extra: { title: [aliases] }.
 */
const songs = (label, { ids = [], wp = [], wiki, drop = /$^/, members, more = [], aliases: hand = {} }) => async () => {
  const by = new Map(), aka = new Map(), from = { deezer: new Set(), wp: new Set(), wiki: new Set() };
  const add = (raw, rank, src) => {
    const { name, aliases } = title(raw, members);
    if (!/[\p{L}\d]/u.test(name) || /^\d{6}|\) \([\s,]/.test(name) || /^,/.test(name) || JUNK.test(name) || (src !== "more" && drop.test(name))) return;
    const k = key(name) || name, bare = aliases[0] && key(aliases[0]);
    // "Boombayah" and "Boombayah (붐바야)" are one song
    const id = by.has(k) ? k : aka.get(k) ?? ((bare && (by.has(bare) ? bare : aka.get(bare))) || k);
    const e = by.get(id) ?? by.set(id, { name, rank: -1, aliases: new Set(), src: new Set() }).get(id);
    if (rank > e.rank) e.rank = rank;
    e.src.add(src); from[src]?.add(id);
    for (const a of [name, ...aliases]) if (key(a) !== key(e.name)) { e.aliases.add(a); if (key(a)) aka.set(key(a), id); }
  };
  let albums = 0;
  for (const id of ids) { const d = await deezer(id); albums += d.n; for (const t of d.out) add(t.raw, t.rank, "deezer"); }
  for (const [page, opts] of wp) for (const t of opts?.tracks ? await wpTracks(page) : await wpSongs(page, opts)) add(t, 0, "wp");
  if (wiki) {
    const [h, cats, not = []] = wiki, titles = new Set();
    for (const c of cats) for (const p of await category(c, fandom(h))) if (!/\/|gallery|galleries|^(list of|template|category|file)|discography/i.test(p.title)) titles.add(p.title);
    for (const c of not) for (const p of await category(c, fandom(h))) titles.delete(p.title); // covers of other acts' songs
    for (const t of titles) add(noParen(t).length > 1 && !/\((?!.*(remix|ver|version|live|with|feat))[^)]*$/i.test(t) ? noParen(t) : t, 0, "wiki");
    for (const [a, to] of Object.entries(await wikiRedirects([...titles], fandom(h), /remix|ver\.|version|\blive\b|gallery|lyrics|\bMV\b|album|single/i))) {
      const id = by.has(key(to)) ? key(to) : aka.get(key(to));
      if (id && !by.has(key(a)) && !aka.has(key(a))) { by.get(id).aliases.add(noParen(a)); aka.set(key(a), id); }
    }
  }
  for (const t of more) add(t, 0, "more");
  const all = [...by.values()].sort((a, b) => b.rank - a.rank), aliases = {}, names = new Set(all.map((e) => key(e.name)));
  for (const e of all) for (const a of e.aliases) if (key(a) && !names.has(key(a)) && !(a in aliases)) aliases[a] = e.name;
  // "Rock N Roll Train" = "Rock and Roll Train"; the matcher already reads & as "and"
  for (const n of [...all.map((e) => e.name), ...Object.keys(aliases)]) {
    const v = /\bn\b/i.test(n) ? n.replace(/(^|\s)'?n'?(?=\s)/gi, "$1and") : n.replace(/(^|\s)(and|&)(?=\s)/gi, "$1n");
    if (v !== n && !(v in aliases)) aliases[v] = aliases[n] ?? n;
  }
  Object.assign(aliases, hand);
  if (process.env.SHOW) for (const e of all) console.log(`${[...e.src].map((s) => s[0] + s[1]).join(",").padEnd(12)} ${String(e.rank).padStart(8)} ${e.name}${e.aliases.size ? "   ~ " + [...e.aliases].join(" ~ ") : ""}`);
  return {
    source: `Deezer API: ${label}, ${albums} albums, EPs and singles (${from.deezer.size} songs)${wp.length ? ` + Wikipedia ${wp.map(([p]) => `"${p}"`).join(", ")} (${from.wp.size})` : ""}${wiki ? ` + ${wiki[0]}.fandom.com Category:${wiki[1].join(", ")} (${from.wiki.size})` : ""}: ${all.length} songs`,
    method: "Every song in any of the sources, most played first (Deezer rank). Versions (live, remix, demo, feat.) fold into one song; text in brackets is optional.",
    tiers: { schooler: all.filter((e) => e.rank > 0).map((e) => e.name), "deep-cut": all.filter((e) => e.rank <= 0).map((e) => e.name) },
    aliases, shortForms: "nicknames",
  };
};


// ── acts ─────────────────────────────────────────────────────────────────────
/** Every genre under these (Wikidata Q-ids), then every act tagged with one, 60 genres a query. Most sitelinks first. */
let GROUPS;
async function acts(root, type, keep = () => true, described = false) {
  const g = (await sparql(`SELECT DISTINCT ?g ?l WHERE { ?g wdt:P279* wd:${root}. OPTIONAL { ?g rdfs:label ?l FILTER(LANG(?l) = "en") } }`)).filter((x) => keep(x.l ?? ""));
  GROUPS ??= new Set((await sparql("SELECT DISTINCT ?c WHERE { ?c wdt:P279* wd:Q215380 }")).map((r) => r.c));
  const by = new Map(), ids = g.map((x) => "wd:" + x.g.split("/").pop());
  for (let i = 0; i < ids.length; i += i ? 40 : 1) { // the root genre is big enough for a query of its own
    const rows = await sparql(`SELECT ?i ?n ?l ?c WHERE { VALUES ?g { ${ids.slice(i, i + (i ? 40 : 1)).join(" ")} } ?i wdt:P136 ?g; wdt:P31 ?c; wikibase:sitelinks ?n. FILTER(?n > 0) ?i rdfs:label ?l. FILTER(LANG(?l) IN ("en", "mul")) }`);
    for (const r of rows) {
      const person = r.c.endsWith("/Q5"), group = GROUPS.has(r.c);
      if (type === "singer" ? !person && !group : !group) continue;
      by.set(r.i, { name: noParen(r.l), n: +r.n, q: r.i.split("/").pop(), wp: "", person, d: "" });
    }
  }
  const all = [...by.values()].sort((a, b) => b.n - a.n), known = all.filter((e, i) => i < 600 || (described && e.n > 2)), at = new Map(known.map((e) => [e.q, e]));
  for (let i = 0; i < known.length; i += 400) // Wikipedia titles and descriptions of the known ones
    for (const r of await sparql(`SELECT ?i ?t ?d WHERE { VALUES ?i { ${known.slice(i, i + 400).map((e) => "wd:" + e.q).join(" ")} } OPTIONAL { ?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t } OPTIONAL { ?i schema:description ?d. FILTER(LANG(?d) = "en") } }`))
      Object.assign(at.get(r.i.split("/").pop()), { wp: r.t ?? "", d: r.d ?? "" });
  return all;
}
const BAND = "band", SINGER = "singer";
const METAL = /metal|metalcore|deathcore|grind|djent|doom|sludge|stoner|death 'n' roll|new wave of british|deathrock|norsecore|Neue Deutsche Härte/i;

/** Links that open a list line or table row on Wikipedia list pages: the acts. */
async function listed(pages) {
  const out = [];
  for (const p of pages) {
    const w = (await wikitext(p)).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "");
    const body = w.slice(Math.max(0, w.search(/^==/m)), w.search(/^==\s*(See also|References|Notes|External links)/im) >>> 0);
    for (const l of body.split("\n")) {
      const m = l.match(/^(?:\*+|[|!](?!\}|-)(?:[^[\]{}|]*\|)?)\s*'*\{?\{?(?:sort(?:name)?\|[^|]*\|)?\s*'*\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/i);
      if (m && !/^(File|Image|Category):/i.test(m[1])) out.push({ name: noParen(clean(m[2] ?? m[1])), wp: m[1].trim() });
    }
  }
  return out;
}

/** Acts → list: known ones by sitelinks, everyday-word names of small acts exact only, redirects and Wikidata aliases as short forms. */
async function roster(label, { wd, wp = [], extra = [], wikiHead = 400, junk = /$^/ }) {
  const by = new Map(), aliases = {};
  const add = (e, src) => { const k = key(e.name); if (!k || e.name.length > 45 || /^Q\d+$/.test(e.name)) return; const c = by.get(k) ?? by.set(k, { name: e.name, n: 0, wp: "", src: new Set() }).get(k); c.n = Math.max(c.n, e.n ?? 0); c.wp ||= e.wp ?? ""; c.src.add(src); };
  for (const e of wd) add(e, "wd");
  const titles = new Set(wd.map((e) => e.wp)), extraWp = wp.filter((e) => !titles.has(e.wp) && !titles.has(e.wp[0]?.toUpperCase() + e.wp.slice(1)));
  for (const e of wp) add(e, "wp");
  for (const e of extra) add(e, "wiki");
  const all = [...by.values()].sort((a, b) => b.n - a.n);
  const head = all.filter((e) => e.wp).slice(0, wikiHead), byTitle = new Map(head.map((e) => [key(noParen(e.wp)), e.name]));
  const shared = new Set();
  for (const [a, to] of Object.entries(await wikiRedirects(head.map((e) => e.wp), WP, /discography|member|album|song|tour|\b(EP|logo|band members|awards?|videography|demo|fans?|music|lineup|history of|concert|setlist|singer|guitarist|drummer|bassist)\b|[:/]/i))) {
    const n = byTitle.get(key(to));
    if (!n || by.has(key(a)) || /[,"]|^\d+$|production|records|christmas|foundation|merch|estate|killing|death of|murder|\.com|allegation|controvers|trial/i.test(a) || a.length > 32 || junk.test(a) || shared.has(key(a))) continue;
    aliases[a] = n;
  }
  const loud = all.filter((e, i) => i < 150 || !isCommonWord(e.name));
  const quiet = all.filter((e, i) => i >= 150 && isCommonWord(e.name));
  if (process.env.SHOW) console.log(`wd ${wd.length}, wp ${wp.length} (${extraWp.length} not on wd), extra ${extra.length}; ` + all.slice(0, 150).map((e) => `${e.name}:${e.n}`).join(", "));
  return { tiers: { schooler: loud.map((e) => e.name) }, exact: quiet.map((e) => e.name), aliases, n: all.length };
}

/** Surnames as short forms: a shared one goes to the best known (acts come best known first). Groups have none. */
function surnames(all, aliases) {
  const full = new Set(all.map((e) => key(e.name)));
  for (const e of all) { const w = e.name.replace(/,?\s+(Jr\.?|Sr\.?|II|III)$/, "").split(" "), sn = w.at(-1); if (e.person && w.length > 1 && sn.length > 2 && !full.has(key(sn))) aliases[sn] ??= e.name; }
  return aliases;
}

const KPOP = fandom("kpop");
/** The members in a group's K-pop Wiki infobox: current, inactive and former. */
async function members(groups) {
  const out = new Map(), redirect = {};
  for (const g of groups) {
    const w = await wikitext(g, KPOP), box = w.slice(0, 9000);
    for (const m of box.matchAll(/\n\|\s*(?:members|current|inactive|former|past)\s*=([\s\S]*?)(?=\n\|\s*\w+\s*=)/g))
      for (const l of m[1].matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|(?:^|\n|<br\s*\/?>)\*\s*([^[\]{}<\n]+)/g)) {
        const name = noParen(clean(l[2] ?? l[1] ?? l[3])); if (!name || /^(small|w:|File)/.test(name)) continue;
        const e = out.get(key(name)) ?? out.set(key(name), { name, page: l[1], groups: new Set(), aka: new Set() }).get(key(name));
        e.groups.add(g); if (l[1] && !/:/.test(l[1])) e.page = l[1];
      }
  }
  // Real names, old stage names and other romanisations: the wiki's redirects + the infobox birth name.
  for (const [a, to] of Object.entries(await wikiRedirects([...out.values()].map((e) => e.page).filter(Boolean), KPOP, /[:/]/)))
    for (const e of out.values()) if (e.page && noParen(e.page) === to && !out.has(key(a))) e.aka.add(a);
  for (const e of out.values()) if (e.page) {
    const w = await wikitext(e.page, KPOP).catch(() => ""), b = w.match(/\|\s*birth_?\s*name\s*=\s*([^\n]+)/i)?.[1];
    for (const x of clean((b ?? "").replace(/<br\s*\/?>/g, ";").replace(/\{\{[^}]*\}\}|\([^)]*\)/g, ";")).split(/[;,/]/)) if (/^[\p{Script=Latin}' .-]{3,40}$/u.test(x.trim())) e.aka.add(x.trim());
  }
  return [...out.values()];
}
/** Members → list. "Kim Taeyeon" as well as "Taeyeon". No ranking: the prompt tiers the head. */
const family = (label, groups) => async () => {
  const all = await members(groups), aliases = {}, seen = new Set(all.map((e) => key(e.name)));
  for (const e of all) for (const a of e.aka) if (!seen.has(key(a)) && !(a in aliases)) aliases[a] = e.name;
  return { source: `K-pop Wiki (kpop.fandom.com) infoboxes of ${label}: ${groups.join(", ")}: ${all.length} members`, method: "Every current, inactive and former member. No ranking: the prompt hand-tiers the head. Real names and old names are short forms.",
    tiers: { "deep-cut": all.map((e) => e.name) }, aliases, shortForms: "nicknames" };
};
const FEMALE_SOLO = ["Female soloists"];

export default {
  METALLICA_SONGS: songs("Metallica", { ids: [119], wp: [["List of songs recorded by Metallica"]], wiki: ["metallica", ["Songs"]] }),
  LINKIN_PARK_SONGS: songs("Linkin Park", { ids: [92], wp: [["List of songs recorded by Linkin Park", { bare: true }]], wiki: ["linkinpark", ["Linkin Park songs", "Linkin Park Underground Songs", "Linkin Park singles", "Hybrid Theory Songs", "From Zero songs"]] }),
  SOAD_SONGS: songs("System of a Down", { ids: [458], wp: ["System of a Down (album)", "Toxicity (album)", "Steal This Album!", "Mezmerize (album)", "Hypnotize (album)"].map((p) => [p, { tracks: true }]) }),
  ACDC_SONGS: songs("AC/DC", { ids: [115], wp: [["List of songs recorded by AC/DC"]], wiki: ["acdc", ["Songs"]], drop: /^(I )?Put the Finger on You$/i, more: ["Put the Finger on You"], aliases: { "I Put the Finger on You": "Put the Finger on You" } }),
  NEWJEANS_SONGS: songs("NewJeans", { ids: [178008437], wp: [["List of songs recorded by NewJeans"]], wiki: ["newjeans", ["Songs"], ["Covered Songs"]] }),
  IVE_SONGS: songs("IVE", { ids: [153042292], wp: [["List of songs recorded by Ive"]], wiki: ["ive", ["Songs"], ["Covers"]] }),
  LE_SSERAFIM_SONGS: songs("LE SSERAFIM", { ids: [168158797, 168158827], wp: [["List of songs recorded by Le Sserafim"]], wiki: ["lesserafim", ["Songs"], ["Cover songs"]], drop: /^HUH YUNJIN -/ }),
  BLACKPINK_SONGS: songs("BLACKPINK and its members", { ids: [10803980, 1228100, 206710097, 126335112, 145068682], wp: [["List of songs recorded by Blackpink"]], wiki: ["blackpink", ["Songs"], ["Covers"]], drop: / [/+] |～|^JISOO$/ }),
  GIDLE_SONGS: songs("i-dle and its members", { ids: [15065941, 415213642, 13852397, 47255762, 552634], wp: [["List of songs recorded by (G)I-dle"]], wiki: ["g-idle", ["Songs"], ["Covers", "I-dle covers"]] }),
  ITZY_SONGS: songs("ITZY and its members", { ids: [3649631, 11208322], wp: [["List of songs recorded by Itzy"]], wiki: ["itzy", ["All songs"], ["All covers"]], members: /^(yeji|lia|ryujin|chaeryeong|yuna|midzy)$/i, drop: /^Suger-holic$/ }),
  RED_VELVET_SONGS: songs("Red Velvet and its members", { ids: [338654, 99548022, 180403367, 11634341, 15068639], wp: [["List of songs recorded by Red Velvet"]], wiki: ["redvelvet", ["Songs"]] }),

  // Bands, not solo singers. Rank = sitelinks. Wikidata's genre tags + every "List of X metal bands" page + the Metal Wiki.
  async METAL_BANDS() {
    const pages = ["List of heavy metal bands", "List of glam metal bands and artists", "List of new wave of British heavy metal bands", "List of Swedish death metal bands", "List of thrash metal bands", "List of folk metal bands", "List of melodic death metal bands", "List of death metal bands, !–K", "List of death metal bands, L–Z", "List of Christian metal artists", "List of Viking metal bands", "List of gothic metal bands", "List of speed metal bands", "List of industrial metal bands", "List of progressive metal artists", "List of funk rock and funk metal bands", "List of doom metal bands", "List of symphonic metal bands", "List of power metal bands", "List of nu metal bands", "List of technical death metal bands", "List of groove metal bands", "List of black metal bands, 0–K", "List of black metal bands, L–Z", "List of alternative metal bands", "List of new wave of American heavy metal bands", "List of Celtic metal bands", "List of stoner rock and metal bands", "List of sludge metal bands", "List of rap metal bands", "List of metalcore bands", "List of deathcore bands"];
    const wd = await acts("Q11399", BAND, (l) => METAL.test(l)), wp = [];
    for (const p of pages) wp.push(...(await listed([p]).catch(() => (console.warn(`  no page ${p}`), []))));
    const wiki = await category("Bands", fandom("metal"));
    const r = await roster("metal", { wd, wp, extra: wiki.map((p) => ({ name: p.name })) });
    return { source: `Wikidata bands with a metal genre (${wd.length}) + ${pages.length} Wikipedia "List of ... metal bands" pages (${wp.length} entries) + metal.fandom.com Category:Bands (${wiki.length}): ${r.n} bands`, method: "Every band in any of the three, ranked by sitelinks. Wikipedia redirects to the 400 best known are short forms.", tiers: r.tiers, exact: r.exact, aliases: r.aliases, shortForms: "nicknames" };
  },
  async ROCK_BANDS() {
    const wd = await acts("Q11399", BAND, (l) => !/quiet storm|rock musical|rock violin|^pop$/i.test(l));
    const pages = ["List of mainstream rock performers", "List of alternative rock artists", "List of indie rock musicians", "List of hard rock bands", "List of punk rock bands, 0–K", "List of punk rock bands, L–Z", "List of pop-punk bands", "List of emo artists", "List of post-grunge bands", "List of classic rock bands", "List of progressive rock artists", "List of glam rock artists", "List of psychedelic rock artists", "List of Britpop musicians", "List of new wave artists", "List of grunge bands", "List of folk rock artists", "List of blues rock musicians", "List of soft rock artists and songs", "List of garage rock bands", "List of post-punk bands", "List of shoegaze musicians", "List of heavy metal bands"];
    const people = new Set((await sparql(`SELECT DISTINCT ?t WHERE { ?i wdt:P136/wdt:P279* wd:Q11399; wdt:P31 wd:Q5; wikibase:sitelinks ?n. FILTER(?n > 3) ?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }`).catch(() => [])).map((r) => r.t));
    const wp = [];
    for (const p of pages) wp.push(...(await listed([p]).catch(() => (console.warn(`  no page ${p}`), []))));
    const bands = wp.filter((e) => !people.has(e.wp)), wiki = await category("Bands", fandom("rock"));
    const r = await roster("rock", { wd, wp: bands, extra: wiki.map((p) => ({ name: p.name })), wikiHead: 600 });
    return { source: `Wikidata bands with a rock genre (${wd.length}) + Wikipedia rock, punk and alternative lists (${bands.length} entries) + rock.fandom.com Category:Bands (${wiki.length}): ${r.n} bands`, method: "Every band in any of the three, ranked by sitelinks. Wikipedia redirects to the 600 best known are short forms.", tiers: r.tiers, exact: r.exact, aliases: r.aliases, shortForms: "nicknames" };
  },

  SM_GIRL_GROUP_MEMBERS: family("SM Entertainment's girl groups", ["S.E.S.", "M.I.L.K", "SHINVI", "Isak 'N' Jiyeon", "The Grace", "Girls' Generation", "F(x)", "Red Velvet", "aespa", "Hearts2Hearts"]),
  JYP_GIRL_GROUP_MEMBERS: family("JYP Entertainment's girl groups", ["Wonder Girls", "Miss A", "15&", "TWICE", "ITZY", "NiziU", "NMIXX", "GIRLSET"]),
  async KPOP_SOLOISTS() {
    const pages = []; for (const c of FEMALE_SOLO) pages.push(...(await category(c, KPOP)));
    const wd = await sparql(`SELECT DISTINCT ?i ?l ?n WHERE { ?i wdt:P136 wd:Q213665; wdt:P21 wd:Q6581072; wdt:P31 wd:Q5; wikibase:sitelinks ?n; rdfs:label ?l. FILTER(LANG(?l) IN ("en", "mul")) }`);
    const n = new Map(wd.map((r) => [key(noParen(r.l)), +r.n])), by = new Map(), aliases = {};
    for (const p of pages) if (!by.has(key(p.name)) && key(p.name)) by.set(key(p.name), { name: p.name, page: p.title, n: n.get(key(p.name)) ?? 0 });
    const wiki = by.size;
    for (const r of wd) if (!by.has(key(noParen(r.l)))) by.set(key(noParen(r.l)), { name: noParen(r.l), n: +r.n, page: "" });
    const byPage = new Map([...by.values()].filter((e) => e.page).map((e) => [noParen(e.page), e.name]));
    for (const [a, to] of Object.entries(await wikiRedirects(pages.map((p) => p.title), KPOP, /[:/]|discography/i))) if (!by.has(key(a)) && byPage.has(to)) aliases[a] ??= byPage.get(to);
    const all = [...by.values()];
    return { source: `K-pop Wiki (kpop.fandom.com) Category:Female soloists (${wiki}) + Wikidata female K-pop artists (${wd.length}): ${all.length} singers`, method: "Every woman in either source. No ranking (sitelinks rank idols badly): the prompt hand-tiers the head. The wiki's redirects (real names, spellings) are short forms.",
      tiers: { "deep-cut": all.filter((e) => !isCommonWord(e.name)).map((e) => e.name) }, exact: all.filter((e) => isCommonWord(e.name)).map((e) => e.name), aliases };
  },
  async COUNTRY_ARTISTS() {
    // Rank by sitelinks among those known for country ("American country singer"); actors and pop stars with one country record go last.
    const wd = (await acts("Q83440", SINGER, undefined, true)).map((e) => (/country|bluegrass|honky|americana/i.test(e.d) ? e : { ...e, n: Math.min(e.n, 5) })), wp = await listed(["List of country music performers", "List of country performers by era"]);
    const r = await roster("country", { wd, wp, wikiHead: 500 });
    const person = new Set(wd.filter((e) => e.person).map((e) => key(e.name)));
    surnames([...r.tiers.schooler].map((name) => ({ name, person: person.has(key(name)) })), r.aliases);
    return { source: `Wikidata singers and groups with a country genre (${wd.length}) + Wikipedia "List of country music performers" and "List of country performers by era" (${wp.length} entries): ${r.n} acts`, method: "Every act in either, ranked by sitelinks. A surname goes to the best-known act that has it; Wikipedia redirects to the 500 best known are short forms.", tiers: r.tiers, exact: r.exact, aliases: r.aliases, shortForms: "surnames" };
  },
  async CANADIAN_COUNTRY() {
    const CA = `{ ?i wdt:P27 wd:Q16 } UNION { ?i wdt:P495 wd:Q16 } UNION { ?i wdt:P740/wdt:P17 wd:Q16 }`;
    const ca = new Set((await sparql(`SELECT DISTINCT ?i WHERE { ?i wdt:P136/wdt:P279* wd:Q83440. ${CA} }`)).map((r) => r.i.split("/").pop()));
    const wd = (await acts("Q83440", SINGER, undefined, true)).filter((e) => ca.has(e.q)), wp = [];
    const cats = ["Canadian country singers", "Canadian country singer-songwriters", "Canadian women country singers", "Canadian male country singers", "Canadian country music groups", "Canadian country music duos", "Canadian country rock groups", "Canadian country rock musicians", "Canadian country guitarists", "Canadian country musicians", "Canadian country fiddlers"];
    for (const c of cats) wp.push(...(await category(c)).filter((p) => !/^List of/.test(p.title)).map((p) => ({ name: p.name, wp: p.title })));
    const r = await roster("Canadian country", { wd, wp, wikiHead: 800 });
    surnames([...r.tiers.schooler].map((name) => ({ name, person: !/^the |&| and |band|brothers|sisters/i.test(name) && name.split(" ").length === 2 })), r.aliases);
    return { source: `Wikidata Canadian acts with a country genre (${wd.length}) + Wikipedia's Canadian country categories (${wp.length} entries): ${r.n} acts`, method: "Every act in either, ranked by sitelinks. Surnames and Wikipedia redirects are short forms.", tiers: r.tiers, exact: r.exact, aliases: r.aliases, shortForms: "surnames" };
  },
  SHANIA_SONGS: songs("Shania Twain", { ids: [3134], drop: /^Over (Dub|Heat|Psych|Easy|Fantasized|Amped|& Out)$|\"\/\"|\)\//, wp: [...["Shania Twain (album)", "The Woman in Me (album)", "Come On Over", "Up! (album)", "Greatest Hits (Shania Twain album)", "Now (Shania Twain album)", "Queen of Me", "Little Miss Twain"].map((p) => [p, { tracks: true }]), ["Shania Twain discography"]] }),
  LUKE_COMBS_SONGS: songs("Luke Combs", { ids: [9626504], wp: [...["This One's for You (Luke Combs album)", "What You See Is What You Get (Luke Combs album)", "Growin' Up (album)", "Gettin' Old", "Fathers & Sons (album)"].map((p) => [p, { tracks: true }]), ["Luke Combs discography"]] }),
};
