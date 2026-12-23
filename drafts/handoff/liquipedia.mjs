// Esports lists from Liquipedia: Overwatch (OWL, OWCS, World Cup, casters), StarCraft II pros, Valorant, Siege.
// Liquipedia's API terms: action=query at most once every 2 s, action=parse at most once every 30 s. lp() / lpHtml() wait
// that long before every uncached call; never run two of these builds at the same time.
// One request with generator=categorymembers brings 50 pages of wikitext, so whole categories are cheap.
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { byQuantile, CACHE, get, isCommonWord, key, noParen, sleep } from "../lib.mjs";

const cached = (url) => {
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", CACHE);
  return existsSync(file) && Date.now() - statSync(file).mtimeMs < 864e5;
};
const url = (wiki, params) => `https://liquipedia.net/${wiki}/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params });
/** One action=query call, ≥ 2.5 s after the last uncached one (get() adds its own 1 s and caches a day). */
export async function lp(wiki, params) {
  const u = url(wiki, { action: "query", ...params });
  if (!cached(u)) await sleep(1500);
  return get(u);
}
/** The rendered HTML of one page (action=parse, ≥ 31 s apart): only for tables Liquipedia fills from its database. */
export async function lpHtml(wiki, page) {
  const u = url(wiki, { action: "parse", prop: "text", redirects: "1", page });
  if (!cached(u)) await sleep(30_000);
  return (await get(u)).parse.text;
}

/** Wikitext of many pages: { cat }, { prefix } or { titles }. Returns Map(title → text); `.hop` maps asked titles to final ones. */
export async function pages(wiki, { cat, prefix, titles }) {
  const out = new Map(), hop = new Map();
  const base = { prop: "revisions", rvprop: "content", rvslots: "main" };
  const jobs = cat ? [{ generator: "categorymembers", gcmtitle: `Category:${cat}`, gcmlimit: "50", gcmnamespace: "0" }]
    : prefix ? [{ generator: "allpages", gapprefix: prefix, gaplimit: "50", gapfilterredir: "nonredirects" }]
    : Array.from({ length: Math.ceil(titles.length / 50) }, (_, i) => ({ redirects: "1", titles: titles.slice(i * 50, i * 50 + 50).join("|") }));
  for (const job of jobs) for (let cont = {}; cont; ) {
    const d = await lp(wiki, { ...base, ...job, ...cont });
    for (const r of [...(d.query?.normalized ?? []), ...(d.query?.redirects ?? [])]) hop.set(r.from, r.to);
    for (const p of d.query?.pages ?? []) if (p.revisions) out.set(p.title, p.revisions[0].slots.main.content);
    cont = d.continue;
  }
  out.final = (t) => { for (let n = 0; n < 4 && hop.has(t); n++) t = hop.get(t); return t; };
  return out;
}

/** Every {{name|...}} in a text, nested braces respected: [{ args: { "1": …, key: … } }]. */
export function templates(text, name) {
  const out = [], re = new RegExp(`\\{\\{\\s*${name}\\s*(?=[|}\\n])`, "gi");
  for (let m; (m = re.exec(text)); ) {
    let depth = 0, sq = 0, i = m.index, from = m.index + m[0].length;
    const parts = [];
    for (; i < text.length; i++) {
      const two = text.slice(i, i + 2);
      if (two === "{{") depth++, i++;
      else if (two === "}}") { if (!--depth) break; i++; }
      else if (two === "[[") sq++, i++;
      else if (two === "]]") sq--, i++;
      else if (text[i] === "|" && depth === 1 && sq <= 0) parts.push(text.slice(from, i)), (from = i + 1);
    }
    parts.push(text.slice(from, i));
    const args = {};
    let n = 0;
    for (const p of parts.slice(1)) {
      const k = p.match(/^\s*([\w-]+)\s*=([\s\S]*)$/);
      if (k) args[k[1].toLowerCase()] = k[2].trim();
      else args[++n] = p.trim();
    }
    out.push(args);
  }
  return out;
}
const bare = (s) => (s ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?(?:s|span|small|nowiki|br)\b[^>]*>/g, "").replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/'''|''/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").trim();

/** Teams and their players on a tournament page: the old {{TeamCard|team=|p1=|p1link=}} and today's {{TeamParticipants}}. */
export function rosters(raw) {
  const text = raw.replace(/<!--[\s\S]*?-->/g, ""), out = [];
  for (const c of templates(text, "TeamCard")) {
    const players = [];
    for (const [k, v] of Object.entries(c)) {
      const n = k.match(/^(?:t\d)?(?:p|s)\d+$/) && bare(v);
      if (!n || /^tb[ad]$/i.test(n)) continue;
      const tab = k.match(/^t(\d)/)?.[1]; // t2p1 … belong to a second tab, titled "Staff", "Substitutes", "Former"
      const staff = (tab && /staff|coach|manage/i.test(c[`t${tab}title`] ?? "")) || /coach|manager|analyst|staff|owner/i.test(c[k.replace(/[ps](\d+)$/, "pos$1")] ?? "");
      players.push({ id: n, link: bare(c[`${k}link`]) || n, staff });
    }
    out.push({ team: bare(c.team) || bare(c.team1), players });
  }
  for (const t of templates(text, "TeamParticipants")) for (const o of Object.values(t)) for (const op of templates(o, "Opponent"))
    out.push({ team: bare(op[1]), players: templates(op.players ?? "", "Person").map((p) => ({ id: bare(p[1]), link: bare(p.link) || bare(p[1]),
      staff: /staff/i.test(p.type ?? "") || /coach|manager|analyst/i.test(p.role ?? ""), sub: /sub|former/i.test(p.type ?? "") || p.played === "false" })) });
  return out.filter((r) => r.team || r.players.length);
}

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
/** A person's page → { name: handle, aliases: other handles, nicknames and real name }. */
export function person(title, text = "") {
  const box = templates(text, "Infobox player")[0] ?? templates(text, "Infobox talent")[0] ?? templates(text, "Infobox person")[0] ?? {};
  const name = bare(box.id) || noParen(title);
  const split = (s) => (s ?? "").split(/,|;|<br\s*\/?>/i).map(bare);
  const all = [noParen(title), ...split(box.ids), ...split(box.nicknames), bare(box.romanized_name), bare(box.name)];
  if (/[a-z]/i.test(name) && /[013457]/.test(name)) all.push(name.replace(/[013457]/g, (d) => LEET[d]));
  const real = bare(box.romanized_name) || bare(box.name);
  const aliases = [...new Set(all)].filter((a) => a && /[a-z]/i.test(a) && a.length < 40 && key(a) !== key(name) && key(a).length > 2 && !/^\(|unknown|[=|{}[\]]/i.test(a));
  return { name, aliases, real, box, found: Object.keys(box).length > 0 };
}


/** Appearances: Map(page title someone links to → { id, n }), from rosters. `n` = tournament pages they are on. */
function tally(texts, keep = () => true) {
  const out = new Map();
  for (const text of texts) {
    const here = new Set(); // once per tournament page
    for (const r of rosters(text)) for (const p of r.players) if (keep(p, r) && !here.has(p.link)) here.add(p.link), out.set(p.link, { id: p.id, n: (out.get(p.link)?.n ?? 0) + 1 });
  }
  return out;
}
const unwiki = (t) => (t = t.replace(/_/g, " ").replace(/^[a-z]+:/i, "").trim(), t.charAt(0).toUpperCase() + t.slice(1));

/** Linked people → entries { name, aliases, score, title, box }: their own pages give the real name and other handles. */
async function resolve(wiki, tallied) {
  const links = [...new Set([...tallied.keys()].map(unwiki))].filter((t) => t && !/[<>[\]{}|#]/.test(t));
  const got = await pages(wiki, { titles: links });
  const by = new Map();
  for (const [link, { id, n }] of tallied) {
    const title = got.final(unwiki(link)), text = got.get(title);
    const p = text && !/\{\{\s*disambig/i.test(text) ? person(title, text) : { name: id, aliases: [], real: "", box: {}, found: false };
    const e = by.get(title) ?? by.set(title, { ...p, title, score: 0 }).get(title);
    e.score += n;
    if (key(id) !== key(e.name)) e.aliases.push(id); // the handle they used that season
  }
  return [...by.values()];
}

/** Two people with one handle are one answer (either is right): the better-known one sets the tier, real names add up. */
function mergeSame(entries) {
  const by = new Map();
  for (const e of entries.sort((a, b) => b.score - a.score)) {
    const o = by.get(key(e.name));
    if (!o) by.set(key(e.name), { ...e, aliases: [...e.aliases] });
    else o.aliases.push(...e.aliases);
  }
  return [...by.values()].filter((e) => key(e.name));
}
/**
 * Handles → tiers. A handle that is also an everyday word or first name ("Jack", "River") is a right answer but no brag:
 * outside the best-known names it goes to `exact` (a Final Blow, typed in full), so a list of thousands can't swallow words.
 */
function handles(entries, cuts, top = 60) {
  const all = mergeSame(entries), names = new Set(all.map((e) => key(e.name)));
  const plain = all.filter((e, i) => i >= top && isCommonWord(e.name));
  const r = byQuantile(all.filter((e) => !plain.includes(e)), { cuts: { plankton: 0, ...cuts } });
  for (const e of plain) for (const a of e.aliases) if (/\s/.test(a) && !names.has(key(a)) && !Object.keys(r.aliases).some((x) => key(x) === key(a))) r.aliases[a] = e.name;
  return { ...r, exact: plain.map((e) => e.name) };
}

// ── Overwatch ──────────────────────────────────────────────────────────────────
const OWL = ["Atlanta Reign", "Boston Uprising", "Chengdu Hunters", "Dallas Fuel", "Florida Mayhem", "Guangzhou Charge", "Hangzhou Spark", "Houston Outlaws",
  "London Spitfire", "Los Angeles Gladiators", "Los Angeles Valiant", "New York Excelsior", "Paris Eternal", "Philadelphia Fusion", "San Francisco Shock",
  "Seoul Dynasty", "Shanghai Dragons", "Toronto Defiant", "Vancouver Titans", "Washington Justice", "Vegas Eternal", "Seoul Infernal"];
/** One OWL team's players from the squad tables on its page (Liquipedia fills them from its transfer database). */
export async function owlSquad(team) {
  const html = (await lpHtml("overwatch", team)).replace(/&#95;/g, "_").replace(/&amp;/g, "&").replace(/&#39;/g, "'");
  const from = html.search(/<h2 id="(Player_Roster|Roster|Players|Squad)/);
  const part = html.slice(from, html.indexOf("<h2", from + 10));
  const out = [];
  for (const row of part.split(/<tr class="table2__row--body/).slice(1)) {
    const a = [...row.matchAll(/<a href="\/overwatch\/[^"]*"(?: class="[^"]*")? title="([^"]+)"[^>]*>([^<]+)<\/a>/g)][0];
    const cells = row.split(/<td/).map((c) => c.replace(/^[^>]*>/, "").replace(/<[^>]+>/g, "").trim());
    if (a) out.push({ link: a[1].replace(/ \(page does not exist\)$/, ""), id: a[2].trim(), role: cells[3], joined: cells[4]?.slice(0, 10), left: cells[5]?.slice(0, 10) });
  }
  return out;
}
let owlCache;
/** Every OWL roster listing: tournament pages of the league (players on an OWL team, not staff) + each team page's squads. */
const owl = () => (owlCache ??= (async () => {
  const league = await pages("overwatch", { prefix: "Overwatch League/" });
  const texts = [...league].filter(([t]) => !/Pro-Am|Community Countdown|Showmatch|Talent Takedown|All-Star/.test(t)).map(([, x]) => x);
  const squads = new Map();
  for (const t of OWL) squads.set(t, await owlSquad(t));
  return { texts, squads };
})());
async function owlPlayers(teams = OWL, { after = false } = {}) { // after: signings since the league closed (Oct 2023) too
  const { texts, squads } = await owl();
  const seen = tally(texts, (p, r) => !p.staff && teams.includes(r.team));
  for (const t of teams) for (const p of squads.get(t)) if (!/coach|manager|analyst/i.test(p.role ?? "") && (after || !(p.joined > "2023-10-01"))) seen.set(p.link, { id: p.id, n: (seen.get(p.link)?.n ?? 0) + 1 });
  return resolve("overwatch", seen);
}
const owlTeam = (teams, cuts) => async () => {
  const entries = await owlPlayers(teams, { after: true });
  return { source: `Liquipedia Overwatch: ${entries.length} players of ${teams.join(" / ")}, from the squad tables on the team page and the team's rosters on every Overwatch League tournament page; ranked by league tournaments played`,
    ...handles(entries, cuts, 1e3) };
};

