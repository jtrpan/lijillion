// Nerf This!: the rules, as plain functions on one Room object. Same rules and numbers as Krillion's Puffer Party
// (its FAQ and its page's own default settings): a fuse of random length (20-30 s here: James found 10-30 s too random) that keeps burning as the bomb is passed, at least
// 8 s for whoever gets it, 2 lives, a heart per 600 points. Only the hosting browser runs these; everyone else gets the Room.
import type { Prompt, Tier } from "../data/prompts.ts";
import { key, validAnswers } from "./match.ts";
import { judge, loose, type Outcome } from "./scoring.ts";

export const COUNTDOWN = 3000, SWAP = 3000, FREEZE = 2200, MAX_SEATS = 16, GONE = 15_000;
/** An answer from another browser needs up to a second to get here: the mech waits that long, so nobody loses a life to lag. */
export const LAG = 1000;
/** ...and at the very latest, when it knows that a guess is still on its way or hasn't heard from its holder. */
export const LATEST = 5000;
const FUSE = [20_000, 30_000] as const;

/** What the host can change in the lobby: [label, choices]. */
export const RULES = {
  lives: ["Lives", [1, 2, 3, 4, 5]],
  cap: ["Most lives", [2, 3, 4, 5, 10]],
  read: ["Reading time (s)", [3, 5, 8]],
  minTurn: ["Shortest turn (s)", [5, 8, 12, 15]],
  heart: ["Points for a heart", [300, 600, 1000]],
} as const satisfies Record<string, readonly [string, readonly number[]]>;
export type Rule = keyof typeof RULES;

export interface Seat {
  id: string;
  name: string;
  face: string;
  /** In this match (false: came in halfway, watching until the next one). */
  playing: boolean;
  alive: boolean;
  lives: number;
  /** Points towards the next heart. */
  meter: number;
  score: number;
  place: number;
  last?: { text: string; tier: Tier };
  /** When the host last heard from them (host's clock), and the last action of theirs it handled. */
  seen: number;
  ack: number;
}
export interface Ev {
  seq: number;
  kind: "pass" | "miss" | "repeat" | "ask" | "heart" | "pop" | "out" | "cleared" | "fresh" | "win";
  who: string;
  q: string;
  text?: string;
  tier?: Tier;
  points?: number;
  matched?: string;
  message?: string;
  /** "ask": how much of `text` to select in the box, from the start (since 29 Dec 2026). */
  loose?: number;
}
export interface Room {
  code: string;
  /** Goes up each time another player takes over as host; `v` with every change. */
  term: number;
  v: number;
  now: number;
  phase: "lobby" | "countdown" | "swap" | "read" | "round" | "over";
  host: string;
  rules: Record<Rule, number>;
  seats: Seat[];
  holder: string;
  /** Goes up whenever the bomb moves: an answer to an older turn is ignored. */
  turn: number;
  since: number;
  /** When the countdown or the reading time is over. */
  startsAt: number;
  /** When the bomb goes off (0: the fuse isn't burning). Shown as a burning cord, never as a number. */
  ends: number;
  /** Categories the host has switched off. */
  off: string[];
  q?: { n: number; id: string; prompt: string; category: string; hint?: string; need: number; got: number; /** Who lost a life on it. */ missed: string[]; /** How many answers it has. */ all?: number; /** Somebody guessed wrong or repeated one. */ slip?: boolean };
  said: { who: string; text: string; tier: Tier; k: string }[];
  asked: string[];
  events: Ev[];
  chat: { seq: number; name: string; text: string }[];
  /** The host that keeps an answer to a turn it hasn't come to yet (older versions throw it away). */
  early?: string;
}
/** The host's own clockwork. */
export interface Fuse {
  ends: number;
  /** A question that ends without an explosion carries the fuse over; a pop starts a new one. */
  left?: number;
  /** The next question must be dealt / is loaded, and when it may show. */
  deal: boolean;
  ready: boolean;
  at: number;
}

export const newFuse = (): Fuse => ({ ends: Infinity, deal: false, ready: false, at: 0 });
export const newRoom = (code: string, host: string, off: string[] = []): Room => ({
  code, term: 1, v: 0, now: 0, phase: "lobby", host, rules: { lives: 2, cap: 5, read: 5, minTurn: 8, heart: 600 },
  seats: [], holder: "", turn: 0, since: 0, startsAt: 0, ends: 0, off, said: [], asked: [], events: [], chat: [],
});
export const live = (r: Room) => r.phase === "countdown" || r.phase === "swap" || r.phase === "read" || r.phase === "round";
export const seat = (r: Room, id: string) => r.seats.find((s) => s.id === id);
/** Everyone the host has heard from lately. */
export const here = (r: Room, now = r.now) => r.seats.filter((s) => now - s.seen <= GONE);
const alive = (r: Room) => r.seats.filter((s) => s.alive);

