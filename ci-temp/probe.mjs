import { readFileSync } from "node:fs";
import { artists, load, search, stats } from "../scripts/streams/common.mjs";
const mb = JSON.parse(load("mb-artists.json.gz")), ids = artists().map((a) => mb[a.id]?.m[0]).filter(Boolean);
const batch = (at, n) => `arid:(${ids.slice(at, at + n).join(" OR ")})`;
const n = async (what, q) => { const t = Date.now(), d = await search(what, q, 0, 1).catch((e) => ({ count: String(e).slice(0, 200) })); console.log(what, d.count, Date.now() - t, "ms |", q.slice(0, 160)); return d; };
const long = "tracks:[21 TO 400] AND status:official AND primarytype:(album OR ep)", short = "tracks:[1 TO 5] AND status:official AND primarytype:(album OR ep)";
console.log(JSON.stringify(await search("release", `${long} AND ${batch(0, 5)}`, 0, 1)).slice(0, 3000));
console.log(JSON.stringify(await search("release-group", `releasegroup:"abbey road" AND artist:"the beatles"`, 0, 1)).slice(0, 1200));
console.log(JSON.stringify(await search("recording", `firstreleasedate:[2025-01-01 TO 2026-12-31] AND ${batch(0, 5)}`, 0, 1)).slice(0, 1500));
await n("release", long); await n("release", short);
await n("recording", "firstreleasedate:[2025-01-01 TO 2026-12-31]"); await n("recording", "firstreleasedate:[2025-01-01 TO 2026-12-31] AND status:official AND NOT comment:live AND video:false");
for (const at of [0, 1000, 5000, 10000, 20000]) {
  await n("release", `${long} AND ${batch(at, 60)}`); await n("release", `${short} AND ${batch(at, 60)}`);
  await n("recording", `firstreleasedate:[2025-01-01 TO 2026-12-31] AND ${batch(at, 60)}`); await n("recording", `firstreleasedate:[2025-01-01 TO 2026-12-31] AND status:official AND NOT comment:live AND video:false AND ${batch(at, 60)}`);
  await n("recording", `firstreleasedate:[* TO 2009-12-31] AND status:official AND NOT comment:live AND video:false AND ${batch(at, 60)}`);
  await n("release-group", `firstreleasedate:[2019-01-01 TO 2020-12-31] AND ${batch(at, 60)}`); await n("release-group", `firstreleasedate:[2021-01-01 TO 2026-12-31] AND ${batch(at, 60)}`);
}
console.log(stats());