/** World Cup nations: every team on any Overwatch World Cup page (qualifiers and preliminaries too), by editions entered. */
async function worldCupNations() {
  const all = await pages("overwatch", { prefix: "Overwatch World Cup" });
  const years = new Map();
  for (const [t, text] of all) {
    const y = t.match(/^Overwatch World Cup\/(20\d\d)/)?.[1];
    if (!y || /Showmatch|Open Trials/.test(t)) continue;
    for (const r of rosters(text)) if (r.team) (years.get(r.team) ?? years.set(r.team, new Set()).get(r.team)).add(y);
  }
  // The series page's own all-time table is a second list of nations.
  for (const m of all.get("Overwatch World Cup").split("==Player Appearances==")[0].matchAll(/TeamIcon\|([^}|]+)\}\}/g)) {
    const n = [...years.keys()].find((k) => key(k) === key(m[1]));
    if (!n && !/^usa$/i.test(m[1])) years.set(m[1].replace(/\b(?!and\b)[a-z]/g, (c) => c.toUpperCase()), new Set(["table"]));
  }
  return years;
}

/** Teams that played an OWCS main event (regional stages and world events; open and closed qualifiers left out). */
async function owcsTeams() {
  const all = await pages("overwatch", { prefix: "Overwatch Champions Series/" });
  const n = new Map();
  for (const [t, text] of all) {
    if (/Qualifier|Showmatch|Bootcamp|Last Chance|LCQ|Promotion/i.test(t)) continue;
    for (const team of new Set(rosters(text).map((r) => r.team))) if (team && !/^TB[AD]$/i.test(team)) n.set(team, (n.get(team) ?? 0) + 1);
  }
  return { n, all };
}

