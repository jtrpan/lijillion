// How a title on Spotify is read: which part is the name, and which only says what version or edition it is. The collector and the list builder share it.
import { song } from "../sources/music.mjs";
import { slices } from "./common.mjs";

/** The same title, however it's written. */
export const titleKey = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");

/** Titles without a letter in them go by what people call them: Ed Sheeran's ÷ is "Divide (÷)". */
const SPOKEN = { "÷": "Divide", "=": "Equals", "+": "Plus", "-": "Subtract", "−": "Subtract", "?": "Question Mark", "???": "Question Marks", "!": "Exclamation Mark", "†": "Cross", "❤️": "Heart", "♾": "Infinity", "✨": "Sparkles", "🌈": "Rainbow", "🪐": "Planet", ".": "Dot", "...": "Dot Dot Dot", "$$$": "Dollar Signs", "¿": "Question Mark" };
const spoken = (t) => (SPOKEN[t.trim()] ? `${SPOKEN[t.trim()]} (${t.trim()})` : t);

/** "Sunflower - Spider-Man: Into the Spider-Verse" is Sunflower: what comes after a dash is the film or the version. */
export const named = (title) => {
  const s = song(title), head = s.name.match(/^(.{3,}?)\s+-\s+\S/)?.[1];
  if (!titleKey(s.name)) return { name: spoken(s.name), aliases: SPOKEN[s.name.trim()] ? [SPOKEN[s.name.trim()]] : [] };
  return head && !/^(intro|interlude|outro|part|pt|act|no|op)\b/i.test(head) ? { name: head, aliases: [s.name, ...s.aliases] } : s;
};
const EDITION = /\b(deluxe|edition|remaster(ed)?|expanded|anniversary|bonus|version|explicit|clean|mono|stereo|complete|extended|international|reissue|super|platinum|special|track by track|commentary|digital|standard|original|uk|us|japan(ese)?|vol(ume)?s?\.? 1 & 2|\d{4} mix|spatial audio|re-?release|repack(age)?|music from .*|ep)\b/i;
/** "Abbey Road (Remastered 2009)" is Abbey Road, but Red (Taylor's Version) isn't Red. */
export const album = (t) => {
  let s = t;
  for (let was; was !== s; ) { was = s; s = s.replace(/\s*[([]([^()[\]]*)[)\]]\s*$/, (all, x) => (EDITION.test(x) && !/taylor/i.test(x) ? "" : all)).replace(/\s+[-–]\s+([^-–]+)$/, (all, x) => (EDITION.test(x) ? "" : all)).replace(/\s+(deluxe edition|deluxe|expanded edition|remastered|EP)$/i, "").replace(/(\S)\s+\+$/, "$1").trim() || was; }
  return titleKey(s) ? s : spoken(s);
};

const SCORE = /\b(soundtrack|score|ost|motion picture|music from|original (?:broadway|london)?\s*cast)\b|サウンドトラック/i;
/** The music of a film, a game or a musical: "Frozen soundtrack" counts, because who knows who made it? */
export const isScore = (title) => SCORE.test(title);
/** What else people call an album: "Skyrim", "CHROMAKOPIA" for "CHROMAKOPIA +", "CHOOM" for "춤 (CHOOM)". */
export const calls = (title) => {
  const name = album(title), out = new Set();
  const bare = name.replace(/[\s:–(-]*(?:\b(?:the|official|original|complete|full|video|game|motion|picture|television|series|netflix|film)\s+)*(?:\b(?:soundtrack|score|ost)\b|オリジナル|サウンドトラック).*$/i, "").trim();
  for (const x of new Set([name, bare])) {
    out.add(x).add(x.split(/\s*(?::\s|\(|\[|\s[-–]\s)/)[0]);
    const [, main, other] = x.match(/^([^()]+) \(([^()]+)\)$/) ?? [];
    if (main) out.add(main);
    if (other && /\p{L}/u.test(main) && !/\p{Script=Latin}/u.test(main)) out.add(other);
    const [, after] = (SCORE.test(title) && x.match(/:\s+([^:]{4,})$/)) || [];
    if (after && !/^(the )?(album|score|songs?|music|volume|vol|part|season|chapter|deluxe|original|official|live)\b/i.test(after)) out.add(after);
  }
  for (const x of [...name.split(/\s+\/\s+/), name.match(/:\s+((?:\S+\s+){2,5}\S+)$/)?.[1]]) if (x) out.add(x); // "Speakerboxxx / The Love Below", "Ambient 1: Music for Airports"
  return [...out].filter((x) => x && x !== name && x.length > 2 && titleKey(x));
};

/** kworb's own year for a track, from its lists of the most streamed songs of each year or decade: the same artist, the same title, and the same number of streams. A re-release gets a new year there, so only the old ones are sure. */
export const yearsOf = (rows) => {
  const at = new Map();
  for (const [y, n, song] of rows) { const [, by, title] = song.match(/^(.*?) - (.*)$/) ?? [, "", song], k = titleKey(named(title).name); at.set(k, [...(at.get(k) ?? []), [+y, +n, titleKey(by)]]); }
  return (title, n, who) => (at.get(titleKey(named(title).name)) ?? []).filter(([, m, by]) => Math.abs(m - n) < n * 0.02 && who.some((x) => titleKey(x) === by)).map(([y]) => y).sort()[0];
};

/** Every track with 9 million streams or more. It's on the page of every artist on it, often under another number and counted a few days apart: so the same number, or the same title with nearly the same count.
 *  For two people who both call it their own that has to be a very near miss: Christina Aguilera's "Beautiful" and Bazzi's are 0.4% apart. */
export function tracksOf() {
  const found = new Map(), byId = new Map(); // title key → the tracks called that
  const all = slices("songs").map(([a, id, flag, n, title]) => ({ a, id, flag, n: +n, title })).sort((x, y) => (x.flag > y.flag ? 1 : x.flag < y.flag ? -1 : 0) || y.n - x.n); // whose it is first, then the guests
  for (const { a, id, flag, n, title } of all) {
    const s = named(title), k = titleKey(s.name);
    if (!k) continue;
    const off = (x) => Math.abs(x.n - n) / Math.max(x.n, n), near = (found.get(k) ?? []).filter((x) => off(x) < (flag === "*" ? 0.06 : k.length > 11 ? 0.005 : 0.0005)).sort((x, y) => off(x) - off(y));
    let t = byId.get(id) ?? near[0];
    if (!t) { t = { title, s, k, n, lead: new Set(), feat: new Set() }; found.set(k, [...(found.get(k) ?? []), t]); }
    byId.set(id, t);
    (flag === "*" ? t.feat : t.lead).add(a);
  }
  for (const l of found.values()) for (const t of l) for (const a of t.lead) t.feat.delete(a);
  return found;
}
