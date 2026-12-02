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
  if (v) play("bubble");
}

// [startHz, endHz, seconds]
const SOUNDS = {
  bubble: [[380, 1100, 0.16]],
  chime: [[660, 660, 0.7], [990, 990, 0.7]],
  deep: [[196, 196, 1.6], [294, 294, 1.6], [392, 392, 1.6], [587, 587, 1.2]],
  pop: [[900, 120, 0.25]],
} satisfies Record<string, number[][]>;

export function play(kind: keyof typeof SOUNDS) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    for (const [f0, f1, dur] of SOUNDS[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur);
    }
  } catch {
    /* no audio, no problem */
  }
}
