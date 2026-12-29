// How a title on Spotify is read: which part is the name, and which only says what version or edition it is. The collector and the list builder share it.
import { song } from "../sources/music.mjs";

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
  for (let was; was !== s; ) { was = s; s = s.replace(/\s*[([]([^()[\]]*)[)\]]\s*$/, (all, x) => (EDITION.test(x) && !/taylor/i.test(x) ? "" : all)).replace(/\s+[-–]\s+([^-–]+)$/, (all, x) => (EDITION.test(x) ? "" : all)).replace(/\s+(deluxe edition|deluxe|expanded edition|remastered|EP)$/i, "").trim() || was; }
  return titleKey(s) ? s : spoken(s);
};

/** kworb's own year for a track, from its lists of the most streamed songs of each year or decade: the same title, and the same number of streams. A re-release gets a new year there, so only the old ones are sure. */
export const yearsOf = (rows) => {
  const at = new Map();
  for (const [y, n, song] of rows) { const k = titleKey(named(song.replace(/^.*? - /, "")).name); at.set(k, [...(at.get(k) ?? []), [+y, +n]]); }
  return (title, n) => (at.get(titleKey(named(title).name)) ?? []).filter(([, m]) => Math.abs(m - n) < n * 0.02).map(([y]) => y).sort()[0];
};
