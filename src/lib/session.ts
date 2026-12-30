// One player's seat in a Nerf This! lobby. The first browser hosts: it runs the rules (party.ts), judges the answers and
// sends everyone the whole Room after every change. If the host goes quiet, the next player's browser takes over from its
// own copy, so a locked phone doesn't end the match.
// Nobody waits for the host, though: an answer goes to everyone at once, and each browser shows what the host will make of it
// (foresee), so the mech flies when you press send. The host's own copy always replaces that.
import type { Prompt } from "../data/prompts.ts";
import { offPacks, packPool, PLAYABLE, promptById, rememberPlayed, shuffle, unplayed } from "./daily.ts";
import { logGuess } from "./guesslog.ts";
import { ENOUGH, heavy, isReady, loadHeavy, loadLists, prepare, waiting } from "./lists-browser.ts";
import { connect, randomId, type Msg, type Net } from "./net.ts";
import { distance, lastNames } from "./match.ts";
import { answer, ask, GONE, heir, join, LAG, LATEST, late, leave, live, newer, newFuse, newRoom, RULES, seat, start, tick, type Ev, type Room, type Rule } from "./party.ts";
import { judge, key, liveCheck, loose, tipFor, TIERS, type Outcome } from "./scoring.ts";

export type Act =
  | { do: "answer"; text: string; turn: number; /** The question it's for. */ q?: string; /** Made when the fuse was out on their own screen already. */ over?: boolean; /** Their browser didn't have the answers yet, so nobody has looked at the spelling. */ raw?: boolean }
  | { do: "chat"; text: string };
export interface Me { id: string; name: string; face: string }

/** An act on its way to the host. */
interface Flying { who: string; n: number; act: Act; at: number; o?: Outcome }
const isGuess = (x: Flying): x is Flying & { act: Extract<Act, { do: "answer" }> } => x.act.do === "answer";

const STORE = "mattillion:seat"; // this tab's seat: a reload sits back down in it
/** Sent along by browsers that say when their fuse is out (`done`) and number their guesses' order (`after`). */
const V = 2;
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels: no words
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => LETTERS[b % LETTERS.length]).join("");
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const clean = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function savedSeat(code: string): { id: string; room?: Room } | undefined {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
    return s?.code === code && typeof s.id === "string" ? s : undefined;
  } catch {
    return;
  }
}
/** Rooms come from other people's browsers: never let a broken one crash the page. */
const isRoom = (x: unknown): x is Room => {
  const r = x as Room;
  return !!r && typeof r.term === "number" && typeof r.v === "number" && typeof r.now === "number" && typeof r.host === "string" && typeof r.rules === "object" && !!r.rules
    && [r.seats, r.said, r.asked, r.events, r.chat, r.off].every(Array.isArray) && r.seats.every((s) => typeof s?.id === "string" && typeof s.name === "string" && (!s.last || s.last.tier in TIERS))
    && r.said.every((s) => s?.tier in TIERS) && (!r.q || typeof r.q.prompt === "string");
};

/** One guess, for this room. A bare last name works once: when he's been said, it asks for another one, in the same words whether or not there is one,
 *  because whoever wants the second Tkachuk has to know that he exists (James). It takes his full name, "Brady" is no answer, and asking costs only time. */
function look(r: Room, p: Prompt, text: string): Outcome {
  const o = judge(p, clean(text, 80), { canRetry: true });
  if ((p.names !== "people" && p.names !== "cast") || !o.points || !r.said.some((x) => x.k === key(o.matched!))) return o;
  const last = o.asked ?? lastNames(o.matched!).find((l) => distance(key(l), key(o.input), 2) <= 2);
  return last ? { id: p.id, input: last, tier: "miss", points: 0, retry: true, asked: last, message: `${o.matched}'s been said. Know another one?` } : o;
}

/** What the host makes of a guess, or of any guess on its way there. `live`: only a check online can tell. */
function verdict(r: Room, act: Extract<Act, { do: "answer" }>, p: Prompt): { o: Outcome; live: boolean } {
  let o = look(r, p, act.text);
  if (act.raw && o.fixed && !o.retry) o = { ...o, points: 0, tier: "miss", matched: undefined, message: tipFor(o), retry: true, loose: loose(o) };
  const last = promptById(r.asked.at(-2) ?? "");
  return { o: late(o, last && isReady(last) ? last : undefined, p), live: o.tier === "miss" && !o.retry && !!p.live };
}

