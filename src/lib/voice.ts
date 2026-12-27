// Plays the lines. The clips are src/voice/NAME.m4a, .mp3 or .wav (more takes: NAME-2.m4a, ...); one that isn't there is simply never said.
import { wait, type Say } from "./lines.ts";
import { audio } from "./sound.ts";

const STORE = "mattillion:dva";
const CLIPS = Object.entries(import.meta.glob<string>("../voice/*.{m4a,mp3,wav}", { eager: true, query: "?url", import: "default" }));
const takes = (line: string) => CLIPS.filter(([f]) => f.split("/").pop()!.toLowerCase().replace(/(-\d+)?\.\w+$/, "") === line).map(([, url]) => url);
export const hasVoice = CLIPS.length > 0;

let muted = (() => { try { return localStorage.getItem(STORE) === "off"; } catch { return false; } })();
export const voiceOn = () => !muted;
export function setVoice(v: boolean) {
  muted = !v;
  try { localStorage.setItem(STORE, v ? "on" : "off"); } catch { /* fine */ }
  if (muted) hush();
}

/** Recordings go in as they are: skip the silence around the words, and bring every clip to about the same volume. */
function tidy(clip: AudioBuffer) {
  const d = clip.getChannelData(0), step = Math.round(clip.sampleRate / 100), loud: number[] = [];
  for (let i = 0; i < d.length; i += step) loud.push(Math.sqrt(d.subarray(i, i + step).reduce((a, x) => a + x * x, 0) / step));
  const top = Math.max(...loud), on = (x: number) => x > top * 0.06, from = Math.max(0, loud.findIndex(on) - 5) / 100;
  const words = loud.filter(on), level = words.reduce((a, x) => a + x, 0) / words.length || 1;
  return { clip, from, length: Math.min(clip.duration, (loud.findLastIndex(on) + 15) / 100) - from, gain: Math.min(6, 0.12 / level) };
}
type Clip = ReturnType<typeof tidy>;
const loaded = new Map<string, Promise<Clip>>();
export const load = (c: AudioContext, url: string) => {
  if (!loaded.has(url)) {
    const p = fetch(url).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then(tidy);
    p.catch(() => loaded.delete(url));
    loaded.set(url, p);
  }
  return loaded.get(url)!;
};
let ends = -1e9; // when the line being said stops (reserved the moment it's picked, before it has loaded)
let last = "", waiting = 0, hushed = 0, src: AudioBufferSourceNode | undefined;
/** Stops her mid-word, and forgets the line that was waiting. */
export function hush() {
  hushed++;
  clearTimeout(waiting);
  src?.stop();
  src = undefined;
  ends = Math.min(ends, Date.now());
}
/** Gets the clips ready, so a line lands on its moment. */
export function warmVoice() {
  const c = muted ? undefined : audio();
  if (c) for (const [, url] of CLIPS) void load(c, url).catch(() => undefined);
}
export function say(s: Say | undefined) {
  if (!s || muted || !audio()) return;
  const ms = wait(!!s.big, Date.now(), ends);
  if (ms === undefined) return;
  const have = s.lines.filter((l) => takes(l).length), fresh = have.filter((l) => l !== last), pool = fresh.length ? fresh : have;
  const line = pool[Math.floor(Math.random() * pool.length)];
  if (!line) return;
  const urls = takes(line), url = urls[Math.floor(Math.random() * urls.length)];
  clearTimeout(waiting); // only the newest big moment waits its turn
  if (ms) waiting = window.setTimeout(() => void speak(line, url), ms);
  else void speak(line, url);
}
async function speak(line: string, url: string) {
  const c = audio(), at = Date.now(), quiet = hushed;
  if (!c || at < ends) return;
  ends = at + 2500; // longer than any clip, until we know
  const clip = await load(c, url).catch(() => undefined);
  if (!clip || quiet !== hushed || c.state !== "running" || Date.now() - at > 1000) return; // too late to be funny
  src?.stop();
  const g = c.createGain();
  g.gain.value = clip.gain;
  src = c.createBufferSource();
  src.buffer = clip.clip;
  src.connect(g).connect(c.destination);
  src.start(0, clip.from, clip.length);
  last = line;
  ends = Date.now() + clip.length * 1000;
}
