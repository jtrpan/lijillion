// `npm test` / `npm run validate-prompts`. Also runs first in `npm run build`, so a broken prompt bank never ships.
import "./lists-node.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { DAILY_DIVES, INTRO_MESSAGE, LAUNCH_DATE, PROMPTS, type Prompt, type Tier } from "../data/prompts.ts";
import { feedbackRow, guessRow } from "./guesslog.ts";
import { judge, key, loose, rankFor, TIERS, tipFor, validAnswers } from "./scoring.ts";
import { index, match } from "./match.ts";
import { getList, many, registerList, type ListFile } from "./lists.ts";
import { checkMusic } from "./musicbrainz.ts";
import { type Ev, type Room, answer, ask, heir, join, late, leave, newer, newFuse, newRoom, start, tick } from "./party.ts";
import { BANTER_GAP, GAP, lineFor, whiffs, wait } from "./lines.ts";
import { packets } from "./net.ts";
import { pose, readSprites } from "./sprites.ts";
import { join as put, unveil } from "./veil.ts";
import { inOrder, pack, pieces, unpack } from "./pack.ts";
import { frontPage, plainHeadline, shareText, WEATHER } from "./paper.ts";
// @ts-ignore: plain-JS dev tool, no types needed
import { findBlock, render } from "../../scripts/prompt-editor.mjs";
// @ts-ignore: plain-JS dev tool, no types needed
import { sync } from "../../scripts/sync-golden.mjs";
import { goldenFailures, jamesFailures, problems } from "./validate.ts";
import JAMES from "../data/james.json" with { type: "json" };
import GOLDEN from "../data/golden.json" with { type: "json" };
import GENERIC from "../data/generic.json" with { type: "json" };
import { addDays, careerStats, gameOf, tierOf, PLAYABLE, diveFor, freshDive, isComplete, offPacks, OTHER_PACK, PACKS, packPool, pickSeven, promptById, streak, unplayed, type Dives } from "./daily.ts";

const get = (id: string) => promptById(id) ?? assert.fail(`no prompt "${id}"`);

test("a drawing's file name says who it is and what they're doing", () => {
  const read = (...files: string[]) => readSprites(Object.fromEntries(files.map((f) => [`../sprites/${f}`, f])));
  const { climber, flyers } = read("fly-pharah-2.png", "fly-pharah.png", "fly-soldier-76.png", "cheer-attacker-3.png", "cheer-attacker.PNG", "cheer-attacker-2.png", "climb-attacker.png", "climb-somebody.png", "sketch.png");
  assert.deepEqual(flyers, [{ id: "pharah", frames: ["fly-pharah.png", "fly-pharah-2.png"] }, { id: "soldier-76", frames: ["fly-soldier-76.png"] }]);
  assert.deepEqual(pose(climber!, "climb"), ["climb-attacker.png"]);
  assert.deepEqual(pose(climber!, "cheer"), ["cheer-attacker.PNG", "cheer-attacker-2.png", "cheer-attacker-3.png"]);
  assert.deepEqual(pose(climber!, "slip"), ["climb-attacker.png"]); // not drawn yet
  assert.equal(read("cheer-attacker.png").climber, undefined); // nobody on the rope without the climb picture
});

test("prompt bank follows the rules", () => {
  assert.ok(PROMPTS.length >= 21, `need at least 21 prompts (3 dives), have ${PROMPTS.length}`);
  assert.ok(INTRO_MESSAGE.trim(), "INTRO_MESSAGE is empty");
  assert.match(LAUNCH_DATE, /^\d{4}-\d{2}-\d{2}$/, "LAUNCH_DATE must look like 2026-12-25");
  const ids = new Set<string>();
  const issues: string[] = [];
  for (const p of PROMPTS) {
    if (ids.has(p.id)) issues.push(`[${p.id}] id is used twice`);
    ids.add(p.id);
    issues.push(...problems(p));
  }
  assert.deepEqual(issues, [], `\n${issues.join("\n")}`);
  for (const [date, list] of Object.entries(DAILY_DIVES)) {
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, `DAILY_DIVES key "${date}" must look like 2026-12-25`);
    assert.equal(list.length, 7, `DAILY_DIVES["${date}"] needs exactly 7 prompt ids`);
    assert.equal(new Set(list).size, 7, `DAILY_DIVES["${date}"] repeats a prompt`);
    for (const id of list) assert.ok(ids.has(id), `DAILY_DIVES["${date}"] uses unknown prompt "${id}"`);
  }
  const todo = PROMPTS.filter((p) => p.placeholder);
  assert.ok(PLAYABLE.every((p) => !p.placeholder), "placeholders must never be dealt into a game");
  if (todo.length) console.log(`\n  ⚠️  ${todo.length} PLACEHOLDER prompts still waiting for James (hidden from games until real): ${todo.map((p) => p.id).join(", ")}\n`);
});

test("fuzzy matching forgives case, spaces and typos", () => {
  const idol = get("japanese-idol");
  for (const s of ["asa", "ASA", "Asa ", "  enami asa"]) {
    const o = judge(idol, s);
    assert.equal(o.matched, "Asa", s);
    assert.equal(o.tier, "plankton", s);
  }
  const bm = get("babymonster-member");
  assert.equal(judge(bm, "Pharitta").matched, "Pharita"); // extra letter
  assert.equal(judge(bm, "Chiqita").matched, "Chiquita"); // missing letter
  assert.equal(judge(bm, "Ahyoen").matched, "Ahyeon"); // swapped letters
  assert.equal(judge(get("lol-yordle"), "heimerdinher").tier, "schooler"); // wrong letter
  assert.equal(judge(get("sens-player"), "Tim Stutzle").matched, "Tim Stützle"); // accents optional
  assert.equal(judge(get("programming-language"), "c++").matched, "C++");
  assert.equal(judge(get("programming-language"), "C").matched, "C");
  assert.equal(judge(get("deadlock-hero"), "mo and krill").matched, "Mo & Krill");
});

test("Asa easter egg, closed lists, unlisted answers, timeouts", () => {
  assert.equal(judge(get("babymonster-member"), "Asa").points, 10); // James, Dec 2026: she counts here now
  const egg = judge(get("egg-cook"), "Asa");
  assert.equal(egg.points, 0);
  assert.equal(egg.message, "Asa isn't the answer to everything. …Okay, this time it almost was.");
  assert.equal(judge(get("egg-cook"), "asa").points, 0); // open prompt: still the egg, not Plankton

  assert.equal(judge(get("babymonster-member"), "Jennie").tier, "miss"); // closed list
  assert.equal(judge(get("lol-yordle"), "Kirby").tier, "miss"); // closed list
  assert.equal(judge(get("egg-cook"), "Zzyzx style").tier, "miss"); // not on any list = no goal, even on open prompts
  assert.equal(judge(get("twitch-streamer"), "asdfgh jkl").tier, "miss");
  // Part of a listed name counts when it's at least half of it
  assert.notEqual(judge(get("dnd-monster"), "Bronze Dragon").tier, "miss");
  assert.notEqual(judge(get("offlinetv-member"), "Jodi").tier, "miss");
  assert.equal(judge(get("dnd-monster"), "Adult").tier, "miss"); // too little of "Adult Bronze Dragon"
  assert.equal(judge(get("hearthstone-set"), "Set").tier, "miss"); // never just a number away
  assert.equal(judge(get("spice-herb"), "salt").points, 0); // known-wrong trap
  assert.equal(judge(get("lol-yordle"), "   ").tier, "miss"); // ran out the clock
  assert.equal(judge(get("dnd-class"), "artificer").points, 100);
});

test("big sourced lists: obscure real names score, wrong names miss", () => {
  assert.equal(judge(get("jays-player"), "Danny Ainge").tier, "deep-cut"); // yes, the NBA guy (hand-tiered: his fame is from basketball)
  assert.equal(judge(get("jays-player"), "Mike Trout").tier, "miss");
  assert.equal(judge(get("lol-champion"), "Locke").tier, "deep-cut"); // 2026 champion, few pro picks yet
  assert.equal(judge(get("lol-champion"), "Faker").tier, "miss");
  assert.equal(judge(get("lol-champion"), "kaisa").matched, "Kai'Sa");
  assert.equal(judge(get("deadlock-hero"), "solomon").tier, "deep-cut");
  assert.equal(judge(get("programming-language"), "Go").tier, "schooler"); // hand tier beats the big list
  assert.equal(judge(get("programming-language"), "Esperanto").tier, "miss");
  assert.equal(judge(get("sens-player"), "Wayne Gretzky").tier, "miss");
  assert.equal(judge(get("aespa-song"), "Zoom Zoom").tier, "deep-cut");
  assert.equal(judge(get("tft-set"), "Set 3.5").tier, "one-in-a-krillion");
  assert.equal(judge(get("tft-set"), "Set 21").tier, "miss"); // numbers must match exactly
  assert.equal(judge(get("overwatch-hero"), "mccree").matched, "Cassidy");
  assert.equal(judge(get("worlds-winner"), "skt").matched, "T1");
});

test("generated short forms: nicknames, surnames, circuits, alt country names", () => {
  const valid = (id: string, s: string) => assert.notEqual(judge(get(id), s).tier, "miss", `${id}: "${s}" should count`);
  const miss = (id: string, s: string) => assert.equal(judge(get(id), s).tier, "miss", `${id}: "${s}" should be a Miss`);
  valid("nhl-team", "Bruins"); valid("nhl-team", "Leafs"); miss("nhl-team", "Arizona Coyotes");
  valid("nba-team", "Lakers"); valid("nfl-team", "49ers"); valid("mlb-team", "Red Sox"); miss("mlb-team", "Sox"); // two Sox teams: ambiguous
  valid("f1-winner", "Hamilton"); valid("f1-winner", "Leclerc"); miss("f1-winner", "Logan Sargeant");
  assert.equal(judge(get("f1-circuit"), "Monza").tier, "schooler");
  valid("f1-team", "Williams"); valid("canada-pm", "Laurier");
  valid("kpop-girl-group", "Fin.K.L"); valid("linux-distro", "Arch"); valid("pasta-shape", "Bucatini");
});