/** People credited on the broadcast of these pages ({{BroadcasterCard|position=|b1=|b1link=}}): casters, hosts, desk, interviews. */
function talent(texts) {
  const out = new Map();
  for (const text of texts) {
    const here = new Set();
    for (const c of templates(text, "BroadcasterCard")) {
      if (/observ|produc|stat|translat|interpret|direct|admin|referee|photo|design|social/i.test(c.position ?? "")) continue;
      for (const [k, v] of Object.entries(c)) {
        const id = /^b\d+$/.test(k) && bare(v), link = bare(c[`${k}link`]) || id;
        if (id && !here.has(link) && here.add(link)) out.set(link, { id, n: (out.get(link)?.n ?? 0) + (/^en/i.test(c.lang ?? "en") ? 3 : 1) }); // the English desk is the one the prompt's players hear
      }
    }
  }
  return out;
}
async function overwatchCasters() {
  const texts = new Map();
  for (const q of [{ cat: "S-Tier Tournaments" }, { cat: "A-Tier Tournaments" }, { prefix: "Overwatch League/" }, { prefix: "Overwatch Champions Series/" }, { prefix: "Overwatch World Cup" }])
    for (const [t, x] of await pages("overwatch", q)) if (!/Showmatch/.test(t)) texts.set(t, x);
  const seen = talent(texts.values());
  const cat = await pages("overwatch", { cat: "Casters" });
  const entries = await resolve("overwatch", seen);
  const have = new Set(entries.map((e) => e.title));
  for (const [t, x] of cat) if (!have.has(t)) entries.push({ ...person(t, x), title: t, score: 0 });
  for (const e of entries) if (!e.found && e.score < 3) e.score = 0;
  return { source: `Liquipedia Overwatch: ${entries.length} broadcast talent (casters, analysts, hosts, interviewers) from the talent lists of ${texts.size} tournament pages + Category:Casters; ranked by events, English broadcasts counting three times`,
    ...handles(entries, { schooler: 0.05, rare: 0.15 }) };
}

