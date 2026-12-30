// Nerf This! over a bad line: whole lobbies in one process, the real session and network code on a stand-in for the relays.
import { registerHooks } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { Room } from "./party.ts";
import type { Act, Session as Seat } from "./session.ts";

const json = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const COMMON = { ...json("generic.json"), ...json("common.json") };
// files.ts is Vite's; here every list is read from disk before the start.
registerHooks({ load: (url, ctx, next) => url.endsWith("/src/lib/files.ts")
  ? { format: "module", shortCircuit: true, source: `export const late = {}, askAgain = () => undefined, readList = async () => ({}), readAnswers = (c) => (c === "never arrives" ? new Promise(() => undefined) : Promise.resolve([])), readCommon = async () => (${JSON.stringify(COMMON)});` } : next(url, ctx) });

/** One player's line: how slow it is, and which messages never arrive. */
interface Line { ms: number; lose?: (up: boolean) => boolean; sockets?: Relay[]; /** No network at all: a connection begun now never gets anywhere. */ down?: boolean }
const line = new AsyncLocalStorage<{ line: Line; lobby: Set<Relay> }>();
class Relay {
  static OPEN = 1;
  readyState = 0;
  onopen?: () => void;
  onmessage?: (e: { data: ArrayBuffer }) => void;
  /** A phone that changed networks: nothing comes in or goes out, and nobody is told. */
  private me = line.getStore()!;
  dead = !!this.me.line.down;
  private url: string;
  constructor(url: string) {
    this.url = url;
    (this.me.line.sockets ??= []).push(this);
    setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 1);
  }
  close() { this.readyState = 3; this.me.lobby.delete(this); }
  private give(b: number[] | Uint8Array) { if (!this.dead) this.onmessage?.({ data: new Uint8Array(b).buffer }); }
  send(b: Uint8Array) {
    if (this.dead) return;
    const type = b[0] >> 4, { ms } = this.me.line;
    if (type === 1) this.give([0x20, 2, 0, 0]);
    if (type === 8) this.me.lobby.add(this), this.give([0x90, 3, 0, 1, 0]);
    if (type === 12) this.give([0xd0, 0]);
    if (type === 3 && !this.me.line.lose?.(true)) setTimeout(() => {
      for (const s of this.me.lobby) if (s.url === this.url) setTimeout(() => s.me.line.lose?.(false) || s.give(b), s.me.line.ms);
    }, ms);
  }
}
const nothing = { getItem: () => null, setItem() {}, removeItem() {} };
for (const [k, value] of Object.entries({ window: globalThis, WebSocket: Relay, localStorage: nothing, sessionStorage: nothing, location: { hostname: "test" } })) Object.defineProperty(globalThis, k, { value, configurable: true });
await import("./lists-node.ts");
const { Session } = await import("./session.ts"), { judge, key } = await import("./scoring.ts"), { validAnswers } = await import("./match.ts"), { promptById } = await import("./daily.ts");

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (what: string, is: () => unknown, ms = 6000) => { for (const end = Date.now() + ms; !is(); await wait(5)) if (Date.now() > end) assert.fail(`never: ${what}`); };
/** The host with its clockwork showing. */
interface Host { room: Room; deck: unknown[]; shuffleDeck: () => void; fuse: { ends: number; at: number }; later: unknown[]; start: () => Promise<void>; push: () => void; handle: () => void }
let n = 0;
/** A lobby in the middle of a question, the first seat holding the mech. */
async function lobby(t: TestContext, lines: Line[], id = "f1-driver") {
  const all = new Set<Relay>(), code = `T${n++}`, heard: string[][] = lines.map(() => []);
  const seats = lines.map((l, i) => line.run({ line: l, lobby: all }, () => new Session(code, { id: `${i}`, name: `P${i}`, face: "🐰" }, i === 0, () => undefined, (e) => heard[i].push(`${e.kind} ${e.who} ${e.text ?? ""}`.trim()))));
  const as = (i: number, act: Act) => line.run({ line: lines[i], lobby: all }, () => seats[i].act(act));
  const host = seats[0] as unknown as Host;
  t.after(() => seats.forEach((s) => s.close()));
  await until("everyone in", () => host.room.seats.length === lines.length);
  host.room.seats.sort((a, b) => Number(a.id) - Number(b.id)); // whoever's hello came first
  host.shuffleDeck = () => (host.deck = [promptById(id)]);
  const random = Math.random;
  Math.random = () => 0.001;
  await line.run({ line: lines[0], lobby: all }, () => host.start());
  Math.random = random;
  await until("a question", () => { host.fuse.at = Math.min(host.fuse.at, Date.now()); return host.room.phase === "round"; });
  await until("everyone sees it", () => seats.every((s) => s.room?.phase === "round" && s.room.holder === "0"));
  await wait(150); // their browsers get the answers ready
  const p = promptById(id)!;
  const good = validAnswers(p).filter((a) => { const o = judge(p, a.text, { canRetry: true }); return o.tier !== "miss" && !o.retry; }).map((a) => a.text), names = new Set<string>();
  return {
    seats, host, heard, as,
    /** Good answers, each a different one. */
    answers: good.filter((t) => { const o = judge(p, t), k = key(o.matched ?? t); return !names.has(k) && names.add(k); }),
    pass: (i: number, text: string) => as(i, { do: "answer", text, turn: seats[i].room!.turn }),
  };
}
const holders = (l: { seats: Seat[] }) => l.seats.map((s) => s.room!.holder).join("");

