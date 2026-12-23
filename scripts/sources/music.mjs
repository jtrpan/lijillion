// Music lane: every song by one artist, Guitar Hero songs, two halls of fame, instruments, genres.
// Songs = Deezer (every album, EP and single; rank = plays) + a fan wiki's song category and
// Classic Rock History's A to Z lists where there are any. Wikidata and Wikipedia refused this machine (403/429), so nothing here needs them.
import { api, category, clean, get, isCommonWord, key, noParen, redirectsOf } from "../lib.mjs";

/** & = and = 'n': "Rock N Roll Train", "Suicide & Redemption". */
const AND = /(?<=^|\s)(&|and|'?n')(?=\s|$)|(?<=\s)n(?=\s)/gi;
const LATIN = /[a-z0-9]/i;
/** Words that make a bracket or a " - …" tail a version of a song, not part of its name. */
const VERSION = /\b(live|re-?mix(ed|es)?|mix|re-?master(ed)?|version|ver|vers|demo|edit|feat|ft|featuring|with|w|instrumental|inst|acoustic|sped|slowed|radio|mono|stereo|takes?|out-?takes?|rough|sessions?|bonus|explicit|clean|karaoke|a ?cappella|from|recorded|cover|rehearsal|alternat(e|ive)|extended|commentary|interview|intro|outro|prelude|unplugged|early|original|english|japanese|korean|chinese|spanish|kor|kr|jp|ost|eng?|cn|single|album|lp|track|soundtrack|theme from|bbc|tour|at the|in concert|dub|club|guitar|piano|vocal|vocals|backing|orchestral|medley|reprise|raw|run ?through|work in progress|writing in progress|unreleased|previously|2nd|\d{4}|mtv|snippet|preview|stripped|deluxe|performance|concert|studio|stem|stems|monitor|holiday|christmas ver|fast|hd|spatial|atmos|part of|excerpt|tribute|dj|vip|reimagined|revisited|session|lullaby|anniversary|band|voice|note|solo|anime size|contains|undubbed|introduction|overdubbed|the ballad|goodbye heart|b-side|riff|voicenote|ep|rarities|reanimation|netflix|tv series|prod|bare|unveiled|just jennie|acapella|audition|reboot|real drums|theme song|short|art|overdubs|incomplete|conclusion|pt|part ?\d|extra verse|narrative|highwaymen)\b/i;
const QUIET = /^(spotify singles|untitled|intro|outro|interlude|interview|commentary|speech|dialogue|applause|crowd noise|silence|\[.*\]|drum solo|bass solo|guitar solo|band introductions?|introductions?|skit|instrumental)$/i;