// ── StarCraft II ───────────────────────────────────────────────────────────────
/** How many S-Tier tournament pages name each player (their page title or handle as a whole table cell, link or argument). */
let sc2Cache;
const sc2Majors = () => (sc2Cache ??= (async () => {
  const n = new Map();
  for (const [t, text] of await pages("starcraft2", { cat: "S-Tier Tournaments" })) {
    if (/Statistic|Qualifier|Preliminar|Maps/.test(t)) continue;
    for (const w of new Set(text.replace(/_/g, " ").split(/[|=[\]{}\n]/).map((x) => x.trim()))) if (w && w.length < 40) n.set(w, (n.get(w) ?? 0) + 1);
  }
  return n;
})());
const race = (r) => async () => {
  const n = await sc2Majors();
  const entries = [...(await pages("starcraft2", { cat: `${r} Players` }))].map(([title, text]) => {
    const p = person(title, text);
    return { ...p, title, score: Math.max(n.get(title) ?? 0, title.includes("(") ? 0 : n.get(p.name) ?? 0) };
  });
  return { source: `Liquipedia StarCraft II, Category:${r} Players (${entries.length} pro players, every one with a page), real names and old handles from their infoboxes; ranked by S-Tier tournaments that list them`,
    ...handles(entries, { schooler: 0.03, rare: 0.12 }) };
};
async function gslChampions() {
  const text = (await pages("starcraft2", { titles: ["Template:GSL Champions Navbox"] })).get("Template:GSL Champions Navbox");
  const seen = new Map();
  for (const m of text.split("|child1=")[1].matchAll(/^\|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/gm)) seen.set(m[1], { id: m[2] ?? m[1], n: (seen.get(m[1])?.n ?? 0) + 1 });
  const entries = await resolve("starcraft2", seen);
  return { source: `Liquipedia StarCraft II, Template:GSL Champions Navbox: ${entries.length} players with a GSL title (Code S, Super Tournaments, GSL World/Global Championship, Hot6ix Cup), by titles`,
    ...handles(entries, { schooler: 0.12, rare: 0.35 }, 1e3) };
}

