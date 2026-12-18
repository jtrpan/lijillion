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

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem(STORE, v ? "on" : "off");
  } catch {
    /* fine */
  }
  if (v) play("puck");
}

// [wave, startHz, endHz, seconds, startAfter]
const G4 = 392, C5 = 523, E5 = 659, G5 = 784;
const SOUNDS = {
  puck: [["triangle", 1300, 380, 0.09, 0]],
  post: [["sine", 2650, 2600, 0.55, 0], ["sine", 3950, 3900, 0.4, 0]],
  // Bar down: the puck rings off the crossbar, higher and brighter than the post.
  ping: [["sine", 3300, 3250, 0.7, 0], ["sine", 4950, 4900, 0.5, 0], ["triangle", 1300, 380, 0.09, 0]],
  tick: [["square", 1000, 1000, 0.05, 0]],
  buzzer: [["sawtooth", 110, 108, 0.9, 0], ["square", 165, 163, 0.9, 0]],
  horn: [["sawtooth", 147, 147, 1.9, 0], ["sawtooth", 185, 185, 1.9, 0], ["sawtooth", 220, 220, 1.9, 0]],
  // The arena organ's "Charge!" (a traditional bugle call): the puck drops on every question.
  charge: ([[G4, 0], [C5, 0.16], [E5, 0.32], [G5, 0.48], [E5, 0.86], [G5, 1.02]] as const).flatMap(([f, at], i) => [
    ["square", f, f, i === 3 || i === 5 ? 0.42 : 0.15, at] as const,
    ["sine", f * 2, f * 2, i === 3 || i === 5 ? 0.42 : 0.15, at] as const,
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
    const peak = kind === "charge" ? 0.05 : 0.14 / SOUNDS[kind].length;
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
