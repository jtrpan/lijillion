// Artists MusicBrainz has nothing of before 2021: does it have something since? (An empty page is no debut.)
import { chunks, load, save, search, stats } from "./mb.mjs";
const mb = JSON.parse(load("mb-artists.json.gz")), early = JSON.parse(load("mb-early.json.gz")), late = {};
const want = [...new Set(Object.values(mb).flatMap((o) => o.m))].filter((m) => !early[m]);
console.log(want.length, "without anything before 2021");
for (const [i, c] of chunks(want, 60).entries()) for (let left = c; left.length; ) {
  const d = await search("release-group", `firstreleasedate:[2021-01-01 TO 2027-12-31] AND arid:(${left.join(" OR ")})`);
  for (const g of d["release-groups"]) for (const a of g["artist-credit"] ?? []) { const m = a.artist.id, when = g["first-release-date"]; if (c.includes(m) && when && (!late[m] || when < late[m][0])) late[m] = [when, g.title]; }
  const next = left.filter((m) => !late[m]);
  if (next.length === left.length) break;
  left = next;
  if (i % 20 === 0) console.log(i, Object.keys(late).length, stats());
}
save("mb-late.json.gz", late);
console.log("first heard of since 2021:", Object.keys(late).length, stats());
