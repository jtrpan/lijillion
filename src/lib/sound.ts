// Tiny synthesized sounds, or James's recordings over them (sfx.ts). Off by default; the header toggle flips it.
// One moment, one sound (James, Dec 29: "so overstimulating"): the whole list is src/sfx/README.md.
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

/** Everything goes through one bus: a compressor, so a gong over the song can't clip, and a hall it can echo in. */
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

const SOUNDS = {
  ui: () => [{ w: "triangle", f: 1150, to: 820, d: 0.045, g: 0.035, a: 0.001 }, { w: "noise", f: 6000, d: 0.012, g: 0.035, a: 0.001 }],
  key: () => [{ w: "noise", f: 2600 + Math.random() * 1400, d: 0.022, g: 0.13, a: 0.001, q: 2 }],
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
  // A new part of the tower: the stand-in for say-capture.
  capture: (at = 0) => [...pluck(SCALE[3], at, 0.08, 0.9), ...pluck(SCALE[5], at + 0.12, 0.08, 0.9), ...pluck(SCALE[8], at + 0.25, 0.09, 1.6)],
  // Up the wall: the stand-in for rappel, a soft whirr of the cable.
  rappel: (at = 0) => [{ w: "noise", f: 1500, to: 2600, d: 0.8, at, g: 0.035, a: 0.2, q: 9 }, { w: "sawtooth", f: 130, to: 300, d: 0.8, at, g: 0.008, a: 0.2, echo: 0.3 }],
  victory: () => [...drum(0, 0.34), ...drum(0.55, 0.36), ...[[0, 3, 5, 0, 0.2], [3, 5, 8, 0.27, 0.2], [4, 6, 9, 0.55, 1.7]].flatMap(([a, b, c, at, d]) => [a, b, c].flatMap((n): Layer[] => [{ w: "sawtooth", f: SCALE[n], d, at, g: 0.03, a: 0.02, echo: 0.7 }, { w: "triangle", f: SCALE[n] / 2, d, at, g: 0.06, a: 0.02, echo: 0.5 }]))],
  defeat: () => [...drum(0, 0.3), ...[[196, 0], [175, 0.35], [147, 0.7]].flatMap(([f, at]): Layer[] => [{ w: "sawtooth", f, d: at ? 0.9 : 0.4, at, g: 0.04, a: 0.03, echo: 0.6 }, { w: "sine", f: f / 2, d: 0.9, at, g: 0.13, echo: 0.4 }])],
} satisfies Record<string, (at?: number) => Layer[]>;

/** Recordings that replace a sound, by name (filled by sfx.ts). */
export const recorded = new Map<string, { clip: AudioBuffer; from: number; length: number; gain: number }[]>();
/** Recordings still sounding: a new moment fades them out, so two never pile up (the 2.4 s rappel runs into the next question's start). */
const ringing = new Set<{ src: AudioBufferSourceNode; g: GainNode }>();
/** Played whole, from its first moment to its last, and never cut short by another moment: only its own next play fades it (James, Dec 30: "do NOT cut this one off early"). */
const WHOLE = new Set(["start"]);
const whole = new Map<string, { src: AudioBufferSourceNode; g: GainNode; ends: number }>();
/** Plays a recording if there is one; returns how long it lasts (0: none, so the game's own sound plays). */
function recording(name: string, delay = 0, volume = 1, speed = 1): number {
  const takes = recorded.get(name);
  if (!takes || !on || !ctx) return 0;
  const take = takes[Math.floor(Math.random() * takes.length)], src = ctx.createBufferSource(), g = ctx.createGain();
  const [from, length] = WHOLE.has(name) ? [0, take.clip.duration] : [take.from, take.length];
  src.buffer = take.clip;
  g.gain.value = take.gain * 0.8 * volume;
  src.playbackRate.value = speed;
  src.connect(g).connect(output(ctx).bus);
  const t = ctx.currentTime + delay;
  src.start(t, from, length);
  if (WHOLE.has(name)) {
    const before = whole.get(name);
    if (before) fade(before, t);
    const one = { src, g, ends: t + length / speed };
    whole.set(name, one);
    src.onended = () => whole.get(name) === one && whole.delete(name);
  } else {
    const one = { src, g };
    ringing.add(one);
    src.onended = () => ringing.delete(one);
  }
  return length / speed;
}
function fade(one: { src: AudioBufferSourceNode; g: GainNode }, t: number) {
  one.g.gain.cancelScheduledValues(t);
  one.g.gain.setValueAtTime(Math.max(0.0001, one.g.gain.value), t);
  one.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  one.src.stop(t + 0.2);
}
/** Seconds left of the start sound still playing (0 if none), so the question's theme waits for it. */
export const startLeft = () => (ctx && whole.get("start") ? Math.max(0, whole.get("start")!.ends - ctx.currentTime) : 0);
/** Fades out every recording that is still sounding or waiting its turn (not the start sound: see WHOLE). */
function quiet() {
  const c = ctx;
  if (!c) return;
  for (const one of ringing) fade(one, c.currentTime);
  ringing.clear();
}
/** Sounds that start a new moment: whatever is left of the last one stops for them. */
const MOMENT = new Set(["queue", "start", "victory", "defeat"]);
/** One sound: the recording if there is one (src/sfx/NAME), else the game's own. */
export function play(kind: Exclude<keyof typeof SOUNDS, "capture" | "rappel">) {
  if (MOMENT.has(kind)) quiet();
  // Queue Up: his arriving.m4a first, then the queue sound once it's over (James, Dec 30).
  const wait = kind === "queue" ? recording("arriving") : 0;
  if (!recording(kind, wait)) sound((SOUNDS[kind]() as Layer[]).map((l) => ({ ...l, at: (l.at ?? 0) + wait })));
}

