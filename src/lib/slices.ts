// Long work in short slices, so the screen keeps moving and taps still land (getting 225k games ready takes a phone seconds).
const waiting: (() => void)[] = [], door = new MessageChannel();
door.port1.onmessage = () => waiting.shift()?.();
/** After the browser has had a turn. Not setTimeout: that waits 4 ms or more every time. */
const turn = () => new Promise<void>((go) => (waiting.push(go), door.port2.postMessage(0)));
const rest = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));

/** How fast a job goes: with `light` nobody is waiting for it (a later round, while this one is played), so it leaves most of the time to the game. */
export interface Pace { readonly light: boolean }
const SLICE = 6; // ms: a 60 fps frame has 16

export class Slices {
  private since = performance.now();
  private pace: Pace;
  constructor(pace: Pace) { this.pace = pace; }
  /** Call it often: once this slice is used up, it lets the browser draw. */
  async breathe() {
    if (performance.now() - this.since < SLICE) return;
    await (this.pace.light ? rest(10) : turn());
    this.since = performance.now();
  }
  /** Runs a generator to its end, a slice at a time. */
  async run<T>(steps: Generator<undefined, T>): Promise<T> {
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
      if (performance.now() - this.since >= SLICE) await this.breathe();
    }
  }
}
