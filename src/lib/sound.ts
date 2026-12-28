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
let bus: GainNode | undefined, room: GainNode | undefined;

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

// Every button clicks the moment it's touched, not when the finger lifts.
if (typeof document !== "undefined") document.addEventListener("pointerdown", (e) => e.target instanceof Element && e.target.closest("button:enabled, summary") && play("ui"), { capture: true, passive: true });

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

/** Everything goes through one bus: a compressor, so a gong over a cheer can't clip, and a hall it can echo in. */
function output(c: AudioContext) {
  if (!bus || !room) {
    const squash = c.createDynamicsCompressor(), hall = c.createConvolver(), ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (const ch of [0, 1]) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.5;
    }
    hall.buffer = ir;
    bus = c.createGain();
    room = c.createGain();
    room.gain.value = 0.35;
    bus.connect(squash).connect(c.destination);
    room.connect(hall).connect(squash);
  }
  return { bus, room };
}
function hiss(c: AudioContext) {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** One layer: a wave (or "noise" through a band-pass at that pitch) sliding from one pitch to another. `echo`: how much of it the hall gets. */
interface Layer { w: OscillatorType | "noise"; f: number; to?: number; d: number; at?: number; g: number; a?: number; echo?: number; q?: number }
function sound(layers: Layer[]) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    const c = ctx, { bus, room } = output(c);
    for (const { w, f, to = f, d, at = 0, g: peak, a = 0.004, echo = 0, q = 0.9 } of layers) {
      const t = c.currentTime + at, g = c.createGain();
      let src: AudioScheduledSourceNode, pitch: AudioParam;
      if (w === "noise") {
        const n = c.createBufferSource(), band = c.createBiquadFilter();
        n.buffer = hiss(c);
        n.loop = true;
        band.type = "bandpass";
        band.Q.value = q;
        n.connect(band).connect(g);
        [src, pitch] = [n, band.frequency];
      } else {
        const o = c.createOscillator();
        o.type = w;
        o.connect(g);
        [src, pitch] = [o, o.frequency];
      }
      pitch.setValueAtTime(f, t);
      if (to !== f) pitch.exponentialRampToValueAtTime(to, t + d * 0.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      g.connect(bus);
      if (echo) {
        const send = c.createGain();
        send.gain.value = echo;
        g.connect(send).connect(room);
      }
      src.start(t);
      src.stop(t + d + 0.02);
    }
  } catch {
    /* no audio, no problem */
  }
}

// The scale of the whole game: G major pentatonic, G4 up.
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988, 1175, 1319, 1568];
/** A plucked string. */
const pluck = (f: number, at = 0, g = 0.07, d = 0.7): Layer[] => [
  { w: "triangle", f, d, at, g, echo: 0.8 },
  { w: "sawtooth", f, d: d * 0.25, at, g: g * 0.3 },
  { w: "sine", f: f * 2, d: d * 0.5, at, g: g * 0.4, echo: 0.8 },
];
const drum = (at = 0, g = 0.3): Layer[] => [{ w: "sine", f: 150, to: 48, d: 0.4, at, g, echo: 0.3 }, { w: "noise", f: 900, to: 200, d: 0.08, at, g: g * 0.5 }];
/** A hit marker: a click, a snap and a thump. */
const mark = (at = 0, g = 1): Layer[] => [
  { w: "noise", f: 5200, d: 0.035, at, g: 0.3 * g, a: 0.001 },
  { w: "square", f: 1900, to: 1300, d: 0.05, at, g: 0.05 * g, a: 0.001 },
  { w: "triangle", f: 240, to: 70, d: 0.15, at, g: 0.26 * g, a: 0.002 },
];
/** The headshot's metal ring. */
const ring = (f: number, at = 0, g = 1): Layer[] => [1, 1.5, 2.76, 4.07].map((k, i) => ({ w: "sine", f: f * k, d: 0.6 / (1 + i * 0.6), at, g: (0.1 * g) / (1 + i * 0.7), a: 0.001, echo: 0.6 }));

/** Boards breaking: a crack, a thump, and bits landing. */
const splinter = (size: number): Layer[] => [
  { w: "noise", f: 1900, to: 420, d: 0.1 + size * 0.14, at: 0.16, g: 0.16 + size * 0.22, a: 0.001, q: 0.7, echo: size * 0.4 },
  { w: "triangle", f: 190, to: 50, d: 0.12 + size * 0.2, at: 0.16, g: 0.12 + size * 0.2, a: 0.002 },
  ...Array.from({ length: Math.round(1 + size * 5) }, (_, i): Layer => ({ w: "noise", f: 900 + Math.random() * 1600, d: 0.035, at: 0.27 + i * 0.06 + Math.random() * 0.04, g: 0.05 + size * 0.06, a: 0.001, q: 4 })),
];