/** My place in the line to take over from a host who's gone (-1: not in this room). Whether the host still heard ME doesn't matter: I'm here. */
export const heir = (r: Room, me: string) =>
  r.seats.filter((s) => s.id !== r.host && (s.id === me || r.now - s.seen < 6000)).findIndex((s) => s.id === me);

/** Which of two copies of the room counts: the later host, then the later change. */
export const newer = (a: Room, b?: Room) =>
  !b || a.term > b.term || (a.term === b.term && (a.host === b.host ? a.v > b.v : a.host > b.host));

function event(r: Room, e: Omit<Ev, "seq" | "q">) {
  r.events = [...r.events, { ...e, seq: (r.events.at(-1)?.seq ?? 0) + 1, q: r.q?.id ?? "" }].slice(-14);
}

export function join(r: Room, id: string, name: string, face: string, now: number) {
  const s = seat(r, id);
  if (s) return void Object.assign(s, { name, face, seen: now });
  if (r.seats.length >= MAX_SEATS) return;
  r.seats.push({ id, name, face, playing: !live(r), alive: false, lives: 0, meter: 0, score: 0, place: 0, seen: now, ack: 0 });
}

export function start(r: Room, f: Fuse, now: number, rand = Math.random) {
  if (live(r) || here(r, now).length < 2) return;
  r.seats = here(r, now);
  for (const s of r.seats) Object.assign(s, { playing: true, alive: true, lives: r.rules.lives, meter: 0, score: 0, place: 0, last: undefined });
  Object.assign(r, { phase: "countdown", startsAt: now + COUNTDOWN, holder: r.seats[Math.floor(rand() * r.seats.length)].id, turn: r.turn + 1, asked: [], said: [], q: undefined });
  Object.assign(f, { ends: Infinity, left: undefined, deal: true, ready: false, at: now + COUNTDOWN });
}

/** Put a question on the table. While it goes well it goes round and round (James, 2026-12-26): 20 right answers, or four times round
 *  a big table, but never more than 70% of what it has (its list must be loaded), so the last ones aren't impossible.
 *  Without a single wrong guess there's no limit (Matt's idea): it goes on until the first one, or until everything's been said. */
export function ask(r: Room, p: Prompt) {
  const all = validAnswers(p).length, need = Math.max(3, Math.min(Math.max(20, 4 * alive(r).length), Math.floor(all * 0.7)));
  r.q = { n: r.asked.length + 1, id: p.id, prompt: p.prompt, category: p.category, hint: p.hint, need, all, got: 0, missed: [] };
  r.asked = [...r.asked, p.id];
  r.said = [];
}

function after(r: Room, id: string) {
  const i = r.seats.findIndex((s) => s.id === id);
  return [...r.seats.slice(i + 1), ...r.seats.slice(0, i + 1)].find((s) => s.alive)?.id ?? "";
}
function swap(r: Room, f: Fuse, wait: number, now: number) {
  r.phase = "swap";
  Object.assign(f, { ends: Infinity, deal: true, ready: false, at: now + wait });
}
/** Whoever lost a life on this prompt never gets it again: back at them, it's a new one. */
function fresh(r: Room, f: Fuse, now: number) {
  if (r.phase !== "round" || !r.q?.missed.includes(r.holder)) return;
  event(r, { kind: "fresh", who: r.holder });
  f.left = f.ends - now;
  swap(r, f, SWAP, now);
}
/** The mech went off, but the prompt stays for the next player: only its second life ends it. */
export const stays = (r: Room, q: string) => r.phase === "swap" && r.q?.id === q && r.q.missed.length === 1;
/** Out of the match. True when that ended it. */
function out(r: Room, s: Seat) {
  s.place = alive(r).length;
  s.alive = false;
  s.lives = 0;
  event(r, { kind: "out", who: s.id });
  const left = alive(r);
  if (left.length > 1) return false;
  if (left[0]) {
    left[0].place = 1;
    event(r, { kind: "win", who: left[0].id });
  }
  r.phase = "over";
  r.holder = "";
  return true;
}

/** A miss that was right for the question before it: they were still typing when it changed (James's "Duality", 2026-12-26), so say so. */
export function late(o: Outcome, last: Prompt | undefined, now: Prompt): Outcome {
  if (o.tier !== "miss" || o.retry || !last || last === now || judge(last, o.input).tier === "miss") return o;
  return { ...o, message: `That was for the last question. Now it's: ${now.prompt}.` };
}

