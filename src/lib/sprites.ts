// James's drawings, by file name: src/sprites/README.md lists the names.
const POSES = ["climb", "cheer", "slip", "face"] as const;
export type Pose = (typeof POSES)[number];
/** Each picture is a list of animation frames, in order. */
export interface Hero { id: string; climb: string[]; cheer?: string[]; slip?: string[]; face?: string[] }
export interface Flyer { id: string; frames: string[] }

/** Sorts files ("…/fly-pharah-2.png" → its address) into heroes you can pick (anyone with a climb- picture) and flyers. */
export function readSprites(files: Record<string, string>): { heroes: Hero[]; flyers: Flyer[] } {
  const found = new Map<string, [n: number, url: string][]>();
  for (const [path, url] of Object.entries(files)) {
    const m = /^(fly|climb|cheer|slip|face)-(.+?)(?:-([2-4]))?\.png$/.exec(path.split("/").pop()!.toLowerCase());
    if (m) found.set(`${m[1]}-${m[2]}`, [...(found.get(`${m[1]}-${m[2]}`) ?? []), [Number(m[3] ?? 1), url]]);
  }
  const frames = (k: string) => found.get(k)?.sort((a, b) => a[0] - b[0]).map(([, url]) => url);
  const named = (kind: string) => [...found.keys()].filter((k) => k.startsWith(kind + "-")).map((k) => k.slice(kind.length + 1)).sort();
  return {
    heroes: named("climb").map((id) => ({ id, climb: frames(`climb-${id}`)!, cheer: frames(`cheer-${id}`), slip: frames(`slip-${id}`), face: frames(`face-${id}`) })),
    flyers: named("fly").map((id) => ({ id, frames: frames(`fly-${id}`)! })),
  };
}
/** A pose that isn't drawn yet is the climbing picture. */
export const pose = (h: Hero, p: Pose) => h[p] ?? h.climb;
/** "soldier-76" → "Soldier 76" */
export const heroName = (id: string) => id.replace(/[-_ ]+/g, " ").replace(/(^| )\w/g, (c) => c.toUpperCase());
