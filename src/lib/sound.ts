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

// [wave, startHz, endHz, seconds]
const SOUNDS = {
  puck: [["triangle", 1300, 380, 0.09]],
  post: [["sine", 2650, 2600, 0.55], ["sine", 3950, 3900, 0.4]],
  horn: [["sawtooth", 147, 147, 1.9], ["sawtooth", 185, 185, 1.9], ["sawtooth", 220, 220, 1.9]],
} satisfies Record<string, [OscillatorType, number, number, number][]>;

export function play(kind: keyof typeof SOUNDS) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const peak = 0.14 / SOUNDS[kind].length;
    for (const [wave, f0, f1, dur] of SOUNDS[kind]) {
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
