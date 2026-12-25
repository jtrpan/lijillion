// Pass the Bomb: the rules, as plain functions on one Room object. Same rules and numbers as Krillion's Puffer Party
// (its FAQ and its page's own default settings): a hidden 10-30 s fuse that keeps burning as the bomb is passed, at least
// 8 s for whoever gets it, 2 lives, a heart per 600 points. Only the hosting browser runs these; everyone else gets the Room.
import type { Prompt, Tier } from "../data/prompts.ts";
import { key } from "./match.ts";
import { judge, type Outcome } from "./scoring.ts";

export const COUNTDOWN = 3000, SWAP = 1300, FREEZE = 1500, MAX_SEATS = 16, GONE = 15_000;
const FUSE = [10_000, 30_000] as const;

/** What the host can change in the lobby: [label, choices]. */
export const RULES = {
  lives: ["Lives", [1, 2, 3, 4, 5]],
  cap: ["Most lives", [2, 3, 4, 5, 10]],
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
  kind: "pass" | "miss" | "repeat" | "ask" | "heart" | "pop" | "out" | "cleared" | "win";
  who: string;
  q: string;
  text?: string;
  tier?: Tier;
  points?: number;
  matched?: string;
  message?: string;
}
export interface Room {
  code: string;
  /** Goes up each time another player takes over as host; `v` with every change. */
  term: number;
  v: number;
  now: number;
  phase: "lobby" | "countdown" | "swap" | "round" | "over";
  host: string;
  rules: Record<Rule, number>;
  seats: Seat[];
  holder: string;
  /** Goes up whenever the bomb moves: an answer to an older turn is ignored. */
  turn: number;
  since: number;
  startsAt: number;
  q?: { n: number; id: string; prompt: string; category: string; hint?: string; need: number; got: number };
  said: { who: string; text: string; tier: Tier; k: string }[];
  asked: string[];
  events: Ev[];
  chat: { seq: number; name: string; text: string }[];
}
/** The host's secrets: nobody else is told when the bomb goes off. */
export interface Fuse {
  ends: number;
  /** A cleared question carries the fuse over; a pop starts a new one. */
  left?: number;
  /** The next question must be dealt / is loaded, and when it may show. */
  deal: boolean;
  ready: boolean;
  at: number;
}

export const newFuse = (): Fuse => ({ ends: Infinity, deal: false, ready: false, at: 0 });
export const newRoom = (code: string, host: string): Room => ({
  code, term: 1, v: 0, now: 0, phase: "lobby", host, rules: { lives: 2, cap: 5, minTurn: 8, heart: 600 },
  seats: [], holder: "", turn: 0, since: 0, startsAt: 0, said: [], asked: [], events: [], chat: [],
});
export const live = (r: Room) => r.phase === "countdown" || r.phase === "swap" || r.phase === "round";
export const seat = (r: Room, id: string) => r.seats.find((s) => s.id === id);
/** Everyone the host has heard from lately. */
export const here = (r: Room, now = r.now) => r.seats.filter((s) => now - s.seen <= GONE);
const alive = (r: Room) => r.seats.filter((s) => s.alive);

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

/** Put a question on the table. It lasts for 5-8 answers (fewer when it hasn't got many), then a new one comes. */
export function ask(r: Room, p: Prompt, rand = Math.random) {
  const few = p.alsoValid ? Infinity : p.answers.filter((a) => a.tier !== "miss").length;
  r.q = { n: r.asked.length + 1, id: p.id, prompt: p.prompt, category: p.category, hint: p.hint, need: Math.max(3, Math.min(5 + Math.floor(rand() * 4), Math.floor(few / 2))), got: 0 };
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

/** One judged answer from `id`. Only the one holding the bomb is heard. A wrong or repeated answer costs nothing but time. */
export function answer(r: Room, f: Fuse, id: string, turn: number, o: Outcome, now: number) {
  const s = seat(r, id);
  if (r.phase !== "round" || !r.q || !s || r.holder !== id || r.turn !== turn) return;
  const text = o.matched ?? o.input;
  if (o.retry) return event(r, { kind: "ask", who: id, text: o.input, message: o.message });
  if (o.tier === "miss") return event(r, { kind: "miss", who: id, text: o.input, message: o.message });
  const k = key(text);
  if (r.said.some((x) => x.k === k)) return event(r, { kind: "repeat", who: id, text });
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
  if (++r.q.got < r.q.need) return;
  event(r, { kind: "cleared", who: id });
  f.left = f.ends - now;
  swap(r, f, SWAP, now);
}

/** The clock. True when something changed. */
export function tick(r: Room, f: Fuse, now: number, rand = Math.random): boolean {
  let changed = false;
  for (const s of [...r.seats]) {
    if (s.id === r.host) s.seen = now;
    if (now - s.seen > GONE) changed = leave(r, f, s.id, now) || changed;
  }
  if ((r.phase === "countdown" || r.phase === "swap") && f.ready && now >= f.at) {
    r.phase = "round";
    r.since = now;
    f.ends = now + (f.left ?? FUSE[0] + rand() * (FUSE[1] - FUSE[0]));
    f.left = undefined;
    return true;
  }
  const s = seat(r, r.holder);
  if (r.phase !== "round" || now < f.ends || !s) return changed;
  s.lives--;
  event(r, { kind: "pop", who: s.id });
  if (s.lives > 0 || !out(r, s)) {
    r.holder = after(r, s.id);
    r.turn++;
    f.left = undefined;
    swap(r, f, FREEZE, now);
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
  }
  return true;
}