export class Session {
  /** What this screen shows: the host's last word, plus the answers on their way to the host. */
  room?: Room;
  /** What everyone else is typing right now, by seat id. */
  typing: Record<string, string> = {};
  /** My own wrong guesses this match, for "should count!". */
  misses: { q: string; text: string }[] = [];
  failed = false;
  loading = false;
  code: string;
  me: Me;
  joinedAt = Date.now();
  private net?: Net;
  private closed = false;
  private fuse = newFuse();
  private deck: Prompt[] = [];
  private dealing = 0;
  /** The host's last word (while I'm not hosting). */
  private base?: Room;
  /** What I did that the host hasn't confirmed, and the others' answers that I heard before the host's word on them. */
  private acts: Flying[] = [];
  private flying: Flying[] = [];
  private n = Date.now();
  private lastSeq = -1;
  /** Events that this screen has shown already, ahead of the host. */
  private shown = new Set<string>();
  private skew = 0;
  private skews: { at: number; ms: number }[] = [];
  /** There and back to the host. */
  private trip = 300;
  /** Hosting: who has the new version, acts that must wait for an earlier one, and whose fuse is out on their own screen. */
  private modern = new Set<string>();
  private later: { id: string; n: number; after: number; act: Act }[] = [];
  private done: Record<string, { turn: number; n: number }> = {};
  private againAt = 0;
  private doneAt = 0;
  private roomAt = Date.now();
  private sentAt = 0;
  private beatAt = Date.now();
  private dialAt = 0;
  private dials = 0;
  private typedAt = 0;
  private typeTimer = 0;
  private typeSeen: Record<string, number> = {};
  private warmed = "";
  private timer: number;
  private changed: () => void;
  private onEvent: (e: Ev, room: Room) => void;

  constructor(code: string, me: Me, host: boolean, changed: () => void, onEvent: (e: Ev, room: Room) => void) {
    this.code = code;
    this.me = me;
    this.changed = changed;
    this.onEvent = onEvent;
    const saved = savedSeat(code)?.room;
    if (host || saved) {
      this.room = isRoom(saved) ? saved : newRoom(code, me.id, offPacks());
      if (isRoom(saved)) this.resume(); // same term: if somebody has taken over meanwhile, theirs is the newer room
      join(this.room, me.id, me.name, me.face, Date.now());
      this.lastSeq = this.room.events.at(-1)?.seq ?? 0;
    }
    this.save();
    void connect(code, me.id, (m) => this.hear(m), () => this.again()).then((net) => {
      if (this.closed) return net.close();
      this.net = net;
    });
    this.timer = window.setInterval(() => this.beat(), 100);
  }

  /** Connected, for the first time or after a break: everyone hears from me now, not at the next two-second mark. */
  private again() {
    this.sentAt = 0;
    for (const a of this.acts) a.at = 0;
  }
  get hosting() { return this.room?.host === this.me.id; }
  get seat() { return this.room && seat(this.room, this.me.id); }
  /** The host's clock, as well as we know it. */
  get now() { return Date.now() - this.skew; }
  /** Nothing from the host for a while. */
  get lost() { return !this.hosting && Date.now() - this.roomAt > 5000; }
  /** Straight to the host, or through the relay. */
  get direct() { return !!this.room && !!this.net?.direct(this.room.host); }