/** Brackets that only name a version go, inner ones first; an unclosed one too. */
const unversion = (t) => {
  t = t.replace(/\s*[([](feat|ft|with)\b.*$/i, "");
  t = t.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, (all) => (VERSION.test(all) ? "" : all)); // "(Japan Version / … (Live))"
  for (let was; was !== t; ) (was = t), (t = t.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, x) => (VERSION.test(x) || !LATIN.test(x) ? "" : all)));
  return t.replace(/\s*[([][^)\]]*$/, "").trim();
};
/** "Welcome Home (Sanitarium) [Remastered]" → { name, aliases: ["Welcome Home", "Sanitarium"] }; versions fold into the song. */
export function song(title) {
  let t = clean(title.replace(/\(G\)I-?DLE/gi, "i-dle").replace(/^"(.*)"$/, "$1").replace(/[’‘ʼ]/g, "'").replace(/[‐‑–—]/g, "-").replace(/[“”]/g, '"').replace(/…/g, "...")), aliases = [];
  t = unversion(t);
  for (let m; (m = t.match(/^(.+?)\s+[-~]\s*(\S.*?)$/)) && VERSION.test(m[2]); ) t = m[1];
  t = t.replace(/^[-–]+\s*(?=\w)/, "").replace(/^([^(]*)\)$/, "$1").replace(/\/(intro|interlude)$/i, "");
  t = t.replace(/\s+(acoustic|sped up|slowed down|inst\.?|instrumental|remix|feat\. .*|ft\. .*)$/i, "").replace(/\s*[;,:-]+$/, "").trim();
  const latin = t.match(/^[^a-z0-9(]*\(([^()]*[a-z0-9][^()]*)\)$/i); // "해야 (HEYA)" shows as HEYA
  if (latin) (aliases = [t]), (t = latin[1]);
  const inside = [...t.matchAll(/[([]([^()[\]]*)[)\]]/g)].map((m) => m[1]), out = t.replace(/\s*[([][^()[\]]*[)\]]\s*/g, " ").trim();
  if (t.includes("--")) aliases.push(t.replace("--", " "));
  if (inside.length) aliases = [out, ...inside.filter((x) => key(x).length > 3)].filter((x) => key(x).length > 1 && LATIN.test(x));
  return { name: t, base: key(out.replace(AND, " n ")) || key(t), aliases };
}

/** Classic Rock History's "Complete List Of X Songs From A to Z": every line is "title – album (year)". */
async function azList(slug) {
  const h = await get(`https://www.classicrockhistory.com/complete-list-of-${slug}-songs-from-a-to-z/`, { text: true }), out = [];
  const text = (x) => clean(x.replace(/<[^>]+>/g, "").replace(/&#8211;|&#8212;/g, "–").replace(/&#8216;|&#8217;|&#0?39;/g, "'").replace(/&#822[01];|&quot;/g, '"').replace(/&#8230;/g, "...").replace(/&amp;/g, "&").replace(/[“”]/g, '"').replace(/&#\d+;/g, " "));
  for (const l of h.split(/<li[^>]*>|<p[^>]*>|<br\s*\/?>/)) {
    const t = text(l.split(/<\/(?:li|p)>/)[0]), m = t.match(/^"(.+?)"(?:\s|$)/) ?? t.match(/^(.{1,140}?) (?:–|-) .*\d{4}/);
    if (m && /\d{4}\)?\.?$/.test(t) && t.length < 260) out.push(m[1]);
  }
  return out;
}

/** Every song by these Deezer artists. wiki: [host, category...] of song pages. skip: titles that aren't songs of theirs. */
export const songs = (label, { dz, feat = label, az, wiki, skip, also = {}, min = 1 }) => async () => {
  const all = new Map(); // base key → song
  const add = (title, rank, src) => {
    let last;
    for (const part of unversion(title).split(/ (?:\/|~|～) /)) { // a medley counts as each of its songs
      const s = song(part);
      if (!LATIN.test(s.name) || QUIET.test(s.name) || skip?.test(s.name)) continue;
      const e = all.get(s.base) ?? { name: s.name, rank: -1, src: new Set(), aliases: new Set() };
      if (rank > e.rank) Object.assign(e, { rank, name: s.name });
      for (const a of [s.name, ...s.aliases]) e.aliases.add(a);
      e.src.add(src);
      all.set(s.base, (last = e));
    }
    return last;
  };
  let albums = 0;
  for (const me of [dz].flat()) {
    const list = [];
    for (let u = `https://api.deezer.com/artist/${me}/albums?limit=100`; u; ) { const d = await get(u); list.push(...d.data); u = d.next; }
    albums += list.length;
    for (const a of list)
      for (const t of (await get(`https://api.deezer.com/album/${a.id}/tracks?limit=200`)).data)
        if (t.artist.id === me) add(t.title, t.rank, "deezer");
  }
  // Songs filed under another act (features): the artist's top 100 lists those too.
  for (const me of [dz].flat()) for (const t of (await get(`https://api.deezer.com/artist/${me}/top?limit=100`)).data) add(t.title, t.rank, "deezer");
  for (const who of [feat].flat()) for (const q of [who, `feat. ${who}`, `with ${who}`])
    for (const t of (await get(`https://api.deezer.com/search?limit=300&q=${encodeURIComponent(q)}`)).data)
      if (new RegExp(`[([](feat|ft|with)\\b[^)\\]]*${who}`, "i").test(t.title) && !/karaoke|cover|piano|tribute/i.test(t.title + t.artist.name)) add(t.title, t.rank, "deezer");
  let listed = 0;
  for (const t of az ? await azList(az) : []) if (add(t, 0, "az")) listed++;
  const via = new Map(); // fan-wiki page title → song
  if (wiki) {
    const [host, cats, not = []] = wiki, titles = new Set();
    for (const c of [cats].flat()) for (const { title } of await category(c, host)) if (!/^(List of|Category|Template|Songs?$)|discography|\/|galler|\bOST Part|\bjam #|riff tape|doodle/i.test(title)) titles.add(title);
    for (const c of not) for (const { title } of await category(c, host)) titles.delete(title); // covers of other acts' songs
    for (const t of titles) via.set(t, add(noParen(t).length > 1 ? noParen(t) : t, 0, "wiki"));
    // The wiki's redirects to a song page: other spellings and romanisations.
    for (const [a, to] of await redirectsOf([...titles], host)) if (via.get(to) && !/remix|ver\.|version|\blive\b|galler|lyrics|\bMV\b|album|single|\/|:/i.test(a)) via.get(to).aliases.add(song(noParen(a)).name);
  }
  const found = [...all.values()].filter((e) => e.src.size >= min || e.src.has("deezer")).sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
  if (process.env.SHOW) for (const e of found) console.log(`${e.rank}\t${[...e.src]}\t${e.name}\t${[...e.aliases].filter((a) => a !== e.name).join(" | ")}`);
  const quiet = (e, i) => found.length > 500 && i >= 120 && isCommonWord(e.name);
  const aliases = {}, have = new Set(found.map((e) => key(e.name)));
  for (const e of found) for (const a of e.aliases) if (!have.has(key(a))) have.add(key(a)), (aliases[a] = e.name);
  for (const n of [...found.map((e) => e.name), ...Object.keys(aliases)])
    for (const v of [n.replace(AND, "and"), n.replace(AND, "n")]) if (v !== n && !/^n /i.test(v) && !have.has(key(v))) have.add(key(v)), (aliases[v] = aliases[n] ?? n);
  for (const [a, n] of Object.entries(also)) aliases[a] = n;
  return {
    source: `Deezer API (${albums} ${label} albums, EPs and singles) ${az ? ` + Classic Rock History's A to Z list (${listed} titles)` : ""}${wiki ? ` + ${wiki[0].slice(8)} (${[wiki[1]].flat().join(", ")})` : ""}: ${found.length} songs`,
    method: "Remixes, live takes, demos and other versions fold into one song. Most played first (Deezer rank); songs only the other sources have come last.",
    // Past 500 songs (Johnny Cash), an unplayed one called "Joe" or "Amanda" counts typed exactly, as a Final Blow.
    tiers: { schooler: found.filter((e, i) => !quiet(e, i)).map((e) => e.name) }, exact: found.filter(quiet).map((e) => e.name), aliases, shortForms: "nicknames",
  };
};

const F = (h) => `https://${h}.fandom.com`;
const GH = F("guitarhero");

const entities = (x) => clean(x.replace(/\u200b/g, "").replace(/’/g, "'").replace(/[“”]/g, '"').replace("Ÿ", "Y").replace("DAVE", "Dave").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&(?:#0?39|#x27|#8217|rsquo);/g, "'").replace(/&(?:quot|#822[01]);/g, '"').replace(/&eacute;/g, "é"));
/** Hall of Fame members by Deezer fans (the closest thing to fame both kinds of act have), surnames and lead acts as short forms. */
async function hall(names, source, also = {}) {
  const acts = [];
  for (const name of new Set(names)) {
    const same = (x) => key(x.replace(/&/g, "and")).replace(/^the/, "");
    let fans = 0;
    for (const q of new Set([name, name.split(/ (?:and|&) (?:the|his|her) |\/| experience$/i)[0]])) if (!fans) // Tom Petty, Jimi Hendrix
      fans = Math.max(0, ...((await get(`https://api.deezer.com/search/artist?limit=10&q=${encodeURIComponent(q.replace(/^The /, ""))}`)).data ?? []).filter((h) => same(h.name) === same(q)).map((h) => h.nb_fan));
    acts.push({ name, fans });
  }
  acts.sort((x, y) => y.fans - x.fans || x.name.localeCompare(y.name));
  if (process.env.SHOW) console.log(acts.map((a) => `${a.name}:${a.fans}`).join(" | "));
  const have = new Set(acts.map((a) => key(a.name))), aliases = {};
  const forms = (n) => {
    const lead = n.split(/ (?:and|&) (?:the|his|her) /i)[0], out = lead !== n ? [lead] : [], solo = /^[\p{L}.' -]+$/u.test(lead) && !/^(The )|\b(and|&|Band|Brothers|Sisters|Family|Boys|Singers|Quartet)\b/i.test(lead);
    const last = lead.replace(/,? (Jr|Sr)\.?$/, "").split(" ").at(-1);
    if (solo && lead.includes(" ") && !isCommonWord(last)) out.push(last); // Hendrix, Presley (everyday words are hand aliases)
    out.push(...n.split("/").filter((x) => x !== n)); // Joy Division/New Order
    for (const pair of n.split(/ (?:and|&) /i).filter((x) => x !== n && / /.test(x) && !/^(the|his|her) /i.test(x))) out.push(pair); // Gerry Goffin and Carole King
    return out.filter((x) => key(x).length > 2);
  };
  // A shared surname goes to the act with the most fans (Presley, Williams, Brown).
  for (const a of acts) for (const f of forms(a.name)) if (!have.has(key(f))) have.add(key(f)), (aliases[f] = a.name);
  Object.assign(aliases, also);
  return { source: `${source}: ${acts.length} names`, method: "Every inductee. Most Deezer fans first; acts Deezer doesn't have come last. A shared surname goes to the act with more fans.",
    tiers: { schooler: acts.map((a) => a.name) }, aliases, shortForms: "surnames" };
}

export default {
  METALLICA_SONGS: songs("Metallica", { dz: 119, az: "metallica", wiki: [F("metallica"), "Songs"], skip: /^(jack|boss|bitch|mama|memory|dusty|egypt|outlaw|believe|streamline)$|doodle|\bjam\b|riff tape|solos|medley|^intro to|"|\/|brandenburg gate live/i }),
  LINKIN_PARK_SONGS: songs("Linkin Park", { dz: 92, az: "linkin-park", wiki: [F("linkinpark"), ["Linkin Park songs", "Linkin Park Underground Songs", "Linkin Park singles", "Hybrid Theory Songs", "From Zero songs"]] }),
  ACDC_SONGS: songs("AC/DC", { dz: 115, az: "ac-dc", wiki: [F("acdc"), "Songs"] }),
  QUEEN_SONGS: songs("Queen", { dz: 412, az: "queen", wiki: [F("queen"), "Queen songs"], skip: /\bsolo$|^Ay-Oh|reprise|fanfare|medley|vonlichten|again!$/i }),
  NICKELBACK_SONGS: songs("Nickelback", { dz: 338, az: "nickelback", wiki: [F("nickelback"), "Songs"] }),
  JOHNNY_CASH_SONGS: songs("Johnny Cash", { dz: 405, az: "johnny-cash", skip: /narrat|dialogue|announce|advertis|\bintro|introduc|comment from|interview|prologue|closing theme|medley|\(by |^roll call$|^letters from|^june's song/i }),
  MORGAN_WALLEN_SONGS: songs("Morgan Wallen", { dz: 7188840, az: "morgan-wallen" }),
  LUKE_COMBS_SONGS: songs("Luke Combs", { dz: 9626504, az: "luke-combs" }),
  SHANIA_TWAIN_SONGS: songs("Shania Twain", { dz: 3134, az: "shania-twain", wiki: [F("shania-twain"), "Songs"], skip: /^Over (Dub|Heat|Psych|Easy|Fantasized|Amped|& Out|& Over)$|\)\// }),
  BLACKPINK_SONGS: songs("BLACKPINK and its members", { feat: ["BLACKPINK", "JENNIE", "ROSÉ", "JISOO"], dz: [10803980, 1228100, 145068682, 126335112, 206710097], wiki: [F("blackpink"), "Songs", ["Covers"]], skip: / \+ |^(JISOO|ROSE|DDU DDU-DU|Intro : JANE.*)$/ }),
  IVE_SONGS: songs("IVE", { dz: 153042292, wiki: [F("ive"), "Songs", ["Covers"]] }),
  I_DLE_SONGS: songs("i-dle and its members", { feat: ["I-DLE", "SOYEON", "YUQI", "MIYEON"], dz: [15065941, 415213642, 13852397, 47255762, 552634], wiki: [F("g-idle"), "Songs", ["Covers", "I-dle covers"]], skip: /汪苏泷/ }),
  NEWJEANS_SONGS: songs("NewJeans", { dz: 178008437, wiki: [F("newjeans"), "Songs", ["Covered Songs"]] }),
  LE_SSERAFIM_SONGS: songs("LE SSERAFIM", { dz: 168158797, wiki: [F("lesserafim"), "Songs", ["Cover songs"]], skip: /^HUH YUNJIN/ }),
  BLACKPINK_SOLO_SONGS: songs("JENNIE, LISA, ROSÉ and JISOO", { feat: ["JENNIE", "ROSÉ", "JISOO", "LISA of BLACKPINK"], dz: [1228100, 145068682, 126335112, 206710097], wiki: [F("blackpink"), ["Solo songs", "Jennie songs", "Lisa songs", "Rosé songs", "Jisoo songs", "Songs featuring BLACK PINK members", "Songs featuring Jennie", "Songs featuring Lisa", "Songs featuring Rosé", "Songs featuring Jisoo"]], skip: /^Intro : JANE/ }),
  async ROCK_HALL() {
    const names = new Map();
    for (let y = 1986; y <= 2026; y++) {
      const h = await get(`https://rockhall.com/inductees/classes/${y}/`, { text: true }).catch(() => "");
      for (const m of h.matchAll(/"title":"((?:[^"\\]|\\.)*)","inducteeData":\{"__typename":"InducteeData","category":(\[[^\]]*\]|null),"sortName":(?:"[^"]*"|null),"inducteeClass":\[([^\]]*)\]/g)) if (/"\d{4}"/.test(m[3])) names.set(entities(JSON.parse(`"${m[1]}"`)), m[2]);
    }
    // The newest class is only in the sitemap: read the name off each page the class pages don't have.
    const slug = (x) => key(x.replace(/&/g, "and")).replace(/^the/, ""), have = new Set([...names.keys()].map(slug));
    for (const [, u, x] of (await get("https://rockhall.com/sitemap.xml?sitemap=inductee-sitemap.xml", { text: true })).matchAll(/<loc>(https:\/\/rockhall\.com\/inductees\/([a-z0-9-]+)\/)/g)) {
      if (have.has(slug(x.replace(/^the-/, "")))) continue;
      const n = entities((await get(u, { text: true }).catch(() => "")).match(/<title>([^|<]+) \|/)?.[1] ?? "");
      if (n && !have.has(slug(n))) have.add(slug(n)), names.set(n, "");
    }
    return hall([...names.keys()], "rockhall.com: every class page and inductee page, 1986 to 2026");
  },
  async COUNTRY_HALL() {
    const h = await get("https://www.countrymusichalloffame.org/hall-of-fame", { text: true });
    const names = [...h.matchAll(/href="\/hall-of-fame\/[a-z0-9-]+"[\s\S]*?<h2[^>]*>([^<]+)<\/h2>\s*<h3[^>]*>\s*Inducted/g)].map((m) => entities(m[1]));
    return hall(names, "countrymusichalloffame.org, every member");
  },
  async MUSICAL_INSTRUMENTS() {
    const h = await get("https://musicbrainz.org/instruments", { text: true });
    const all = [...new Set([...h.matchAll(/<a href="\/instrument\/[a-f0-9-]+"><bdi>([^<]+)<\/bdi>/g)].map((m) => entities(m[1])))].filter((n) => LATIN.test(n));
    // Other names (upright bass, thumb piano) from the search API, one instrument type at a time (it serves 500 results at most).
    const have = new Set(all.map(key)), aliases = {};
    for (const type of ["wind instrument", "string instrument", "percussion instrument", "electronic instrument", "family", "ensemble", "other instrument"])
      for (let offset = 0; offset < 500; offset += 100) {
        const u = `https://musicbrainz.org/ws/2/instrument?fmt=json&limit=100&offset=${offset}&query=${encodeURIComponent(`type:"${type}"`)}`;
        const d = await get(u).catch(() => get(u)).catch(() => get(u)); // it says 503 (busy) a lot
        for (const i of d.instruments) for (const x of i.aliases ?? [])
          if ((!x.locale || x.locale === "en") && LATIN.test(x.name) && key(x.name).length > 2 && !isCommonWord(x.name) && !have.has(key(x.name)) && have.has(key(i.name))) have.add(key(x.name)), (aliases[x.name] = i.name);
        if (offset + 100 >= d.count) break;
      }
    return { source: `musicbrainz.org/instruments: ${all.length} instruments, families and ensembles, with their other names`, method: "Every instrument in MusicBrainz. No ranking: the prompt hand-tiers the head.",
      tiers: { "deep-cut": all.sort((a, b) => a.localeCompare(b)) }, aliases, shortForms: "nicknames" };
  },
  async MUSIC_GENRES() {
    const mbz = (await get("https://musicbrainz.org/ws/2/genre/all?fmt=txt", { text: true })).split("\n").map((x) => x.trim()).filter(Boolean);
    const wiki = [...(await api(F("music-genre"), { action: "query", list: "allpages", aplimit: "500" })).query.allpages, ...(await category("Genres", F("rock"))), ...(await category("Metal genre", F("metal")))]
      .map((p) => noParen(p.title)).filter((t) => !/^(main page|list of|music genre wiki|page standards|genres$|rock music|heavy metal genres|new wave music|surf music|orchestra$|soundtube|anjeroun|emilio|rikets|s\.a\. sanctuary|suck$|steampunk|p-headcore|doomstyle|deathdream)/i.test(t));
    const apple = [], walk = (d) => Object.values(d).forEach((g) => (apple.push(...g.name.split("/")), walk(g.subgenres ?? {})));
    walk(await get("https://itunes.apple.com/WebObjects/MZStoreServices.woa/ws/genres?id=34")); // Apple Music's own genre tree
    const NOT = /^(music|exercise|stories|europe|asia|australia|france|hawaii|japan|iberia|israeli|north america|south africa|south america|african|russian|turkish|chinese|korean|indian|cuban|brazilian|levant|maghreb|cello|piano|violin|guitar|percussion|foreign cinema|travel|disney|sound effects|shows|tribute|fitness & workout|dini|nature|21st century|easter|halloween|thanksgiving|chanukah|sing-along|nationalism|worldwide|passion|mass|fantasy|son|air de cours|.*:.*|jewish holidays|brass & woodwinds|solo instrumental|eclecticism|early 20th century|late 20th century|alte|bass)$/i;
    const have = new Set(), all = [...mbz, ...wiki, ...apple.filter((n) => !NOT.test(n))].filter((n) => !have.has(key(n)) && have.add(key(n)));
    return { source: `MusicBrainz genre list (${mbz.length}) + the genre pages of music-genre, rock and metal.fandom.com (${wiki.length}) + Apple Music's genre tree: ${all.length} genres`,
      method: "Every genre in any of the sources. No ranking: the prompt hand-tiers the head.", tiers: { "deep-cut": all.sort((x, y) => x.localeCompare(y)) }, shortForms: "nicknames" };
  },
  async GUITAR_HERO_SONGS() {
    const found = new Map(), pages = [];
    for (let cont = {}; cont; ) {
      const d = await api(GH, { action: "query", list: "allpages", aplimit: "500", apfilterredir: "nonredirects", ...cont });
      pages.push(...d.query.allpages.map((x) => x.title).filter((t) => /\/(Reloaded )?Setlist(\/|$)/.test(t) && !/Deluxe|Stage Tour|Reloaded/.test(t)));
      cont = d.continue && { apcontinue: d.continue.apcontinue };
    }
    for (const p of [...pages, "Downloadable Content"]) {
      const t = (await api(GH, { action: "parse", prop: "wikitext", redirects: "1", page: p })).parse.wikitext;
      const here = new Set();
      for (const m of t.matchAll(/\|\s*(?:\{\{sort\|[^|]*\|)?\s*"?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]"/g)) {
        const s = song((m[2] ?? noParen(m[1])).replace(/&nbsp;/g, " ")), e = found.get(s.base) ?? { ...s, n: 0, pages: new Set() };
        if (!here.has(s.base)) here.add(s.base), e.n++;
        e.pages.add(m[1]);
        found.set(s.base, e);
      }
      if (process.env.SHOW) console.log(`${here.size}\t${p}`);
    }
    for (const { title } of await category("Songs", GH)) { // a few songs have a page but no setlist row
      const s = song(noParen(title));
      if (LATIN.test(s.name) && !found.has(s.base) && !/^(list of |songs? )|setlist|^(bonus songs|cover|custom songs|disc imports|downloadable content|encore songs|master track|the eagles|strong bad)$/i.test(title)) found.set(s.base, { ...s, n: 0, pages: new Set([title]) });
    }
    const all = [...found.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)), aliases = {}, have = new Set(all.map((e) => key(e.name)));
    const add = (a, n) => { if (key(a).length > 1 && LATIN.test(a) && !have.has(key(a))) have.add(key(a)), (aliases[a] = n); };
    for (const e of all) for (const a of e.aliases) add(a, e.name);
    const page = new Map(all.flatMap((e) => [...e.pages].map((p) => [p, e.name])));
    for (const [a, to] of await redirectsOf([...page.keys()], GH)) add(noParen(a), page.get(to));
    if (process.env.SHOW) for (const e of all) console.log(`${e.n}\t${e.name}\t${e.aliases.join(" | ")}`);
    return { source: `guitarhero.fandom.com: the setlist page of every Guitar Hero and Band Hero game + Downloadable Content: ${all.length} songs`,
      method: "Every song in any setlist or download table. No ranking: the prompt hand-tiers the head.", tiers: { "deep-cut": all.filter((e) => !isCommonWord(e.name)).map((e) => e.name) }, exact: all.filter((e) => isCommonWord(e.name)).map((e) => e.name), aliases, shortForms: "nicknames" }; // "Jessica", "Ghost": exact, a Final Blow
  },
};
