// James's own recordings, over the built-in sounds: src/sfx/NAME.m4a (see the README there).
import { audio, loaded, recorded } from "./sound.ts";
import { load } from "./voice.ts";

const FILES = Object.entries(import.meta.glob<string>("../sfx/*.{m4a,mp3,wav}", { eager: true, query: "?url", import: "default" }));

/** Loads them ahead of time; until one is in, the built-in sound plays. */
export function warmSfx() {
  const c = audio();
  if (!c || recorded.size) return;
  // The short sounds first; the menu song (over a megabyte) after them, and the menu switches to it once it's in.
  const named = FILES.map(([file, url]) => [file.split("/").pop()!.toLowerCase().replace(/(-\d+)?\.\w+$/, ""), url] as const);
  const get = ([name, url]: readonly [string, string]) => load(c, url).then((clip) => (recorded.set(name, [...(recorded.get(name) ?? []), clip]), loaded(name)), () => undefined);
  void Promise.all(named.filter(([n]) => n !== "menu").map(get)).then(() => Promise.all(named.filter(([n]) => n === "menu").map(get)));
}
