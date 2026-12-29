// 30-second song previews from Apple's public iTunes Search API (CORS-open, no key). Apple's terms want a link
// back to the track, which Feedback shows. Nothing is hosted here; the player's browser asks Apple directly.
import { key } from "./match.ts";
import { soundOn } from "./sound.ts";

export interface Music {
  /** Whose song plays. "{answer}" = the artist just named (e.g. a K-pop group), or whose song or album it was ("Hello by Adele"). */
  artist: string;
  /** The answers are songs: play the one named when Apple has it. */
  song?: boolean;
  /** A fixed theme (starts with this title), played under the question. */
  track?: string;
}
export interface Track { title: string; artist: string; preview: string; link: string }

export async function findSong(m: Music, answer?: string, album = false): Promise<Track | undefined> {
  const by = m.artist === "{answer}" ? answer?.match(/^(.+) by (.+?)(?: & .*| feat\. .*|, .*)?$/) : undefined; // the first of them, if it took two
  if (by) return findSong({ ...m, artist: by[2] }, by[1], !m.song);
  const artist = m.artist === "{answer}" ? answer : m.artist;
  if (!artist) return;
  const want = m.track ?? (m.song || album ? answer : undefined);
  const term = want ? `${artist} ${want}` : artist;
  const r = await fetch(`https://itunes.apple.com/search?entity=song&limit=25&country=CA&term=${encodeURIComponent(term)}`);
  const hits = ((await r.json()).results as { artistName: string; trackName: string; collectionName?: string; previewUrl?: string; trackViewUrl: string }[])
    .filter((t) => t.previewUrl && key(t.artistName).includes(key(artist)));
  const named = want ? hits.find((t) => key((album && t.collectionName) || t.trackName).startsWith(key(want))) : undefined;
  const t = m.track ? named : (named ?? hits[0]);
  if (!t && (m.song || album) && answer) return findSong({ artist }); // the named one isn't in Apple's store: play their top song
  return t && { title: t.trackName, artist: t.artistName, preview: t.previewUrl!, link: t.trackViewUrl };
}

let audio: HTMLAudioElement | undefined;
export function stopSong() {
  audio?.pause();
  audio = undefined;
}
/** Plays a preview quietly, fading in; `delay` lets the gong (or the round-start fanfare) finish first. */
export function playSong(t: Track, delay = 0, volume = 0.4) {
  if (!soundOn()) return;
  stopSong();
  const a = (audio = new Audio(t.preview));
  a.volume = 0;
  setTimeout(() => {
    if (audio !== a) return;
    void a.play().catch(() => {});
    const fade = setInterval(() => (audio === a && a.volume < volume ? (a.volume = Math.min(volume, a.volume + 0.03)) : clearInterval(fade)), 80);
  }, delay);
}

// Background themes under the question (checked against Apple's catalogue, Dec 2026). Blizzard and Nintendo music isn't
// on Apple, so Overwatch, Hearthstone, StarCraft, Smash and Mario Kart stay quiet. Pokémon game music is Braxton Burks' covers.
const T = (artist: string, track: string): Music => ({ artist, track });
const LEAGUE = ["Awaken", "Legends Never Die", "RISE", "Warriors", "GODS", "Phoenix", "Burn It All Down"].map((t) => T("League of Legends", t));
const BY_ID: [RegExp, Music[]][] = [
  [/^(nfl|super-bowl)-/, [T("Johnny Pearson", "Heavy Action")]],
  [/^santa-reindeer$/, [T("Leroy Anderson", "Sleigh Ride")]],
  [/^pokemon-.*leader$/, [T("Braxton Burks", "Battle! Gym Leader")]],
  [/^pokemon-elite-four$/, [T("Braxton Burks", "Battle! Elite Four")]],
  [/^pokemon-champion$/, [T("Braxton Burks", "Battle! Champion")]],
  [/^minecraft-/, [T("C418", "Sweden"), T("C418", "Subwoofer Lullaby")]],
  [/^halo-game$/, [T("Martin O'Donnell", "Overture")]],
  [/^friends-/, [T("The Rembrandts", "I'll Be There for You")]],
  [/^simpsons-/, [T("Danny Elfman", "The Simpsons")]],
  [/^got-/, [T("Ramin Djawadi", "Main Title")]],
  [/^stranger-things-/, [T("Kyle Dixon", "Stranger Things")]],
  [/^breaking-bad-/, [T("Dave Porter", "Breaking Bad")]],
  [/^avatar-/, [T("Jeremy Zuckerman", "Avatar")]],
  [/^spongebob-/, [T("Painty the Pirate", "SpongeBob")]],
  [/^marvel-/, [T("Alan Silvestri", "Portals")]],
  [/^dc-/, [T("Danny Elfman", "The Batman Theme")]],
];
const BY_CATEGORY: Record<string, Music[]> = {
  "Pokémon": [T("Braxton Burks", "Battle! Wild Pokémon"), T("Braxton Burks", "Pallet Town"), T("Jonathan Young", "Pokémon Theme")],
  "League of Legends": LEAGUE, "LoL Esports": LEAGUE,
  TFT: [T("League of Legends", "Teamfight Tactics")],
  NHL: [T("Orchestre Métropolitain", "The Hockey Theme")], Senators: [T("Orchestre Métropolitain", "The Hockey Theme")],
  NBA: [T("John Tesh", "Roundball Rock")], F1: [T("Brian Tyler", "Formula 1 Theme")],
  "Blue Jays": [T("The Bat Boys", "OK Blue Jays")], MLB: [T("The Bat Boys", "OK Blue Jays")],
  "Halo Reach": [T("Martin O'Donnell", "Overture")],
  "Black Ops": [T("Kevin Sherwood", "115"), T("Kevin Sherwood", "Damned")],
  "Apex Legends": [T("Stephen Barton", "Apex Legends: Main Theme")],
  Valorant: [T("VALORANT", "UNDEFEATED")],
  "Destiny 2": [T("Michael Salvatori", "Deep Stone Lullaby")],
  "Rainbow Six Siege": [T("Paul Haslinger", "Rainbow Six Siege Main Theme")],
  "D&D": [T("Lorne Balfe", "Dungeons and Dragons")],
};
/** Nerf This!: K-pop in the lobby, and for the winner the song LE SSERAFIM made with Overwatch. */
export const LOBBY_SONGS = [T("K/DA", "POP/STARS"), T("BLACKPINK", "DDU-DU DDU-DU"), T("BABYMONSTER", "DRIP"), T("aespa", "Supernova")];
export const WIN_SONG = T("LE SSERAFIM", "Perfect Night");
/** A background theme for a prompt (none for music prompts: their song plays after the shot). */
export function themeFor(p: { id: string; category: string; music?: Music }): Music | undefined {
  if (p.music) return;
  const all = BY_ID.find(([re]) => re.test(p.id))?.[1] ?? BY_CATEGORY[p.category];
  return all?.[Math.floor(Math.random() * all.length)];
}