/** Enough of this prompt: a new one, with the fuse as it is. */
function clear(r: Room, f: Fuse, id: string, now: number, message?: string) {
  event(r, { kind: "cleared", who: id, message });
  f.left = f.ends - now;
  swap(r, f, SWAP, now);
}
/** A wrong or repeated answer. Past the limit it ends the streak, and whoever has it gets a new prompt. */
function slip(r: Room, f: Fuse, id: string, now: number) {
  const q = r.q!, streak = q.got >= q.need && !q.slip && !q.missed.length;
  q.slip = true;
  if (streak) r.turn++, clear(r, f, id, now, `🔥 ${q.got} in a row without one wrong guess!`);
}

/** One judged answer from `id`. Only the one holding the bomb is heard. A wrong or repeated answer costs nothing but time. */
export function answer(r: Room, f: Fuse, id: string, turn: number, o: Outcome, now: number) {
  const s = seat(r, id);
  if (r.phase !== "round" || !r.q || !s || r.holder !== id || r.turn !== turn) return;
  const text = o.matched ?? o.input;
  if (o.retry) return event(r, { kind: "ask", who: id, text: o.fixed ?? o.input, message: o.message, loose: loose(o) }); // the text goes back in their box
  if (o.tier === "miss") return event(r, { kind: "miss", who: id, text: o.input, message: o.message }), slip(r, f, id, now);
  const k = key(text);
  if (r.said.some((x) => x.k === k)) return event(r, { kind: "repeat", who: id, text }), slip(r, f, id, now);
  r.said = [...r.said, { who: id, text, tier: o.tier, k }];
  s.last = { text, tier: o.tier };
  s.score += o.points;
  s.meter = Math.min(r.rules.heart, s.meter + o.points);
  event(r, { kind: "pass", who: id, text: o.input, tier: o.tier, points: o.points, matched: o.matched, message: o.message });
  if (s.meter >= r.rules.heart && s.lives < r.rules.cap) {
    s.meter = 0;
    s.lives++;
    event(r, { kind: "heart", who: id });
  }
  r.holder = after(r, id);
  r.turn++;
  r.since = now;
  f.ends = Math.max(f.ends, now + r.rules.minTurn * 1000);
  const q = r.q, none = ++q.got >= (q.all ?? Infinity);
  if (!none && (q.got < q.need || (!q.slip && !q.missed.length))) return fresh(r, f, now);
  clear(r, f, id, now, none ? "🔥 You said every single answer!" : undefined);
}

/** The clock. True when something changed. `lag`: how much longer to wait for a holder who isn't the host. */
export function tick(r: Room, f: Fuse, now: number, rand = Math.random, lag = 0): boolean {
  let changed = false;
  for (const s of [...r.seats]) {
    if (s.id === r.host) s.seen = now;
    if (now - s.seen > GONE) changed = leave(r, f, s.id, now) || changed;
  }
  if ((r.phase === "countdown" || (r.phase === "swap" && !r.q?.missed.length)) && f.ready && now >= f.at) {
    // Everyone sees the new question at the same moment and gets time to read it: the fuse isn't burning yet.
    r.phase = "read";
    r.since = now;
    r.startsAt = f.at = now + r.rules.read * 1000;
    return true;
  }
  if ((r.phase === "read" || (r.phase === "swap" && f.ready && r.q?.missed.length)) && now >= f.at) { // a prompt that stays was read already
    r.phase = "round";
    r.since = now;
    f.ends = now + (f.left ?? FUSE[0] + rand() * (FUSE[1] - FUSE[0]));
    f.left = undefined;
    return true;
  }
  const s = seat(r, r.holder);
  if (r.phase !== "round" || !s || now < f.ends + (s.id === r.host ? 0 : lag)) return changed;
  s.lives--;
  r.q?.missed.push(s.id);
  event(r, { kind: "pop", who: s.id });
  if (s.lives > 0 || !out(r, s)) {
    r.holder = after(r, s.id);
    r.turn++;
    f.left = undefined;
    swap(r, f, FREEZE, now);
    // The next player gets the same prompt, until two have lost a life on it (the group, 2026-12-26).
    if (r.q?.missed.length === 1) Object.assign(f, { deal: false, ready: true, at: now + SWAP });
  }
  return true;
}

/** Left, or not heard from in a while: out of the match, off the list in the lobby. The final standings keep everybody. */
export function leave(r: Room, f: Fuse, id: string, now: number): boolean {
  const s = seat(r, id);
  if (!s || (r.phase !== "lobby" && s.playing && !s.alive)) return false;
  if (!live(r) || !s.playing) return (r.seats = r.seats.filter((x) => x !== s)), true;
  const held = r.holder === id, next = after(r, id);
  if (!out(r, s) && held) {
    r.holder = next;
    r.turn++;
    r.since = now;
    f.ends = Math.max(f.ends, now + r.rules.minTurn * 1000);
    fresh(r, f, now);
  }
  return true;
}