// ── Valorant and Rainbow Six Siege ─────────────────────────────────────────────
/** Every pro with a player page (coaches who used to play included), plus everyone on an S-Tier roster, by S-Tier events. */
const pros = (wiki, label, { roles }) => async () => {
  const top = await pages(wiki, { cat: "S-Tier Tournaments" });
  const seen = tally(top.values(), (p) => !p.staff);
  const entries = await resolve(wiki, seen), have = new Set(entries.map((e) => e.title));
  for (const [cat, all] of [["Players", true], ["Staffs", false]]) for (const [t, x] of await pages(wiki, { cat })) {
    const p = person(t, x);
    if (have.has(t) || !p.found || (!all && !roles.test(p.box.roles ?? p.box.role ?? ""))) continue;
    have.add(t), entries.push({ ...p, title: t, score: 0 });
  }
  return { source: `Liquipedia ${label}: ${entries.length} pro players (Category:Players, staff who used to play, and everyone on an S-Tier roster), by S-Tier tournaments played`,
    ...handles(entries, { schooler: 0.01, rare: 0.05 }) };
};
/** Teams on the roster lists of these tournament pages, by events. */
const teamsAt = (wiki, titles, source, extra = {}) => async () => {
  const all = await pages(wiki, { titles }), n = new Map();
  for (const text of all.values()) for (const t of new Set(rosters(text).map((r) => r.team))) if (t && !/^TB[AD]$/i.test(t)) n.set(t, (n.get(t) ?? 0) + 1);
  const names = [...n.keys()], info = await pages(wiki, { titles: names });
  const by = new Map();
  for (const [t, score] of n) {
    const title = info.final(t.charAt(0).toUpperCase() + t.slice(1));
    const e = by.get(key(t)) ?? by.set(key(t), { name: t, aliases: [], score: 0 }).get(key(t));
    e.score += score;
    if (key(title) !== key(t) && !names.some((x) => key(x) === key(title))) e.aliases.push(noParen(title));
    const short = t.replace(/^(Team|Clan)\s+/i, "").replace(/\s+(e-?Sports?|Gaming|Esports Club|Club)$/i, "");
    if (key(short) !== key(t) && key(short).length > 2) e.aliases.push(short);
  }
  const entries = [...by.values()], r = byQuantile(entries, { cuts: { plankton: 0, schooler: 0.12, rare: 0.35 }, shortForms: "nicknames" });
  for (const [a, name] of Object.entries(extra)) if (entries.some((e) => e.name === name)) r.aliases[a] ??= name;
  return { source: `${source}: ${entries.length} teams from ${all.size} event pages, by events`, ...r };
};
const YEARS = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export { bare, handles, talent, mergeSame, owl, owlPlayers, owcsTeams, resolve, tally, worldCupNations };
export default {
  OWL_PLAYERS: async () => {
    const entries = await owlPlayers();
    return { source: `Liquipedia Overwatch: ${entries.length} Overwatch League players, 2018-2023 (rosters on every league tournament page + the squad tables of all ${OWL.length} team pages), by league tournaments played`,
      ...handles(entries, { schooler: 0.03, rare: 0.15 }) };
  },
  async OVERWATCH_WORLD_CUP_NATIONS() {
    const entries = [...(await worldCupNations())].map(([name, y]) => ({ name, score: y.size, aliases: [] }));
    return { source: `Liquipedia Overwatch, every Overwatch World Cup page (2016-2026, main events, qualifiers and preliminaries; roster lists + the all-time results table): ${entries.length} national teams, by editions entered`,
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.3 }, shortForms: "nicknames" }) };
  },
  async OWCS_TEAMS() {
    const { n } = await owcsTeams();
    const entries = [...n].map(([name, score]) => ({ name, score, aliases: [name.replace(/^Team\s+/i, ""), name.replace(/\s+(e-?Sports?|Gaming)$/i, "")] }));
    return { source: `Liquipedia Overwatch, every Overwatch Champions Series page 2024-2026 except qualifiers: ${entries.length} teams, by stages and events played`,
      ...handles(entries, { schooler: 0.03, rare: 0.12 }, 25) };
  },
  OVERWATCH_CASTERS: overwatchCasters,
  OWL_SHOCK_PLAYERS: owlTeam(["San Francisco Shock"], { schooler: 0.12, rare: 0.35 }),
  OWL_DRAGONS_PLAYERS: owlTeam(["Shanghai Dragons"], { schooler: 0.12, rare: 0.35 }),
  OWL_DEFIANT_PLAYERS: owlTeam(["Toronto Defiant"], { schooler: 0.12, rare: 0.35 }),
  SC2_TERRANS: race("Terran"),
  SC2_ZERGS: race("Zerg"),
  SC2_PROTOSS_PLAYERS: race("Protoss"),
  GSL_CHAMPIONS: gslChampions,
  VALORANT_PROS: pros("valorant", "VALORANT", { roles: /duelist|initiator|controller|sentinel|flex|igl|in-game/i }),
  SIEGE_PROS: pros("rainbowsix", "Rainbow Six", { roles: /flex|support|entry|fragger|igl|in-game|anchor|player/i }),
  VALORANT_CHAMPIONS_TEAMS: teamsAt("valorant", ["VALORANT Champions Tour/2021/Champions", ...YEARS(2022, 2026).map((y) => `VCT/${y}/Champions`)], "Liquipedia VALORANT, Champions 2021-2026"),
  SIX_INVITATIONAL_TEAMS: teamsAt("rainbowsix", ["Six Invitational/2017/PC", "Six Invitational/2017/One", ...YEARS(2018, 2026).map((y) => `Six Invitational/${y}`)], "Liquipedia Rainbow Six, Six Invitational 2017-2026"),
};