test("short forms map to the full answer and stay out of the answer list", () => {
  assert.equal(judge(get("nhl-team"), "Bruins").matched, "Boston Bruins");
  assert.equal(judge(get("f1-winner"), "Leclerc").matched, "Charles Leclerc");
  assert.ok(!validAnswers(get("nhl-team")).some((a) => a.text === "Bruins"), "aliases shouldn't show up in the recap list");
  for (const id of ["jays-player", "nhl-goalie", "tv-reality"]) { // a short form isn't a second answer
    const names = validAnswers(get(id)).map((a) => a.text);
    assert.equal(names.length, new Set(names).size, `${id} lists an answer twice`);
  }
  assert.ok(!validAnswers(get("mlb-team")).some((a) => /^Bay /.test(a.text)), "no invented 'Bay Rays'");
});

test("batch 4 Discord prompts", () => {
  assert.equal(judge(get("fantasy-baseball-team"), "turks on balls").tier, "one-in-a-krillion");
  assert.equal(judge(get("fantasy-baseball-team"), "Mean Machine").tier, "miss"); // closed list (that's football)
  assert.equal(judge(get("matt-main"), "kayo").matched, "KAY/O");
  assert.equal(judge(get("discord-emote"), ":GLUTEN:").tier, "one-in-a-krillion");
  assert.equal(judge(get("raid-late-excuse"), "my mic is updating").matched, "Mic is updating");
  assert.equal(judge(get("group-restaurant"), "osmows").tier, "plankton");
});

test("batch 3 prompts", () => {
  assert.equal(judge(get("dnd-spell"), "Acid Arrow").matched, "Melf's Acid Arrow");
  assert.equal(judge(get("dnd-spell"), "conjure minor elementals").tier, "one-in-a-krillion");
  assert.equal(judge(get("dnd-spell"), "feather fall").tier, "rare"); // 40 in 100 people can name it (James, 2026-12-30)
  assert.notEqual(judge(get("dnd-monster"), "Aboleth").tier, "miss");
  assert.equal(judge(get("hearthstone-set"), "Naxx").tier, "one-in-a-krillion");
  assert.equal(judge(get("kitchen-tool"), "spurtle").tier, "one-in-a-krillion");
  assert.equal(judge(get("lol-region"), "Runeterra").tier, "miss");
});

test("daily matches: 7 different games, tier 1 most often, nothing dealt twice within 60 days, pinned days included", () => {
  const per = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, cats: Record<string, number> = {}, last = new Map<string, number>(), again: string[] = [];
  let k = "2026-10-26"; // the first dealt day
  for (let i = 0; i < 425; i++, k = addDays(k, 1)) {
    const d = diveFor(k);
    assert.equal(d.length, 7, k);
    assert.ok(d.every((p) => !p.placeholder), `${k}: a placeholder`);
    if (!DAILY_DIVES[k]) assert.equal(new Set(d.map((p) => gameOf(p.category))).size, 7, `${k}: two rounds from one game`);
    for (const p of d) {
      per[tierOf(p.category)]++;
      cats[p.category] = (cats[p.category] ?? 0) + 1;
      if (i - (last.get(p.id) ?? -99) <= 60) again.push(`${p.id} on ${k}, ${i - last.get(p.id)!} days after the last time`);
      last.set(p.id, i);
    }
  }
  assert.deepEqual(again, []);
  const byCat = (t: number) => { const cs = Object.keys(cats).filter((c) => tierOf(c) === t); return cs.reduce((n, c) => n + cats[c], 0) / cs.length; };
  assert.ok(byCat(1) > byCat(2) && byCat(2) > byCat(3) && byCat(3) > byCat(0), `rounds per category by tier: ${[1, 2, 3, 0].map(byCat)}`);
  assert.ok(per[1] / 425 > 1, `tier 1 averages ${(per[1] / 425).toFixed(2)} rounds a match`);
});

test("everyone gets the same match while the bank stays the same, whatever days they skipped or caught up on", () => {
  const every: Dives = {}, now: Dives = {};
  let k = "2026-12-25";
  for (let i = 0; i < 120; i++, k = addDays(k, 1)) {
    const ids = diveFor(k).map((p) => p.id);
    assert.deepEqual(freshDive(k, every).map((p) => p.id), ids, k);
    assert.deepEqual(freshDive(k, now).map((p) => p.id), ids, k);
    every[k] = { ids, outcomes: [], playedOn: k };
    if (i % 3) now[k] = { ids, outcomes: [], playedOn: addDays(k, i % 5) }; // skips days, plays others late
  }
});

test("the James test: common names and words never get autocorrected into answers", () => {
  // Krillion's "James method": type "James" everywhere and let autocorrect turn it into Deep Cuts. Here a common word
  // only counts when it IS a listed name ("Jordan" the country), or a famous entry's short form (Final Blow at most).
  const bad = PLAYABLE.flatMap(jamesFailures);
  assert.deepEqual(bad, [], `${bad.length} James-test failures:\n${bad.join("\n")}`);
  // Hand answers and their aliases are deliberate ("Michael" = Michael Scott on the Office prompt); only count words a
  // generated list accepts. Real characters called just "Gary" or "Bob" do count since 17 Dec 2026 (James: never reject a
  // real niche answer), but typed exactly and only as a Final Blow, so the cap is on hits that pay more than that.
  // Check new hits are real before raising it. "Name a video game" lists every Steam game, and "Chair", "Banana" and
  // "Karen" really are games: exact titles there don't count.
  const everyTitle = (p: Prompt, w: string, m?: string) => p.alsoValid === "VIDEO_GAMES" && !!m && key(w) === key(m);
  const fromLists = PLAYABLE.flatMap((p) => JAMES.words.filter((w) => { const j = judge(p, w); return j.points > 30 && j.how !== "exact" && j.how !== "alias" && !everyTitle(p, w, j.matched); }));
  // A rate, not a total, so it means the same as the bank grows (it was 200 for 675 prompts). 22 Dec 2026: all 13 new hits checked, all real names.
  assert.ok(fromLists.length < PLAYABLE.length * 0.3, `${fromLists.length} list hits on common words: lists are swallowing ordinary words`);
});

test("golden set: answers a fan would give score, junk and near-misses don't", () => {
  const golden = GOLDEN as unknown as Record<string, { accept?: string[]; ask?: string[]; reject?: string[] }>;
  // Junk every prompt must reject, on top of each prompt's own cases.
  const junk = ["", "   ", "<script>alert(1)</script>", "'; DROP TABLE prompts; --", "asdfghjkl", "qwertyuiop", "zxcvbnm",
    "lorem ipsum dolor", "xxxxxxxxxx", "?!?!", "a".repeat(500), "🏒🏒🏒", "undefined"]; // not "null" (KAY/O's ult is NULL/cmd) or "NaN" ("nan" is naan)
  const bad = PROMPTS.flatMap((p) => goldenFailures(p, { ...golden[p.id], reject: [...junk, ...(golden[p.id]?.reject ?? [])] }));
  assert.deepEqual(bad, [], `${bad.length} golden failures:\n${bad.join("\n")}`);
});

test("speed: judging stays well under a frame, even on the biggest lists", () => {
  const slow: string[] = [];
  for (const p of PLAYABLE) {
    judge(p, "warm up"); // builds the index once
    let ms = Infinity; // best of 3: a busy machine shouldn't fail the build
    for (let n = 0; n < 3; n++) {
      const t = performance.now();
      for (const w of ["zqxv nonsense", "a", "Wayne Gretzky", "the the the"]) judge(p, w);
      ms = Math.min(ms, (performance.now() - t) / 4);
    }
    if (ms > 2) slow.push(`${p.id}: ${ms.toFixed(2)} ms per answer`); // a phone is ~10x slower: 2 ms here ≈ 20 ms there
  }
  assert.deepEqual(slow, []);
  // Building a prompt's index must stay linear: a rescan per title once froze "Name a video game" (225k names) for a minute.
  const big = get("tv-show");
  const t = performance.now();
  index({ ...big });
  assert.ok(performance.now() - t < 10_000, "building the TV show index took over 10 s: something in index() is quadratic");
});

test("guardrails: typos need the first letter, word-by-word budgets and a unique winner; a fixed typo keeps its full tier", () => {
  const lol = get("lol-champion");
  assert.equal(judge(lol, "Karen").tier, "miss"); // old engine: Garen (Krillion's James method)
  assert.equal(judge(lol, "Ralph").tier, "miss"); // old engine: Malphite
  assert.equal(judge(lol, "garden").tier, "miss");
  assert.equal(judge(lol, "Heimerdinher").matched, "Heimerdinger"); // a real typo still counts
  const corrected = judge(get("dnd-class"), "artficer"); // the Play of the Game, one letter off a 9-letter name: full points
  assert.equal(corrected.tier, "one-in-a-krillion");
  assert.equal(judge(get("dnd-class"), "artficer", { canRetry: true }).retry, undefined);
  const typo = judge(get("avatar-character"), "Princess Azulla"); // a typo after a title, no cap (James, 2026-12-18)
  assert.equal(typo.matched, "Azula");
  assert.equal(typo.tier, judge(get("avatar-character"), "Azula").tier);
  // One everyday word that is a well-known game's bare title ("The Order: 1886") counts like the whole title.
  assert.equal(judge(get("video-game"), "order").points, judge(get("video-game"), "The Order: 1886").points);
  // One word typed as two follows the same rules as the whole word: a unique name counts, one in two names asks "Which one?".
  const split: Prompt = { ...get("lol-champion"), alsoValid: undefined, listAliases: undefined,
    answers: [{ text: "Watchtower North", tier: "rare", points: 60 }, { text: "Stoneforge East", tier: "rare", points: 60 }] };
  assert.equal(judge(split, "Watch Tower").matched, "Watchtower North");
  const two: Prompt = { ...split, answers: [...split.answers, { text: "Watchtower South", tier: "rare", points: 60 }] };
  assert.equal(judge(two, "Watch Tower", { canRetry: true }).retry, true);
}); 

