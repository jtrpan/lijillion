// Looks one song or album up on MusicBrainz while the player waits. It's a public database (core data CC0) that any page may ask, once a second.
// No list holds every album, but every album has an artist: only a title WITH its artist is looked up, or every everyday word would be one.
// Only what was typed is sent.
import type { Prompt } from "../data/prompts.ts";
import { key, norm } from "./match.ts";
import { titleAndArtist } from "./works.ts";

const WS = "https://musicbrainz.org/ws/2/";
interface Credit { name: string; joinphrase?: string; artist?: { name: string; aliases?: { name: string }[] } }
interface Found { title: string; "artist-credit"?: Credit[]; "first-release-date"?: string; "track-count"?: number; status?: string; "release-group"?: { "primary-type"?: string; title?: string }; "primary-type"?: string }
type Live = Exclude<Prompt["live"], "twitch" | undefined>;

/** A version isn't another title: "1989 (Deluxe)" is 1989. */
const bare = (t: string) => key(t.replace(/\s*[([][^)\]]*[)\]]\s*$/, "")) || key(t);
const who = (c: Credit[] = []) => c.map((x) => x.name + (x.joinphrase ?? "")).join("");
const theirs = (c: Credit[] = [], by: string) => {
  const k = key(by), w = ` ${norm(by)} `;
  return c.some((x) => [x.name, x.artist?.name ?? "", ...(x.artist?.aliases ?? []).map((a) => a.name)].some((n) => key(n) === k || (k.length > 3 && ` ${norm(n)} `.includes(w)))) || key(who(c)) === k;
};
const quote = (s: string) => `"${s.trim().replace(/["\\]/g, " ")}"`;

async function ask(what: string, query: string): Promise<Found[] | undefined> {
  const stop = new AbortController(), until = stop.signal; // AbortSignal.timeout() is newer than Safari 15.4
  setTimeout(() => stop.abort(), 6000);
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${WS}${what}?fmt=json&limit=50&query=${encodeURIComponent(query)}`, { signal: until }).catch(() => undefined);
    if (r?.ok) return ((await r.json()) as Record<string, Found[]>)[`${what}s`];
    if (until.aborted) return;
    await new Promise((go) => setTimeout(go, 1100)); // "The MusicBrainz web server is currently busy"
  }
}

const tracks = (n: number) => `${n} track${n === 1 ? "" : "s"}`;

/** `name`: it counts, and that's what it is. Without one it doesn't, and `say` is why. undefined: there was nothing to look up. */
export async function checkMusic(live: Live, input: string): Promise<{ name?: string; say: string } | undefined> {
  const said = titleAndArtist(input);
  if (!said) return;
  const [title, by] = said, one = live === "feature" ? "recording" : live === "album-2026" ? "release-group" : "release";
  const field = { recording: "recording", "release-group": "releasegroup", release: "release" }[one];
  const all = await ask(one, `${field}:${quote(title)} AND artist:${quote(by)}${one === "release" ? " AND status:official" : ""}`).catch(() => undefined);
  if (!all) return { say: "MusicBrainz didn't answer, so that one can't be checked right now." };
  const mine = all.filter((x) => (bare(x.title) === bare(title) || key(x.title) === key(title)) && theirs(x["artist-credit"], by));
  if (!mine.length) return { say: `MusicBrainz has no “${title.trim()}” by ${by.trim()}.` };
  const name = (x: Found) => `${x.title} by ${who(x["artist-credit"])}`;
  if (live === "feature") {
    const x = mine.find((x) => /\b(feat|ft|featuring)\b/i.test(who(x["artist-credit"]) + x.title));
    return x ? { name: name(x), say: "somebody features on it" } : { say: `MusicBrainz has nobody featuring on ${name(mine[0])}.` };
  }
  const type = (x: Found) => x["primary-type"] ?? x["release-group"]?.["primary-type"];
  const albums = mine.filter((x) => /^(album|ep)$/i.test(type(x) ?? ""));
  if (!albums.length) return { say: `${name(mine[0])} is a single.` };
  if (live === "album-2026") {
    const date = (x: Found) => x["first-release-date"] ?? "", x = albums.find((x) => date(x).startsWith("2026"));
    return x ? { name: name(x), say: `out ${date(x)}` } : { say: `${name(albums[0])} came out in ${date(albums[0]).slice(0, 4) || "some year nobody wrote down"}.` };
  }
  // The usual edition decides, not a box set from thirty years later: the track count that most of its releases have.
  const counts = new Map<number, number>();
  for (const x of albums) if (x["track-count"]) counts.set(x["track-count"], (counts.get(x["track-count"]) ?? 0) + 1);
  const exact = albums.filter((x) => key(x.title) === key(title) && key(title) !== bare(title)).map((x) => x["track-count"] ?? 0); // "1989 (Deluxe)": they named the edition
  const n = exact[0] || [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] || 0;
  return (live === "album-long" ? n > 20 : n > 0 && n < 6) ? { name: name(albums[0]), say: tracks(n) } : { say: `${name(albums[0])} has ${tracks(n)}.` };
}
