// How a list travels: vite.config.ts cuts it into pieces, so a phone can read it a bit at a time, and files-built.ts puts them together again.
// The big lists of songs and albums are packed too: every artist is written once, over their own titles, and the numbers stand apart. That takes
// a third off the biggest file. A list can be packed when its order can be worked out again from the numbers; one in another order (by fame, with track counts) ships as it is.
import type { ListFile } from "./lists.ts";

/** Lines of text ("\tAdele", then her titles with their other columns) and their numbers. */
export type Packed = [text: string, numbers: string];

/** What a list goes by: the streams, and a third of them for a collection (flag "c"), which has those of every album it borrows from. */
const fame = (num: string, flags = "") => Number(num) * (flags.includes("c") ? 0.35 : 1);
const cells = (row: string) => row.split("\t"); // title, artist, number, other titles, extra, flags, guests: see works.ts

/** Most famous first, then by artist: the order that a packed list comes back in. */
export function inOrder(rows: string[]): string[] {
  const all = rows.map((row) => { const [, by, num, , , flags] = cells(row); return { row, by, n: fame(num, flags) }; });
  return all.sort((a, b) => b.n - a.n || (a.by < b.by ? -1 : a.by > b.by ? 1 : 0)).map((x) => x.row);
}

/** `n` titles to a piece, so a phone can read it a bit at a time. Nothing when the order would be lost. */
export function pack(rows: string[], n = 3000): Packed[] | undefined {
  if (inOrder(rows).some((row, i) => row !== rows[i])) return;
  const all = rows.map(cells).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)), out: Packed[] = [];
  for (let at = 0; at < all.length; at += n) {
    const part = all.slice(at, at + n);
    let last: string | undefined;
    const lines = part.flatMap(([title, by, , ...more]) => [...(by === last ? [] : [`\t${(last = by)}`]), [title, ...more].join("\t")]);
    out.push([lines.join("\n"), part.map((c) => c[2]).join(" ")]);
  }
  return out;
}

const cut = <T,>(l: T[], n = 1500) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));
/** A list in pieces for join() (veil.ts), without where it came from (that stays in src/data/lists). */
export function pieces(list: ListFile): Partial<ListFile>[] {
  const { source: _s, retrieved: _r, method: _m, query: _q, tiers, exact = [], aliases = {}, works = [], artists = [], ...rest } = list as ListFile & { query?: string }, packed = works.length ? pack(works) : undefined;
  return [
    { ...rest, tiers: {} },
    ...Object.entries(tiers).flatMap(([t, names]) => cut(names).map((x) => ({ tiers: { [t]: x } }))),
    ...cut(exact).map((x) => ({ exact: x })),
    ...(packed ? packed.map((x) => ({ packed: [x] })) : cut(works).map((x) => ({ works: x }))),
    ...cut(artists).map((x) => ({ artists: x })),
    ...cut(Object.entries(aliases)).map((x) => ({ aliases: Object.fromEntries(x) })),
  ] as Partial<ListFile>[];
}

/** The rows again, in their order, a little at a time (slices.ts). */
export function* unpack(pieces: Packed[]): Generator<undefined, string[]> {
  const by = new Map<number, string[]>();
  for (const [text, numbers] of pieces) {
    const nums = numbers.split(" ");
    let artist = "", i = 0;
    for (const line of text.split("\n")) {
      if (line[0] === "\t") { artist = line.slice(1); continue; }
      if (!(i & 255)) yield;
      const num = nums[i++], tab = line.indexOf("\t"), row = tab < 0 ? `${line}\t${artist}\t${num}` : `${line.slice(0, tab)}\t${artist}\t${num}${line.slice(tab)}`;
      const n = fame(num, tab < 0 ? "" : cells(line)[3]), same = by.get(n);
      if (same) same.push(row);
      else by.set(n, [row]);
    }
  }
  yield;
  const out: string[] = [];
  for (const n of [...by.keys()].sort((a, b) => b - a)) for (const row of by.get(n)!) out.push(row);
  return out;
}
