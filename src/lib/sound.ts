// Tiny synthesized sounds (no audio files). Off by default; the header toggle flips it.
const STORE = "mattillion:sound";
let on = (() => {
  try {
    return localStorage.getItem(STORE) === "on";
  } catch {
    return false;
  }
})();
let ctx: AudioContext | undefined;
let noise: AudioBuffer | undefined;

/** iPhones start (and, after a call or a trip to another app, leave) the audio asleep until a tap wakes it. */
function wake() {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  } catch {
    /* no audio, no problem */
  }
}
if (typeof document !== "undefined") for (const e of ["touchend", "click", "keydown"]) document.addEventListener(e, wake, { capture: true, passive: true });

export const soundOn = () => on;
/** The one audio output, for D.Va's lines (undefined with the sound off). */
export function audio() {
  wake();
  return on ? ctx : undefined;
}
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem(STORE, v ? "on" : "off");
  } catch {
    /* fine */
  }
  wake();
  if (v) play("hit");
}

// [wave, startHz, endHz, seconds, startAfter]
const G4 = 392, A4 = 440, C5 = 523, D5 = 587, E5 = 659, G5 = 784;
const SOUNDS = {
  hit: [["triangle", 900, 300, 0.08, 0]],
  // A whiff: the shot swishes past.
  whiff: [["sine", 700, 180, 0.35, 0]],
  // Headshot / Team Wipe: a bright ding over the hit.
  ding: [["sine", 2093, 2093, 0.45, 0], ["sine", 3136, 3136, 0.3, 0], ["triangle", 900, 300, 0.08, 0]],
  tick: [["square", 1000, 1000, 0.05, 0]],
  buzzer: [["sawtooth", 110, 108, 0.9, 0], ["square", 165, 163, 0.9, 0]],
  // Nerf This!: the mech winds up and goes off.
  boom: [["sawtooth", 180, 1500, 0.35, 0], ["sine", 150, 28, 1.3, 0.3], ["sawtooth", 90, 30, 0.9, 0.3]],
  // Play of the Game: a big temple gong.
  gong: [["sine", 98, 92, 3, 0], ["sine", 196, 190, 2.4, 0], ["triangle", 147, 140, 2.6, 0], ["sine", 311, 300, 1.6, 0]],
  // Round start: a short pentatonic run up to a held note.
  start: ([[G4, 0], [A4, 0.12], [C5, 0.24], [D5, 0.36], [E5, 0.48], [G5, 0.64]] as const).flatMap(([f, at], i) => [
    ["square", f, f, i === 5 ? 0.5 : 0.13, at] as const,
    ["sine", f * 2, f * 2, i === 5 ? 0.5 : 0.13, at] as const,
  ]),
} satisfies Record<string, (readonly [OscillatorType, number, number, number, number])[]>;

/** Crowd roar: filtered noise swelling and fading. `size` 0–1. */
export function cheer(size = 1) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime, dur = 1.2 + size * 1.8;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const buf = noise;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = buf;
    f.type = "bandpass";
    f.frequency.value = 900;
    f.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + size * 0.07, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  } catch {
    /* no audio, no problem */
  }
}

export function play(kind: keyof typeof SOUNDS) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    const peak = kind === "start" ? 0.05 : kind === "gong" ? 0.09 : 0.14 / SOUNDS[kind].length;
    for (const [wave, f0, f1, dur, after] of SOUNDS[kind]) {
      const t = now + after;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur);
    }
  } catch {
    /* no audio, no problem */
  }
}
