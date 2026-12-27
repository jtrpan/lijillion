// James's own recordings, over the built-in sounds: src/sfx/NAME.m4a (see the README there).
import { audio, recorded } from "./sound.ts";
import { load } from "./voice.ts";

const FILES = Object.entries(import.meta.glob<string>("../sfx/*.{m4a,mp3,wav}", { eager: true, query: "?url", import: "default" }));

/** Loads them ahead of time; until one is in, the built-in sound plays. */
export function warmSfx() {
  const c = audio();
  if (!c || recorded.size) return;
  for (const [file, url] of FILES) {
    const name = file.split("/").pop()!.toLowerCase().replace(/(-\d+)?\.\w+$/, "");
    void load(c, url).then((clip) => recorded.set(name, [...(recorded.get(name) ?? []), clip]), () => undefined);
  }
}
