// Apple's podcast charts: the top 200 of four countries, overall and in every category.
//   node scripts/streams/podcasts.mjs    → podcasts.json
import { writeFileSync } from "node:fs";
import { DATA, sleep, UA } from "./common.mjs";
const G = { 0: "", 1301: "Arts", 1303: "Comedy", 1304: "Education", 1305: "Kids & Family", 1309: "TV & Film", 1310: "Music", 1314: "Religion & Spirituality", 1318: "Technology", 1321: "Business", 1324: "Society & Culture", 1483: "Fiction", 1487: "History", 1488: "True Crime", 1489: "News", 1502: "Leisure", 1511: "Government", 1512: "Health & Fitness", 1533: "Science", 1545: "Sports" };
const all = {};
for (const c of ["ca", "us", "gb", "au"]) for (const g in G) {
  await sleep(1500);
  const u = `https://itunes.apple.com/${c}/rss/toppodcasts/limit=200/${+g ? `genre=${g}/` : ""}json`;
  const r = await fetch(u, { headers: { "User-Agent": UA } }).catch(() => undefined);
  const e = r?.ok ? (await r.json()).feed.entry ?? [] : [];
  console.log(c, G[g] || "all", r?.status, e.length, e[0]?.["im:name"].label);
  e.forEach((x, i) => { const id = x.id.attributes["im:id"]; const o = (all[id] ??= { n: x["im:name"].label, by: x["im:artist"]?.label, at: [] }); o.at.push([c, G[g], i + 1]); });
}
if (Object.keys(all).length < 6000) throw new Error(`only ${Object.keys(all).length} podcasts`);
writeFileSync(new URL("podcasts.json", DATA), JSON.stringify(all));
console.log(Object.keys(all).length, "podcasts");
