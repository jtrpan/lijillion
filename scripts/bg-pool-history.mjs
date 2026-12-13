// How many months each minion has spent in the Battlegrounds pool, from the game's own card data:
// one build per month (the last of each month) since Battlegrounds launched in November 2019.
// hsdata (github.com/HearthSim/hsdata) tags every build; its CardDefs.xml has the IS_BACON_POOL_MINION tag until July 2026,
// HearthstoneJSON has the same flag (isBattlegroundsPoolMinion) from 2022 on. They agree where both exist.
// Writes scripts/sources/bg-pool-months.json, which hearthstone.mjs reads. Past months never change: rerun monthly.
//   node scripts/bg-pool-history.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CACHE } from "./lib.mjs";

const dir = new URL("bg-pool/", CACHE);
mkdirSync(dir, { recursive: true });
const repo = new URL("hsdata.git", dir).pathname;
if (!existsSync(repo)) execFileSync("git", ["clone", "-q", "--bare", "--filter=tree:0", "https://github.com/HearthSim/hsdata", repo]);
else execFileSync("git", ["-C", repo, "fetch", "-q", "--tags"]);
const tags = execFileSync("git", ["-C", repo, "for-each-ref", "--format=%(refname:short) %(creatordate:short)", "refs/tags"], { encoding: "utf8" })
  .trim().split("\n").map((l) => l.split(" ")).filter(([t, d]) => /^\d+$/.test(t) && d >= "2019-11-01").sort((a, b) => +a[0] - +b[0]);
const byMonth = new Map(tags.map(([b, d]) => [d.slice(0, 7), b])); // later builds overwrite: the last build of each month

async function poolAt(build) {
  const file = new URL(`pool-${build}.json`, dir);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  let names = [];
  const hsjson = await fetch(`https://api.hearthstonejson.com/v1/${build}/enUS/cards.json`);
  if (hsjson.ok) names = (await hsjson.json()).filter((c) => c.isBattlegroundsPoolMinion).map((c) => c.name);
  if (!names.length) { // before 2022 HearthstoneJSON doesn't export the flag: read the game's CardDefs.xml
    const xml = await (await fetch(`https://raw.githubusercontent.com/HearthSim/hsdata/${build}/CardDefs.xml`)).text();
    for (const e of xml.split("<Entity ").slice(1))
      if (/name="IS_BACON_POOL_MINION" type="Int" value="1"/.test(e)) {
        const n = e.match(/name="CARDNAME"[\s\S]*?<enUS>([^<]*)<\/enUS>/);
        if (n) names.push(n[1].replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"'));
      }
  }
  names = [...new Set(names)];
  if (!names.length) throw new Error(`no pool minions found in build ${build}`);
  writeFileSync(file, JSON.stringify(names));
  return names;
}

const months = {};
for (const [month, build] of byMonth) {
  const names = await poolAt(build);
  console.log(month, build, names.length);
  for (const n of names) (months[n] ??= []).push(month);
}
const out = { source: `hsdata CardDefs.xml + HearthstoneJSON: the Battlegrounds pool in the last build of each month, ${[...byMonth.keys()][0]} to ${[...byMonth.keys()].at(-1)}`,
  months: Object.fromEntries(Object.entries(months).sort().map(([n, m]) => [n, m.length])) };
writeFileSync(new URL("sources/bg-pool-months.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(Object.keys(out.months).length, "minions");