const SOUNDS = {
  ui: () => [{ w: "triangle", f: 1150, to: 820, d: 0.045, g: 0.06, a: 0.001 }, { w: "noise", f: 6000, d: 0.012, g: 0.06, a: 0.001 }],
  key: () => [{ w: "noise", f: 2600 + Math.random() * 1400, d: 0.022, g: 0.24, a: 0.001, q: 2 }],
  hit: () => mark(),
  // A wrong guess: denied, and back to it.
  nope: () => [{ w: "square", f: 208, to: 196, d: 0.08, g: 0.055 }, { w: "square", f: 147, to: 131, d: 0.15, at: 0.085, g: 0.06 }, { w: "sine", f: 110, to: 60, d: 0.18, g: 0.16 }],
  // A whiff: the shot swishes past.
  whiff: () => [{ w: "noise", f: 3200, to: 350, d: 0.34, g: 0.3, a: 0.05, q: 1.6 }, { w: "sine", f: 520, to: 140, d: 0.3, g: 0.05 }],
  ding: () => [...mark(), ...ring(1760, 0.03)],
  // Team Wipe: four kills in a row, each one higher.
  wipe: () => [...[0, 0.09, 0.18, 0.3].flatMap((at, i) => [...mark(at, 0.7), ...ring(SCALE[4 + i * 2], at, i === 3 ? 1.1 : 0.6)]), { w: "sine", f: 130, to: 34, d: 0.9, at: 0.3, g: 0.34, echo: 0.4 }],
  tick: () => [{ w: "sine", f: 1500, to: 1150, d: 0.05, g: 0.11, a: 0.001 }, { w: "sine", f: 74, to: 46, d: 0.2, g: 0.26 }, { w: "sine", f: 66, to: 42, d: 0.2, at: 0.17, g: 0.17 }],
  buzzer: () => [{ w: "sawtooth", f: 110, to: 104, d: 0.8, g: 0.09, echo: 0.3 }, { w: "square", f: 165, to: 156, d: 0.8, g: 0.05 }, ...drum(0, 0.25)],
  // Nerf This!: the mech winds up and goes off.
  boom: () => [{ w: "sawtooth", f: 180, to: 1500, d: 0.35, g: 0.05 }, { w: "sine", f: 150, to: 28, d: 1.4, at: 0.3, g: 0.4, echo: 0.5 }, { w: "noise", f: 1400, to: 90, d: 1.3, at: 0.3, g: 0.5, q: 0.5, echo: 0.6 }],
  // Play of the Game: a big temple gong, then a fanfare over it.
  gong: () => [
    ...[98, 147, 196, 233, 311, 415].map((f, i): Layer => ({ w: "sine", f, to: f * 0.97, d: 3.2 - i * 0.35, g: 0.12 / (1 + i * 0.3), echo: 0.7 })),
    ...mark(),
    ...[[0, 0.45], [3, 0.6], [5, 0.75], [8, 0.95]].flatMap(([n, at]): Layer[] => [{ w: "sawtooth", f: SCALE[n], d: at === 0.95 ? 1.2 : 0.2, at, g: 0.035, a: 0.015, echo: 0.7 }, { w: "triangle", f: SCALE[n], d: at === 0.95 ? 1.4 : 0.25, at, g: 0.08, echo: 0.7 }]),
  ],
  // Into a match: two drums and a horn.
  queue: () => [...drum(0, 0.32), ...drum(0.16, 0.36), { w: "sawtooth", f: 196, d: 0.7, at: 0.16, g: 0.04, a: 0.03, echo: 0.6 }, { w: "sawtooth", f: 294, d: 0.7, at: 0.16, g: 0.035, a: 0.03, echo: 0.6 }],
  // Round start: a run up the scale, and a drum under the last note.
  start: () => [...[0, 1, 3, 4, 5].flatMap((n, i) => pluck(SCALE[n], i * 0.085, 0.075, i === 4 ? 1.1 : 0.45)), ...drum(0.34, 0.24)],
  // A new part of the tower.
  capture: () => [...pluck(SCALE[3], 1.35, 0.09, 0.9), ...pluck(SCALE[5], 1.47, 0.09, 0.9), ...pluck(SCALE[8], 1.6, 0.1, 1.8), ...drum(1.6, 0.26)],
  // Two big answers in a row: it catches fire.
  fire: () => [{ w: "noise", f: 260, to: 2600, d: 0.75, at: 0.55, g: 0.3, a: 0.25, q: 0.7, echo: 0.4 }, { w: "sawtooth", f: 98, to: 294, d: 0.7, at: 0.55, g: 0.05, a: 0.2, echo: 0.4 }, ...drum(1.15, 0.3)],
  // A whiff: the rope runs, and catches.
  slip: () => [{ w: "noise", f: 2600, to: 700, d: 0.3, at: 0.2, g: 0.12, a: 0.04, q: 5 }, { w: "triangle", f: 210, to: 90, d: 0.16, at: 0.5, g: 0.16 }, { w: "noise", f: 1200, d: 0.05, at: 0.5, g: 0.16, a: 0.001 }],
  smash: () => splinter(0.6),
  // The last five seconds: an alarm horn.
  overtime: () => [0, 0.22].flatMap((at): Layer[] => [{ w: "sawtooth", f: 294, d: 0.17, at, g: 0.05, a: 0.01, echo: 0.4 }, { w: "square", f: 147, d: 0.17, at, g: 0.04, a: 0.01 }]),
  victory: () => [...drum(0, 0.34), ...drum(0.55, 0.36), ...[[0, 3, 5, 0, 0.2], [3, 5, 8, 0.27, 0.2], [4, 6, 9, 0.55, 1.7]].flatMap(([a, b, c, at, d]) => [a, b, c].flatMap((n): Layer[] => [{ w: "sawtooth", f: SCALE[n], d, at, g: 0.03, a: 0.02, echo: 0.7 }, { w: "triangle", f: SCALE[n] / 2, d, at, g: 0.06, a: 0.02, echo: 0.5 }]))],
  defeat: () => [...drum(0, 0.3), ...[[196, 0], [175, 0.35], [147, 0.7]].flatMap(([f, at]): Layer[] => [{ w: "sawtooth", f, d: at ? 0.9 : 0.4, at, g: 0.04, a: 0.03, echo: 0.6 }, { w: "sine", f: f / 2, d: 0.9, at, g: 0.13, echo: 0.4 }])],
} satisfies Record<string, () => Layer[]>;