test("Nerf This! over a bad line", { concurrency: true }, async (t) => {
  const tests: Promise<void>[] = [];
  tests.push(t.test("the mech flies when you press send, and the next player doesn't wait for the host", async (t) => {
    const l = await lobby(t, [{ ms: 400 }, { ms: 30 }, { ms: 30 }]), [a, b, c] = l.answers; // the host is far away
    l.pass(0, a);
    await until("it's 1's turn", () => l.seats[1].room!.holder === "1");
    l.pass(1, b);
    assert.equal(l.seats[1].room!.holder, "2", "at once on the sender's own screen");
    await wait(150);
    assert.equal(holders(l), "122", "the next player has it before the host has heard of it");
    l.pass(2, c); // ...and answers before the host has heard of it
    assert.equal(l.seats[2].room!.holder, "0");
    await until("the host agrees with both", () => l.host.room.holder === "0" && l.host.room.said.length === 3);
    await until("so does everybody", () => holders(l) === "000" && l.seats.every((s) => s.room!.said.length === 3 && s.room!.seats[1].score === l.host.room.seats[1].score));
    await wait(900);
    assert.deepEqual(l.heard.map((h) => h.filter((e) => e.startsWith("pass")).length), [3, 3, 3], "each heard once, not again when the host confirms it");
  }));

  tests.push(t.test("a guess that got lost on the way costs nobody a life", async (t) => {
    let dead = false;
    const l = await lobby(t, [{ ms: 20 }, { ms: 20, lose: () => dead }, { ms: 20 }]), [a, b] = l.answers;
    l.pass(0, a);
    await until("it's 1's turn", () => l.host.room.holder === "1" && l.seats[1].room!.holder === "1");
    l.host.fuse.ends = Date.now() + 400;
    line.run({ line: { ms: 20 }, lobby: new Set() }, () => l.host.push());
    await until("a short fuse", () => l.seats[1].room!.ends < Date.now() + 1000);
    dead = true; // the phone loses its connection, and then they answer in time
    l.pass(1, b);
    await wait(2200); // well past the second the mech used to wait
    assert.equal(l.host.room.seats[1].lives, 2);
    dead = false;
    await until("the guess gets there after all", () => l.host.room.holder === "2");
    assert.equal(l.host.room.seats[1].lives, 2);
    assert.ok(!l.heard[0].some((e) => e.startsWith("pop")));
    // Nobody has anything on the way: it goes off as it always did, a second past the fuse for a guest.
    l.host.fuse.ends = Date.now() + 300;
    l.host.push();
    const from = Date.now();
    await until("it goes off", () => l.heard[0].includes("pop 2"));
    assert.ok(Date.now() - from < 2000, `${Date.now() - from} ms`);
  }));

  tests.push(t.test("guesses count in the order they were made, also when the first one comes last", async (t) => {
    let n = 0, drop = 0;
    const l = await lobby(t, [{ ms: 20 }, { ms: 20, lose: (up) => up && n++ < drop }]), [a, b] = l.answers;
    l.pass(0, a);
    await until("it's 1's turn", () => holders(l) === "11");
    n = 0;
    drop = 2; // the first guess gets lost on both relays
    l.pass(1, "zzqx");
    await wait(20);
    l.pass(1, b);
    assert.equal(l.seats[1].room!.holder, "0");
    await until("both got there", () => l.host.room.holder === "0");
    assert.deepEqual(l.heard[0].slice(-2), ["miss 1 zzqx", `pass 1 ${b}`]);
  }));

  tests.push(t.test("an older version's host gets no answer before its turn", async (t) => {
    const l = await lobby(t, [{ ms: 300 }, { ms: 20 }, { ms: 20 }]), [a, b, c] = l.answers;
    // An older host: it doesn't say it keeps early answers, and it throws them away.
    Object.defineProperty(l.host.room, "early", { get: () => undefined, set() {} });
    l.pass(0, a);
    await until("it's 1's turn", () => l.seats[1].room!.holder === "1" && !l.seats[1].room!.early);
    l.pass(1, b);
    await until("it's 2's turn", () => l.seats[2].room!.holder === "2");
    l.pass(2, c);
    for (const end = Date.now() + 1500; l.host.room.holder !== "0" && Date.now() < end; await wait(2)) assert.ok(!l.host.later.length, "sent too early");
    assert.equal(l.host.room.holder, "0");
  }));
  tests.push(t.test("a misspelled name goes back in the player's own box, and the mech only moves on the second Enter", async (t) => {
    const l = await lobby(t, [{ ms: 20 }, { ms: 200 }]), [a] = l.answers;
    l.pass(0, a);
    await until("it's 1's turn", () => holders(l) === "11");
    const me = l.seats[1], typo = key(a) === "maxverstappen" ? ["Hamiltn", "Hamilton"] : ["Verstapen", "Verstappen"], first = me.aim(typo[0]);
    assert.ok(first.send === undefined && first.box === typo[1] && /Spelling fixed/.test(first.tip), JSON.stringify(first));
    await wait(500);
    assert.equal(holders(l), "11");
    assert.ok(!l.heard.flat().some((e) => e.includes(" 1 ")), "nobody hears of it");
    const second = me.aim(typo[1]);
    assert.equal(second.send, typo[1]);
    l.pass(1, second.send!);
    assert.equal(me.room!.holder, "0");
    await until("the host agrees", () => holders(l) === "00");
  }));

  tests.push(t.test("one last name, two players: it's worth one answer, and the next brother takes his full name", async (t) => {
    const l = await lobby(t, [{ ms: 20 }, { ms: 20 }, { ms: 20 }], "nhl-player-ever"), [a, b, c] = l.seats;
    const one = a.aim("Tkachuk");
    assert.ok(one.send === undefined && one.box === "Matthew Tkachuk" && one.box.slice(0, one.loose) === "Matthew", JSON.stringify(one));
    l.pass(0, a.aim("Matthew Tkachuk").send!);
    await until("it's 1's turn", () => holders(l) === "111");
    for (const s of ["Tkachuk", "tkachuck"]) // it doesn't roll on to Brady, and doesn't say that there is one
      assert.deepEqual(b.aim(s), { box: "Tkachuk", tip: "Matthew Tkachuk's been said. Know another one?", loose: 7 });
    for (const s of ["Brady", "Mike", "Doug", "Nathan", "Kevin", "Kyle"]) { // no first name is, not even the right one (James)
      const v = b.aim(s);
      assert.ok(v.send === undefined && v.box === s && v.tip === `“${s}” is too common on its own. First and last name, please.`, JSON.stringify(v));
    }
    l.pass(1, b.aim("Brady Tkachuk").send!);
    await until("it's 2's turn", () => holders(l) === "222");
    // Too easy to guess: it stays with whoever typed it, and costs nothing.
    const s = c.aim("Smith");
    assert.ok(s.send === undefined && s.box === "Smith" && /too common/.test(s.tip), JSON.stringify(s));
    for (const s of ["Mike", "Doug", "Brady", "Nathan", "Kevin", "Kyle"]) assert.equal(c.aim(s).send, undefined, s);
    assert.equal(c.aim("Doug Smith").send, "Doug Smith");
    c.room!.said.push({ who: "0", text: "Alex Ovechkin", tier: "plankton", k: key("Alex Ovechkin") });
    for (const s of ["Ovechkin", "Ovechkni"]) // the same words for a name that nobody else has
      assert.deepEqual(c.aim(s), { box: "Ovechkin", tip: "Alex Ovechkin's been said. Know another one?", loose: 8 });
    assert.equal(c.aim("Alex Ovechkin").send, "Alex Ovechkin"); // the whole name again is a repeat, like any other answer
    assert.ok(!l.host.room.events.some((e) => e.who === "2") && !l.host.room.q!.slip);
  }));

  tests.push(t.test("a tab from before 29 Dec 2026 still plays: the host does for it what its own browser can't", async (t) => {
    const l = await lobby(t, [{ ms: 20 }, { ms: 20 }], "nhl-player-ever"), last = () => l.host.room.events.at(-1)!;
    const old = async (i: number, text: string, more = {}) => { const v = l.host.room.events.length; l.as(i, { do: "answer", text, turn: l.seats[i].room!.turn, ...more }); await until(text, () => l.host.room.events.length > v); };
    await old(0, "Ovechkin");
    await until("it's 1's turn", () => holders(l) === "11");
    await old(1, "Smith"); // as it was typed: no aim() there
    assert.deepEqual([last().kind, last().text, l.host.room.holder], ["ask", "Smith", "1"]);
    await old(1, "Doug"); // the same for a first name
    assert.deepEqual([last().kind, last().text, l.host.room.holder, l.host.room.q!.slip], ["ask", "Doug", "1", undefined]);
    await old(1, "Doug Smith");
    assert.deepEqual([last().kind, last().matched, l.host.room.holder], ["pass", "Doug Smith", "0"]);
    await until("it's 0's turn", () => holders(l) === "00");
    await old(0, "Matthew Tkachuk");
    await until("it's 1's turn again", () => holders(l) === "11");
    await old(1, "Tkachuk");
    assert.deepEqual([last().kind, last().text, last().loose, l.host.room.holder, l.host.room.q!.slip], ["ask", "Tkachuk", 7, "1", undefined]);
    // A new one that hadn't got the answers yet: its first Enter comes back with the spelling fixed.
    await old(1, "Gretzy", { raw: true });
    assert.deepEqual([last().kind, last().text, last().loose, l.host.room.holder], ["ask", "Wayne Gretzky", 5, "1"]); // he had two brothers: the first name is selected
    await old(1, "Lidstorm", { raw: true }); // the only one: nothing is
    assert.deepEqual([last().kind, last().text, last().loose], ["ask", "Nicklas Lidstrom", 0]);
    await old(1, "Crosbby"); // the old one never shows it: right away
    assert.deepEqual([last().kind, last().matched, l.host.room.holder], ["pass", "Sidney Crosby", "0"]);
  }));

  const dies = (l: Line) => l.sockets!.forEach((s) => (s.dead = true));
  tests.push(t.test("a guest without a network for four seconds, whose old connection never says that it's dead, is back in time", async (t) => {
    const lines: Line[] = [{ ms: 20 }, { ms: 20 }], l = await lobby(t, lines), [a, b] = l.answers;
    l.pass(0, a);
    await until("it's 1's turn", () => holders(l) === "11");
    dies(lines[1]);
    lines[1].down = true;
    setTimeout(() => (lines[1].down = false), 4000);
    l.pass(1, b);
    await until("the host has the answer", () => l.host.room.said.length === 2, 11_000);
    assert.equal(l.seats[1].room!.term, 1);
    assert.ok(l.host.room.seats.every((s) => s.alive && s.lives === 2));
  }));

  tests.push(t.test("a host whose connection dies without a word is back before anybody has to take over", async (t) => {
    const lines: Line[] = [{ ms: 20 }, { ms: 20 }], l = await lobby(t, lines), [a] = l.answers;
    dies(lines[0]);
    l.pass(0, a);
    await until("the guest hears of it", () => holders(l) === "11", 7000);
    assert.deepEqual([l.seats[1].room!.term, l.seats[1].room!.host], [1, "0"]);
  }));

  tests.push(t.test("a host that was away hears at once that somebody has taken over, and is a player again", async (t) => {
    let away = false;
    const l = await lobby(t, [{ ms: 20, lose: () => away }, { ms: 20 }]), guest = l.seats[1] as unknown as Host & { takeOver: () => void };
    away = true;
    line.run({ line: { ms: 20 }, lobby: new Set() }, () => (guest.takeOver(), guest.push())); // it had been quiet for 8 s
    await wait(100);
    const long = (guest.room.seats[0].seen = Date.now() - 10_000);
    away = false;
    l.host.push(); // its connection is back
    await until("it knows", () => !l.seats[0].hosting && guest.room.seats[0].seen > long, 1500);
    assert.ok(l.seats[0].seat!.alive);
  }));

  tests.push(t.test("a question whose answers never arrive doesn't stop the match: another one comes", async (t) => {
    const l = await lobby(t, [{ ms: 20 }, { ms: 20 }]), lost = promptById("f1-circuit") ?? promptById("ow-support")!;
    Object.assign(lost, { answers: undefined, category: "never arrives" });
    l.host.deck.push(promptById("lol-champion"), lost);
    Object.assign(l.host.fuse, { deal: true, ready: false, at: 0 });
    l.host.room.phase = "swap";
    await until("the next question", () => l.host.room.q!.id === "lol-champion", 9000);
  }));

  tests.push(t.test("the host has the last word: the mech comes back when it takes the answer otherwise", async (t) => {
    const l = await lobby(t, [{ ms: 60 }, { ms: 20 }, { ms: 20 }]), [a, b] = l.answers;
    l.pass(0, a);
    await until("it's 1's turn", () => holders(l) === "111");
    l.host.handle = () => l.host.push(); // heard, but it didn't count there
    l.pass(1, b);
    assert.equal(l.seats[1].room!.holder, "2");
    await until("it's back everywhere", () => holders(l) === "111");
    await wait(300);
    assert.equal(holders(l), "111");
    assert.ok(l.seats.every((s) => s.room!.seats[1].score === 0 && s.room!.seats[1].lives === 2));
  }));
  await Promise.all(tests);
});
