// Battlegrounds minions and keywords that today's card file has lost: Red Whelp was deleted, other cards were reworked.
// Reads one HearthstoneJSON build about every four months and writes scripts/sources/bg-retired.json: name → every tribe,
// mechanic and card text it has had since 2019. Past builds never change. Run after bg-pool-history.mjs.
//   node scripts/bg-retired.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { CACHE, get } from "./lib.mjs";

const months = JSON.parse(readFileSync(new URL("sources/bg-pool-months.json", import.meta.url), "utf8")).months;
const repo = new URL("bg-pool/hsdata.git", CACHE).pathname;
const tags = execFileSync("git", ["-C", repo, "for-each-ref", "--format=%(refname:short) %(creatordate:short)", "refs/tags"], { encoding: "utf8" })
  .trim().split("\n").map((l) => l.split(" ")).filter(([t, d]) => /^\d+$/.test(t) && d >= "2019-11-01").sort((a, b) => +a[0] - +b[0]);
const byMonth = [...new Map(tags.map(([b, d]) => [d.slice(0, 7), b]))];
const out = {}, add = (set, l) => l.forEach((x) => set.includes(x) || set.push(x));
const read = async (build) => {
  const r = await get(`https://api.hearthstonejson.com/v1/${build}/enUS/cards.json`).catch(() => null);
  for (const c of r ?? []) {
    if (c.type !== "MINION" || !c.techLevel || !months[c.name] || /^TB_BaconUps|_G$/.test(c.id)) continue;
    const o = (out[c.name] ??= { races: [], mechanics: [], text: [] });
    add(o.races, c.races ?? (c.race ? [c.race] : [])); add(o.mechanics, c.mechanics ?? []); if (c.text) add(o.text, [c.text]);
  }
  return r?.length ?? 0;
};
for (const [m, b] of byMonth.filter((_, i) => i % 4 === 0)) console.log(m, b, await read(b));
for (const [m, b] of byMonth) if (Object.keys(months).some((n) => !out[n])) console.log(m, b, await read(b)); // the last few, month by month
console.log(Object.keys(out).length, "minions; still missing:", Object.keys(months).filter((n) => !out[n]).join(", "));
writeFileSync(new URL("sources/bg-retired.json", import.meta.url), JSON.stringify(out) + "\n");
