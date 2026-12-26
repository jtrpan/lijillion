// Which D.Va line goes with what just happened in Nerf This!, and when it may be heard. Never two at once, and mostly quiet.
import type { Ev, Room } from "./party.ts";

export type Say = { lines: string[]; big?: boolean };
/** Big moments (start, boom, out, the end) come this long after the last line; everything else is banter and waits much longer. */
export const GAP = 2500, BANTER_GAP = 15_000;

/** How long to wait before this line may start; undefined: skip it. `ends`: when the last line stops. A big moment may wait its turn. */
export function wait(big: boolean, now: number, ends: number): number | undefined {
  const ms = Math.max(0, ends + (big ? GAP : BANTER_GAP) - now);
  return !ms || (big && ms <= 5000) ? ms : undefined;
}

/** Wrong guesses in a row by whoever made this one. */
export function whiffs(e: Ev, r: Room) {
  let n = 0;
  for (const x of r.events.filter((y) => y.seq <= e.seq).reverse()) {
    if (x.who !== e.who || !["miss", "repeat"].includes(x.kind)) break;
    n++;
  }
  return n;
}

const WRONG = ["nicetry", "nicetrylove", "dontthinkso", "oopswasthatyourbest", "tryagain", "holdyourfire"];
const COOKED = ["theyrecooked", "lol", "heynolittering", "notachance"];
/** `luck` is 0-1: a single wrong guess only gets a line now and then. */
export function lineFor(e: Ev, r: Room, me: string, luck = Math.random()): Say | undefined {
  const own = e.who === me;
  if (e.kind === "pop") return { lines: ["nerfthis"], big: true };
  if (e.kind === "out") return { lines: ["gg"], big: true };
  if (e.kind === "win") return { lines: [own ? "imnumberone" : "lovedva"], big: true };
  if (e.kind === "heart" && own) return { lines: ["levelup"], big: true };
  if (r.events.some((x) => x.kind === "heart" && x.seq === e.seq + 1)) return; // "Level up!" is next: don't talk over it
  if (e.kind === "pass" && own && (e.points ?? 0) >= 60) return { lines: ["isthiseasymode", "nohacksrequired"] };
  if ((e.kind === "miss" || e.kind === "repeat") && !own) {
    const n = whiffs(e, r);
    if (n >= 3) return { lines: COOKED };
    if (luck < 0.35) return { lines: WRONG };
  }
}
