// 30-second song previews from Apple's public iTunes Search API (CORS-open, no key). Apple's terms want a link
// back to the track, which Feedback shows. Nothing is hosted here; Matt's browser asks Apple directly.
import { key } from "./match.ts";
import { soundOn } from "./sound.ts";

export interface Music {
  /** Whose song plays. "{answer}" = the artist Matt just named (e.g. a K-pop group). */
  artist: string;
  /** Matt names songs: play the one he named when Apple has it. */
  song?: boolean;
}
export interface Track { title: string; artist: string; preview: string; link: string }

export async function findSong(m: Music, answer?: string): Promise<Track | undefined> {
  const artist = m.artist === "{answer}" ? answer : m.artist;
  if (!artist) return;
  const term = m.song && answer ? `${artist} ${answer}` : artist;
  const r = await fetch(`https://itunes.apple.com/search?entity=song&limit=25&country=CA&term=${encodeURIComponent(term)}`);
  const hits = ((await r.json()).results as { artistName: string; trackName: string; previewUrl?: string; trackViewUrl: string }[])
    .filter((t) => t.previewUrl && key(t.artistName).includes(key(artist)));
  const named = m.song && answer ? hits.find((t) => key(t.trackName).startsWith(key(answer))) : undefined;
  const t = named ?? hits[0];
  if (!t && m.song && answer) return findSong({ artist }); // the named song isn't in Apple's store: play their top song
  return t && { title: t.trackName, artist: t.artistName, preview: t.previewUrl!, link: t.trackViewUrl };
}

let audio: HTMLAudioElement | undefined;
export function stopSong() {
  audio?.pause();
  audio = undefined;
}
/** Plays a preview quietly, fading in; `delay` lets the goal horn finish first. */
export function playSong(t: Track, delay = 0) {
  if (!soundOn()) return;
  stopSong();
  const a = (audio = new Audio(t.preview));
  a.volume = 0;
  setTimeout(() => {
    if (audio !== a) return;
    void a.play().catch(() => {});
    const fade = setInterval(() => (audio === a && a.volume < 0.4 ? (a.volume = Math.min(0.4, a.volume + 0.04)) : clearInterval(fade)), 80);
  }, delay);
}