  private save() {
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ code: this.code, id: this.me.id, ...(this.hosting && { room: this.room }) }));
    } catch { /* private mode: a reload is a new player */ }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.typeTimer);
    try { sessionStorage.removeItem(STORE); } catch { /* fine */ }
    this.net?.send({ t: "bye" });
    setTimeout(() => this.net?.close(), 300); // let the goodbye out
  }

  // ── what a player can do ──
  /** Before a guess goes out, my own browser looks at it, so nobody waits for the host to see their spelling fixed or to hear that "Smith" won't do:
   *  that goes in the box (`box`, with `tip`), and the mech stays where it is. `send`: ready to go. */
  aim(text: string): { send: string; raw?: boolean } | { send?: undefined; box: string; tip: string; loose: number } {
    const r = this.room, q = r?.q, p = q && promptById(q.id), t = clean(text, 80);
    if (!p || !isReady(p)) return { send: t, raw: true };
    const o = look(r!, p, t);
    if (!o.retry && !o.fixed) return { send: t };
    logGuess("Nerf This!", `Q${q.n}`, p.prompt, t, o);
    return { box: o.fixed ?? o.input, tip: tipFor(o), loose: loose(o) };
  }
  act(act: Act) {
    if (this.hosting) return this.handle(this.me.id, act), this.drain();
    const r = this.room;
    this.acts.push({ who: this.me.id, n: ++this.n, act: act.do === "answer" ? { ...act, q: r?.q?.id, over: !!r?.ends && this.now > r.ends } : act, at: 0 });
    this.flush();
    this.foresee();
  }
  /** Sends what the host hasn't confirmed, again and again until it has. */
  private flush() {
    const b = this.base, now = Date.now(), wait = Math.min(1500, Math.max(300, 2 * this.trip));
    let after = 0;
    for (const a of this.acts) {
      if (!b || (a.act.do === "answer" && a.act.turn > b.turn && b.early !== b.host)) return; // an older version's host throws away an answer to a turn it hasn't come to: wait for its word
      if (now - a.at >= wait) {
        a.at = now;
        this.net?.send({ t: "act", n: a.n, after, act: a.act, v: V });
      }
      after = a.n;
    }
  }
  /** My answer that only the host can judge (or my browser hasn't got this question's answers yet). */
  get sending() {
    return this.acts.filter(isGuess).findLast((x) => x.act.turn === this.room?.turn && x.n > (this.seat?.ack ?? 0))?.act.text;
  }
  /** The room as it will be once the answers on their way have reached the host, by the same rules. Not one made after the fuse was out: it may come too late. */
  private foresee() {
    const b = this.base;
    if (!b) return;
    let r = b;
    const left = [...this.acts, ...this.flying].filter(isGuess).sort((x, y) => x.n - y.n);
    for (;;) {
      const p = r.phase === "round" && r.q && promptById(r.q.id), s = seat(r, r.holder);
      const i = left.findIndex((x) => x.who === r.holder && x.act.turn === r.turn && x.n > (s?.ack ?? 0));
      if (!p || !isReady(p) || i < 0) break;
      const [x] = left.splice(i, 1);
      if (x.act.over || (x.act.q ?? p.id) !== p.id) break;
      const v = x.o ? { o: x.o, live: false } : verdict(r, x.act, p);
      if (v.live) continue;
      x.o = v.o;
      if (r === b) r = structuredClone(b);
      seat(r, x.who)!.ack = x.n;
      const f = { ...newFuse(), ends: r.ends };
      answer(r, f, x.who, r.turn, v.o, this.now);
      r.ends = (r.phase as Room["phase"]) === "round" ? f.ends : 0;
    }
    this.room = r;
    this.news();
  }
  /** Show everyone what I'm typing, a few times a second: only while I have the mech, nobody sees it otherwise. */
  type(text: string) {
    clearTimeout(this.typeTimer);
    if (this.room?.phase !== "round" || this.room.holder !== this.me.id) return;
    const go = () => { this.typedAt = Date.now(); this.net?.send({ t: "type", text: text.slice(0, 60), at: this.typedAt }); };
    if (Date.now() - this.typedAt > 200) go();
    else this.typeTimer = window.setTimeout(go, 200);
  }
  rule(k: Rule, v: number) {
    if (!this.hosting || !this.room || live(this.room) || !(RULES[k][1] as readonly number[]).includes(v)) return;
    this.room.rules[k] = v;
    this.room.rules.cap = Math.max(this.room.rules.cap, this.room.rules.lives);
    this.push();
  }
  /** The host's category switches, for this lobby only. */
  packs(off: string[]) {
    if (!this.hosting || !this.room || live(this.room)) return;
    this.room.off = off;
    this.push();
  }
  async start() {
    if (!this.hosting || !this.room || this.loading) return;
    this.failed = false;
    this.loading = true;
    this.changed();
    this.shuffleDeck();
    const first = [...this.deck].reverse().find((p) => !heavy(p));
    if (first) this.deck = [...this.deck.filter((p) => p !== first), first]; // songs and albums load while the first question is played
    const soon = this.deck.slice(-15).reverse();
    try {
      await loadLists(soon.filter((p) => !heavy(p) || p === soon[0])); // never play without the answer lists: real answers would be called wrong
      void loadHeavy(soon);
    } catch {
      this.failed = true;
    }
    this.loading = false;
    if (!this.failed && this.hosting) start(this.room, this.fuse, Date.now());
    this.push();
  }

  // ── hosting ──
  private shuffleDeck() {
    const on = packPool(this.room?.off), pool = on.length ? on : PLAYABLE, asked = this.room?.asked ?? [];
    const left = pool.filter((p) => !asked.includes(p.id)), some = left.length ? left : pool.filter((p) => p.id !== asked.at(-1)); // a small category goes round again
    const deal = some.length ? some : pool, fresh = unplayed(deal);
    this.deck = [...shuffle(deal.filter((p) => !fresh.includes(p))), ...shuffle(fresh)]; // dealt from the end
  }
  private push() {
    const r = this.room!;
    r.now = Date.now();
    r.v = Math.max(r.v + 1, r.now);
    r.ends = r.phase === "round" ? this.fuse.ends : 0;
    r.early = r.host;
    this.base = undefined;
    this.sentAt = r.now;
    this.skew = 0;
    this.roomAt = r.now;
    this.save();
    this.net?.send({ t: "room", room: r });
    this.news();
  }
  /** A question's files, but never forever: on a phone that has just changed networks a download can hang for minutes, and everybody would wait with it. */
  private bring(p: Prompt) {
    return waiting(p) ? Promise.race([prepare(p), new Promise<never>((_, no) => setTimeout(() => waiting(p) && no(new Error("slow")), ENOUGH))]) : prepare(p);
  }
  /** Next question: load its list and build its index while the clock stands still. */
  private async deal() {
    const mine = ++this.dealing, r = this.room!;
    this.fuse.deal = false;
    const ok = () => mine === this.dealing && this.hosting && !this.closed;
    while (ok()) {
      if (!this.deck.length) this.shuffleDeck();
      const p = this.deck.pop() ?? PLAYABLE[0];
      try {
        await this.bring(p);
        if (!ok()) return;
        ask(r, p);
        this.fuse.ready = true;
        const next = this.deck.at(-1);
        if (next) void prepare(next, true).catch(() => undefined); // so the one after it comes up at once
        return;
      } catch {
        if (heavy(p)) this.deck.unshift(p); // songs or albums that take too long: later, maybe
        const here = this.deck.findLastIndex((x) => !waiting(x)); // the next one: whatever has arrived already
        if (here >= 0) this.deck.push(...this.deck.splice(here, 1));
        else await new Promise((done) => setTimeout(done, 1000)); // offline for a moment
      }
    }
  }
  /** The host is gone: carry on from my copy of the room. They get a few seconds to come back as a player. */
  private takeOver() {
    const r = (this.room = this.base ?? this.room!), old = r.host;
    Object.assign(this, { base: undefined, acts: [], flying: [], later: [], done: {} });
    r.term++;
    r.host = this.me.id;
    this.resume();
    const s = seat(r, old);
    if (s) s.seen = Date.now() - GONE + 4000;
  }
  private resume() {
    const r = this.room!, now = Date.now();
    for (const s of r.seats) s.seen = now;
    this.fuse = { ...newFuse(), ready: true, at: now + 1000 };
    // Mid-question: the same one again, with a new fuse. Between two questions: my copy still has the old one, so deal a new one.
    const p = (r.phase === "round" || r.phase === "read") && r.q ? promptById(r.q.id) : undefined;
    if (live(r) && p) {
      r.phase = "swap";
      this.fuse.ready = false;
      this.bring(p).then(() => (this.fuse.ready = true), () => (this.fuse.deal = true));
    } else if (live(r)) Object.assign(this.fuse, { ready: false, deal: true });
  }
  private handle(id: string, act: Act) {
    const r = this.room!, s = seat(r, id);
    if (!s) return;
    if (act.do === "chat") {
      const text = clean(act.text, 160);
      if (text) r.chat = [...r.chat, { seq: (r.chat.at(-1)?.seq ?? 0) + 1, name: s.name, text }].slice(-30);
    }
    if (act.do === "answer") {
      const text = clean(act.text, 80), p = r.q && promptById(r.q.id);
      if (text && p && r.phase === "round" && r.holder === id && r.turn === act.turn && (act.q ?? p.id) === p.id) {
        const { o, live } = verdict(r, act, p);
        if (live) void liveCheck(p, text).then((l) => { if (this.hosting) answer(r, this.fuse, id, act.turn, l ?? o, Date.now()), this.push(); });
        else answer(r, this.fuse, id, act.turn, o, Date.now());
      }
    }
    this.push();
  }

  /** Take the guesses in the order they were made, and none before its turn has come: the next player may answer before the answer
   *  that threw them the mech gets here. */
  private drain() {
    for (;;) {
      const r = this.room!, i = this.later.findIndex((x) => {
        const s = seat(r, x.id);
        return !s || x.n <= s.ack || (x.after <= s.ack && !(x.act?.do === "answer" && x.act.turn > r.turn));
      });
      if (i < 0 || !this.hosting) return;
      const [x] = this.later.splice(i, 1), s = seat(r, x.id);
      if (!s || x.n <= s.ack) continue;
      s.ack = x.n;
      this.handle(s.id, x.act);
    }
  }
  /** How long the mech waits past its fuse for a guess that's still on its way: until its holder's own fuse was out too and everything they had sent
   *  by then is here. Nobody loses a life to a guess I never got. */
  private grace() {
    const r = this.room!, id = r.holder, d = this.done[id];
    return this.modern.has(id) && !(d?.turn === r.turn && d.n <= (seat(r, id)?.ack ?? 0)) ? LATEST : LAG;
  }

  // ── messages and the clock ──
  /** The host's clock, by its quickest message of late: a slow one only looks like a clock that's behind, and made the fuse jump. */
  private sync(sent: number, now: number, fresh: boolean) {
    this.skews = [...(fresh ? [] : this.skews.filter((x) => now - x.at < 20_000)), { at: now, ms: now - sent }];
    this.skew = Math.min(...this.skews.map((x) => x.ms));
  }
  private hear(m: Msg) {
    if (this.closed) return;
    const now = Date.now(), r = this.room;
    if (m.t === "room" && isRoom(m.room) && m.room.host === m.from) {
      const next = m.room, same = next.term === r?.term && next.host === r.host;
      if (same) this.roomAt = now;
      if (!newer(next, r)) {
        const old = this.hosting && next.host !== r!.host && seat(r!, next.host);
        if (old && now - this.againAt > 300) { // it was away and doesn't know yet that I've taken over: it's back, and hears it now
          this.againAt = old.seen = now;
          this.push();
        }
        return;
      }
      if (next.host !== r?.host) Object.assign(this, { dials: 0, dialAt: 0, sentAt: 0 }); // and I say hello at once
      this.dealing++; // if I was hosting, I'm not any more
      this.base = next;
      this.roomAt = now;
      this.sync(next.now, now, !same);
      const on = (x: Flying) => x.n > (seat(next, x.who)?.ack ?? 0);
      const mine = this.acts.find((x) => !on(x) && x.at);
      if (mine) this.trip = 0.7 * this.trip + 0.3 * (now - mine.at);
      this.acts = this.acts.filter(on);
      this.flying = this.flying.filter((x) => isGuess(x) && on(x) && x.act.turn >= next.turn && now - x.at < 4000); // it never got there: the host's word stands
      this.flush(); // an older host has come to my turn
      this.foresee();
    }
    if (m.v === V) this.modern.add(m.from);
    if (m.t === "act" && this.base && typeof m.n === "number") {
      const act = m.act as Act, had = this.flying.find((x) => x.who === m.from && x.n === m.n);
      if (had) had.at = now;
      else if (act?.do === "answer" && typeof act.text === "string" && act.turn >= this.base.turn) {
        this.flying.push({ who: m.from, n: m.n, act, at: now });
        this.foresee();
      }
    }
    if (m.t === "type" && typeof m.at === "number" && m.at > (this.typeSeen[m.from] ?? 0)) {
      this.typeSeen[m.from] = m.at;
      this.typing = { ...this.typing, [m.from]: clean(m.text, 60) };
      if (m.from === r?.holder) this.changed(); // an older version sends everybody's
    }
    if (!r || !this.hosting) return;
    const s = seat(r, m.from);
    if (s) s.seen = now;
    if (m.t === "hi") {
      const name = clean(m.name, 16) || "???", face = clean(m.face, 8);
      if (s && s.name === name && s.face === face) return;
      join(r, m.from, name, face, now);
      this.push();
    }
    if (m.t === "act" && s && typeof m.n === "number") {
      if (m.n > s.ack) {
        if (!this.later.some((x) => x.id === s.id && x.n === m.n)) this.later.push({ id: s.id, n: m.n, after: Number(m.after) || 0, act: m.act as Act });
        this.drain();
      } else if (now - this.againAt > 300) { // they missed my word on it
        this.againAt = now;
        this.net?.send({ t: "room", room: r });
      }
    }
    if (m.t === "done" && s) this.done[s.id] = { turn: Number(m.turn), n: Number(m.n) };
    if (m.t === "bye" && s) {
      s.seen = 0;
      leave(r, this.fuse, s.id, now);
      this.push();
    }
  }
  private news() {
    const r = this.room!, b = this.base ?? r, first = this.lastSeq < 0;
    const sign = (e: Ev) => [e.kind, e.who, e.q, e.text].join("|");
    const show = (e: Ev) => {
      if (e.kind === "pass" || e.kind === "pop") this.typing = { ...this.typing, [e.who]: "" };
      this.onEvent(e, r);
    };
    for (const e of b.events) if (e.seq > this.lastSeq) {
      if (first) continue; // came in halfway: no replay
      const p = promptById(e.q);
      if (e.who === this.me.id && p && e.text && (e.kind === "pass" || e.kind === "miss" || e.kind === "ask")) {
        logGuess("Nerf This!", `Q${b.q?.n ?? ""}`, p.prompt, e.text, { id: p.id, input: e.text, tier: e.tier ?? "miss", points: e.points ?? 0, matched: e.matched, message: "", retry: e.kind === "ask" });
        if (e.kind === "miss" && !this.misses.some((m) => m.q === p.id && m.text === e.text)) this.misses = [...this.misses, { q: p.id, text: e.text }].slice(-6);
      }
      if (!this.shown.delete(sign(e))) show(e);
    }
    this.lastSeq = Math.max(this.lastSeq, b.events.at(-1)?.seq ?? 0);
    if (r === b) this.shown.clear();
    else for (const e of r.events) if (e.seq > this.lastSeq && !this.shown.has(sign(e))) this.shown.add(sign(e)), show(e);
    if (r.phase === "countdown") this.misses = [];
    if (r.phase === "read" && r.q) rememberPlayed([r.q.id]);
    const p = !this.hosting && r.q && promptById(r.q.id);
    if (p && this.warmed !== p.id) {
      this.warmed = p.id;
      void prepare(p, true).catch(() => undefined); // to judge my own answers at once
    }
    this.changed();
  }
  private beat() {
    const now = Date.now(), gap = now - this.beatAt, r = this.room;
    this.beatAt = now;
    if (gap > 4000) { // this tab was asleep: nobody ran out of time, and the host may just need a moment to be heard again
      this.roomAt = now;
      this.fuse.ends += gap;
      if (r && this.hosting) for (const s of r.seats) s.seen += gap;
    }
    if (r && this.hosting) {
      const changed = tick(r, this.fuse, now, Math.random, this.grace());
      if (this.fuse.deal) void this.deal();
      if (changed || now - this.sentAt > 2000) this.push();
      if (changed) this.drain();
      return;
    }
    if (now - this.sentAt > 2000 || (!r && now - this.sentAt > 1000)) {
      this.sentAt = now;
      this.net?.send({ t: "hi", name: this.me.name, face: this.me.face, v: V });
      this.changed(); // "reconnecting…" and friends
    }
    this.flush();
    if (!r) return;
    const b = this.base;
    if (b?.phase === "round" && b.holder === this.me.id && b.ends && this.now >= b.ends && now - this.doneAt > 300) { // my fuse is out: this is everything I sent
      this.doneAt = now;
      this.net?.send({ t: "done", turn: b.turn, n: this.acts.at(-1)?.n ?? 0, v: V });
    }
    if (!this.direct && now - this.dialAt > (this.dials < 3 ? 15_000 : 60_000)) { this.dials++; this.dialAt = now; this.net?.dial(r.host); }
    // The host has gone quiet and my own connection is fine: the first player still here takes over (then the second, ...).
    const line = heir(r, this.me.id);
    if (line >= 0 && now - this.roomAt > 8000 + line * 3000 && (this.net?.upFor() ?? 0) > 6000) {
      this.takeOver();
      this.push();
    }
  }
}
export const newId = () => randomId();