/** Recordings that replace a sound, by name (filled by sfx.ts); "say-NAME" is a voice line on top of it. */
export const recorded = new Map<string, { clip: AudioBuffer; from: number; length: number; gain: number }[]>();
function recording(name: string, delay = 0, volume = 1, speed = 1) {
  const takes = recorded.get(name);
  if (!takes || !on || !ctx) return false;
  const { clip, from, length, gain } = takes[Math.floor(Math.random() * takes.length)], src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = clip;
  g.gain.value = gain * 0.8 * volume;
  src.playbackRate.value = speed;
  src.connect(g).connect(output(ctx).bus);
  src.start(ctx.currentTime + delay, from, length);
  return true;
}
/** `line`: whether its voice line (say-NAME) comes with it. */
export function play(kind: keyof typeof SOUNDS, line = true) {
  const delay = kind === "capture" ? 1.35 : 0; // after the call for the answer itself
  if (!recording(kind, delay)) sound(SOUNDS[kind]());
  if (line) recording(`say-${kind}`, delay + 0.15);
}

/** The boards over the result, `size` 0-1. */
export const smash = (size: number) => { if (!recording("smash", 0.16)) sound(splinter(size)); };

/** How many souls an answer lets out: they fly into the score (Feedback.tsx) and each one chimes as it lands. */
export const souls = (points: number) => Math.min(14, Math.max(2, Math.round(points / 7)));
/** Up the zipline: wind, the whirr of the cable, and the souls landing, one after another up the scale. Recordings: "rappel" is the cable, "souls" is one soul landing. */
export function climb(points: number) {
  const n = souls(points), lands = (i: number) => 0.92 + i * 0.05;
  const zip = recording("rappel", 0.3);
  // Each a touch higher than the last, and quiet: up to 14 of them overlap.
  const chimes = Array.from({ length: n }, (_, i) => recording("souls", lands(i), 0.35, 1 + i * 0.04)).some(Boolean);
  sound([
    { w: "noise", f: 260, to: 700 + points * 18, d: 1.5, at: 0.3, g: 0.08 + points / 900, a: 0.6, echo: 0.3 },
    ...(zip ? [] : [{ w: "noise", f: 1500, to: 3400, d: 1, at: 0.3, g: 0.07, a: 0.25, q: 9 }, { w: "sawtooth", f: 130, to: 390, d: 1, at: 0.3, g: 0.016, a: 0.25, echo: 0.3 }] satisfies Layer[]),
    ...Array.from({ length: chimes ? 0 : n }, (_, i): Layer[] => {
      const f = SCALE[Math.min(i, SCALE.length - 1)] * 2, at = lands(i);
      return [{ w: "sine", f, to: f * 1.02, d: 0.32, at, g: 0.05, a: 0.002, echo: 0.9 }, { w: "triangle", f: f / 2, d: 0.12, at, g: 0.03, a: 0.002 }];
    }).flat(),
  ]);
}

/** Crowd roar, swelling and fading. `size` 0–1. */
export const cheer = (size = 1) => sound([{ w: "noise", f: 900, d: 1.2 + size * 1.8, g: 0.07 + size * 0.1, a: 0.35, q: 0.6, echo: 0.4 }]);

/** The menus: a slow, made-up tune on the same strings. Returns how to stop it. */
export function ambience() {
  let at = 5, beat = 0;
  const t = setInterval(() => {
    if (document.hidden) return;
    if (beat++ % 8 === 0) sound([98, 147, 196].map((f, i) => ({ w: "sine", f, d: 5, g: 0.035 / (i + 1), a: 1.6, echo: 0.5 })));
    if (Math.random() < 0.4) return; // rests
    at = Math.min(8, Math.max(0, at + Math.round(Math.random() * 4 - 2)));
    sound(pluck(SCALE[at], 0, 0.026, 1.3));
  }, 520);
  return () => clearInterval(t);
}
