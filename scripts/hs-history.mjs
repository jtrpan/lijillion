// Constructed Hearthstone cards as they used to be: names today's file no longer has (Succubus → Felstalker) and cards that
// once cost 0 mana or had Charge. Reads a sample of the game's past card files (github.com/HearthSim/hsdata tags every build since 2014)
// and writes only what differs from today to scripts/sources/hs-history.json, which thin.mjs reads.
//   node scripts/hs-history.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { get } from "./lib.mjs";

const tags = execFileSync("git", ["ls-remote", "--tags", "https://github.com/HearthSim/hsdata"], { encoding: "utf8" });
const all = [...new Set([...tags.matchAll(/refs\/tags\/(\d+)$/gm)].map((m) => +m[1]))].sort((a, b) => a - b);
const builds = all.filter((b) => b >= 5170).filter((_, i) => i % 5 === 0); // 5170: launch, March 2014
const TYPE = { 4: "MINION", 5: "SPELL", 7: "WEAPON" };
const today = (await get("https://api.hearthstonejson.com/v1/latest/enUS/cards.json"));
const current = new Map(today.map((c) => [c.id, c.name])), have = new Set(today.filter((c) => c.collectible).map((c) => c.name));
const freeNow = new Set(today.filter((c) => c.collectible && c.cost === 0).map((c) => c.name));
const renamed = {}, zero = {}, charge = {}, used = [];
const chargeNow = new Set(today.filter((c) => c.collectible && /<b>[^<]*Charge/i.test(c.text ?? "")).map((c) => c.name));
const text = (s) => s.replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/’/g, "'").replace(/\s+/g, " ").trim();
for (const b of builds) {
  const r = await fetch(`https://raw.githubusercontent.com/HearthSim/hsdata/${b}/CardDefs.xml`);
  if (!r.ok) { console.warn(`no ${b}`); continue; }
  let n = 0;
  for (const e of (await r.text()).split("<Entity ").slice(1)) {
    const tag = (id) => { const m = e.match(new RegExp(`enumID="${id}"[^>]*\\bvalue="(-?\\d+)"`)); return m ? +m[1] : 0; };
    if (tag(321) !== 1 || !TYPE[tag(202)]) continue; // collectible minions, spells and weapons
    const id = e.match(/CardID="([^"]+)"/)[1], block = e.match(/<Tag[^>]*enumID="185"[^>]*>([\s\S]*?)<\/Tag>/)?.[1] ?? "";
    const name = text(block.match(/<enUS>([\s\S]*?)<\/enUS>/)?.[1] ?? "");
    if (!name) continue;
    n++;
    if (!have.has(name)) renamed[name] = { type: TYPE[tag(202)], ...(tag(219) === 1 && { secret: true }), ...(tag(200) === 14 && { murloc: true }), now: current.get(id) };
    const says = e.match(/<Tag[^>]*enumID="184"[^>]*>([\s\S]*?)<\/Tag>/)?.[1].match(/<enUS>([\s\S]*?)<\/enUS>/)?.[1] ?? ""; // Patches has no tag
    if ((tag(197) === 1 || /&lt;b&gt;[^&]*Charge/i.test(says)) && TYPE[tag(202)] === "MINION" && !chargeNow.has(name)) charge[name] = b;
    if (tag(48) === 0 && !freeNow.has(name)) zero[name] = b;
  }
  console.log(b, n);
  if (n > 200) used.push(b);
}
writeFileSync(new URL("./sources/hs-history.json", import.meta.url), JSON.stringify({ source: "github.com/HearthSim/hsdata CardDefs.xml", builds: used, renamed, zero, charge }, null, 1) + "\n");
console.log(used.length, "builds;", Object.keys(renamed).length, "old names;", Object.keys(zero).length, "once cost 0");
