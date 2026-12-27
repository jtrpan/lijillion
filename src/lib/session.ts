// One player's seat in a Nerf This! lobby. The first browser hosts: it runs the rules (party.ts), judges the answers and
// sends everyone the whole Room after every change. If the host goes quiet, the next player's browser takes over from its
// own copy, so a locked phone doesn't end the match.
import type { Prompt } from "../data/prompts.ts";
import { offPacks, packPool, PLAYABLE, promptById, rememberPlayed, shuffle, unplayed } from "./daily.ts";
import { logGuess } from "./guesslog.ts";
import { isReady, loadLists, prepare } from "./lists-browser.ts";
import { connect, randomId, type Msg, type Net } from "./net.ts";
import { answer, ask, GONE, heir, join, LAG, late, leave, live, newer, newFuse, newRoom, RULES, seat, start, tick, type Ev, type Room, type Rule } from "./party.ts";
import { judge, key, liveCheck, TIERS, type Outcome } from "./scoring.ts";

export type Act =
  | { do: "answer"; text: string; turn: number }
  | { do: "chat"; text: string };
export interface Me { id: string; name: string; face: string }

const STORE = "mattillion:seat"; // this tab's seat: a reload sits back down in it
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

export class Session {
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
  private acts: { n: number; act: Act; at: number; o?: Outcome }[] = [];
  private n = Date.now();
  private lastSeq = -1;
  private skew = 0;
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
    void connect(code, me.id, (m) => this.hear(m)).then((net) => {
      if (this.closed) return net.close();
      this.net = net;
    });
    this.timer = window.setInterval(() => this.beat(), 100);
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
  act(act: Act) {
    if (this.hosting) return void this.handle(this.me.id, act);
    const a = { n: ++this.n, act, at: Date.now(), o: this.guess(act) };
    this.acts.push(a);
    this.net?.send({ t: "act", n: a.n, act });
    this.changed();
  }
  /** My own browser's verdict, so nobody waits for the host's (up to a second through a relay). The host's is the one that counts. */
  private guess(act: Act): Outcome | undefined {
    const p = act.do === "answer" && this.room?.q && promptById(this.room.q.id);
    if (!p || !isReady(p)) return;
    const o = judge(p, act.text, { canRetry: true });
    return o.retry || (o.tier === "miss" && p.live) ? undefined : o; // those need the host
  }
  /** My answer that the host hasn't judged yet, and what my own browser makes of it. */
  get sending() {
    const a = this.acts.findLast((x) => x.act.do === "answer" && x.act.turn === this.room?.turn);
    if (a?.act.do !== "answer") return;
    const name = a.o && (a.o.matched ?? a.o.input);
    return { text: a.act.text, o: a.o, said: !!name && !!this.room?.said.some((x) => x.k === key(name)) };
  }
  /** Show everyone what I'm typing, a few times a second. */
  type(text: string) {
    clearTimeout(this.typeTimer);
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
    try {
      await loadLists(this.deck.slice(-15)); // never play without the answer lists: real answers would be called wrong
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
    this.sentAt = r.now;
    this.skew = 0;
    this.roomAt = r.now;
    this.save();
    this.net?.send({ t: "room", room: r });
    this.news();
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
        await prepare(p);
        if (!ok()) return;
        ask(r, p);
        this.fuse.ready = true;
        const next = this.deck.at(-1);
        if (next) void prepare(next, true).catch(() => undefined); // so the one after it comes up at once
        return;
      } catch {
        await new Promise((done) => setTimeout(done, 1000)); // offline for a moment: try the next one
      }
    }
  }
  /** The host is gone: carry on from my copy of the room. They get a few seconds to come back as a player. */
  private takeOver() {
    const r = this.room!, old = r.host;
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
      prepare(p).then(() => (this.fuse.ready = true), () => (this.fuse.deal = true));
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
      if (text && p && r.phase === "round" && r.holder === id && r.turn === act.turn) {
        // "Which one?" / "check your spelling" asks once; the same text again is judged as it is.
        const again = r.events.some((e) => e.kind === "ask" && e.who === id && e.q === p.id && e.text === text);
        const o = judge(p, text, { canRetry: !again });
        if (o.tier === "miss" && !o.retry && p.live)
          void liveCheck(p, text).then((l) => { if (this.hosting) answer(r, this.fuse, id, act.turn, l ?? o, Date.now()), this.push(); });
        else {
          const last = promptById(r.asked.at(-2) ?? "");
          answer(r, this.fuse, id, act.turn, late(o, last && isReady(last) ? last : undefined, p), Date.now());
        }
      }
    }
    this.push();
  }

  // ── messages and the clock ──
  private hear(m: Msg) {
    if (this.closed) return;
    const now = Date.now(), r = this.room;
    if (m.t === "room" && isRoom(m.room) && m.room.host === m.from) {
      const next = m.room;
      if (r && next.term === r.term && next.host === r.host) this.roomAt = now;
      if (!newer(next, r)) return;
      if (next.host !== r?.host) Object.assign(this, { dials: 0, dialAt: 0 });
      this.dealing++; // if I was hosting, I'm not any more
      this.room = next;
      this.roomAt = now;
      this.skew = now - next.now;
      const ack = this.seat?.ack ?? 0;
      this.acts = this.acts.filter((a) => a.n > ack);
      this.news();
    }
    if (m.t === "type" && typeof m.at === "number" && m.at > (this.typeSeen[m.from] ?? 0)) {
      this.typeSeen[m.from] = m.at;
      this.typing = { ...this.typing, [m.from]: clean(m.text, 60) };
      this.changed();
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
    if (m.t === "act" && s && typeof m.n === "number" && m.n > s.ack) {
      s.ack = m.n;
      this.handle(s.id, m.act as Act);
    }
    if (m.t === "bye" && s) {
      s.seen = 0;
      leave(r, this.fuse, s.id, now);
      this.push();
    }
  }
  private news() {
    const r = this.room!, first = this.lastSeq < 0;
    for (const e of r.events) if (e.seq > this.lastSeq) {
      if (first) continue; // came in halfway: no replay
      if (e.kind === "pass" || e.kind === "pop") this.typing = { ...this.typing, [e.who]: "" };
      const p = promptById(e.q);
      if (e.who === this.me.id && p && e.text && (e.kind === "pass" || e.kind === "miss" || e.kind === "ask")) {
        logGuess("Nerf This!", `Q${r.q?.n ?? ""}`, p.prompt, e.text, { id: p.id, input: e.text, tier: e.tier ?? "miss", points: e.points ?? 0, matched: e.matched, message: "", retry: e.kind === "ask" });
        if (e.kind === "miss" && !this.misses.some((m) => m.q === p.id && m.text === e.text)) this.misses = [...this.misses, { q: p.id, text: e.text }].slice(-6);
      }
      this.onEvent(e, r);
    }
    this.lastSeq = Math.max(this.lastSeq, r.events.at(-1)?.seq ?? 0);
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
      const changed = tick(r, this.fuse, now, Math.random, LAG);
      if (this.fuse.deal) void this.deal();
      if (changed || now - this.sentAt > 2000) this.push();
      return;
    }
    if (now - this.sentAt > 2000 || (!r && now - this.sentAt > 1000)) {
      this.sentAt = now;
      this.net?.send({ t: "hi", name: this.me.name, face: this.me.face });
      this.changed(); // "reconnecting…" and friends
    }
    for (const a of this.acts) if (now - a.at > 1500) { a.at = now; this.net?.send({ t: "act", n: a.n, act: a.act }); }
    if (!r) return;
    if (!this.direct && this.dials < 3 && now - this.dialAt > 15_000) { this.dials++; this.dialAt = now; this.net?.dial(r.host); }
    // The host has gone quiet and my own connection is fine: the first player still here takes over (then the second, ...).
    const line = heir(r, this.me.id);
    if (line >= 0 && now - this.roomAt > 8000 + line * 3000 && (this.net?.upFor() ?? 0) > 6000) {
      this.takeOver();
      this.push();
    }
  }
}
export const newId = () => randomId();