/** What an answer sounds like (src/sfx/README.md): its own sound, then at most one more once it's over. Nothing else, ever. */
export type Cue = "hit" | "ding" | "wipe" | "gong" | "buzzer" | "rappel" | "say-capture" | "say-gong";
export function cues(tier: string, points: number, newZone: boolean): Cue[] {
  if (!points) return ["buzzer"];
  if (tier === "one-in-a-krillion") return ["gong", "say-gong"]; // the zone stays silent on a Play of the Game
  return [tier === "deep-cut" ? "wipe" : tier === "rare" ? "ding" : "hit", newZone ? "say-capture" : "rappel"];
}
/** When the second sound starts: once the first is over. */
const AFTER: Partial<Record<Cue, number>> = { hit: 0.3, ding: 0.6, wipe: 1.25, gong: 1.6 };
export function answer(tier: string, points: number, newZone: boolean) {
  const [first, then] = cues(tier, points, newZone), at = AFTER[first] ?? 0;
  play(first as "hit" | "ding" | "wipe" | "gong" | "buzzer");
  if (then === "rappel" && !recording("rappel", at, 0.15)) sound(SOUNDS.rappel(at));
  if (then === "say-capture" && !recording("say-capture", at)) sound(SOUNDS.capture(at));
  if (then === "say-gong") recording("say-gong", at); // no stand-in: only a real voice
  if (points) chimes(points);
}

/** The points: each soul chimes as it lands in the score, a touch higher than the last (Feedback.tsx flies them in 0.12 s + 0.05 s each, for 0.85 s). Back on James's word, Dec 30. */
export const chimeTimes = (points: number) => Array.from({ length: souls(points) }, (_, i) => 0.95 + i * 0.05);
function chimes(points: number) {
  // His souls.m4a, if it's there: one take per soul, each a touch higher (as at aa8709c). Else the game's own chime.
  if (chimeTimes(points).map((at, i) => recording("souls", at, 0.35, 1 + i * 0.04)).some(Boolean)) return;
  sound(chimeTimes(points).flatMap((at, i): Layer[] => {
    const f = SCALE[Math.min(i, SCALE.length - 1)] * 2;
    return [{ w: "sine", f, to: f * 1.02, d: 0.32, at, g: 0.05, a: 0.002, echo: 0.9 }, { w: "triangle", f: f / 2, d: 0.12, at, g: 0.03, a: 0.002 }];
  }));
}

/** Nerf This!: an answer's own sound only, with nothing after it. */
export const hitOnly = (tier: string, points: number) => play(cues(tier, points, false)[0] as "hit" | "ding" | "wipe" | "gong" | "buzzer");

/** How many souls an answer lets out: they fly into the score (Feedback.tsx), and each one chimes as it lands. */
export const souls = (points: number) => Math.min(14, Math.max(2, Math.round(points / 7)));

/** Where a song really ends: its last 10 ms above -60 dB (the quiet tail of a fade-out stays, the silence after it doesn't). */
function songEnd(clip: AudioBuffer) {
  const d = clip.getChannelData(0), step = Math.round(clip.sampleRate / 100);
  let top = 0, last = 0;
  const rms = (i: number) => Math.sqrt(d.subarray(i, i + step).reduce((a, x) => a + x * x, 0) / step);
  for (let i = 0; i < d.length; i += step) top = Math.max(top, rms(i));
  for (let i = 0; i < d.length; i += step) if (rms(i) > top * 0.001) last = i;
  return Math.min(clip.duration, (last + step) / clip.sampleRate + 0.05);
}
/** Called by sfx.ts when a recording has loaded: the menu switches from the stand-in tune to the song if it's on. */
let arrived: ((name: string) => void) | undefined;
export const loaded = (name: string) => arrived?.(name);
/** The menus: James's src/sfx/menu.m4a looping quietly if it's there, fading in and out; else the game's own tune until it has loaded. Returns how to stop it. */
export function menuSound() {
  let stop = song() ?? ambience();
  arrived = (name) => {
    if (name !== "menu") return;
    const next = song();
    if (next) (stop(), (stop = next), (arrived = undefined));
  };
  return () => ((arrived = undefined), stop());
}
function song() {
  const takes = recorded.get("menu"), c = ctx;
  if (!takes || !on || !c) return undefined;
  const { clip, from, gain } = takes[0], src = c.createBufferSource(), g = c.createGain(), t0 = c.currentTime;
  src.buffer = clip;
  src.loop = true; // the song again from its first note, the moment its fade-out is done: no gap
  src.loopStart = from;
  src.loopEnd = songEnd(clip);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * 0.35, t0 + 2.5);
  src.connect(g).connect(output(c).bus);
  src.start(t0, from);
  return () => {
    const t = c.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.stop(t + 0.7);
  };
}

/** The menus without a recording: a slow, made-up tune on the same strings. Returns how to stop it. */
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
