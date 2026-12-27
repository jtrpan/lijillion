// James's drawings, by file name: src/sprites/README.md lists the names.
export type Pose = "climb" | "cheer" | "slip";
/** Each picture is a list of animation frames, in order. */
export type Climber = { climb: string[] } & Partial<Record<Pose, string[]>>;
export interface Flyer { id: string; frames: string[] }

/** Sorts files ("…/fly-pharah-2.png" → its address) into the climber (once climb-attacker is drawn) and the flyers. */
export function readSprites(files: Record<string, string>): { climber?: Climber; flyers: Flyer[] } {
  const found = new Map<string, [n: number, url: string][]>();
  for (const [path, url] of Object.entries(files)) {
    const m = /^(fly-.+?|(?:climb|cheer|slip)-attacker)(?:-([2-4]))?\.png$/.exec(path.split("/").pop()!.toLowerCase());
    if (m) found.set(m[1], [...(found.get(m[1]) ?? []), [Number(m[2] ?? 1), url]]);
  }
  const frames = (k: string) => found.get(k)?.sort((a, b) => a[0] - b[0]).map(([, url]) => url);
  const climb = frames("climb-attacker");
  return {
    climber: climb && { climb, cheer: frames("cheer-attacker"), slip: frames("slip-attacker") },
    flyers: [...found.keys()].filter((k) => k.startsWith("fly-")).sort().map((k) => ({ id: k.slice(4), frames: frames(k)! })),
  };
}
/** A pose that isn't drawn yet is the climbing picture. */
export const pose = (c: Climber, p: Pose) => c[p] ?? c.climb;