test("the prompt editor's writer keeps every field, comment and line it wasn't asked to change", () => {
  const lines = readFileSync(new URL("../data/prompts.ts", import.meta.url), "utf8").split("\n");
  const bad: string[] = [];
  for (const p of PROMPTS) {
    const [s, e] = findBlock(lines, p.id) ?? assert.fail(`no block for ${p.id}`);
    const old = lines.slice(s, e + 1);
    if (render(p, old, p, p.alsoValid).join("\n") !== old.join("\n")) bad.push(`${p.id}: saving without a change rewrites it`);
    // Written from scratch (scripts/merge.mjs adding a draft), it must read back as the same prompt.
    const back = new Function(`return [${render(p, null, null, p.alsoValid).join("\n")}][0]`)();
    if (!isDeepStrictEqual(back, { ...p })) bad.push(`${p.id}: a field is lost when it's written from scratch`);
  }
  assert.deepEqual(bad, []);
});

test("words every JavaScript object knows are just words", () => {
  assert.equal(judge(get("hsbg-mech"), "Super Constructor").matched, "Super Constructor");
  assert.equal(key("the second constructor"), "2ndconstructor"); // was "2ndfunctionobject…"
});

test("a pack switched off under its old name stays off", () => {
  const store: Record<string, string> = { "mattillion:off-packs": JSON.stringify(["🏒 Sports", "🎵 Music", "🎤 K-pop", "🃏 Hearthstone & Battlegrounds"]) };
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store[k] ?? null } });
  try {
    assert.deepEqual(offPacks(), ["🏆 Sports", "🏎️ F1", "🎸 Music", "🎤 K-pop", "🃏 Hearthstone"]);
    assert.ok(offPacks().every((n) => PACKS.some(([p]) => p === n)));
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("ranks and share text", () => {
  const bands: [number, string][] = [
    [0, "Bronze"], [150, "Bronze"], [151, "Gold"], [250, "Gold"], [251, "Diamond"],
    [350, "Diamond"], [351, "Top 500"], [449, "Top 500"], [450, "Lijiang Legend"], [700, "Lijiang Legend"],
  ];
  for (const [pts, title] of bands) assert.equal(rankFor(pts).title, title, String(pts));
  const p = get("dnd-class");
  const os = ["wizard", "", "artificer", "monk", "bard", "", "sorcerer"].map((s) => judge(p, s));
  assert.equal(shareText("Match #12", os), "🗞️ Lijillion · Match #12\nOne Play of the Game takes the climber to the Control Center\n🔫💨🎆🎯⚔️💨🎯\n260 points · Diamond");
  assert.equal(shareText("Match #12", os, "icons"), "Lijillion · Match #12\n🔫💨🎆🎯⚔️💨🎯\n260 points · Diamond · up to the Control Center");
  assert.equal(shareText("Match #12", os, "tally"), "Lijillion · Match #12\n🏯 260 points · Diamond\n🎆 1  🎯 2  ⚔️ 1  🔫 1  💨 2");
  // The copied result names no answer: only what the player reached, and nothing they typed.
  for (const style of ["paper", "icons", "tally"] as const) for (const a of ["wizard", "artificer", "monk", "bard", "sorcerer"]) assert.ok(!shareText("Match #12", os, style).toLowerCase().includes(a), `${style}: ${a}`);
  assert.equal(plainHeadline(os.map((o) => ({ ...o, tier: "miss" as const, points: 0 }))), "Quiet night on the tower");
});

/** Prompts that ask for real people. */
const PEOPLE = PLAYABLE.filter((p) => p.names === "people");

test("how it was typed never changes the points: a last name, a nickname and a typo pay what the full name pays", () => {
  // James, 2026-12-29: "We are NOT changing the number of points awarded for getting autocorrected". A cut would need its own cheaper copy of an answer.
  const cheap: string[] = [];
  for (const p of PLAYABLE) {
    const full = new Set([...p.answers, ...validAnswers(p)]);
    for (const e of index(p).exact.values()) if (!full.has(e.a) || e.a.points !== TIERS[e.a.tier].points) cheap.push(`[${p.id}] "${e.s}" isn't worth the same as ${e.a.text}`);
  }
  assert.deepEqual(cheap, []);
  for (const [id, short, full] of [["sens-player", "Alfredsson", "Daniel Alfredsson"], ["nhl-player-ever", "Ovechkin", "Alex Ovechkin"], ["dnd-class", "artficer", "Artificer"], ["ww2-plane", "Betty", "Mitsubishi G4M"]])
    assert.equal(judge(get(id), short).points, judge(get(id), full).points, `${id}: ${short}`);
  // One man under two spellings used to be on the list twice, and the spelling decided what he paid (SAME in scripts/lib.mjs).
  for (const [id, a, b] of [["raptors-player", "Jakob Pöltl", "Jakob Poeltl"], ["sens-player", "Václav Prospal", "Vinny Prospal"], ["capitals-player", "Olie Kolzig", "Olaf Kölzig"], ["nhl-player-ever", "Alex Kovalev", "Alexei Kovalev"],
    ["dnd-monster", "Goblin", "Goblins"], ["dnd-monster", "Mummy", "Mummies"], ["chess-opening", "Philidor Defense", "Philidor Defence"]]) {
    const [x, y] = [a, b].map((n) => judge(get(id), n, { canRetry: true }));
    assert.ok(x.points && x.points === y.points && x.matched === y.matched, `${id}: ${a} ${x.points}, ${b} ${y.points}`);
  }
  // Stars who only just arrived are nobody's deep cut: a team's list goes by games played for that team.
  for (const [id, who] of [["panthers-player", "Brady Tkachuk"], ["leafs-player", "Sergei Bobrovsky"], ["devils-player", "Connor Hellebuyck"], ["jays-player", "Dylan Cease"]]) assert.equal(judge(get(id), who).points, 30, who);
});

test("a last name anybody would guess never scores alone, on any prompt that asks for a person", () => {
  // James: "You should not be able to get free points or a free answer in Nerf This simply by guessing random last names like Smith, Cane, Bishop, etc."
  const words = [...GENERIC.names.split(" "), ...GENERIC.lasts.split(" "), "cane", "bishop", "stone", "price", "king", "love", "sale", "judge"], paid: string[] = [];
  for (const p of PEOPLE) {
    const alone = new Set(p.alone?.map(key));
    for (const w of words) {
      const o = judge(p, w, { canRetry: true });
      if (o.points && !alone.has(key(w)) && key(o.matched!) !== key(w)) paid.push(`[${p.id}] ${w} → ${o.matched}`); // Drake is all there is to Drake
    }
  }
  assert.deepEqual(paid, []);
  // Characters: the James method.
  for (const p of PLAYABLE.filter((x) => x.names)) for (const w of ["James", "Smith", "Johnson", "john", "bonos", "Sonos bonos"]) if (p.id !== "spongebob-character" || w !== "bonos") assert.equal(judge(p, w).points, 0, `${p.id}: ${w}`);
  // It says the same whether or not the list has one, so nobody finds out by trying: no Cane ever won a Hart, a Smith played for Ottawa.
  const say = (id: string, w: string) => { const o = judge(get(id), w, { canRetry: true }); assert.ok(o.retry && !o.points && !o.matched); return o.message; };
  assert.equal(say("sens-player", "Smith"), say("hart-winner", "Smith"));
  assert.equal(say("sens-player", "Smith"), "“Smith” is too common on its own. First and last name, please.");
  assert.equal(say("nhl-player-ever", "Smiht"), say("nhl-player-ever", "Smith")); // autocorrect never adds a Doug
  assert.equal(judge(get("nhl-player-ever"), "Smiht", { canRetry: true }).fixed, "Smith");
  assert.ok(judge(get("nhl-player-ever"), "Doug Smith").points > 0);
  // ...and the full name it asks for does count, also when the list only has it as another name of the short one ("May" is Hirokawa Mao).
  for (const [short, full] of [["May", "Hirokawa Mao"], ["Via", "Kim Via"], ["Kelly", "Lin Kelly"]]) {
    assert.ok(judge(get("kpop-idol"), short, { canRetry: true }).retry && judge(get("kpop-idol"), full).points > 0, full);
    assert.equal(judge(get("kpop-idol"), full).matched, short);
  }
});

test("a common first name never scores alone for a real person", () => {
  // James: "this applies to first names too. You cant just spam Mike, Doug, Brady, Nathan, Kevin, Kyle, etc. and get autocorrected into last names."
  const HIS = ["Mike", "Doug", "Brady", "Nathan", "Kevin", "Kyle"];
  // ...and what Wikipedia lists as nicknames: "Doug" for Wayne Gretzky, "Kevin" for Jyrki Jokipakka. James: "How tf did Kevin become Jyrki".
  const NICKS = ["Wendy", "Gerald", "Darryl", "Larry", "Homer", "Johnny", "John", "Alfredo", "Rex", "Jimmy", "Eddie", "Archie", "Douglas", "Gary", "Henry", "Curtis"], rare = GENERIC.firsts.split(" ");
  const real = [...PEOPLE, ...PLAYABLE.filter((p) => p.names === "drivers")], paid: string[] = [];
  assert.ok(real.some((p) => p.id === "f1-driver") && real.some((p) => p.id === "panthers-player"));
  for (const p of real) for (const w of [...HIS, ...NICKS, "Max", "Lewis", "Vince"]) { const o = judge(p, w, { canRetry: true }); if (o.points || (p.names === "people" && !o.retry) || /[A-Z].* [A-Z]/.test(o.fixed ?? "")) paid.push(`[${p.id}] ${w} → ${o.matched ?? o.message}`); }
  assert.deepEqual(paid, []);
  // The rarer ones ("Braden", "Antti") only where somebody goes by it, written by hand ("Kobe", "Teemu"), or where it's a last name.
  const others: string[] = [];
  for (const p of PEOPLE) {
    const ok = new Set([...p.answers.flatMap((a) => [a.text, ...(a.aliases ?? [])]), ...Object.keys(p.listAliases ?? {}), ...(p.alone ?? [])].map(key));
    for (const w of rare) { const o = judge(p, w, { canRetry: true }); if (o.points && !o.fixed && !ok.has(w) && !index(p).last.has(w) && key(o.matched!) !== w) others.push(`[${p.id}] ${w} → ${o.matched}`); }
  }
  assert.deepEqual(others, []);
  const at = (id: string, s: string) => judge(get(id), s, { canRetry: true });
  // The same words whether or not somebody here has it, and the full name does count, misspelled or not.
  assert.equal(at("panthers-player", "Brady").message, "“Brady” is too common on its own. First and last name, please.");
  assert.equal(at("hart-winner", "Brady").message, at("panthers-player", "Brady").message);
  assert.equal(at("panthers-player", "Brady Tkachuk").points, 30);
  for (const s of ["Bradey Tkachuk", "Brady Tkachuck"]) assert.equal(at("panthers-player", s).fixed, "Brady Tkachuk");
  // One of a kind, or what everybody calls him.
  for (const [id, s, who] of [["nba-player", "LeBron", "LeBron James"], ["nba-player", "Kobe", "Kobe Bryant"], ["nba-player", "Giannis", "Giannis Antetokounmpo"], ["nhl-player-ever", "Sid", "Sidney Crosby"], ["nhl-player-ever", "Ovi", "Alex Ovechkin"], ["nhl-player-ever", "Gretz", "Wayne Gretzky"], ["jays-player", "Doc", "Roy Halladay"], ["mlb-mvp", "A-Rod", "Alex Rodriguez"], ["f1-driver", "Lando", "Lando Norris"], ["f1-driver", "Russell", "George Russell"], ["f1-champion", "Hunt", "James Hunt"]])
    assert.equal(at(id, s).matched, who, s);
  assert.equal(at("f1-driver", "Alonzo").matched, "Fernando Alonso"); // a last name misspelled, not a first name
  // Characters: the ones people know by it, at their normal points, and nobody from a copied list.
  for (const [id, who] of [["stranger-things-character", "Mike Wheeler"], ["breaking-bad-character", "Mike Ehrmantraut"], ["friends-character", "Mike Hannigan"]]) assert.ok(at(id, "Mike").matched === who && at(id, "Mike").points === at(id, who).points, id);
  for (const id of ["simpsons-character", "family-guy-character", "south-park-character", "spongebob-character", "marvel-character"]) assert.equal(at(id, "Mike").points, 0, id);
});

test("a last name only one person has counts alone, one that several have is the lowest-scoring of them, and a second Enter takes it", () => {
  const nhl = get("nhl-player-ever"), at = (id: string, s: string, o = {}) => judge(get(id), s, { canRetry: true, ...o });
  for (const [id, s, full] of [["nhl-player-ever", "Ovechkin", "Alex Ovechkin"], ["mlb-mvp", "Ohtani", "Shohei Ohtani"], ["nba-player", "Doncic", "Luka Dončić"], ["nfl-qb", "Mahomes", "Patrick Mahomes"]]) {
    const o = at(id, s);
    assert.ok(o.matched === full && o.points && !o.fixed && !o.retry, `${s}: ${JSON.stringify(o)}`);
  }
  // Misspelled: the box gets the full name, so they see who they're getting.
  assert.equal(at("nhl-player-ever", "Ovechkni").fixed, "Alex Ovechkin");
  assert.equal(at("nhl-player-ever", "Mathew Tkachuck").fixed, "Matthew Tkachuk");
  // Shared: Matthew on the Panthers (10 points, Brady is 30).
  for (const s of ["Tkachuk", "Tkachuck"]) {
    const o = at("panthers-player", s);
    assert.deepEqual([o.fixed, o.asked, o.points, o.retry], ["Matthew Tkachuk", "Tkachuk", 10, undefined]);
    assert.equal(o.fixed!.slice(0, loose(o)), "Matthew"); // selected: typing goes over it
  }
  const first = at("nhl-player-ever", "Tkachuk"); // all three pay the same there: the best known
  assert.equal(first.fixed, "Matthew Tkachuk");
  assert.equal(judge(nhl, "Tkachuk").points, first.points); // at the buzzer it counts
  // What goes in the box is the answer itself: sending it takes exactly that one, with nothing left to fix.
  const wrong: string[] = [];
  for (const p of PLAYABLE.filter((x) => x.names === "people" || x.names === "cast"))
    for (const e of index(p).exact.values()) {
      if (!e.who || e.who.length < 2) continue;
      const o = judge(p, e.s, { canRetry: true }), again = judge(p, o.fixed ?? "", { canRetry: true });
      if (!e.who.every((a) => !a.points || a.points >= o.points)) wrong.push(`[${p.id}] ${e.s} → ${o.matched} isn't the lowest-scoring one`);
      if (o.points && (again.matched !== o.matched || again.fixed || again.retry)) wrong.push(`[${p.id}] ${e.s} → ${o.fixed} → ${again.matched}`);
    }
  assert.deepEqual(wrong, []);
});

test("autocorrect: nothing is scored before the second Enter, and that one takes what's in the box", () => {
  const wrong: string[] = [];
  let tried = 0;
  for (const p of PLAYABLE)
    for (const a of validAnswers(p).slice(0, 12)) {
      const t = a.text.replace(/(\p{L})(\p{L})(?=\P{L}*$)/u, "$2$1"); // the last two letters the wrong way round
      const o = judge(p, t, { canRetry: true });
      if (!o.points || !o.fixed) continue;
      tried++;
      const again = judge(p, o.fixed, { canRetry: true });
      if (again.matched !== o.matched || again.points !== o.points || again.fixed) wrong.push(`[${p.id}] ${t} → ${o.fixed} → ${again.matched ?? again.message}`);
    }
  assert.deepEqual(wrong, []);
  assert.ok(tried > 2000, `only ${tried} typos got fixed`);
  // As near to two names: the lowest-scoring one (James), whatever the list's order.
  const near: Prompt = { ...get("lol-champion"), alsoValid: undefined, listAliases: undefined, answers: [{ text: "Marlon", tier: "deep-cut", points: 85 }, { text: "Merlin", tier: "rare", points: 60 }, { text: "Marlin", tier: "schooler", points: 30 }] };
  assert.equal(judge(near, "Marln").fixed, "Marlin");
  // The same misspelling again: that wasn't it, so it's judged as it's typed.
  assert.equal(judge(get("lol-champion"), "Heimerdinher", { asTyped: true }).points, 0);
  // A short nonsense word is nobody's typo.
  for (const w of ["bonos", "blarg", "zonko", "sonos"]) for (const p of PEOPLE) assert.equal(judge(p, w).points, 0, `${p.id}: ${w}`);
});

test("daily dives are fixed per date; streaks need same-day plays", () => {
  const a = diveFor("2027-03-14").map((p) => p.id);
  assert.deepEqual(a, diveFor("2027-03-14").map((p) => p.id));
  assert.equal(new Set(a).size, 7);
  assert.notDeepEqual(a, diveFor("2027-03-15").map((p) => p.id));
  for (const [date, list] of Object.entries(DAILY_DIVES)) assert.deepEqual(diveFor(date).map((p) => p.id), list);
  assert.equal(new Set(pickSeven(Math.random).map((p) => p.id)).size, 7);
  // Category packs: Games only deals 7 games prompts; switching every pack off falls back to everything.
  const onlyGames = packPool([...PACKS.slice(1).map(([n]) => n), OTHER_PACK]);
  assert.ok(onlyGames.length > 7 && onlyGames.every((p) => PACKS[0][1].includes(p.category)));
  assert.equal(new Set(pickSeven(Math.random, onlyGames).map((p) => p.id)).size, 7);
  assert.equal(packPool([...PACKS.map(([n]) => n), OTHER_PACK]).length, 0);
  // Practice: ten matches in a row never repeat a prompt; a pack too small for that still deals a full match.
  const played: string[] = [];
  for (let i = 0; i < 10; i++) played.push(...pickSeven(Math.random, packPool([]), played).map((p) => p.id));
  assert.equal(new Set(played).size, 70);
  const tiny = PLAYABLE.slice(0, 8), last = tiny.slice(0, 7).map((p) => p.id);
  assert.equal(new Set(pickSeven(Math.random, tiny, last).map((p) => p.id)).size, 7);
  assert.deepEqual(unplayed(tiny, last).map((p) => p.id), [tiny[0], tiny[1], tiny[2], tiny[7]].map((p) => p.id)); // half stay in, the oldest first

  const rec = (playedOn: string, n = 7) => ({ ids: Array(7).fill("x"), outcomes: Array(n).fill({}), playedOn });
  const dives: Dives = { "2027-01-03": rec("2027-01-03"), "2027-01-02": rec("2027-01-02"), "2027-01-01": rec("2027-01-05") };
  assert.equal(streak(dives, "2027-01-03"), 2);
  assert.equal(streak(dives, "2027-01-04"), 2); // haven't played today yet: streak survives
  assert.equal(streak(dives, "2027-01-05"), 0);
  assert.ok(isComplete(dives["2027-01-03"]));
  assert.ok(!isComplete(rec("2027-01-06", 3))); // half-finished dive resumes instead of replaying
});

test("career profile: career stats", () => {
  const o = (tier: Tier, points: number, matched?: string) => ({ id: "sens-captain", input: matched ?? "x", tier, points, matched, message: "" });
  const game = (playedOn: string, outs: ReturnType<typeof o>[]) => ({ ids: Array(outs.length).fill("sens-captain"), outcomes: outs, playedOn });
  const dives: Dives = {
    "2027-01-01": game("2027-01-01", [o("plankton", 10), o("rare", 60)]),
    "2027-01-02": game("2027-01-02", [o("one-in-a-krillion", 100, "Gord Dineen"), o("miss", 0)]),
    "2027-01-03": game("2027-01-09", [o("schooler", 30), o("schooler", 30)]), // played late: not part of a streak
    "2027-01-04": { ids: ["a", "b"], outcomes: [o("rare", 60)], playedOn: "2027-01-04" }, // unfinished: ignored
  };
  const s = careerStats(dives, "2027-01-10");
  assert.equal(s.played, 3);
  assert.equal(s.average, 77); // (70 + 100 + 60) / 3
  assert.deepEqual(s.best, { k: "2027-01-02", points: 100 });
  assert.equal(s.bestStreak, 2);
  assert.equal(s.tiers.schooler, 2);
  assert.deepEqual(s.michigans, [{ k: "2027-01-02", id: "sens-captain", answer: "Gord Dineen" }]);
});

test("a dive never repeats a prompt he played in the last 60 days, even after the bank changes", () => {
  const k = "2027-01-20";
  const before = diveFor(k).map((p) => p.id), played = before.slice(0, 4); // as if a reshuffle had dealt these to him last week
  const dives: Dives = { "2027-01-13": { ids: played, outcomes: [], playedOn: "2027-01-13" } };
  const fresh = freshDive(k, dives).map((p) => p.id);
  assert.equal(new Set(fresh).size, 7);
  assert.deepEqual(fresh.filter((id) => played.includes(id)), []);
  assert.deepEqual(fresh.slice(4), diveFor(k).slice(4).map((p) => p.id)); // only the repeats change
  assert.deepEqual(fresh, freshDive(k, dives).map((p) => p.id)); // same history, same dive
  assert.deepEqual(freshDive(k, {}).map((p) => p.id), before); // a swap for one player never leaks into the deal
});


test("the veil hides letters and digits, and comes off exactly", () => {
  const s = JSON.stringify(PROMPTS);
  assert.equal(unveil(unveil(s)), s);
  assert.equal(unveil("Max 33 é 🏮"), "Znk 88 é 🏮");
});

test("a save from the live version (Dec 2026) still reads: streak and career", () => {
  const dives: Dives = JSON.parse(JSON.parse(readFileSync(new URL("../../scripts/qa-save.json", import.meta.url), "utf8"))["mattillion:dives"]);
  assert.equal(streak(dives, "2026-12-23"), 2);
  assert.equal(careerStats(dives, "2026-12-23").played, 2);
});

test("a big list doesn't hand out Team Wipes: unranked names are Headshots at most, ranked ones only past the known half", () => {
  assert.equal(judge(get("esports-org"), "Taipei Berserkers").tier, "rare"); // an A-Z dump
  assert.equal(judge(get("dnd-spell"), "Zuth").tier, "rare");
  assert.equal(judge(get("f1-podium-no-win"), "Dorino Serafini").tier, "deep-cut"); // best known first: he's near the end
  for (const p of PLAYABLE) {
    const list = p.alsoValid && getList(p.alsoValid), v = list ? validAnswers(p) : [];
    if (!list || p.id === "lol-champion" || v.length <= 120 || v.length > 5000 || list.exact) continue;
    const wipes = v.filter((a) => a.tier === "deep-cut").length / v.length;
    assert.ok(wipes <= 0.7, `${p.id}: ${Math.round(wipes * 100)}% Team Wipes`);
  }
});

test("small words don't matter in phrase answers, but one real word alone isn't a phrase", () => {
  const p = PROMPTS.find((x) => x.id === "ren-moment")!;
  for (const g of ["attacked a vending machine", "Ren's pants fell down", "fell out of the tree", "he milked the cow"]) {
    const m = match(p, g.replace("Ren's", "his"));
    assert.equal(m.kind, "hit", g);
  }
  assert.equal(match(p, "his the").kind, "none");
});

test("a guess is one clean row, whatever someone types", () => {
  assert.equal(feedbackRow("ab12", "", " more | F1\nplease "), "ab12 | - | more F1 please");
  assert.equal(guessRow("ab12", "Match #1", "3/7", "Name an F1 team", " fer|rari\n ", { tier: "plankton", points: 10, matched: "Ferrari" }), "ab12 | Match #1 | 3/7 | Name an F1 team | fer rari | 10 | Ferrari");
  assert.equal(guessRow("ab12", "Practice", "1/7", "Q", "zzz", { tier: "miss", points: 0 }), "ab12 | Practice | 1/7 | Q | zzz | whiff | -");
});

test("the editor's old test cases follow James's edits, and only those", () => {
  const p = { id: "t", category: "Games", prompt: "?", answers: [
    { text: "Halo", tier: "plankton", points: 10 }, { text: "Fortnite", tier: "miss", points: 0 }, { text: "Asa", tier: "rare", points: 60 } ] } as Prompt;
  const { cases, moved } = sync(p, { accept: ["halo", "fortnite", "Catan", "Tetris"], reject: ["Asa", "table"] }, ["Halo", "Catan"]);
  assert.deepEqual(cases, { accept: ["halo", "Tetris", "Asa"], reject: ["fortnite", "table"] }); // Tetris was never his answer: still a failure to look at
  assert.deepEqual(moved, ["fortnite", "Catan", "Asa"]);
});

test("Nerf This!: Krillion's Puffer Party rules, a whole match", () => {
  const r = newRoom("KRLP", "a"), f = newFuse(), p = get("f1-driver"), names = ["Lewis Hamilton", "Max Verstappen", "Fernando Alonso", "Charles Leclerc", "Lando Norris", "Carlos Sainz", "George Russell", "Oscar Piastri"];
  const say = (id: string, text: string, now: number) => answer(r, f, id, r.turn, judge(p, text), now);
  const hi = (now: number) => r.seats.forEach((s) => (s.seen = now));
  const show = () => { f.deal = false; ask(r, p); Object.assign(r.q!, { need: 8, slip: true }); f.ready = true; }; // what the host's browser does (8 answers, and somebody has guessed wrong)
  start(r, f, 0);
  assert.equal(r.phase, "lobby", "nobody plays alone");
  for (const id of ["a", "b", "c"]) join(r, id, id.toUpperCase(), "x", 0);
  start(r, f, 0, () => 0);
  assert.deepEqual([r.phase, r.holder, f.deal, r.seats[0].lives], ["countdown", "a", true, 2]);
  show();
  assert.ok(!tick(r, f, 2999) && tick(r, f, 3000));
  say("a", names[0], 3500);
  assert.deepEqual([r.phase, r.said.length, r.startsAt], ["read", 0, 8000], "5 s to read, nobody can answer yet");
  assert.ok(!tick(r, f, 7999) && tick(r, f, 8000, () => 0.5)); // a 25 s fuse
  assert.deepEqual([r.phase, f.ends], ["round", 33_000]);
  f.ends = 23_000;
  say("b", names[0], 4000);
  assert.equal(r.said.length, 0, "only the one with the bomb is heard");
  say("a", "zzqx", 4000);
  assert.deepEqual([r.events.at(-1)!.kind, r.holder, r.seats[0].lives], ["miss", "a", 2], "a wrong answer only costs time");
  say("a", names[0], 5000);
  assert.deepEqual([r.holder, f.ends], ["b", 23_000], "the fuse burns on");
  say("b", names[0], 6000);
  assert.deepEqual([r.events.at(-1)!.kind, r.holder], ["repeat", "b"]);
  say("b", names[1], 22_000);
  assert.deepEqual([r.holder, f.ends], ["c", 30_000], "at least 8 s for the next one");
  const old = r.turn - 1;
  answer(r, f, "c", old, judge(p, names[2]), 22_500);
  assert.equal(r.holder, "c", "an answer to an older turn is ignored");
  hi(30_000);
  assert.ok(!tick(r, f, 29_999) && tick(r, f, 30_000));
  assert.deepEqual([r.seats[2].lives, r.phase, r.holder, f.deal], [1, "swap", "a", false], "boom: a life, and the prompt stays for the next player");
  assert.ok(!tick(r, f, 32_999) && tick(r, f, 33_000, () => 0));
  assert.deepEqual([r.phase, r.asked.length, r.said.length, f.ends], ["round", 1, 2, 53_000], "straight on: they've read it, and a new fuse");
  say("a", names[2], 34_000);
  say("b", names[3], 35_000);
  assert.deepEqual([r.phase, r.events.at(-1)!.kind, r.holder, f.deal], ["swap", "fresh", "c", true], "back at the one who lost a life on it: a new prompt");
  show();
  hi(38_000);
  assert.ok(!tick(r, f, 37_999) && tick(r, f, 38_000));
  assert.equal(r.phase, "read");
  assert.ok(tick(r, f, 43_000));
  assert.deepEqual([r.said.length, f.ends, r.asked.length], [0, 61_000, 2]);
  r.seats[0].meter = 595;
  let now = 44_000;
  for (const n of names) { say(r.holder, n, now); hi(now += 1000); }
  assert.equal(r.seats[0].lives, 3, "600 points are a life");
  assert.deepEqual([r.phase, r.events.at(-1)!.kind], ["swap", "cleared"], "8 answers clear the question");
  const left = f.left!;
  show();
  tick(r, f, 54_000);
  hi(59_000);
  tick(r, f, 59_000);
  assert.equal(f.ends, 59_000 + left, "and the fuse carries over, stopped while everyone reads");
  assert.ok(leave(r, f, "b", 60_000));
  hi(60_000);
  r.holder = "c";
  assert.ok(tick(r, f, f.ends));
  assert.deepEqual([r.phase, r.seats.map((s) => s.place)], ["over", [1, 3, 2]]);
  join(r, "d", "D", "x", 70_000);
  hi(70_000);
  start(r, f, 70_000, () => 0);
  assert.ok(r.seats.every((s) => s.alive && s.lives === 2 && !s.score) && r.seats.length === 4, "play again: everyone's back in");
});

test("Nerf This!: wrong guesses never change the prompt; two lost lives do", () => {
  const r = newRoom("KRLP", "a"), f = newFuse(), p = get("f1-driver");
  for (const id of ["a", "b", "c"]) join(r, id, id, "x", 0);
  start(r, f, 0, () => 0);
  ask(r, p);
  Object.assign(r, { phase: "round" });
  Object.assign(f, { ends: 20_000, deal: false });
  const say = (id: string, text: string) => answer(r, f, id, r.turn, judge(p, text), 5000);
  for (const w of ["zzqx", "zzqy", "zzqz", "Lewis Hamilton"]) say("a", w);
  say("b", "Lando Norris"); say("c", "Oscar Piastri");
  assert.deepEqual([r.phase, r.holder, r.q!.got], ["round", "a", 3], "wrong, then right: the same prompt when it's back");
  const hi = (at: number) => r.seats.forEach((s) => (s.seen = at));
  hi(20_000); tick(r, f, 20_000);
  hi(23_000); tick(r, f, 23_000, () => 0);
  assert.deepEqual([r.phase, r.holder, r.asked.length], ["round", "b", 1], "a lost a life, b gets the same one");
  hi(43_000);
  assert.ok(!tick(r, f, 43_999, () => 0, 1000), "b isn't the host: a second for the answer to get here");
  tick(r, f, 44_000, () => 0, 1000);
  assert.deepEqual([r.phase, r.holder, f.deal, r.seats.map((s) => s.lives)], ["swap", "c", true, [1, 1, 2]], "two lost a life on it: a new prompt");
});

test("Nerf This!: a question goes round and round, but never asks for more than it has", () => {
  const need = (id: string, players: number) => {
    const r = newRoom("KRLP", "0");
    for (let i = 0; i < players; i++) join(r, `${i}`, `${i}`, "x", 0);
    start(r, newFuse(), 0);
    ask(r, get(id));
    return r.q!.need;
  };
  assert.deepEqual([need("f1-driver", 2), need("lol-champion", 8), need("f1-driver", 8), need("apex-recon", 8)], [20, 32, 29, 4]);
});

test("Nerf This!: with no wrong guess at all, a prompt goes on past its limit (Matt's idea)", () => {
  const p = get("f1-driver"), names = p.answers.filter((a) => a.tier !== "miss").map((a) => a.text);
  const play = () => {
    const r = newRoom("KRLP", "a"), f = newFuse();
    for (const id of ["a", "b"]) join(r, id, id, "x", 0);
    start(r, f, 0, () => 0);
    ask(r, p);
    Object.assign(r, { phase: "round" });
    Object.assign(r.q!, { need: 3 });
    Object.assign(f, { ends: 20_000, deal: false });
    return { r, f, say: (text: string) => answer(r, f, r.holder, r.turn, judge(p, text), 5000) };
  };
  const clean = play();
  for (const n of names.slice(0, 5)) clean.say(n);
  assert.deepEqual([clean.r.phase, clean.r.q!.got], ["round", 5], "3 was the limit");
  const who = clean.r.holder;
  clean.say("zzqx");
  assert.deepEqual([clean.r.phase, clean.r.events.at(-1)!.kind, clean.r.holder, clean.f.deal], ["swap", "cleared", who, true], "the first wrong guess ends the streak: a new prompt for the same player");
  const slip = play();
  for (const n of ["zzqx", ...names.slice(0, 3)]) slip.say(n);
  assert.deepEqual([slip.r.phase, slip.r.events.at(-1)!.kind], ["swap", "cleared"], "one wrong guess before that: the normal limit");
  const all = play();
  all.r.q!.all = 4;
  for (const n of names.slice(0, 4)) all.say(n);
  assert.deepEqual([all.r.phase, all.r.events.at(-1)!.kind], ["swap", "cleared"], "nothing left to say: a new prompt");
});

test("Nerf This!: someone who vanishes is out, and the newest host's room wins", () => {
  const r = newRoom("KRLP", "a"), f = newFuse();
  for (const id of ["a", "b", "c"]) join(r, id, id, "x", 0);
  start(r, f, 0, () => 0.5);
  assert.equal(r.holder, "b");
  r.seats[2].seen = 14_000;
  tick(r, f, 15_001);
  assert.deepEqual([r.holder, r.seats[1].alive, r.phase], ["c", false, "countdown"]);
  tick(r, f, 30_000);
  assert.deepEqual([r.phase, r.seats[0].place], ["over", 1]);
  const line = (seen: number[]) => ["a", "b", "c"].map((id) => heir({ ...r, host: "a", now: 20_000, seats: r.seats.map((s, i) => ({ ...s, seen: seen[i] })) }, id));
  assert.deepEqual(line([20_000, 19_000, 19_000]), [-1, 0, 1]);
  assert.deepEqual(line([20_000, 5000, 19_000]), [-1, 0, 0], "someone the host had stopped hearing still takes over if they're there; the others don't wait for them");
  const at = (term: number, host: string, v: number) => ({ ...r, term, host, v });
  assert.ok(newer(at(2, "b", 1), at(1, "a", 99)) && !newer(at(1, "a", 99), at(2, "b", 1)) && newer(at(1, "a", 3), at(1, "a", 2)));
  assert.notEqual(newer(at(2, "b", 1), at(2, "c", 1)), newer(at(2, "c", 1), at(2, "b", 1))); // two hosts at once: one gives way
});

test("Nerf This!: a right answer to the question before says so, and stays a miss", () => {
  const dungeon = get("destiny-dungeon"), crit = get("lol-crit-item");
  const o = late(judge(crit, "Duality"), dungeon, crit);
  assert.equal(o.tier, "miss");
  assert.match(o.message, /last question.*gives crit/);
  assert.doesNotMatch(late(judge(crit, "zzqx"), dungeon, crit).message, /last question/);
  assert.doesNotMatch(late(judge(crit, "Duality"), undefined, crit).message, /last question/);
  assert.notEqual(late(judge(crit, "Infinity Edge"), dungeon, crit).tier, "miss");
});

test("Nerf This!: one D.Va line at a time, with quiet in between, and the roasts only from the third wrong guess in a row", () => {
  assert.equal(wait(false, 0, -1e9), 0);
  for (const big of [true, false]) assert.notEqual(wait(big, 1000, 2000), 0, "never over a line that's playing");
  assert.equal(wait(true, 2000, 2000), GAP);
  assert.equal(wait(false, 2000 + BANTER_GAP - 1, 2000), undefined, "banter doesn't queue up");
  assert.equal(wait(false, 2000 + BANTER_GAP, 2000), 0);
  const ev = (seq: number, kind: Ev["kind"], who = "b") => ({ seq, kind, who, q: "x" });
  const r = { events: [ev(1, "miss"), ev(2, "pass"), ev(3, "miss"), ev(4, "repeat"), ev(5, "miss")] } as Room;
  assert.deepEqual(r.events.map((e) => whiffs(e, r)), [1, 0, 1, 2, 3]);
  assert.equal(lineFor(r.events[3], r, "a", 0.9), undefined);
  assert.ok(lineFor(r.events[3], r, "a", 0)!.lines.includes("nicetry"));
  assert.ok(lineFor(r.events[4], r, "a", 0.9)!.lines.includes("theyrecooked"));
  assert.equal(lineFor(r.events[4], r, "b", 0), undefined, "she never roasts you for your own guess");
  const up = { events: [{ ...ev(1, "pass"), points: 85 }, ev(2, "heart")] } as Room;
  assert.deepEqual(up.events.map((e) => lineFor(e, up, "b", 0)), [undefined, { lines: ["levelup"], big: true }], "a life beats the line for the answer that earned it");
});

test("relay packets survive being cut up or glued together", () => {
  const big = new Uint8Array(303).fill(7);
  big.set([0x30, 0xac, 0x02]); // a 300-byte body: a two-byte length
  const all = new Uint8Array([0x20, 2, 0, 0, ...big, 0xd0, 0]), got: number[][] = [];
  let rest = new Uint8Array();
  for (const b of all) rest = packets(new Uint8Array([...rest, b]), (type, body) => got.push([type, body.length]));
  assert.deepEqual([got, rest.length], [[[2, 2], [3, 300], [13, 0]], 0]);
});

test("the tower's zones sit where real matches reach, and each still shows its own part of the drawing", async () => {
  const { ZONES, TOP, zoneAt, height, barAt } = await import("./climb.ts");
  assert.deepEqual(ZONES.map((z) => z.at), [0, 80, 180, 300]);
  assert.equal(TOP, rankFor(TOP).min, "the top of the climb is the top rank");
  // a capture fires exactly when a round crosses a zone
  for (const [before, after, zone] of [[70, 80, 1], [79, 109, 1], [170, 180, 2], [255, 340, 3]] as const) assert.ok(zoneAt(after) === zone && zoneAt(before) === zone - 1, `capture from ${before} to ${after}`);
  assert.ok(zoneAt(79) === 0 && zoneAt(179) === 1 && zoneAt(299) === 2);
  // zones land on the heights the art was drawn for (old zones at 200, 420, 600 of 700)
  for (const [z, old] of [[80, 200], [180, 420], [300, 600]]) assert.ok(Math.abs(height(z) - old / 700) < 1e-9);
  assert.equal(height(0), 0);
  assert.equal(height(TOP), 1);
  assert.equal(height(9999), 1);
  for (let p = 1; p <= TOP; p++) assert.ok(height(p) > height(p - 1), `climbs at ${p}`);
  assert.ok(barAt(300) > 0.6 && barAt(300) < 0.7 && barAt(-5) === 0 && barAt(800) === 1);
});

// ── songs, albums and artists (works.ts, lists.ts, musicbrainz.ts) ───────────
const SONGS = ["Blinding Lights\tThe Weeknd\t5400", "Hello\tAdele\t4100", "Die With A Smile\tBruno Mars & Lady Gaga\t3300", "MONTERO (Call Me By Your Name)\tLil Nas X\t2100\tMONTERO|Call Me By Your Name", "Stand by Me\tBen E. King\t1500",
  ...Array.from({ length: 1500 }, (_, i) => `Zq${i} Filler\tNobody ${i}\t${900 - i * 0.4}`), "Hello\tLionel Richie\t298", "Home\tMichael Bublé\t296", "Uptown Funk\tMark Ronson\t295\t\t\t\tBruno Mars", "Switchblade\taespa\t260", "HUMBLE.\tKendrick Lamar\t251"];
registerList({ name: "TEST_SONGS", source: "made up", tiers: {}, say: "{s} Spotify streams", works: SONGS });
const song: Prompt = { id: "test-song", category: "Music", prompt: "Name a song", alsoValid: "TEST_SONGS", answers: [{ text: "Blinding Lights by The Weeknd", tier: "plankton", points: 10, note: "Of course." }] };

test("songs: a title counts as its most streamed song, and says whose it was", () => {
  const says = (w: string) => judge(song, w, { canRetry: true });
  for (const w of ["blinding lights", "Blinding Lights by The Weeknd", "the weeknd - blinding lights", "Blinding Lights, Weeknd", "blinding lights the weeknd"]) {
    assert.deepEqual([says(w).matched, says(w).points, says(w).fixed], ["Blinding Lights by The Weeknd", 10, undefined], w);
    assert.match(says(w).message, /5\.4 billion Spotify streams/);
  }
  for (const w of ["montero", "call me by your name", "Montero by lil nas x"]) assert.match(says(w).matched ?? "", /^MONTERO/, w);
  assert.equal(says("die with a smile by lady gaga").matched, says("die with a smile by bruno mars").matched); // either of them
  assert.equal(says("stand by me").matched, "Stand by Me by Ben E. King"); // a "by" of its own
  // Two songs called that, and they pay differently: whose goes in the box, and the second Enter takes it.
  const hello = says("hello");
  assert.deepEqual([hello.fixed, hello.retry], ["Hello by Adele", undefined]);
  assert.match(tipFor(hello), /Adele/);
  assert.deepEqual([says("Hello by Adele").fixed, says("Hello by Adele").points], [undefined, 30]);
  assert.equal(says("hello by lionel richie").matched, "Hello by Lionel Richie");
  assert.equal(says("hello by lionel").points, says("hello by lionel richie").points);
  // Typos go in the box first, at full points.
  assert.deepEqual([says("Blindng Lights").fixed, says("Blindng Lights").points], ["Blinding Lights by The Weeknd", 10]);
  assert.equal(says("Swichblade by aespa").fixed, "Switchblade by aespa");
});

test("songs: an everyday title nobody could place needs its artist, whether or not it's on the list", () => {
  const says = (w: string) => judge(song, w, { canRetry: true });
  for (const w of ["home", "Humble", "love", "pizza", "I love you", "Smith", "James"]) {
    assert.deepEqual([says(w).retry, says(w).points, judge(song, w).points], [true, 0, 0], w);
    assert.match(says(w).fixed ?? "", / by $/);
  }
  assert.equal(says("home by michael buble").matched, "Home by Michael Bublé");
  assert.equal(says("humble by kendrick").matched, "HUMBLE. by Kendrick Lamar");
  assert.match(says("hello by drake").message, /not by drake/i);
  assert.equal(says("uptown funk by bruno mars").matched, "Uptown Funk by Mark Ronson"); // a guest is enough
  assert.match(says("adele").message, /What's it called/);
  assert.equal(says("switchblade").matched, "Switchblade by aespa"); // no everyday word, and only one song
});

test("albums: a soundtrack counts without its composer, and a list can say how many titles people know", () => {
  const row = (t: string, by: string, more = "", s = "") => [t, by, "500", more, "", s].join("\t"), filler = Array.from({ length: 30 }, (_, i) => row(`Zq${i} Filler`, `Nobody ${i}`));
  registerList({ name: "TEST_ALBUMS", source: "made up", tiers: {}, famous: 10, works: [row("Low", "David Bowie"), ...filler, row("Frozen (Original Motion Picture Soundtrack)", "Various Artists", "Frozen", "s"), row("Halo 3 (Original Soundtrack)", "Halo", "Halo 3|Halo 3 Soundtrack", "s"), row("Home", "Michael Bublé"), row("The Dark Side of the Moon", "Pink Floyd")] });
  const says = (w: string) => judge({ id: "test-album", category: "Music", prompt: "Name an album", alsoValid: "TEST_ALBUMS", answers: [] }, w, { canRetry: true });
  for (const w of ["Frozen soundtrack", "frozen ost", "Frozen by Disney", "frozen (original motion picture soundtrack)"]) assert.match(says(w).matched ?? "", /^Frozen/, w);
  assert.match(says("frozen").message, /soundtrack/); // an everyday word: it asks, and says what would do
  assert.equal(says("low").matched, "Low by David Bowie"); // the best known here
  for (const w of ["home", "home soundtrack"]) assert.equal(says(w).points, 0, w); // too far down, and Bublé's isn't a film's
  assert.equal(says("dark side of the moon").matched, "The Dark Side of the Moon by Pink Floyd");
});

test("artists: one list, looked at six ways, and it says why somebody doesn't count", () => {
  registerList({ name: "TEST_ARTISTS", source: "made up", tiers: {}, artists: ["Taylor Swift\t99000\tF\tUS\t2006", "(((())))\t975", "Drake\t84000\tM\tCA\t2006\tAubrey Graham", "Sam Smith\t30000\tN\tGB\t2008", "Tate McRae\t29000\tF\tCA\t2017", "aespa\t9000\tGF\tKR\t2020", "KATSEYE\t8000\tGF\tUS\t2024", "Sombr\t7000\tM\tUS\t2021", "James\t1500\tGM\tGB\t1983", "Mystery Act\t600"] });
  const p = (view: string): Prompt => ({ id: `test-${view}`, category: "Music", prompt: "Name an artist", names: "titles", alsoValid: `TEST_ARTISTS#${view}`, answers: [] });
  const who = (view: string) => validAnswers(p(view)).map((a) => a.text).join(", ");
  assert.equal(who("5m"), "Taylor Swift, Drake, Sam Smith, Tate McRae, aespa, KATSEYE, Sombr");
  assert.equal(who("female"), "Taylor Swift, Tate McRae, aespa, KATSEYE");
  assert.equal(who("male"), "Drake, Sombr, James");
  assert.equal(judge(p("male"), "james", { canRetry: true }).points, 0); // a band, and a guess: "James band" counts
  assert.equal(who("not-us"), "Drake, Sam Smith, Tate McRae, aespa, James");
  assert.equal(who("new"), "KATSEYE, Sombr");
  assert.match(judge(p("female"), "drake").message, /Drake is a man/);
  assert.match(judge(p("female"), "Aubrey Graham").message, /Drake is a man/);
  assert.match(judge(p("not-us"), "taylor swift").message, /from the US/);
  assert.match(judge(p("new"), "aespa").message, /2020/);
  assert.match(judge(p("5m"), "mystery act").message, /600,000 monthly listeners/);
  assert.doesNotMatch(judge(p("5m"), "nobody we know").message, /monthly listeners/); // an artist without a letter in the name isn't everybody
  assert.match(judge(p("not-us"), "Mystery Act").message, /doesn't say/);
  assert.equal(judge(p("not-kr"), "Mystery Act").matched, "Mystery Act");
  assert.equal(judge(p("5m"), "Aubrey Graham").matched, "Drake");
  assert.match(judge(p("5m"), "drake").message, /84 million monthly listeners/);
  assert.deepEqual([999, 600_000, 999_600, 1_500_000, 87_300_000, 999_600_000, 5_241_300_000].map(many), ["999", "600,000", "1 million", "1.5 million", "87 million", "1 billion", "5.2 billion"]);
});

test("artists and podcasts: an everyday word or a first name needs one word more", () => {
  const rows = ["Queen\t60000\tGX\tGB\t1970", "Ariana Grande\t90000\tF\tUS\t2008", "Filler One\t30000", "Filler Two\t29000", "Filler Three\t28000", "Filler Four\t27000", "Filler Five\t26000", "Filler Six\t25000", "BLACKPINK\t18000\tGF\tKR\t2016",
    "LISA\t17000\tF\tTH\t2021\tLISA of BLACKPINK", "The Who\t9000\tGM\tGB\t1964", "T.I.\t8000\tM\tUS\t2001", "Rush\t2000\tGM\tCA\t1968", "MF DOOM\t1900\tM\tGB\t1988\tDOOM"];
  registerList({ name: "TEST_BANDS", source: "made up", tiers: {}, nicknames: { Pinks: "BLACKPINK" }, artists: rows });
  const p: Prompt = { id: "test-bands", category: "Music", prompt: "Name an artist", names: "titles", alsoValid: "TEST_BANDS#not-us", answers: [] }, says = (w: string) => judge(p, w, { canRetry: true });
  for (const w of ["queen", "The Who", "rush band", "Rush (band)", "the who band", "doom rapper", "MF Doom", "lisa from blackpink", "Lisa Blackpink", "lisa singer", "pinks"]) assert.ok(says(w).points > 0, w);
  for (const w of ["rush", "who", "lisa", "doom", "adriana", "banana"]) {
    assert.deepEqual([says(w).points, says(w).retry], [0, true], w);
    assert.match(says(w).fixed ?? "", / $/, "ready for the next word");
  }
  assert.equal(validAnswers(p).filter((a) => /^(Rush|The Who|MF DOOM|LISA)$/.test(a.text)).length, 4); // in the recap's list all the same, once
  assert.equal(judge({ ...p, id: "test-bands-new", alsoValid: "TEST_BANDS#not-kr" }, "lisa from blackpink").matched, "LISA");
  assert.equal(judge({ ...p, id: "test-bands-kr", alsoValid: "TEST_BANDS#not-kr" }, "blackpink").points, 0); // not one of its members
  registerList({ name: "TEST_PODS", source: "made up", nicknames: {}, tiers: { schooler: ["The Daily"], rare: ["The Read", "Evolution of a Snake: The Taylor Swift Fan Podcast"] } });
  const pod: Prompt = { id: "test-pods", category: "Music", prompt: "Name a podcast", names: "titles", alsoValid: "TEST_PODS", answers: [] };
  assert.deepEqual(["daily", "read podcast", "The Read", "read", "taylor swift"].map((w) => judge(pod, w, { canRetry: true }).matched), ["The Daily", "The Read", "The Read", undefined, undefined]);
});

test("the live check: only a title with its artist, and it says why not", async () => {
  const real = globalThis.fetch, asked: string[] = [];
  const by = (name: string, joinphrase = "") => ({ name, joinphrase, artist: { name } });
  const reply = (body: unknown) => (globalThis.fetch = (async (u: string) => (asked.push(decodeURIComponent(u)), new Response(JSON.stringify(body)))) as typeof fetch);
  try {
    reply({ releases: [{ title: "Whole Lotta Red", "track-count": 24, "artist-credit": [by("Playboi Carti")], "release-group": { "primary-type": "Album" } }] });
    assert.deepEqual(await checkMusic("album-long", "whole lotta red by playboi carti"), { name: "Whole Lotta Red by Playboi Carti", say: "24 tracks" });
    assert.match(asked[0], /release:"whole lotta red" AND artist:"playboi carti"/);
    assert.match((await checkMusic("album-short", "whole lotta red - playboi carti"))!.say, /has 24 tracks/);
    assert.match((await checkMusic("album-long", "whole lotta red by drake"))!.say, /has no/); // somebody else's
    assert.equal(await checkMusic("album-long", "whole lotta red"), undefined); // whose?
    reply({ "release-groups": [{ title: "Old One", "first-release-date": "2024-05-01", "primary-type": "Album", "artist-credit": [by("Somebody")] }] });
    assert.match((await checkMusic("album-2026", "old one by somebody"))!.say, /2024/);
    reply({ recordings: [{ title: "Thing", "artist-credit": [by("Somebody", " feat. "), by("Someone")] }, { title: "Solo", "artist-credit": [by("Somebody")] }] });
    assert.equal((await checkMusic("feature", "thing by somebody"))!.name, "Thing by Somebody feat. Someone");
    assert.match((await checkMusic("feature", "solo by somebody"))!.say, /nobody featuring/);
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    assert.match((await checkMusic("feature", "solo by somebody"))!.say, /didn't answer/);
  } finally {
    globalThis.fetch = real;
  }
});

test("every list comes out of a build as it went in, the big ones packed", () => {
  const whole = (steps: ReturnType<typeof unpack>) => { for (;;) { const s = steps.next(); if (s.done) return s.value; } };
  for (const f of readdirSync(new URL("../data/lists/", import.meta.url))) {
    const { source: _s, retrieved: _r, method: _m, query: _q, ...list } = JSON.parse(readFileSync(new URL(`../data/lists/${f}`, import.meta.url), "utf8")), out: ListFile = {} as ListFile;
    for (const piece of pieces(list)) put(out, piece);
    if (/^(ALBUMS(_250M)?|SONGS_\w+)\.json$/.test(f)) assert.ok(out.packed, `${f} is packed`);
    if (out.packed) out.works = whole(unpack(out.packed));
    delete out.packed;
    for (const o of [list, list.tiers]) for (const x in o) if (x !== "tiers" && x !== "nicknames" && typeof o[x] === "object" && !Object.keys(o[x]).length) delete o[x]; // nothing in it: not shipped
    assert.ok(isDeepStrictEqual({ ...out }, list), f);
  }
  // An artist's titles stand under the name once, titles like "=" included, and a collection comes after the album with the same streams.
  const rows = inOrder(["=\tEd Sheeran\t900", "Gold\tABBA\t900\t\t\tc", "Arrival\tABBA\t900\tDancing Queen", "÷\tEd Sheeran\t1500"]);
  assert.deepEqual(rows.map((r) => r.split("\t")[0]), ["÷", "Arrival", "=", "Gold"]);
  assert.deepEqual(whole(unpack(pack(rows, 2)!)), rows);
  assert.equal(pack([...rows].reverse()), undefined);
});

test("an answer makes two sounds at most, all of them named in src/sfx/README.md, then the points chime in", async () => {
  const { cues, chimeTimes, souls } = await import("./sound.ts");
  const readme = readFileSync(new URL("../sfx/README.md", import.meta.url), "utf8");
  const named = new Set([...readme.matchAll(/`([a-z-]+)\.m4a`/g)].map((m) => m[1]));
  // a Team Wipe that reaches a new zone while on fire: the wipe, then the capture call, and nothing else
  assert.deepEqual(cues("deep-cut", 85, true), ["wipe", "say-capture"]);
  assert.deepEqual(cues("one-in-a-krillion", 100, true), ["gong", "say-gong"]);
  assert.deepEqual(cues("rare", 60, false), ["ding"]); // no rappel walk (James, Dec 30)
  assert.deepEqual(cues("plankton", 10, false), ["hit"]);
  assert.deepEqual(cues("miss", 0, false), ["buzzer"]);
  for (const tier of ["plankton", "too-clever", "schooler", "rare", "deep-cut", "one-in-a-krillion", "miss"])
    for (const zone of [false, true]) {
      const c = cues(tier, tier === "miss" ? 0 : 30, zone);
      assert.ok(c.length <= 2, `${tier}: ${c}`);
      for (const n of c) assert.ok(named.has(n) && n !== ("rappel" as string), `${n} is in the README`);
    }
  for (const gone of ["rappel", "smash", "slip", "fire", "overtime", "capture"]) assert.ok(!named.has(gone), `${gone} stays out`);
  // the points (James, Dec 30): one chime per soul, each as it lands (0.12 s + 0.05 s apart, 0.85 s flight), after the first sound
  for (const points of [10, 60, 100]) {
    const t = chimeTimes(points);
    assert.equal(t.length, souls(points));
    t.forEach((at, i) => assert.ok(Math.abs(at - (0.12 + i * 0.05 + 0.85)) < 0.1, `chime ${i} at ${at}`));
  }
  assert.ok(named.has("arriving") && named.has("start") && named.has("souls"), "arriving, start and souls are in the README");
  assert.match(readme, /`start\.m4a` \| [^|]*plays whole/);
});

test("the front page prints what the player did, and never the Play of the Game they missed", () => {
  const ps = PLAYABLE.slice(0, 7);
  const potg = (p: Prompt) => p.answers?.find((a) => a.tier === "one-in-a-krillion")?.text ?? "";
  const o = (p: Prompt, tier: Tier, input: string) => ({ id: p.id, input, tier, points: TIERS[tier].points, matched: input, message: "" });
  const missed = ps.map((p) => o(p, "miss", "zzz"));
  const quiet = frontPage("Match #5", ps, missed, "2026-12-29");
  assert.match(quiet.headline, /Quiet night/);
  assert.equal(quiet.issue, "No. 5");
  assert.equal(quiet.date, "Tuesday, December 29, 2026");
  assert.ok(quiet.rows.every((r) => r.tier === "miss" && !r.said), "a whiff prints no answer");
  const mix = ps.map((p, i) => (i === 2 ? o(p, "rare", "Somebody Rare") : i === 4 ? o(p, "schooler", "Plain Pick") : o(p, "miss", "zzz")));
  const page = frontPage("Match #5", ps, mix);
  assert.equal(page.headline, "Headshot: Somebody Rare");
  assert.match(page.lead, /^A 90-point night, short of the 151 a victory takes\. The climber reached the Garden\./);
  assert.match(page.lead, /Also on the tower: Plain Pick, for 30\./);
  assert.match(page.lead, /Five of 7 shots went wide\./);
  assert.equal(page.caption, `${WEATHER[1]}, where the climber ended the night.`);
  assert.deepEqual(page.rows.map((r) => r.said ?? ""), ["", "", "Somebody Rare", "", "Plain Pick", "", ""]);
  assert.equal(page.rank, "Bronze");
  const text = JSON.stringify([quiet, page]);
  for (const p of ps) if (potg(p)) assert.ok(!text.includes(potg(p)), `${p.id}: the paper named the Play of the Game`);
  const won = frontPage("Match #6", ps, ps.map((p) => o(p, "deep-cut", "Wipe")));
  assert.match(won.lead, /A 595-point night ends in victory, and the climber reached the Summit\./);
  assert.equal(won.height, 1);
  assert.equal(frontPage("Practice", ps, missed).issue, "Practice");
  const long = frontPage("Match #5", ps, ps.map((p) => o(p, "rare", "x".repeat(80))));
  assert.ok(long.rows.every((r) => (r.said ?? "").length <= 40), "a long answer is cut short");
  const named = frontPage("Match #5", ps, ps.map((p, i) => o(p, i === 1 ? "deep-cut" : "miss", i === 1 ? "Ser Bartholomew Fizzlebottom of the Long Afternoon" : "zzz")));
  assert.equal(named.headline, "Team wipe: Ser Bartholomew…");
  assert.equal(named.rows[1].said, "Ser Bartholomew Fizzlebottom of the…");
  assert.match(quiet.lead, /^A night without a point/);
});
