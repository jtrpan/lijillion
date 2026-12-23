#!/usr/bin/env node
// Boils the f1db project (github.com/f1db/f1db, CC BY 4.0: every F1 race since 1950) down to scripts/sources/f1db.json, which
// scripts/sources/f1.mjs turns into lists. Its data is ~50,000 small files, so clone it rather than fetching them one by one:
//   git clone --depth 1 https://github.com/f1db/f1db /tmp/f1db && node scripts/f1db.mjs /tmp/f1db
// Only finished races are read (f1db already has next season's calendar, without results).
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const repo = process.argv[2];
if (!repo) throw new Error("usage: node scripts/f1db.mjs <f1db checkout>");
const D = `${repo}/src/data`;
const value = (v) => v.replace(/\s+#.*$/, "").replace(/^"(.*)"$/, "$1").trim() || undefined;
/** The top-level `key: value` lines of a file. */
const flat = (f) => Object.fromEntries([...readFileSync(f, "utf8").matchAll(/^(\w+):[ \t]*(.*)$/gm)].map((m) => [m[1], value(m[2])]));
/** A file that is one list of flat records. */
const rows = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "").split(/^- /m).slice(1).map((b) => Object.fromEntries([...("  " + b).matchAll(/^ {2}(\w+):[ \t]*(.*)$/gm)].map((m) => [m[1], value(m[2])])));
const all = (dir) => Object.fromEntries(readdirSync(`${D}/${dir}`).map((f) => [f.replace(/\.yml$/, ""), flat(`${D}/${dir}/${f}`)]));
const [drivers, teams, engines, circuits, chassis, entrants, countries] = ["drivers", "constructors", "engine-manufacturers", "circuits", "chassis", "entrants", "countries"].map(all);

// Not on the grid when the lights went out: DNS, DNQ, DNPQ, DNP, EX (excluded before the race).
const started = (r) => !/^(DN[SPQ]+|EX|WD)$/.test(r.position);
const outD = {}, outT = {}, outE = {}, outC = {}, mates = {}, canada = {}, cars = {}, names = {};
const bump = (o, k, n = 1) => (o[k] = (o[k] ?? 0) + n);
let last;
for (const y of readdirSync(`${D}/seasons`)) {
  let raced = false;
  for (const dir of readdirSync(`${D}/seasons/${y}/races`)) {
    const p = `${D}/seasons/${y}/races/${dir}`, res = rows(`${p}/race-results.yml`);
    if (!res.length) continue;
    raced = true;
    const race = flat(`${p}/race.yml`), c = circuits[race.circuitId];
    last = `${y} ${race.grandPrixId}`;
    const oc = (outC[race.circuitId] ??= { name: c.name, fullName: c.fullName, place: c.placeName, country: countries[c.countryId].name, first: +y, races: 0 });
    oc.races++, (oc.last = +y);
    for (const r of res) {
      const d = (outD[r.driverId] ??= { ...(({ name, firstName, lastName, fullName }) => ({ name, firstName, lastName, fullName }))(drivers[r.driverId]), starts: 0, wins: 0, podiums: 0, titles: 0, teams: {} });
      // Teams and engines count once they tried to qualify (Life and Subaru never made a race).
      const t = (outT[r.constructorId] ??= { name: teams[r.constructorId].name, fullName: teams[r.constructorId].fullName, first: +y, starts: 0, wins: 0 });
      const e = (outE[r.engineManufacturerId] ??= { name: engines[r.engineManufacturerId].name, first: +y, starts: 0 });
      (t.last = +y), (e.last = +y);
      if (!started(r)) continue;
      d.starts++, (d.first ??= `${y} ${race.grandPrixId}`), (d.last = +y);
      bump(d.teams, r.constructorId);
      if (r.position === "1") d.wins++, race.grandPrixId === "canada" && (canada[r.driverId] ??= []).push(+y);
      if (["1", "2", "3"].includes(r.position)) d.podiums++;
      t.starts++, (t.wins += r.position === "1" ? 1 : 0);
      if (race.grandPrixId !== "indianapolis") t.gp = true;
      e.starts++;
      for (const m of res) if (m.constructorId === r.constructorId && m.driverId !== r.driverId && started(m) && r.driverId === "fernando-alonso") bump((mates[r.driverId] ??= {}), m.driverId);
    }
  }
  if (!raced) continue;
  const champion = rows(`${D}/seasons/${y}/driver-standings.yml`)[0];
  (outD[champion.driverId].titleYears ??= []).push(+y), outD[champion.driverId].titles++;
  if (+y < 2019) continue;
  const text = readFileSync(`${D}/seasons/${y}/entrants.yml`, "utf8");
  for (const [, id] of text.matchAll(/chassisId:[ \t]*(\S+)/g)) cars[id] ??= { name: chassis[id].name, fullName: chassis[id].fullName, year: +y };
  for (const [, id] of text.matchAll(/entrantId:[ \t]*(\S+)/g)) (names[entrants[id].name] ??= []).push(+y);
}
for (const id of Object.keys(outD)) {
  const t = readFileSync(`${D}/drivers/${id}.yml`, "utf8");
  // Relatives who at least entered a Grand Prix.
  const rel = [...t.matchAll(/driverId: (\S+)\n\s+type: (\w+)/g)].filter((m) => outD[m[1]]).map((m) => [m[1], m[2]]);
  if (rel.length) outD[id].family = rel;
}
const commit = execFileSync("git", ["-C", repo, "log", "-1", "--format=%h %cs"]).toString().trim();
const out = { source: `f1db (github.com/f1db/f1db, CC BY 4.0), commit ${commit}`, lastRace: last, drivers: outD, teams: outT, engines: outE, circuits: outC, alonsoTeamMates: mates["fernando-alonso"], canadaWinners: canada, cars, teamNames: names };
// one line per record: small diffs, small file
const lines = Object.entries(out).map(([k, v]) => (typeof v === "string" ? `${JSON.stringify(k)}: ${JSON.stringify(v)}` : `${JSON.stringify(k)}: {\n${Object.entries(v).map(([a, b]) => `${JSON.stringify(a)}: ${JSON.stringify(b)}`).join(",\n")}\n}`));
writeFileSync(new URL("./sources/f1db.json", import.meta.url), `{\n${lines.join(",\n")}\n}\n`);
console.log(`f1db.json: up to ${last}; ${Object.keys(outD).length} drivers, ${Object.keys(outT).length} teams, ${Object.keys(outE).length} engines, ${Object.keys(outC).length} tracks, ${Object.keys(cars).length} cars`);
