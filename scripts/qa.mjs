// Browser QA of the production build: node scripts/qa.mjs [--shots <dir>] [--only <text>] [--dist <dir>] [--port <n>] [--heavy] [--browser firefox|webkit]   (after `npx vite build`; ~75 s)
// --browser: Firefox, or WebKit (Safari's engine; close to an iPhone, but not one). .github/workflows/browsers.yml runs all three on every pull request.
// --heavy adds the slow-phone check of the 225k-game list (+30 s). Needs Playwright with Chromium installed globally (not a dependency of the game): NODE_PATH="$(npm root -g)" node scripts/qa.mjs
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import "../src/lib/lists-node.ts";
import { addDays, diveFor, OTHER_PACK, packPool, PACKS, PLAYABLE, promptById, shuffle } from "../src/lib/daily.ts";
import { INTRO_MESSAGE } from "../src/data/prompts.ts";
import { getWorks } from "../src/lib/lists.ts";
import { index } from "../src/lib/match.ts";
import { judge, key, validAnswers } from "../src/lib/scoring.ts";

const ROOT = resolve(import.meta.dirname, "..");
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const DIST = resolve(arg("--dist") ?? join(ROOT, "dist")), SHOTS = arg("--shots"), ONLY = arg("--only"), PORT = Number(arg("--port") ?? 4391), ENGINE = arg("--browser") ?? "chromium", CHROMIUM = ENGINE === "chromium";
const BASE = `http://localhost:${PORT}/`;
const SIZES = { se: [375, 667], iphone15: [393, 852], landscape: [852, 393], desktop: [1280, 800] };
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// --bypass-lock: several runs side by side are fine, each has its own port and copy.
// Served from a copy, so the update test can "deploy" a new build into it.
const site = mkdtempSync(join(tmpdir(), "lijillion-qa-"));
cpSync(DIST, site, { recursive: true });
const server = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js"), "preview", "--port", String(PORT), "--strictPort", "--bypass-lock", "--outDir", site], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
let why = "";
server.stderr.on("data", (d) => (why += d));
for (let i = 0; i < 50 && !(await fetch(BASE).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
if (server.exitCode !== null) throw new Error(`the test server on port ${PORT} stopped: ${why}`);
// Firefox hides this machine's address from WebRTC, and won't talk to itself: both only matter when two players sit in one browser.
const browser = await createRequire(import.meta.url)("playwright")[ENGINE].launch({ firefoxUserPrefs: { "media.peerconnection.ice.loopback": true, "media.peerconnection.ice.obfuscate_host_addresses": false } });
/** Without a graphics card WebKit draws many times slower than Chromium: its waits are longer, never what it has to show. */
const PATIENCE = { chromium: 1, firefox: 2, webkit: 5 }[ENGINE];
// Only Chromium lets a test read the clipboard: elsewhere the real copy runs, and what it copied is remembered.
const CLIPBOARD = CHROMIUM ? { permissions: ["clipboard-read", "clipboard-write"] } : {};
const remember = () => { const c = navigator.clipboard; if (!c) return; const w = c.writeText.bind(c); let last = ""; c.writeText = (t) => w(t).then(() => void (last = t)); c.readText = () => Promise.resolve(last); };

/** WebKit's Linux drawing code (ThreadedCompositor; iPhones and Macs don't have it) crashes in about one match in four with Team Wipes, set off by the card's shake: off there. */
const steady = (page) => ENGINE === "webkit" && page.addInitScript(() => addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: ".shake, .shake-small, .shake-big { animation: none !important; will-change: auto !important; }" }))));

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && (!ok || detail.length < 140) ? `  [${detail}]` : ""}`); };
const tests = [];
const test = (name, fn, alone = false) => void ((ONLY ? name.includes(ONLY) : !name.startsWith("heavy") || (CHROMIUM && process.argv.includes("--heavy"))) && tests.push({ name, fn, alone }));
async function run({ name, fn }) {
  const t = Date.now();
  try { await fn(); } catch (e) {
    check(`${name}: finished`, false, String(e.message).split("\n").slice(0, 6).join(" "));
    for (const page of browser.contexts().flatMap((c) => c.pages())) console.log(`      on screen: ${await page.evaluate(() => `${document.activeElement?.tagName} · ${document.querySelector("main, #root")?.innerText}`.replace(/\s+/g, " ").slice(0, 300)).catch((x) => x.message.slice(0, 80))}`); // tests beside it have pages open too
  }
  server.kill("SIGCONT"); // a check that broke off while the server was stopped mustn't hold up the next one
  console.log(`      ${name}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
}

/** A plain 64 x 64 PNG in one colour. */
const square = (rgb) => {
  const part = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
  const head = Buffer.from([0, 0, 0, 64, 0, 0, 0, 64, 8, 2, 0, 0, 0]), row = Buffer.from([0, ...Array(64).fill(rgb).flat()]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", deflateSync(Buffer.concat(Array(64).fill(row)))), part("IEND", Buffer.alloc(0))]);
};

/** In the page: every decoded recording knows its file (buffer.name, e.g. "rappel"), and buffer.sfx says it's one of James's sound effects, not a D.Va line. */
const tagAudio = () => {
  const SFX = /^(menu|arriving|queue|start|tick|buzzer|victory|defeat|nope|hit|ding|wipe|gong|rappel|souls|say-capture|say-gong|ui|key|whiff|boom)(-\d+)?$/;
  const tag = new WeakMap(), arr = Response.prototype.arrayBuffer, dec = BaseAudioContext.prototype.decodeAudioData;
  Response.prototype.arrayBuffer = async function () { const b = await arr.call(this); tag.set(b, this.url); return b; };
  BaseAudioContext.prototype.decodeAudioData = function (b, ...r) {
    const name = (tag.get(b) ?? "").split("/").pop().replace(/-[\w-]{8}\.\w+$/, "");
    return dec.call(this, b, ...r).then((out) => ((window.decoded ??= []).push(name), Object.assign(out, { name, sfx: SFX.test(name) })), (e) => ((window.undecodable ??= []).push(name), Promise.reject(e)));
  };
};
/** A fresh player: `at` = the faked local clock, `save` = localStorage before the first visit. */
async function player({ at = "2026-12-25T10:00:00", size = "iphone15", save = {}, sw = false, init, path = "", base = BASE, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: SIZES[size][0], height: SIZES[size][1] }, hasTouch: size !== "desktop", serviceWorkers: sw ? "allow" : "block", ...CLIPBOARD, ...opts });
  const page = await ctx.newPage(), errors = [], outside = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  ctx.on("request", (r) => /^(data|blob):/.test(r.url()) || r.url().startsWith(base) || outside.push(r.url()));
  if (!CHROMIUM) await page.addInitScript(remember);
  await steady(page);
  await page.addInitScript(tagAudio); // which recording is which (buffer.name, buffer.sfx)
  if (init) await page.addInitScript(init);
  await page.addInitScript((s) => { try { if (!sessionStorage.qa) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.qa = 1; } catch { /* storage blocked */ } }, save);
  if (at) await page.clock.install({ time: new Date(at) });
  await page.goto(base + path);
  await page.getByRole("button", { name: "Practice" }).waitFor();
  return { ctx, page, errors, outside, close: () => ctx.close() };
}
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(450), await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  // The front page's pictures also go into the log, as JPEG in base64 one line each, for whoever can read the log but not the run's files.
  if (/^(paper|flyer)-/.test(name)) console.log(`SHOT ${name} ${(await page.screenshot({ type: "jpeg", quality: 80 })).toString("base64")}`);
};
/** Shown within 3 s (screens crossfade, so an instant check would be a coin toss). */
const seen = (loc) => loc.first().waitFor({ timeout: 3000 * PATIENCE }).then(() => true, () => false);
/** True within 2 s. */
const soon = async (is) => { for (const end = Date.now() + 2000 * PATIENCE; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (await is()) return true; return is(); };
const queue = (page) => page.getByRole("button", { name: /Queue Up|Resume today/ }).click();
const input = (page) => page.locator("#answer");
const current = async (page) => { await input(page).waitFor(); const t = await page.locator("h2.jumbo-text").innerText(); return PLAYABLE.find((p) => p.prompt === t); };
const say = async (page, text) => { await input(page).fill(text); await input(page).press("Enter"); };
const good = (p) => p.answers.find((a) => a.tier !== "miss" && a.tier !== "one-in-a-krillion").text;
const next = async (page) => { const b = page.getByRole("button", { name: /Next round|See the results/ }); await b.waitFor(); await page.clock.runFor(1000); await b.click(); };
const saved = (page) => page.evaluate(() => JSON.parse(localStorage["mattillion:dives"] ?? "{}"));
/** The front page comes first at the end of a match: one tap anywhere puts it away. */
const recap = async (page) => {
  await page.getByText("Scoreboard").waitFor();
  const paper = page.getByRole("dialog", { name: "The match on the front page" });
  if (await paper.isVisible()) await paper.click({ position: { x: 4, y: 4 } }), await paper.waitFor({ state: "hidden" });
};
const finish = async (page, n = 7) => { for (let i = 0; i < n; i++) { await say(page, good(await current(page))); await next(page); } await recap(page); };
const done = (k, from = k) => { const ps = diveFor(k); return { ids: ps.map((p) => p.id), outcomes: ps.map((p) => judge(p, good(p))), playedOn: from }; };

/** Text below WCAG AA (4.5, or 3 for large text), over the colours really behind it (the sky counted at its lightest). */
const lowContrast = (page) => page.evaluate(() => {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime < Infinity) a.finish(); // a slow browser may still be fading things in
  const cv = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = new Map(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const test = (el, color, text) => {
    const s = getComputedStyle(el), chain = []; let op = 1;
    for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); op *= +c.opacity; chain.unshift(c); }
    let bg = [42, 16, 48];
    for (const c of chain) {
      const stops = c.backgroundClip === "text" ? [] : (c.backgroundImage.match(/(?:rgba?|oklab|oklch|color)\([^)]*\)/g) ?? []).map(rgba);
      bg = over(rgba(c.backgroundColor), bg);
      if (stops.length) bg = stops.map((x) => over(x, bg)).sort((a, b) => lum(b) - lum(a))[0]; // light text: its lightest stop is the hardest
    }
    const fg = rgba(color); fg[3] *= op;
    const [a, b] = [lum(over(fg, bg)), lum(bg)], ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(s.fontSize), large = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) bad.set(text.slice(0, 40), ratio.toFixed(2));
  };
  while (w.nextNode()) {
    const el = w.currentNode.parentElement, text = w.currentNode.textContent.trim();
    if (!text || el.closest("[aria-hidden=true],:disabled,script,style,.sr-only") || !el.checkVisibility()) continue;
    const s = getComputedStyle(el);
    if (s.webkitTextFillColor === "rgba(0, 0, 0, 0)" || rgba(s.color)[3] === 0) continue; // gradient-filled tagline: checked by hand
    test(el, el instanceof SVGElement ? s.fill : s.color, text);
  }
  for (const i of document.querySelectorAll("input")) if (i.placeholder) test(i, getComputedStyle(i, "::placeholder").color, i.placeholder);
  return [...bad].map(([t, r]) => `${t} ${r}`);
});
const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll("button, summary, input, a[href]")].filter((e) => e.checkVisibility()).map((e) => {
  const r = e.getBoundingClientRect(), a = getComputedStyle(e, "::after"), grow = a.position === "absolute" ? -2 * Math.min(0, parseFloat(a.top) || 0) : 0; // an ::after that widens the tap area
  return [e, { width: r.width + grow, height: r.height + grow }];
}).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([e, r]) => `${(e.getAttribute("aria-label") ?? e.textContent ?? e.id).trim().slice(0, 24)} ${Math.round(r.width)}x${Math.round(r.height)}`));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

try {
  test("should count", async () => {
    const { page, close } = await player();
    await queue(page);
    await current(page);
    await say(page, "zzqx"); await say(page, "blorbo");
    await page.clock.runFor(26_000);
    const claims = page.getByRole("button", { name: "should count!" });
    check("out of time: every wrong guess can be sent to James", (await seen(claims)) && (await claims.count()) === 2, String(await claims.count()));
    await shot(page, "should-count");
    await claims.first().click();
    await page.clock.runFor(300);
    check("...and sending it says so", await seen(page.getByRole("button", { name: /Sent!/ })));
    await close();
  });
  test("front page", async () => {
    // Three finished matches, opened again from the archive: the front page waits behind its button, then opens, fits and closes.
    const poor = (k) => { const r = done(k), ps = diveFor(k); r.outcomes = ps.map((p, i) => (i === 3 ? judge(p, good(p)) : judge(p, "zzqx"))); return r; };
    const long = (k) => { const r = done(k), name = "Ser Bartholomew Fizzlebottom of the Long Afternoon, Third of His Name"; r.outcomes[1] = { ...r.outcomes[1], input: name, matched: name, tier: "deep-cut", points: 85 }; return r; };
    const dives = { "2026-12-25": done("2026-12-25"), "2026-12-26": poor("2026-12-26"), "2026-12-27": long("2026-12-27") };
    for (const size of ["iphone15", "se"]) {
      const { page, errors, close } = await player({ size, at: "2026-12-28T12:00:00", save: { "mattillion:dives": JSON.stringify(dives) } });
      for (const [n, name] of [[1, "good"], [2, "poor"], [3, "long"]]) {
        await page.getByRole("button", { name: "Archive" }).click();
        await page.getByRole("button", { name: new RegExp(`Match #${n} `) }).click();
        await page.getByText("Scoreboard").waitFor();
        const paper = page.getByRole("dialog", { name: "The match on the front page" });
        check(`${size}: an old match opens on its recap, the front page behind its button (${name})`, !(await paper.isVisible()));
        await page.getByRole("button", { name: "Front page" }).click();
        check(`${size}: the Front page button brings it back (${name})`, await seen(paper));
        await page.evaluate(() => document.fonts.ready);
        await shot(page, `paper-${name}-${size}`);
        check(`${size}: the front page fits the screen, nothing cut off sideways (${name})`, await page.locator(".paper").evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= -2 && r.right <= innerWidth + 2 && e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll(".paper-head, .paper-deck, .paper-mast")].every((x) => x.scrollWidth <= x.clientWidth + 1); }));
        if (name === "long") check(`${size}: a very long answer is cut short in the box score, not off the page`, await page.locator(".paper-said").evaluateAll((all) => all.some((x) => x.textContent.endsWith("…")) && all.every((x) => x.getBoundingClientRect().right <= x.closest(".paper").getBoundingClientRect().right + 1)));
        await page.keyboard.press("Escape");
        check(`${size}: Escape puts it away (${name})`, await paper.waitFor({ state: "hidden" }).then(() => true, () => false));
        await page.getByRole("button", { name: "Come back tomorrow" }).click();
      }
      check(`${size}: front page, no errors`, !errors.length, errors.join(" | "));
      await close();
    }
  });
  test("sizes", async () => {
    await Promise.all(Object.keys(SIZES).map(async (size) => {
      const { page, errors, outside, close } = await player({ size });
      const low = new Set(), small = new Set(); let wide = "";
      const look = async (name) => {
        await shot(page, `${size}-${name}`);
        await page.evaluate(() => document.getAnimations().forEach((a) => a.effect?.getComputedTiming().endTime < Infinity && a.finish()));
        (await lowContrast(page)).forEach((x) => low.add(`${name}: ${x}`));
        (await smallTargets(page)).forEach((x) => small.add(`${name}: ${x}`));
        if (!(await noSideScroll(page))) wide += name + " ";
      };
      await look("start");
      check(`${size}: the menu line fits the screen`, await page.locator("header p", { hasText: "China 2027 awaits" }).first().evaluate((p) => [p, ...p.querySelectorAll(".fit")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && e.scrollWidth <= e.clientWidth + 1; })));
      await page.locator("summary").evaluateAll((s) => s.forEach((x) => x.click()));
      await look("start-open");
      await queue(page);
      const fits = [];
      for (let i = 0; i < 7; i++) {
        const p = await current(page);
        const box = await input(page).boundingBox();
        fits.push(box.y + box.height <= SIZES[size][1]);
        if (!i) await look("round");
        if (i === 1) await say(page, "zzqx"), await page.getByText("Keep shooting!").waitFor(), await look("whiff");
        await say(page, i === 2 ? p.answers.find((a) => a.tier === "one-in-a-krillion").text : good(p));
        await page.getByRole("button", { name: /Next round|See the results/ }).waitFor();
        if (i === 2) await look("potg");
        if (i === 3) await look("feedback");
        await next(page);
      }
      check(`${size}: the answer box is on screen every round`, fits.every(Boolean));
      await page.getByText("Scoreboard").waitFor();
      const paper = page.getByRole("dialog", { name: "The match on the front page" });
      check(`${size}: the match ends on the front page`, await paper.isVisible());
      await look("paper");
      check(`${size}: the front page fits the screen, headline and all`, await page.locator(".paper").evaluate((e) => { const r = e.getBoundingClientRect(), h = e.querySelector(".paper-head"); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && h.scrollWidth <= h.clientWidth + 1; }));
      await paper.click({ position: { x: 4, y: 4 } });
      check(`${size}: one tap puts the front page away`, await paper.waitFor({ state: "hidden" }).then(() => true, () => false));
      await look("recap");
      check(`${size}: the big Victory/Defeat word fits the screen, whatever the font`, await page.locator(".verdict .fit").evaluate((e) => { const r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && r.left >= -1 && r.right <= innerWidth + 1; }));
      await page.getByRole("button", { expanded: false }).first().click();
      await look("recap-row");
      await page.getByRole("button", { name: "Come back tomorrow" }).click();
      await page.getByRole("button", { name: "Career Profile" }).click();
      await page.getByRole("heading", { name: "Career Profile" }).waitFor();
      await look("career");
      await page.getByRole("button", { name: "Back" }).click();
      await page.getByRole("button", { name: "Archive" }).click();
      await page.getByRole("heading", { name: "Archive" }).waitFor();
      await look("archive");
      check(`${size}: no sideways scroll`, !wide, wide);
      check(`${size}: text contrast is AA`, !low.size, [...low].join(" | "));
      check(`${size}: touch targets ≥ 44 px`, !small.size, [...small].join(" | "));
      check(`${size}: no errors, and with sound off nothing leaves the site`, !errors.length && !outside.length, [...errors, ...outside].join(" | "));
      await close();
    }));
  }, true);

  test("christmas", async () => {
    const { page, close } = await player();
    check("sound is off by default", await seen(page.getByRole("button", { name: "Sound off" })));
    check("the intro message is there, word for word", await seen(page.getByText(INTRO_MESSAGE)));
    check("Dec 25 is Match #1", (await page.getByText("Match #1").count()) > 0);
    await queue(page);
    const ids = [];
    for (let i = 0; i < 7; i++) {
      const p = await current(page);
      ids.push(p.id);
      if (i === 0) {
        check("focus lands in the answer box", await input(page).evaluate((e) => e === document.activeElement));
        check("answer font ≥ 16 px (no iOS zoom)", await input(page).evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 16));
        await input(page).press("Enter");
        check("an empty Enter does nothing", await input(page).isVisible());
        await say(page, "zzqx");
        check("a wrong answer keeps the round open", await seen(page.getByText("Keep shooting!")));
      }
      if (p.id === "f1-driver") {
        await say(page, "Max Verstapen");
        check("a typo gets fixed in the box, and nothing is sent yet", (await seen(page.getByText("Spelling fixed."))) && (await input(page).inputValue()) === "Max Verstappen" && !(await page.getByText("You said “").count()));
        await input(page).press("Enter");
        check("...the second Enter takes it", await seen(page.getByText("You said “Max Verstappen”")));
      } else if (p.id === "ottawa-landmark") {
        await say(page, "Rideau");
        check("part of several names asks", await seen(page.getByText(/Which one|Check your spelling/)));
        await say(page, good(p));
      } else await say(page, good(p));
      if (i === 0) check("a wrong guess can still be sent to James after scoring", await seen(page.getByRole("button", { name: "“zzqx” should count!" })));
      if (i === 1) check("no 'should count' button without a wrong guess", (await seen(page.getByRole("button", { name: "Next round" }))) && !(await page.getByRole("button", { name: "should count!" }).count()));
      await next(page);
    }
    check("Match #1 is the pinned seven and ends on merry-christmas", ids.join() === diveFor("2026-12-25").map((p) => p.id).join() && ids[6] === "merry-christmas", ids.join());
    await recap(page);
    await page.getByRole("button", { name: /Copy result/ }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    check("share text: match, a headline, 7 tier icons, points, no answers", /^🗞️ Lijillion · Match #1\n[A-Z][^\n]+\n(?:💨|🔫|🌀|⚔️|🎯|💥|🎆){7}\n\d+ points · .+$/u.test(text), text);
    await page.getByRole("button", { expanded: false }).nth(4).click();
    const tester = page.getByPlaceholder("Try any answer");
    await tester.fill("parliament hill");
    check("recap search judges any answer", await seen(page.getByRole("status").filter({ hasText: /\+\d+/ })));
    const asked = PLAYABLE.find((p) => p.id === ids[4]), hidden = asked.answers.flatMap((a) => (a.tier === "miss" ? [] : (a.aliases ?? []).map((x) => [x, a.text]))).filter(([x, t]) => !key(t).includes(key(x))).slice(0, 5);
    let lost = "";
    for (const [x, t] of hidden) { await tester.fill(x); if (!(await seen(page.locator("ul.overflow-y-auto", { hasText: t })))) lost += `${x} `; }
    check("recap search lists the answer a nickname counts as", hidden.length > 0 && !lost, lost || `${hidden.length} tried`);
    await page.getByRole("button", { name: "Come back tomorrow" }).click();
    check("start screen says done", await seen(page.getByText("Match #1 · done")));
    // Left open on the start screen over midnight (a home-screen app is never reloaded).
    await page.clock.fastForward("14:00:30");
    check("open over midnight: Dec 26 is offered without a reload", await seen(page.getByRole("button", { name: "Queue Up" })));
    await page.reload();
    check("Dec 26: 1-day streak", await seen(page.getByText("1-day streak")));
    await queue(page); await finish(page);
    await page.getByRole("button", { name: "Come back tomorrow" }).click();
    check("Dec 26 played: Match #2, 2-day streak", (await seen(page.getByText("2-day streak"))) && (await seen(page.getByText("Match #2 · done"))));
    await page.getByRole("button", { name: "Archive" }).click();
    await page.getByRole("button", { name: /Match #1/ }).click();
    check("archive reopens the finished Match #1", await seen(page.getByText("Match #1 · Final")));
    await close();
  });

  /** What a last name that one person has, several have, or anybody would guess looks like on this prompt. */
  const surnames = (p) => {
    const ix = index(p), es = [...ix.exact.values()], at = (e) => judge(p, e.s, { canRetry: true });
    const shared = es.find((e) => e.who?.length > 1 && at(e).fixed && at(e).fixed.endsWith(` ${e.s}`) && e.who.some((a) => a.points && a.text !== at(e).fixed && a.text.endsWith(` ${e.s}`) && a.text.split(" ").length === 2));
    const alone = es.find((e) => e.who?.length === 1 && e.s.length > 7 && /^[A-Z][a-z]+$/.test(e.s) && at(e).points && !at(e).fixed && judge(p, slip(e.s), { canRetry: true }).fixed === at(e).matched);
    const easy = p.answers.map((a) => a.text.split(" ")).find((w) => w.length === 2 && w.every((x) => judge(p, x, { canRetry: true }).retry) && judge(p, w.join(" "), { canRetry: true }).points);
    if (!shared || !alone || !easy) return;
    const first = at(shared).fixed, other = shared.who.find((a) => a.points && a.text !== first && a.text.endsWith(` ${shared.s}`) && a.text.split(" ").length === 2);
    return { shared: shared.s, first, other: other.text, alone: alone.s, full: at(alone).matched, easy };
  };
  /** One slip: two letters the wrong way round. */
  const slip = (s) => s.slice(0, 3) + s[4] + s[3] + s.slice(5);
  const selected = (page) => input(page).evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd));

  test("songs", async () => {
    // The first day that opens with songs where a title several artists have, and an everyday one, both exist.
    const pick = (p) => {
      if (!getWorks(p.alsoValid) || p.live) return;
      const all = [...index(p).titles.at].filter(([, l]) => /^[A-Z][a-z]{3,11}$/.test(l[0].title)).map(([, l]) => l[0].title), at = (t) => judge(p, t, { canRetry: true });
      const shared = all.find((t) => at(t).points && at(t).fixed && !at(t).tip.includes("&")), easy = all.find((t) => at(t).retry && at(t).fixed?.endsWith(" by "));
      return shared && easy && { shared, easy, by: index(p).titles.at.get(key(easy))[0].by };
    };
    let day = "2026-12-31";
    while (!pick(diveFor(day)[0])) day = addDays(day, 1);
    const p = diveFor(day)[0], n = pick(p), first = judge(p, n.shared, { canRetry: true }).fixed;
    const { page, errors, close } = await player({ at: `${day}T10:00:00` });
    await queue(page);
    check("the songs prompt is up", (await current(page)).id === p.id, p.id);
    await say(page, n.easy);
    check(`"${n.easy}" asks whose`, (await seen(page.getByText("could be anybody's"))) && (await input(page).inputValue()) === `${n.easy} by ` && !(await page.getByText("You said “").count()), await input(page).inputValue());
    await shot(page, "songs-whose");
    const low = await lowContrast(page), small = await smallTargets(page);
    await say(page, n.shared);
    check(`"${n.shared}" goes in the box as ${first}`, (await seen(page.getByText(`${first}? Send it, or change who it's by.`))) && (await input(page).inputValue()) === first, await input(page).inputValue());
    await shot(page, "songs-shared");
    low.push(...await lowContrast(page)); small.push(...await smallTargets(page));
    check("...readable, and big enough to tap", !low.length && !small.length, [...low, ...small].join(" | "));
    await say(page, `${n.easy} by ${n.by}`);
    check("...with the artist it counts, and the result says how often it was played", (await seen(page.getByText("You said “"))) && (await seen(page.getByText(/streams|tracks/))) && (await saved(page))[day].outcomes[0].points === judge(p, `${n.easy} by ${n.by}`).points);
    await shot(page, "songs-result");
    check("no errors", !errors.length, errors.join(" | "));
    await close();
  });

  test("last names", async () => {
    // The first day that opens with a prompt about people where all three kinds exist.
    let day = "2026-12-29";
    while (!(diveFor(day)[0].names === "people" && surnames(diveFor(day)[0]))) day = addDays(day, 1);
    const p = diveFor(day)[0], n = surnames(p);
    for (const size of ["iphone15", "desktop"]) {
      const { page, errors, close } = await player({ size, at: `${day}T10:00:00` });
      const here = (what, ok, detail) => check(`${size}: ${what}`, ok, detail), open = async () => !(await page.getByText("You said “").count()) && !(await page.getByText("Keep shooting!").count());
      await queue(page);
      here("the prompt about people is up", (await current(page)).id === p.id, p.id);
      await say(page, slip(n.alone));
      here(`"${slip(n.alone)}" becomes ${n.full} in the box, and nothing is sent`, (await seen(page.getByText("Spelling fixed."))) && (await input(page).inputValue()) === n.full && await open(), await input(page).inputValue());
      await say(page, n.shared);
      here(`"${n.shared}" is ${n.first}, with the first name selected`, (await seen(page.getByText(`${n.first}? Send it, or change the first name.`))) && (await input(page).inputValue()) === n.first && (await selected(page)) === n.first.slice(0, -n.shared.length - 1) && await open(), await input(page).inputValue());
      await page.keyboard.type(n.other.split(" ")[0]);
      here("...typing the other first name goes over it", (await input(page).inputValue()) === n.other, await input(page).inputValue());
      await shot(page, `${size}-last-name`);
      const low = await lowContrast(page), small = await smallTargets(page);
      await say(page, n.easy[1]);
      here(`"${n.easy[1]}" needs a first name`, (await seen(page.getByText("is too common on its own."))) && (await selected(page)) === n.easy[1] && await open());
      await input(page).press("Enter");
      here("...and says so again, as often as it's typed", (await seen(page.getByText("is too common on its own."))) && await open());
      await shot(page, `${size}-too-common`);
      low.push(...await lowContrast(page)); small.push(...await smallTargets(page));
      here("...readable, and big enough to tap", !low.length && !small.length, [...low, ...small].join(" | "));
      const left = async () => Number((await page.getByRole("timer").innerText()).match(/[\d.]+/)?.[0]), before = await left();
      await page.clock.runFor(3000);
      here("...while the clock keeps running", (await left()) < before, `${before} → ${await left()}`);
      await page.keyboard.type(n.easy[0]); // over the selected last name
      await page.keyboard.press("Enter");
      here(`...and "${n.easy[0]}" alone is no answer either`, (await seen(page.getByText(`“${n.easy[0]}” is too common on its own. First and last name, please.`))) && (await selected(page)) === n.easy[0] && await open());
      const full = n.easy.join(" ");
      await page.keyboard.type(full);
      await page.keyboard.press("Enter");
      here(`...it takes ${full}, at full points`, (await seen(page.getByText("You said “"))) && (await saved(page))[day].outcomes[0].points === judge(p, full).points, JSON.stringify((await saved(page))[day].outcomes[0]));
      here("no errors", !errors.length, errors.join(" | "));
      await close();
    }
    // Out of time with it in the box.
    for (const [text, want] of [[n.shared, judge(p, n.first).points], [slip(n.alone), judge(p, n.full).points], [n.easy[1], 0]]) {
      const { page, close } = await player({ at: `${day}T10:00:00` });
      await queue(page); await current(page);
      await input(page).fill(text);
      await page.clock.fastForward(26_500);
      await page.getByText(want ? "You said “" : "Whiff").first().waitFor();
      check(`out of time with "${text}" in the box: ${want} points`, (await saved(page))[day].outcomes[0].points === want, String((await saved(page))[day].outcomes[0].points));
      check("...and nothing to complain about", !(await page.getByRole("button", { name: "should count!" }).count()));
      await close();
    }
  });

  test("dates", async () => {
    let p = await player({ at: "2026-12-23T20:00:00" });
    check("Dec 23 is a Sneak Peek", await seen(p.page.getByText(/Sneak Peek/).first()));
    await queue(p.page);
    check("Dec 23 deals diveFor(Dec 23)", (await current(p.page)).id === diveFor("2026-12-23")[0].id);
    await p.close();
    p = await player({ at: "2026-12-25T23:59:00" });
    await queue(p.page);
    for (let i = 0; i < 7; i++) { await say(p.page, good(await current(p.page))); if (i === 3) await p.page.clock.fastForward("02:00"); await next(p.page); }
    await recap(p.page);
    const d = await saved(p.page);
    check("a match started at 23:59 stays Dec 25's", d["2026-12-25"]?.playedOn === "2026-12-25" && d["2026-12-25"].outcomes.length === 7 && !d["2026-12-26"]);
    await p.page.getByRole("button", { name: "Come back tomorrow" }).click();
    check("...and Dec 26 is ready after it, streak 1", (await seen(p.page.getByRole("button", { name: "Queue Up" }))) && (await seen(p.page.getByText("1-day streak"))));
    await p.page.getByRole("button", { name: "Archive" }).click();
    check("archive lists Match #1", await seen(p.page.getByRole("button", { name: /Match #1/ })));
    await p.close();
    p = await player({ at: "2026-12-27T09:00:00" });
    await p.page.getByRole("button", { name: "Archive" }).click();
    await p.page.getByRole("button", { name: /Match #1 / }).click();
    await finish(p.page);
    await p.page.getByRole("button", { name: "Come back tomorrow" }).click();
    check("a late archive match doesn't make a streak", await seen(p.page.getByText("start a streak today")));
    await p.close();
  });

  test("timer", async () => {
    const { page, errors, close } = await player();
    await queue(page);
    await current(page);
    await say(page, "zzqx");
    await page.clock.fastForward(26_000);
    await page.getByText("Whiff").first().waitFor();
    const late = (await saved(page))["2026-12-25"].outcomes[0];
    check("time runs out after a wrong guess: a whiff, and the guess isn't the answer", late.points === 0 && late.input === "" && !(await page.getByText("You said").count()), JSON.stringify(late.input));
    await next(page);
    let p = await current(page);
    // Typed, never sent, and the time runs out. Typed first: the clock also runs in real time, and a slow engine could miss a moment near the end.
    await input(page).fill(good(p));
    await page.clock.fastForward(26_500);
    await page.getByText("You said “").waitFor();
    const got = (await saved(page))["2026-12-25"].outcomes[1].points; // the clock is faked: an animation would still be on its first frame
    check("the points shown are the points scored, from the first frame", (await page.getByText(`+${got} pts`).count()) === 1 && (await page.getByRole("img", { name: /^Round 2 of 7/ }).innerText()).match(/height\s*(\d+)/i)?.[1] === String(got), `${got}: ${JSON.stringify(await page.getByRole("img", { name: /^Round 2 of 7/ }).innerText())}`);
    check("an answer typed but not sent in time still counts", (await saved(page))["2026-12-25"].outcomes[1].points > 0);
    await next(page);
    await current(page);
    await page.reload();
    check("reload mid-round: the start screen offers to resume", await seen(page.getByRole("button", { name: /Resume today/ })));
    const o = (await saved(page))["2026-12-25"].outcomes;
    check("...and that round is a miss", o.length === 3 && o[2].points === 0 && !o[2].input);
    await queue(page);
    p = await current(page);
    check("resume deals round 4", p.id === diveFor("2026-12-25")[3].id);
    // A tab in the background: its timers stop, the wall clock doesn't.
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.clock.fastForward("10:00");
    await page.getByText("Whiff").first().waitFor();
    check("ten minutes in the background: a whiff, not a pause", (await saved(page))["2026-12-25"].outcomes.length === 4);
    await next(page);
    await current(page);
    await page.getByRole("button", { name: "Leave this match" }).click();
    check("leaving asks twice", await seen(page.getByText("TAP AGAIN")));
    await page.getByRole("button", { name: "Leave this match" }).click();
    await page.getByRole("button", { name: /Resume today/ }).waitFor();
    check("no errors", !errors.length, errors.join(" | "));
    await close();
  });

  test("keyboard", async () => {
    const { page, close } = await player({ size: "desktop" });
    const stops = [], unseen = [];
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press("Tab");
      const [name, ring] = await page.evaluate(() => { const e = document.activeElement; return [(e.getAttribute("aria-label") ?? e.textContent).trim().slice(0, 16), getComputedStyle(e).outlineStyle !== "none" && parseFloat(getComputedStyle(e).outlineWidth) >= 2]; });
      stops.push(name); if (!ring) unseen.push(name);
    }
    check("Tab goes header → Queue Up → modes → packs, always with a visible ring", !unseen.length && /Queue/.test(stops[2]) && /Practice/.test(stops[3]), stops.join(", "));
    await page.getByRole("button", { name: "Queue Up" }).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i < 7; i++) {
      const p = await current(page);
      await page.keyboard.type(good(p));
      await page.keyboard.press("Enter");
      const on = page.getByRole("button", { name: /Next round|See the results/ });
      await on.waitFor();
      // A held or double Enter must not skip the result. Only while the button still sleeps (0.9 s): a slow runner gets here later, and then Enter really is "next".
      if (await on.isDisabled()) await page.keyboard.press("Enter");
      if (!i) check("a second Enter doesn't skip the result", await seen(page.getByText("You said “")));
      await page.clock.runFor(1000);
      await page.waitForFunction(() => /Next round|See the results/.test(document.activeElement?.textContent ?? ""));
      for (let n = 0; n < 3 && (await on.count()); n++) { await page.keyboard.press("Enter"); await on.waitFor({ state: "detached", timeout: 3000 }).catch(() => undefined); } // a busy WebKit drops a key now and then: press again, as anybody would
    }
    await recap(page);
    check("a whole match with only the keyboard", true);
    await close();
  });

  test("phone keyboard", async () => {
    for (const [name, w, h, left] of [["SE", 375, 667, 407], ["15", 393, 852, 516]]) {
      const inView = async (page) => page.evaluate((bottom) => ["h2.jumbo-text", "#answer", "[role=timer]"].map((s) => document.querySelector(s).getBoundingClientRect()).every((r) => r.top >= -1 && r.bottom <= bottom + 1), left);
      let p = await player({ viewport: { width: w, height: h } });
      await queue(p.page); await current(p.page);
      await p.page.setViewportSize({ width: w, height: left });
      check(`${name}: keyboard shrinks the page (Android): prompt, box and timer all in view`, await soon(() => inView(p.page)));
      await shot(p.page, `keyboard-android-${name}`);
      await p.close();
      // iOS shrinks only the visual viewport.
      p = await player({ viewport: { width: w, height: h } });
      await queue(p.page); await current(p.page);
      await p.page.evaluate((x) => { Object.defineProperty(visualViewport, "height", { get: () => x, configurable: true }); visualViewport.dispatchEvent(new Event("resize")); }, left);
      check(`${name}: keyboard covers the page (iOS): prompt, box and timer all in view`, await soon(() => inView(p.page)));
      await shot(p.page, `keyboard-ios-${name}`);
      await p.close();
    }
  });

  test("modes", async () => {
    const { page, errors, close } = await player({ save: { "mattillion:off-packs": "[]" } });
    await page.getByText("Suggestion box").click();
    await page.getByLabel("Your suggestion").fill("more F1");
    await page.getByRole("button", { name: "Send to James" }).click();
    check("the suggestion box says it was sent, and empties", (await seen(page.getByText("Sent! Thank you."))) && (await page.getByLabel("Your suggestion").inputValue()) === "");
    await page.locator("summary").first().click();
    await page.getByRole("button", { name: "All off" }).click();
    check("all packs off: Practice greyed out, lobbies still open", (await page.getByRole("button", { name: "Practice" }).isDisabled()) && (await page.getByRole("button", { name: "Nerf This!" }).isEnabled()));
    await page.getByRole("button", { name: /^🏎️ F1/ }).click();
    await page.reload();
    await page.getByRole("button", { name: "Practice" }).click();
    const cats = [];
    for (let i = 0; i < 7; i++) { const p = await current(page); cats.push(p.category); await say(page, good(p)); await next(page); }
    await recap(page);
    check("packs are saved, Practice deals only from the one that's on", cats.every((c) => c === "F1"), cats.join());
    check("Practice leaves the daily save alone", !Object.keys(await saved(page)).length);
    await page.getByRole("button", { name: "Home", exact: true }).click();
    check("no errors", !errors.length, errors.join(" | "));
    await close();
  });

  // ── Nerf This!: several browsers in one lobby, over a stand-in for the public relays ──
  function fakeRelay(delay = 0) {
    const subs = new Set(), lines = new Map(), dead = new Set();
    /** `cut`: a phone that changed networks. Its connections carry nothing any more and nobody is told; new ones work. */
    return { subs, cut: (ctx) => { for (const ws of lines.get(ctx)) dead.add(ws), subs.delete(ws); }, plug: (ctx) => ctx.routeWebSocket(/\/mqtt$/, (ws) => {
      lines.set(ctx, [...(lines.get(ctx) ?? []), ws]);
      ws.onMessage((m) => {
        if (dead.has(ws)) return;
        const type = m[0] >> 4;
        if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0]));
        if (type === 8) subs.add(ws), ws.send(Buffer.from([0x90, 3, 0, 1, 0]));
        if (type === 3) setTimeout(() => { for (const s of subs) s.send(m); }, delay);
        if (type === 12) ws.send(Buffer.from([0xd0, 0]));
      });
      ws.onClose(() => subs.delete(ws));
    }) };
  }
  const roll = () => { Math.random = () => 0.001; }; // the shortest fuse (20 s), the first seat starts
  async function friend(relay, name, { path = "", init, size, rtc = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width: SIZES[size ?? "iphone15"][0], height: SIZES[size ?? "iphone15"][1] }, serviceWorkers: "block", ...CLIPBOARD });
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    if (relay) await relay.plug(ctx);
    if (!CHROMIUM) await page.addInitScript(remember);
    await steady(page);
    if (!rtc) await page.addInitScript(() => { delete window.RTCPeerConnection; });
    await page.addInitScript(tagAudio); // which recording is which (buffer.name, buffer.sfx)
    if (init) await page.addInitScript(init);
    await page.goto(BASE + path);
    if (!path) await page.getByRole("button", { name: "Nerf This!" }).click();
    await page.getByLabel("Your name").fill(name);
    return { ctx, page, errors, name, close: () => ctx.close() };
  }
  const hostLobby = async (h) => { await h.page.getByRole("button", { name: "Host a lobby" }).click(); return h.page.getByTestId("code").innerText(); };
  const sit = (p) => p.page.getByRole("button", { name: "Join the lobby" }).click();
  const question = async (page) => { const h = page.locator("h2.jumbo-text"); await h.waitFor({ timeout: 40_000 }); const t = await h.innerText(); return PLAYABLE.find((p) => p.prompt === t); };
  const options = (p) => p.answers.filter((a) => a.tier !== "miss" && a.tier !== "one-in-a-krillion").map((a) => a.text);
  const holding = (page) => page.getByPlaceholder("You've got the bomb!");
  const shown = (loc, timeout = 5000) => loc.first().waitFor({ timeout: timeout * (CHROMIUM ? 1 : 2) }).then(() => true, () => false);

  test("bomb", async () => {
    const relay = fakeRelay(), a = await friend(relay, "James", { init: roll }), code = await hostLobby(a);
    check("bomb: a four-letter code", /^[A-Z]{4}$/.test(code), code);
    check("bomb: can't start alone", await a.page.getByRole("button", { name: /Waiting for somebody/ }).isDisabled());
    await a.page.getByRole("button", { name: "Copy invite link" }).click();
    const link = await a.page.evaluate(() => navigator.clipboard.readText());
    const b = await friend(relay, "Berke", { path: link.replace(BASE, "") });
    await shot(b.page, "bomb-door");
    await sit(b);
    const c = await friend(relay, "Sanad", { size: "se" });
    await c.page.getByLabel("Lobby code").fill(code.toLowerCase()); await sit(c);
    check("bomb: joined by link and by code, everyone sees everyone", (await Promise.all([a, b, c].map((p) => shown(p.page.getByLabel("Players").getByText("Sanad"))))).every(Boolean) && (await a.page.getByLabel("Players").locator("li").count()) === 3);
    check("bomb: only the host can start or change the rules", !(await b.page.getByRole("button", { name: "Start the show" }).count()) && !(await b.page.locator("select").count()));
    await a.page.getByLabel("Lives", { exact: true }).selectOption("1");
    await b.page.getByText("Stream chat").click();
    await b.page.getByPlaceholder("Say something…").fill("ur all going down"); await b.page.getByRole("button", { name: "Send" }).click();
    check("bomb: chat reaches the others", await shown(a.page.getByText("1 new")));
    await b.page.getByText("Stream chat").click();
    await shot(a.page, "bomb-lobby");
    const small = [...await smallTargets(a.page)], low = await lowContrast(a.page);
    await a.page.getByRole("button", { name: "Start the show" }).click();
    check("bomb: a new prompt is announced to everyone, with time to read", (await Promise.all([a, b, c].map((q) => shown(q.page.getByText("NEW PROMPT · #1"), 15_000)))).every(Boolean));
    await shot(b.page, "bomb-read");
    check("...and nobody has to answer yet", !(await holding(a.page).count()) && (await a.page.getByPlaceholder("Read it first…").count()) === 1);
    await holding(a.page).waitFor({ timeout: 20_000 });
    check("bomb: everyone sees who has it", (await shown(a.page.getByText("You have the bomb!"))) && (await shown(b.page.getByText("James has the bomb", { exact: true }))));
    const cord = await b.page.evaluate(() => { const c = document.querySelector(".arena-fuse"), g = c.getContext("2d"), r = 2 * Math.min(2, devicePixelRatio); return [0.02, 0.3, 0.55, 0.75, 0.95].map((f) => g.getImageData(c.width / 2 + (c.width / 2 - r) * Math.sin(f * 2 * Math.PI), c.height / 2 - (c.height / 2 - r) * Math.cos(f * 2 * Math.PI), 1, 1).data[3] > 100); });
    check("bomb: with 20 of 30 seconds left the cord burns two thirds of the way round, clockwise from the top", cord.join() === "true,true,true,false,false", cord.join());
    const p = await question(b.page), [x, y] = options(p);
    check("bomb: same question for everyone", !!p && (await question(c.page)).id === p.id);
    await a.page.locator("#answer").pressSequentially("zzq");
    check("bomb: the others see what's being typed", await shown(b.page.getByText(/^zzq/)));
    await say(a.page, "zzqx");
    check("bomb: a wrong answer: keep guessing", (await shown(a.page.getByText("Keep guessing!"))) && (await holding(a.page).count()) === 1);
    await b.page.locator("#answer").fill(x); // typed ahead
    await say(a.page, x);
    check("bomb: a good answer throws it on", await shown(holding(b.page)));
    check("...and the host's own table shows it too", await shown(a.page.locator(".seat").getByText(x)));
    check("...and typing ahead survives the pass", (await b.page.locator("#answer").inputValue()) === x);
    await b.page.locator("#answer").press("Enter");
    check("bomb: a repeat doesn't count", (await shown(b.page.getByText(/ALREADY SAID.*by James/))) && (await holding(b.page).count()) === 1);
    await shot(b.page, "bomb-turn");
    await b.page.waitForTimeout(700); // the banner has popped in
    small.push(...await smallTargets(b.page)); low.push(...await lowContrast(b.page));
    await say(b.page, y);
    await holding(c.page).waitFor();
    check("bomb: the Play of the Game isn't given away", !(await c.page.locator("main").innerText()).includes(p.answers.find((q) => q.tier === "one-in-a-krillion").text));
    await shot(c.page, "bomb-se");
    await a.page.locator("#answer").fill("zzqx2");
    check("bomb: it goes off on whoever has it", (await shown(b.page.getByText("Sanad is out."), 30_000)) && await shown(c.page.getByText("You're out.")));
    await shot(b.page, "bomb-boom");
    check("bomb: the same prompt for the next player", (await shown(a.page.getByText("Same prompt! You're up next…"))) && await shown(holding(a.page)) && (await question(a.page)).id === p.id && await shown(b.page.getByText("PROMPT #1")));
    check("...and what they typed ahead is still there", (await a.page.locator("#answer").inputValue()) === "zzqx2");
    await a.page.locator("#answer").press("Enter");
    check("...a wrong guess is still only a wrong guess", await shown(a.page.getByText("“zzqx2”?")));
    await a.page.locator("#answer").fill("zzqx2"); await a.page.locator("#answer").press("Enter");
    check("bomb: last one alive wins", (await shown(b.page.getByRole("heading", { name: "wins!" }).or(b.page.getByRole("heading", { name: "You win!" })), 35_000)) && (await b.page.getByLabel("Final standings").locator("li").count()) === 3);
    check("bomb: my wrong guess can be sent to James", await shown(a.page.getByRole("button", { name: /zzqx”.*should count/ })));
    await b.page.getByText("The Plays of the Game").click();
    check("bomb: the Plays of the Game come at the end", (await b.page.getByText("Play of the Game:").count()) === 1);
    await shot(b.page, "bomb-over");
    small.push(...await smallTargets(b.page)); low.push(...await lowContrast(b.page));
    check("bomb: tap targets", !small.length, [...new Set(small)].join(" | "));
    check("bomb: readable text", !low.length, [...new Set(low)].join(" | "));
    check("bomb: no sideways scrolling", (await Promise.all([a, b, c].map((q) => noSideScroll(q.page)))).every(Boolean));
    await a.page.getByRole("button", { name: "Play again" }).click();
    check("bomb: play again, with the one who was out", await shown(c.page.locator("#answer"), 15_000));
    await b.page.getByRole("button", { name: "Leave this match" }).click();
    check("bomb: leaving a match asks twice", await seen(b.page.getByText("TAP AGAIN TO LEAVE")));
    check("bomb: no errors", ![a, b, c].some((q) => q.errors.length), [a, b, c].flatMap((q) => q.errors).join(" | "));
    await Promise.all([a, b, c].map((q) => q.close()));
  });

  /** Two players on the NHL prompt, with the roll of the dice that deals it first and starts with the host. `late`: the guest's answers never arrive. */
  const nhlMatch = async (late) => {
    const id = "nhl-player-ever", all = [...PACKS.map(([name]) => name), OTHER_PACK], pack = all.find((name) => /Sports/.test(name)), pool = packPool(all.filter((x) => x !== pack));
    const dice = Array.from({ length: 999 }, (_, i) => (i + 1) / 1000).find((r) => shuffle(pool, () => r).at(-1).id === id);
    const relay = fakeRelay(), a = await friend(relay, "James", { size: "desktop", init: `Math.random = () => ${dice};` }), code = await hostLobby(a);
    const b = await friend(relay, "Berke", { path: `?room=${code}`, size: "se" });
    if (late) await b.ctx.route(/\/assets\/answers\//, () => undefined);
    await sit(b);
    await b.page.getByTestId("code").waitFor();
    await a.page.getByRole("button", { name: "All off" }).click();
    await a.page.getByRole("button", { name: /Sports/ }).click();
    await a.page.getByRole("button", { name: "Start the show" }).click();
    check("bomb names: the NHL players are up", (await question(a.page))?.id === id);
    const first = (await Promise.race([a, b].map((q) => holding(q.page).waitFor({ timeout: 60_000 }).then(() => q))));
    return first === a ? [a, b] : [b, a];
  };
  const has = async (q) => shown(holding(q.page), 25_000), box = (q) => input(q.page).inputValue(), picked = (q) => input(q.page).evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd));
  const settles = async (fn) => { for (let i = 0; i < 50 && !(await fn()); i++) await new Promise((r) => setTimeout(r, 100)); return fn(); };
  test("bomb last names", async () => {
    const [x, y] = await nhlMatch(), low = [], small = [];
    await say(x.page, "Tkachuck");
    check("bomb names: a misspelled last name fills in who it is, with the first name selected", (await shown(x.page.getByText("Matthew Tkachuk? Send it, or change the first name."))) && (await box(x)) === "Matthew Tkachuk" && (await picked(x)) === "Matthew", await box(x));
    await y.page.waitForTimeout(500);
    check("...and the mech stays until the second Enter", (await holding(x.page).count()) === 1 && !(await holding(y.page).count()));
    await shot(x.page, "bomb-names-fixed"); low.push(...await lowContrast(x.page)); small.push(...await smallTargets(x.page));
    await input(x.page).press("Enter");
    check("...which throws it", await has(y));
    await say(y.page, "Tkachuk");
    const told = await shown(y.page.getByText("Matthew Tkachuk's been said. Know another one?")); await settles(async () => (await picked(y)) === "Tkachuk");
    const chosen = await picked(y), screen = await y.page.locator("main").innerText();
    check("bomb names: the same last name from the next player: he's been said, and it doesn't say who's left", told && chosen === "Tkachuk" && !/Brady|Keith/.test(screen), `"${await box(y)}", selected "${chosen}"${told ? "" : `, no word of him: ${screen.slice(0, 600).replaceAll("\n", " / ")}`}`);
    await shot(y.page, "bomb-names-said"); low.push(...await lowContrast(y.page)); small.push(...await smallTargets(y.page));
    await y.page.keyboard.type("Brady"); await y.page.keyboard.press("Enter"); // over the selected last name
    check("...Brady alone is no answer, and costs nothing", (await shown(y.page.getByText("“Brady” is too common on its own."))) && (await settles(async () => (await picked(y)) === "Brady")) && (await holding(y.page).count()) === 1);
    await y.page.keyboard.type("Brady Tkachuk"); await y.page.keyboard.press("Enter");
    check("...Brady Tkachuk is", (await has(x)) && await shown(x.page.getByLabel("Already said").getByText("Brady Tkachuk")));
    await say(x.page, "Smith");
    check("bomb names: Smith needs a first name", (await shown(x.page.getByText("“Smith” is too common on its own."))) && (await holding(x.page).count()) === 1);
    await say(x.page, "Ovechkni");
    check("bomb names: a unique one gets its first name", (await shown(x.page.getByText("Spelling fixed."))) && (await box(x)) === "Alex Ovechkin");
    await input(x.page).fill("Sidney Crosby"); await input(x.page).press("Enter"); // changed their mind
    check("...and they can still send something else", (await has(y)) && await shown(y.page.getByLabel("Already said").getByText("Sidney Crosby")));
    check("bomb names: readable, big enough to tap, no errors", !low.length && !small.length && ![x, y].some((q) => q.errors.length), [...low, ...small, ...x.errors, ...y.errors].join(" | "));
    await Promise.all([x, y].map((q) => q.close()));
  });

  // A phone that hasn't got the answers yet can't look at the spelling itself: the host does, and it has to feel the same.
  test("bomb names, answers late", async () => {
    const [x, y] = await nhlMatch(true); // the host starts, as the dice have it
    await say(x.page, "Wayne Gretzky");
    check("answers late: the guest has the mech", (await has(y)) && !(await holding(x.page).count()));
    await say(y.page, "Tkachuck");
    check("answers late: the host fills in who it is, with the first name selected", (await shown(y.page.getByText("Matthew Tkachuk? Send it, or change the first name."))) && (await settles(async () => (await picked(y)) === "Matthew")) && (await box(y)) === "Matthew Tkachuk", `"${await box(y)}", selected "${await picked(y)}"`);
    await say(y.page, "Smith");
    check("...and Smith comes back selected", (await shown(y.page.getByText("“Smith” is too common on its own."))) && (await settles(async () => (await picked(y)) === "Smith")), `"${await box(y)}", selected "${await picked(y)}"`);
    await y.page.keyboard.type("Brady Tkachuk"); await y.page.keyboard.press("Enter");
    check("...typing goes over it, and the full name throws the mech", await has(x), await box(y));
    await Promise.all([x, y].map((q) => q.close()));
  });

  test("bomb slow", async () => {
    const relay = fakeRelay(500), a = await friend(relay, "James", { init: roll }), code = await hostLobby(a);
    const b = await friend(relay, "Berke", { path: `?room=${code}` }); await sit(b);
    await b.page.getByTestId("code").waitFor();
    await a.page.getByRole("button", { name: "All off" }).click();
    await a.page.getByRole("button", { name: /F1/ }).click();
    await a.page.getByRole("button", { name: "Start the show" }).click();
    await holding(a.page).waitFor({ timeout: 25_000 });
    const [x, y] = options(await question(a.page));
    await say(a.page, x);
    await holding(b.page).waitFor();
    const quick = async (text, want) => {
      await b.page.locator("#answer").fill(text);
      return b.page.evaluate((w) => new Promise((ok) => {
        const t = performance.now(), look = () => document.body.innerText.includes(w) ? ok(Math.round(performance.now() - t)) : performance.now() - t > 3000 ? ok(9999) : requestAnimationFrame(look);
        document.querySelector("#answer").form.requestSubmit();
        look();
      }), want);
    };
    const ms = [await quick("zzqx", "“zzqx”?"), await quick(x, "ALREADY SAID"), await quick(y, `✅ ${y}!`)];
    const flown = await b.page.getByLabel("James has the bomb").count();
    check("bomb: over a slow relay (1 s there and back) the verdict is there at once", Math.max(...ms) < (CHROMIUM ? 150 : 600), `${ms.join(" ")} ms`);
    check("...and the mech has flown on already", flown === 1);
    check("...and the host agrees", (await shown(holding(a.page))) && await shown(a.page.getByLabel("Already said").getByText(y)));
    check("bomb: no errors over a slow relay", ![a, b].some((q) => q.errors.length), [a, b].flatMap((q) => q.errors).join(" | "));
    await Promise.all([a, b].map((q) => q.close()));
  }, true); // alone: it's timed, and the others beside it slow it down

  test("bomb cut off", async () => {
    const relay = fakeRelay(), a = await friend(relay, "James", { init: roll }), code = await hostLobby(a);
    const b = await friend(relay, "Berke", { path: `?room=${code}`, size: "se" }); await sit(b);
    await b.page.getByTestId("code").waitFor();
    await a.page.getByRole("button", { name: "Start the show" }).click();
    await holding(a.page).waitFor({ timeout: 25_000 });
    const [x, y, z] = options(await question(a.page));
    await say(a.page, x);
    await holding(b.page).waitFor();
    relay.cut(b.ctx);
    await say(b.page, y);
    check("bomb: a phone's connection dies without a word, and its answer gets there within seconds", await shown(holding(a.page), 7000));
    relay.cut(a.ctx);
    await say(a.page, z);
    check("bomb: the same for the host's", await shown(holding(b.page), 7000));
    check("...who still hosts, with everybody in and nobody a life down", (await a.page.locator("[data-link=host]").count()) === 1 && !(await b.page.locator("[data-link=host]").count()) && (await b.page.locator('.seat [aria-label="2 lives"]').count()) === 2);
    check("bomb: no errors when connections die", ![a, b].some((q) => q.errors.length), [a, b].flatMap((q) => q.errors).join(" | "));
    await Promise.all([a, b].map((q) => q.close()));
  });

  test("bomb host leaves", async () => {
    const relay = fakeRelay(), a = await friend(relay, "James", { init: roll }), code = await hostLobby(a);
    const b = await friend(relay, "Berke", { path: `?room=${code}`, init: roll }); await sit(b);
    await b.page.getByTestId("code").waitFor();
    const c = await friend(relay, "Sanad", { path: `?room=${code}`, init: roll }); await sit(c);
    await a.page.getByLabel("Players").getByText("Sanad").waitFor();
    await b.page.reload();
    check("bomb: a reload goes straight back to the same seat", (await shown(b.page.getByTestId("code"))) && (await a.page.getByLabel("Players").locator("li").count()) === 3);
    await a.page.getByLabel("Lives", { exact: true }).selectOption("5");
    await a.page.getByRole("button", { name: "Start the show" }).click();
    await holding(a.page).waitFor({ timeout: 20_000 });
    await a.page.reload();
    check("bomb: the host reloads and the match goes on", (await shown(a.page.locator("#answer"), 10_000)) && await a.page.locator("[data-link=host]").count() === 1);
    await a.close();
    check("bomb: the host is gone, the next player takes over", await shown(b.page.locator("[data-link=host]"), 20_000));
    check("...the others follow and the match goes on", (await shown(c.page.getByText("gone quiet…").or(c.page.getByLabel("out", { exact: true })), 8000)) && await Promise.any([b, c].map((q) => holding(q.page).waitFor({ timeout: 30_000 }))).then(() => true, () => false));
    check("...the old host is out, and it ends when only one is left", await shown(c.page.getByLabel("out", { exact: true }), 10_000));
    await b.close();
    check("...even for the last one standing", await shown(c.page.getByRole("heading", { name: "You win!" }), 60_000));
    check("bomb: no errors when hosts leave", ![b, c].some((q) => q.errors.length), [b, c].flatMap((q) => q.errors).join(" | "));
    await c.close();
  });

  test("bomb voice", async () => {
    if (!readdirSync(join(DIST, "assets")).some((f) => /\.(m4a|mp3|wav)$/.test(f))) return; // no recordings in this build: nothing to hear
    const relay = fakeRelay(), init = () => {
      Math.random = () => 0.001;
      localStorage["mattillion:sound"] = "on";
      window.heard = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer.duration < 2.9 && !this.buffer.sfx) heard.push([Date.now(), (a[2] ?? this.buffer.duration) * 1000]); return start.apply(this, a); };
    };
    const [a, b, c] = [await friend(relay, "James", { init }), await friend(relay, "Berke", { init }), await friend(relay, "Sanad", { init })], code = await hostLobby(a);
    for (const q of [b, c]) { await q.page.getByLabel("Lobby code").fill(code); await sit(q); await q.page.getByTestId("code").waitFor(); }
    await c.page.getByRole("button", { name: "Sound on. Tap to mute" }).click();
    await c.page.getByRole("button", { name: /Your sound is off/ }).click();
    check("bomb: with the sound off D.Va's button says so, and turns on both", (await shown(c.page.getByRole("button", { name: "Sound on. Tap to mute" }))) && await shown(c.page.getByRole("button", { name: /mute her/ })));
    await c.page.getByRole("button", { name: /mute her/ }).click();
    await a.page.getByLabel("Lives", { exact: true }).selectOption("2");
    await a.page.getByRole("button", { name: "Start the show" }).click();
    const over = b.page.getByRole("heading", { name: /wins!|You win!/ });
    for (const end = Date.now() + 100_000; Date.now() < end && !(await over.count()); await b.page.waitForTimeout(300)) // whoever has it guesses badly, over and over
      for (const q of [a, b, c]) if (await holding(q.page).count()) await q.page.locator("#answer").fill("zzqx", { timeout: 500 }).then(() => q.page.locator("#answer").press("Enter", { timeout: 500 })).catch(() => undefined);
    await b.page.waitForTimeout(9000);
    for (const q of [a, b]) {
      const h = await q.page.evaluate(() => heard), gaps = h.slice(1).map(([t], i) => Math.round(t - h[i][0] - h[i][1]));
      check(`bomb: ${q.name} hears D.Va, one line at a time with a pause between`, h.length > 3 && Math.min(...gaps) > 2000, `${h.length} lines, pauses ${gaps.join(" ")} ms`);
    }
    check("bomb: D.Va muted on one screen stays quiet there", (await c.page.evaluate(() => heard.length)) === 0);
    check("bomb: no errors with her voice", ![a, b, c].some((q) => q.errors.length), [a, b, c].flatMap((q) => q.errors).join(" | "));
    await Promise.all([a, b, c].map((q) => q.close()));
  });

  test("bomb crowd", async () => {
    const relay = fakeRelay(), a = await friend(relay, "James", { init: roll }), code = await hostLobby(a), names = ["Berke", "Braedan", "Sanad", "Josh", "Paolo", "Alex", "Matt", "Phillipa", "Spaceius"];
    const all = [a, ...await Promise.all(names.map(async (n) => { const q = await friend(relay, n, { path: `?room=${code}`, size: "se" }); await sit(q); await q.page.getByTestId("code").waitFor({ timeout: 20_000 }); return q; }))];
    const table = async (n) => {
      const me = all[1].page;
      await a.page.waitForFunction((n) => document.querySelectorAll('[aria-label="Players"] li').length === n, n);
      await a.page.getByRole("button", { name: /Start the show/ }).click();
      await me.getByText("NEW PROMPT · #1").waitFor({ timeout: 20_000 });
      const wide = await Promise.all(all.map((q) => q.page.evaluate(async () => { let w = 0; for (const end = Date.now() + 1500; Date.now() < end; await new Promise(requestAnimationFrame)) w = Math.max(w, document.documentElement.scrollWidth - innerWidth); return w; })));
      check(`bomb: ${n} players, the mech never pokes off the screen`, Math.max(...wide) <= 0, wide.join(" "));
      await shot(me, `bomb-crowd-${n}`);
      const clash = await me.evaluate(() => {
        const r = [...document.querySelectorAll(".seat")].map((s) => [...s.children].slice(0, 2).map((e) => e.getBoundingClientRect())).map(([f, t]) => ({ l: Math.min(f.left, t.left), r: Math.max(f.right, t.right), t: f.top, b: t.bottom }));
        return r.flatMap((x, i) => r.slice(i + 1).filter((y) => Math.min(x.r, y.r) - Math.max(x.l, y.l) > 3 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 3)).length + (r.some((x) => x.l < 0 || x.r > innerWidth) ? 100 : 0);
      });
      check(`bomb: ${n} players fit round the table on a small phone`, !clash && (await me.locator(".seat").count()) === n && (await noSideScroll(me)), String(clash));
    };
    await table(10);
    await Promise.all(all.splice(8).map(async (q) => { await q.page.getByRole("button", { name: "Leave this match" }).click(); await q.page.getByRole("button", { name: "Leave this match" }).click(); await q.page.waitForTimeout(500); await q.close(); }));
    check("bomb: leaving puts you out of the match", await a.page.waitForFunction(() => document.querySelectorAll('.seat [aria-label="out"]').length === 2, null, { timeout: 8000 * PATIENCE }).then(() => true, () => false));
    check("bomb: no errors with a crowd", !all.some((q) => q.errors.length), all.flatMap((q) => q.errors).join(" | "));
    await Promise.all(all.map((q) => q.close()));
    const r2 = fakeRelay(), h = await friend(r2, "James", { init: roll }), c2 = await hostLobby(h);
    const eight = [h, ...await Promise.all(names.slice(0, 7).map(async (n) => { const q = await friend(r2, n, { path: `?room=${c2}`, size: "se" }); await sit(q); await q.page.getByTestId("code").waitFor({ timeout: 20_000 }); return q; }))];
    all.splice(0, all.length, ...eight); a.page = h.page;
    await table(8);
    await Promise.all(eight.map((q) => q.close()));
  }, true); // alone: ten browsers would slow the timed tests down

  test("bomb direct", async () => {
    const relay = fakeRelay(), a = await friend(relay, "James", { rtc: true, init: roll }), code = await hostLobby(a);
    const b = await friend(relay, "Berke", { path: `?room=${code}`, rtc: true }); await sit(b);
    // Playwright's Firefox finds no network address of its own on a test machine, so no page in it can have a direct link; the relay carries this match.
    const network = CHROMIUM || await b.page.evaluate(async () => { const c = new RTCPeerConnection(); c.createDataChannel("x"); await c.setLocalDescription(); for (let i = 0; i < 30 && !/a=candidate/.test(c.localDescription.sdp); i++) await new Promise((r) => setTimeout(r, 100)); return /a=candidate/.test(c.localDescription.sdp); });
    if (network) check("bomb: a direct link to the host opens", await shown(b.page.locator("[data-link=direct]"), 15_000));
    else console.log("SKIP  bomb: a direct link to the host opens  [this browser has no network for WebRTC here]");
    // Categories: the host switches, everyone sees it, and the match keeps to them.
    const chip = (q, n) => q.page.getByRole("button", { name: n });
    await a.page.getByRole("button", { name: "All off" }).click();
    check("bomb: no categories, no match", await shown(a.page.getByRole("button", { name: "Turn on a category" })));
    await chip(a, /F1/).click();
    check("bomb: guests see the host's categories but can't change them", (await b.page.waitForFunction(() => document.querySelectorAll("button[aria-pressed=true]:disabled").length === 1, null, { timeout: 5000 }).then(() => true, () => false)) && await chip(b, /F1/).isDisabled());
    await shot(b.page, "bomb-categories");
    await a.page.getByRole("button", { name: "Start the show" }).click();
    await holding(a.page).waitFor({ timeout: 25_000 });
    const p = await question(a.page), [x, y] = options(p);
    check("bomb: only prompts from those categories", p.category === "F1", p.category);
    const z = options(p)[2];
    await say(a.page, "zzqx"); await a.page.getByText("Keep guessing!").waitFor(); await say(a.page, "zzqy"); await a.page.getByText("“zzqy”?").first().waitFor(); await say(a.page, x);
    await holding(b.page).waitFor(); await shot(b.page, "bomb-fuse"); await say(b.page, y);
    check("bomb: wrong twice, then right: the same prompt when it's back", (await shown(holding(a.page))) && (await question(a.page)).id === p.id && !(await a.page.getByText("FRESH PROMPT").count()));
    check("bomb: a lost life, and the same prompt for the next player", (await shown(b.page.getByText("Same prompt! You're up next…"), 30_000)) && await shown(holding(b.page)));
    await a.page.locator("#answer").fill("typed for the old prompt");
    await say(b.page, z);
    check("bomb: back at the one who lost a life on it: a fresh prompt", (await shown(a.page.getByText("FRESH PROMPT"))) && await shown(b.page.getByText("James already lost a life on that one.")));
    check("bomb: the old prompt is crossed out", await shown(b.page.locator("s", { hasText: p.prompt })));
    await shot(a.page, "bomb-fresh");
    check("...on both screens, and what was typed for the old one is gone", (await shown(a.page.getByText("NEW PROMPT · #2"), 8000)) && await shown(b.page.getByText("NEW PROMPT · #2")) && (await a.page.locator("#answer").inputValue()) === "");
    await a.page.locator("#answer").fill("zzqx2"); await a.page.locator("#answer").press("Enter");
    check("bomb: Enter while reading throws when the fuse is lit", (await shown(a.page.getByText("Ready!"))) && await shown(a.page.getByText("“zzqx2”?"), 8000));
    const wrong = await friend(relay, "Josh", { path: "?room=ZZZZ" }); await sit(wrong);
    check("bomb: a wrong code says so", await shown(wrong.page.getByText("Nobody's answering"), 15_000));
    await Promise.all([a, b, wrong].map((q) => q.close()));
  });

  test("sound", async () => {
    const { page, ctx, outside, close } = await player({ save: { "mattillion:sound": "on" }, init: () => {
      window.playing = new Set();
      HTMLMediaElement.prototype.play = function () { playing.add(this); return Promise.resolve(); };
      window.woken = 0; // an iPhone's audio: asleep until a tap resumes it
      Object.defineProperty(AudioContext.prototype, "state", { get: () => (woken ? "running" : "suspended") });
      AudioContext.prototype.resume = () => (woken++, Promise.resolve());
      HTMLMediaElement.prototype.pause = function () { playing.delete(this); };
    } });
    await ctx.route("https://itunes.apple.com/**", (r) => { const t = new URL(r.request().url()).searchParams.get("term"); return r.fulfill({ json: { results: [{ artistName: "Brian Tyler", trackName: "Formula 1 Theme", previewUrl: "https://x.invalid/a.m4a", trackViewUrl: "https://x.invalid", t }] }, headers: { "access-control-allow-origin": "*" } }); });
    await queue(page);
    check("the first tap wakes sleeping audio", (await page.evaluate(() => woken)) > 0);
    for (let i = 0; i < 3; i++) { const p = await current(page); if (p.id === "f1-driver") break; await say(page, good(p)); await next(page); }
    await page.getByText("Formula 1 Theme").waitFor();
    await page.clock.runFor(2000);
    check("sound on: a theme plays", (await page.evaluate(() => playing.size)) === 1 && outside.length > 0);
    await page.getByRole("button", { name: "Sound on" }).click();
    check("muting stops the music at once", (await page.evaluate(() => playing.size)) === 0);
    await close();
  });

  // James's own recordings (src/sfx): the menu song only with the sound on, looping from its first note the moment its fade-out ends; two sounds at most after an answer.
  test("his sounds", async () => {
    if (!readdirSync(join(DIST, "assets")).some((f) => /\.(m4a|mp3|wav)$/.test(f))) return; // no recordings in this build
    const hasSong = readdirSync(join(DIST, "assets")).some((f) => /^menu-[\w-]{8}\.(m4a|mp3|wav)$/.test(f));
    const song = (page) => page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /\/menu-[\w-]{8}\./.test(n)));
    const off = await player();
    await off.page.clock.runFor(3000);
    await off.page.waitForTimeout(1500);
    check("sound off: the menu song isn't downloaded", !(await song(off.page)).length, (await song(off.page)).join(" "));
    await off.close();
    const { page, errors, close } = await player({ save: { "mattillion:sound": "on" }, init: () => {
      window.rec = [];
      window.stopped = [];
      const start = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.sfx) rec.push({ name: this.buffer.name, loop: this.loop, loopEnd: this.loopEnd, when: a[0] ?? 0, from: a[1] ?? 0, length: a[2] ?? this.buffer.duration, duration: this.buffer.duration }); return start.apply(this, a); };
      AudioBufferSourceNode.prototype.stop = function (...a) { if (this.buffer?.sfx) stopped.push(this.buffer.name); return stop.apply(this, a); };
      window.tones = 0; // the game's own made-up sounds, the menu's ambient tune among them
      const tone = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...a) { tones++; return tone.apply(this, a); };
    } });
    await page.mouse.click(3, 420); // a tap wakes the audio
    if (!hasSong) {
      await page.clock.runFor(6000);
      check("sound on, no song: the menu plays the game's ambient tune, and no recording", await page.evaluate(() => tones > 0 && !rec.length), JSON.stringify(await page.evaluate(() => ({ tones, rec }))));
      await queue(page);
    }
    let loop;
    if (hasSong) {
      for (const end = Date.now() + 20_000 * PATIENCE; Date.now() < end && !loop; await page.waitForTimeout(250)) loop = (await page.evaluate(() => rec)).find((r) => r.name === "menu");
      check("sound on: the menu song plays, looping", !!loop?.loop, JSON.stringify(loop ?? null));
      if (loop) check("...from its first note again once its fade-out is over, without the silence at its end", loop.loopEnd > loop.duration - 6 && loop.loopEnd < loop.duration - 1, `loop ends at ${loop.loopEnd.toFixed(2)} of ${loop.duration.toFixed(2)} s`);
      await queue(page);
      check("...and stops when the match starts", await soon(() => page.evaluate(() => stopped.includes("menu"))));
    }
    if (readdirSync(join(DIST, "assets")).some((f) => /^arriving-[\w-]{8}\./.test(f))) {
      // Queue Up: his arriving first, then queue once it's over
      const recs = await page.evaluate(() => rec), [arr, q] = ["arriving", "queue"].map((n) => recs.find((r) => r.name === n));
      check("queue up: arriving, then queue right after it", !!arr && !!q && q.when >= arr.when + arr.length - 0.05, JSON.stringify({ arr, q }));
    }
    const p = await current(page), before = (await page.evaluate(() => rec)).length, tonesBefore = await page.evaluate(() => tones);
    await say(page, good(p));
    await page.waitForTimeout(500);
    const all = (await page.evaluate(() => rec)).slice(before).map((r) => r.name), after = all.filter((n) => n !== "souls"); // the points chime on top, on his word
    check("an answer: two sounds at most, its own and the zone call, and never the rappel walk", after.length <= 2 && after.every((n) => ["hit", "ding", "wipe", "gong", "say-capture", "say-gong"].includes(n)), after.join(" "));
    const chimed = await page.evaluate((t) => ({ tones: tones - t, souls: document.querySelectorAll(".soul").length }), tonesBefore);
    const hisSouls = all.filter((n) => n === "souls").length; // his souls.m4a, once per soul, if it's in this build
    check("...and the points chime in, one per soul", chimed.souls > 0 && (hisSouls ? hisSouls === chimed.souls : chimed.tones >= 2 * chimed.souls), JSON.stringify({ ...chimed, hisSouls }));
    await next(page);
    await current(page); // the next question is up (Firefox crossfades it in a beat later)
    await soon(() => page.evaluate(() => rec.some((r) => r.name === "start")));
    const start = (await page.evaluate(() => rec)).filter((r) => r.name === "start").pop();
    check("the next question: his start, whole", !!start && start.from === 0 && start.length >= start.duration - 0.01, JSON.stringify(start ?? (await page.evaluate(() => ({ decoded: window.decoded, undecodable: window.undecodable })))));
    check("no errors", !errors.length, errors.join(" | "));
    await close();
  });

  test("flyers", async () => {
    const { page, errors, close } = await player();
    check("no hero select on the start screen", !(await page.getByRole("radio").count()) && !(await page.getByText(/hero select/i).count()));
    await page.clock.runFor(17_000);
    check("one flyer at a time", (await page.locator(".flyer").count()) === 1);
    await queue(page);
    const p = await current(page), secs = (sel) => page.evaluate((s) => Math.max(...document.getAnimations().filter((a) => a.effect.target?.closest(s)).map((a) => a.effect.getComputedTiming().endTime)) / 1000, sel);
    check("the rope is there", await page.locator(".ropes .rope").isVisible());
    if (!existsSync(join(ROOT, "src/sprites/climb-attacker.png"))) check("nobody on it until the attacker is drawn", !(await page.locator(".rappel").count()));
    check("drone feed: under a second", (await secs(".drone")) < 1, String(await secs(".drone")));
    const wipe = p.answers.find((a) => a.tier === "deep-cut");
    // The squad is gone in about four seconds, so count the most flyers seen at once rather than look afterwards.
    // The squad is held still once four are up, so its pictures can be looked at; it flies on afterwards.
    await page.evaluate(() => { window.most = 0; new MutationObserver(() => { const n = document.querySelectorAll(".flyer").length; window.most = Math.max(window.most, n); if (n >= 4 && !window.held) (window.held = true, document.querySelectorAll(".flyer").forEach((f) => f.getAnimations().forEach((a) => a.pause()))); }).observe(document.body, { childList: true, subtree: true }); });
    await say(page, wipe?.text ?? good(p));
    await page.locator(".breach").waitFor({ state: "attached" });
    check("breach: the boards are gone within a second", (await secs(".breach")) <= 1, String(await secs(".breach")));
    const edge = (sel, side) => page.locator(sel).first().evaluate((e, s) => e.getBoundingClientRect()[s], side);
    check("the card's rope keeps off the text", (await edge(".card-rope .rope", "top")) >= (await edge("section:has(> .card-row) > p", "bottom")) && (await edge(".card-rope .rope", "bottom")) <= (await edge(".card-row + p", "top")));
    if (wipe) check("a squad on a Team Wipe", await soon(() => page.evaluate(() => window.most >= 4)), String(await page.evaluate(() => window.most)));
    if (wipe && (await page.evaluate(() => window.held))) {
      // Each flyer faces the way it flies (the pictures face right; going left flips them), and a picture's frames are all the same size, so the loop can't jump.
      const ways = await page.evaluate(() => [...document.querySelectorAll(".flyer")].map((f) => {
        const a = f.getAnimations()[0], end = a.effect.getComputedTiming().endTime, x = (t) => ((a.currentTime = end * t), f.getBoundingClientRect().x);
        const moves = Math.sign(x(0.55) - x(0.45)), sprite = f.querySelector(".sprite"), imgs = [...sprite.querySelectorAll("img")];
        return { left: f.classList.contains("flyer-left"), moves, flipped: getComputedStyle(sprite).scale.startsWith("-1"), size: sprite.offsetWidth, frames: imgs.length, sizes: [...new Set(imgs.map((i) => `${i.naturalWidth}x${i.naturalHeight}`))] };
      }));
      check("the squad flies both ways", ways.some((w) => w.left) && ways.some((w) => !w.left), JSON.stringify(ways));
      check("every flyer faces the way it flies", ways.every((w) => w.moves === (w.left ? -1 : 1) && w.flipped === w.left), JSON.stringify(ways));
      check("a flyer's frames are all one size", ways.every((w) => w.sizes.length === 1), JSON.stringify(ways));
      check("the squad has big and small flyers", ways.some((w) => w.size === 64) && ways.some((w) => w.size === 128), JSON.stringify(ways));
      await shot(page, `flyer-squad-${ENGINE}`);
      for (const size of [128, 64]) {
        const one = page.locator(`.flyer .sprite[style*="width: ${size}px"]`).first();
        if (SHOTS && (await one.count())) console.log(`SHOT flyer-${size} ${(await one.screenshot({ type: "png", scale: "css" })).toString("base64")}`);
      }
      await page.evaluate(() => document.querySelectorAll(".flyer").forEach((f) => f.getAnimations().forEach((a) => a.finish())));
    }
    check("no errors", !errors.length, errors.join(" | "));
    await close();
  });

  // The climber, with throwaway pictures: a copy of the game gets them and is built, so they never touch src/sprites.
  test("climber", async () => {
    const copy = mkdtempSync(join(tmpdir(), "lijillion-climber-")), at = `http://localhost:${PORT + 1}/`;
    let served;
    try {
      for (const f of ["src", "scripts", "public", "index.html", "package.json", "tsconfig.json", "vite.config.ts"]) cpSync(join(ROOT, f), join(copy, f), { recursive: true });
      symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
      const art = join(copy, "src/sprites");
      for (const f of readdirSync(art)) if (/-attacker/i.test(f)) rmSync(join(art, f));
      for (const [f, rgb] of [["climb-attacker", [200, 60, 60]], ["climb-attacker-2", [60, 200, 60]], ["slip-attacker", [60, 60, 200]]]) writeFileSync(join(art, `${f}.png`), square(rgb));
      const vite = join(copy, "node_modules/vite/bin/vite.js");
      await new Promise((ok, no) => spawn(process.execPath, [vite, "build"], { cwd: copy, stdio: "ignore" }).on("exit", (c) => (c ? no(new Error("the copy didn't build")) : ok())));
      served = spawn(process.execPath, [vite, "preview", "--port", String(PORT + 1), "--strictPort", "--bypass-lock"], { cwd: copy, stdio: "ignore" });
      for (let i = 0; i < 50 && !(await fetch(at).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
      const { page, errors, close } = await player({ base: at });
      const src = (sel) => page.locator(`${sel} img`).evaluateAll((e) => e.map((x) => x.src));
      // Every pose the climber takes, with its pictures, as it happens: a pose lasts 1.5 s, and a slow engine would look after it is over.
      await page.evaluate(() => {
        const seen = (window.poses = []), note = (el) => el.classList?.contains("rappel") && seen.push({ kind: el.className, pose: el.dataset.pose, srcs: [...el.querySelectorAll("img")].map((i) => i.src) });
        new MutationObserver((ms) => ms.forEach((m) => { note(m.target.closest?.(".rappel") ?? m.target); m.addedNodes.forEach((n) => n.nodeType === 1 && (note(n), n.querySelectorAll(".rappel").forEach(note))); })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-pose", "class"] });
      });
      /** The pictures of the first `kind` climber seen in `pose` since `from`, or undefined. */
      const posed = async (kind, pose, from = 0) => { let got; await soon(async () => (got = await page.evaluate(([k, p, f]) => window.poses.slice(f).find((x) => x.kind.includes(k) && x.pose === p)?.srcs, [kind, pose, from]))); return got; };
      const mark = () => page.evaluate(() => window.poses.length);
      await queue(page);
      const p = await current(page), [still] = await src(".rappel-round");
      check("climber: on the rope during a question", !!still && (await page.locator(".rappel-round img").first().evaluate((i) => i.naturalWidth)) === 64);
      await say(page, p.answers.find((a) => a.tier === "deep-cut" || a.tier === "rare").text);
      check("...climbs on a hit, both frames", (await posed("rappel-up", "climb"))?.length === 2);
      await page.clock.runFor(2000);
      check("...cheers after a Headshot or better (not drawn: the climb picture)", (await posed("rappel-up", "cheer"))?.[0] === still);
      await next(page); await current(page);
      const whiff = await mark();
      await page.clock.runFor(26_000);
      const slip = await posed("rappel-slip", "slip", whiff);
      check("...slips on a whiff", !!slip && slip[0] !== still);
      await page.clock.runFor(2000);
      check("...and catches", (await posed("rappel-slip", "climb", whiff))?.[0] === still);
      check("climber: no errors", !errors.length, errors.join(" | "));
      await close();
    } finally {
      served?.kill();
      rmSync(copy, { recursive: true, force: true });
    }
  });

  test("motion", async () => {
    const { page, close } = await player({ reducedMotion: "reduce", save: { "mattillion:dives": JSON.stringify({ "2026-12-24": done("2026-12-24") }) }, init: () => { window.vt = 0; const f = document.startViewTransition; document.startViewTransition = function (c) { vt++; return f.call(document, c); }; } });
    const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect.getComputedTiming().duration > 20 && (a.effect.target?.checkVisibility() ?? true)).map((a) => a.animationName ?? a.transitionProperty));
    await page.waitForTimeout(700);
    check("reduced motion: the start screen is still, no snow", !(await moving()).length && !(await page.locator(".flake").first().isVisible()), (await moving()).join());
    await queue(page);
    const p = await current(page);
    await say(page, p.answers.find((a) => a.tier === "one-in-a-krillion").text);
    await page.getByText("You said “").waitFor();
    check("reduced motion: no fireworks, shake, call or view transitions", !(await moving()).length && !(await page.locator(".spark").first().isVisible()) && !(await page.locator(".goal-call").isVisible()) && !(await page.locator(".breach").isVisible()) && !(await page.locator(".flyer").count()) && (await page.evaluate(() => vt)) === 0);
    check("reduced motion: points don't count up", (await page.getByText(/^\+\d+ pts$/).innerText()).toLowerCase() === "+100 pts");
    await close();
  });

  test("saves", async () => {
    const old = JSON.parse(readFileSync(join(ROOT, "scripts/qa-save.json"), "utf8")), was = JSON.parse(old["mattillion:dives"]);
    const { page, errors, close } = await player({ at: "2026-12-23T12:00:00", save: old });
    check("a save from the live version loads: resume, 2-day streak", (await seen(page.getByRole("button", { name: /Resume today/ }))) && (await seen(page.getByText("2-day streak"))));
    check("...packs too", /[^0]\d* prompts/.test(await page.getByText("for Practice & Nerf This!").innerText()));
    await queue(page);
    check("...at round 5 of the same seven", (await current(page)).id === was["2026-12-23"].ids[4]);
    await finish(page, 3);
    const now = await saved(page);
    check("...finished days untouched", ["2026-12-21", "2026-12-22"].every((k) => JSON.stringify(now[k]) === JSON.stringify(was[k])) && JSON.stringify(now["2026-12-23"].outcomes.slice(0, 4)) === JSON.stringify(was["2026-12-23"].outcomes));
    await page.getByRole("button", { name: "Come back tomorrow" }).click();
    await page.getByRole("button", { name: "Career Profile" }).click();
    check("...career counts 3 matches", (await page.locator("dl").innerText()).startsWith("3"));
    check("no errors", !errors.length, errors.join(" | "));
    await close();
    // A half-played match whose last prompt was since cut from the bank.
    const rec = done("2026-12-24"); rec.ids[6] = "cut-from-the-bank"; rec.outcomes.length = 6;
    const q = await player({ at: "2026-12-24T12:00:00", save: { "mattillion:dives": JSON.stringify({ "2026-12-24": rec }) } });
    await queue(q.page);
    check("a half-played match whose prompt was cut still ends in the recap", await q.page.getByText("Scoreboard").waitFor({ timeout: 3000 * PATIENCE }).then(() => true, () => false), q.errors[0]);
    await q.close();
    for (const bad of ["null", "[]", "{oops", '"x"']) {
      const b = await player({ save: { "mattillion:dives": bad, "mattillion:off-packs": bad } }).catch(() => undefined);
      check(`a broken save (${bad}) still opens`, !!b && !b.errors.length);
      await b?.close();
    }
  });

  test("storage", async () => {
    for (const [name, init] of [
      ["blocked", () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } })],
      ["full", () => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; }],
    ]) {
      const { page, errors, close } = await player({ init });
      await queue(page);
      await finish(page);
      await page.getByRole("button", { name: "Come back tomorrow" }).click();
      check(`storage ${name}: a whole match plays and shows as done`, (await seen(page.getByText("Match #1 · done"))) && !errors.length, errors.join(" | "));
      await close();
    }
  });

  test("offline", async () => {
    const { page, ctx, errors, close } = await player({ sw: true, at: undefined });
    await page.evaluate(() => navigator.serviceWorker.ready);
    const files = Object.values(JSON.parse(readFileSync(join(site, "asset-manifest.json"), "utf8"))).filter((f) => f.file.includes("/answers/")), late = files.filter((f) => !f.v).map((f) => f.file.match(/(\w+)\.json\.js$/)[1]);
    // The songs and albums aren't saved ahead, only today's.
    const today = diveFor(await page.evaluate(() => new Date().toLocaleDateString("en-CA"))).flatMap((p) => p.alsoValid?.split("#")[0] ?? []).filter((l, i, all) => late.includes(l) && all.indexOf(l) === i), lists = files.length - late.length + today.length;
    // WebKit's own offline switch breaks the reload itself; there only the server goes quiet, like a phone with one bar.
    const offline = (on) => (ENGINE === "webkit" ? undefined : ctx.setOffline(on));
    const t0 = Date.now();
    const count = () => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).filter((r) => r.url.includes("/answers/")).length; return n; });
    while ((await count()) < lists && Date.now() - t0 < 40_000 * PATIENCE) await page.waitForTimeout(500);
    check("every answer file is cached for offline, and of the songs and albums only today's", (await count()) === lists, `${await count()}/${lists} after ${Math.round((Date.now() - t0) / 1000)} s, ${late.length - today.length} left out`);
    await offline(true);
    server.kill("SIGSTOP"); // service workers have their own network path: stop the server too
    await page.reload();
    await page.getByRole("button", { name: "Queue Up" }).click();
    let lazy = 0;
    for (let i = 0; i < 7; i++) {
      const p = await current(page), fromList = p.alsoValid && validAnswers(p).find((a) => a.tier === "deep-cut" && !p.answers.includes(a));
      await say(page, fromList ? fromList.text : good(p));
      await page.getByText("You said “").waitFor();
      if (fromList && (await page.getByText("+85 pts").waitFor({ timeout: 3000 * PATIENCE }).then(() => true, () => false))) lazy++;
      await page.getByRole("button", { name: /Next round|See the results/ }).click();
    }
    await recap(page);
    check("offline: reload and a whole match, with answers from lazy lists", lazy > 0, `${lazy} list answers`);
    server.kill("SIGCONT");
    await offline(false);
    // Files land whole, as on GitHub Pages: a server that reads index.html mid-write answers with an empty page, and the game would keep that one for offline.
    const put = (f, text) => { writeFileSync(`${f}.new`, text); renameSync(`${f}.new`, f); };
    // A deploy caught halfway: the page names a new main bundle that isn't there yet, and the old one is gone.
    const html = readFileSync(join(site, "index.html"), "utf8"), main = html.match(/assets\/(index-[^"]+\.js)/)[1], fresh = "index-NEWBUILD.js";
    const bank = html.match(/assets\/(bank-[^"]+\.js)/)[1], file = (f) => join(site, "assets", f), text = readFileSync(file(main), "utf8");
    renameSync(file(bank), file("bank-NEWBUILD.js"));
    rmSync(file(main));
    put(join(site, "index.html"), html.replace(main, fresh).replace(bank, "bank-NEWBUILD.js"));
    check("after a deploy, a tab opened before it still gets its own scripts", await page.evaluate((f) => fetch(f).then(async (r) => r.ok && !/html/.test(r.headers.get("content-type"))), `./assets/${bank}`));
    await page.reload();
    await page.waitForTimeout(500);
    server.kill("SIGSTOP"); await offline(true);
    await page.reload();
    check("offline after half an update: the old build still opens whole", await seen(page.getByRole("button", { name: "Practice" })), await page.evaluate(() => `${document.body?.innerText}`.replace(/\s+/g, " ").slice(0, 100)).catch((e) => e.message));
    server.kill("SIGCONT"); await offline(false);
    // The rest of the deploy lands, with one new list.
    put(file(fresh), "window.build = 2;\n" + text);
    put(file("answers/BRAND_NEW.json.js"), "//new001\nexport default {}");
    const mf = JSON.parse(readFileSync(join(site, "asset-manifest.json"), "utf8").replaceAll(main, fresh));
    const changed = Object.values(mf).find((f) => f.file.endsWith("/F1_DRIVERS.json.js")); // same name, new content
    put(join(site, changed.file), readFileSync(join(site, changed.file), "utf8").replace(/.*/, "//build002") + "\n//build 2");
    changed.v = "build002";
    put(join(site, "asset-manifest.json"), JSON.stringify({ ...mf, new: { file: "assets/answers/BRAND_NEW.json.js", v: "new001" } }));
    await page.reload();
    await page.getByRole("button", { name: "Practice" }).waitFor();
    check("an installed player gets the new build on the next open", await page.evaluate(() => window.build === 2));
    const has = () => page.evaluate(async () => !!(await caches.match("./assets/answers/BRAND_NEW.json.js")));
    for (let i = 0; i < 50 && !(await has()); i++) await page.waitForTimeout(500);
    check("...and its new lists offline too", await has());
    const renewed = () => page.evaluate(async (f) => (await (await caches.match("./" + f)).text()).includes("//build 2"), changed.file);
    for (let i = 0; i < 40 && !(await renewed()); i++) await page.waitForTimeout(500);
    check("...and a list that changed under the same name", await renewed());
    server.kill("SIGSTOP"); await offline(true);
    await page.reload();
    await page.getByRole("button", { name: "Queue Up" }).or(page.getByRole("button", { name: "See today" })).waitFor();
    check("...and offline it's still the new build", await page.evaluate(() => window.build === 2));
    server.kill("SIGCONT");
    check("offline/update: no page errors", !errors.filter((e) => !/Failed to load|ERR_|cannot parse response|Load failed|access control checks|connection was lost|not a valid JavaScript MIME type/i.test(e)).length, errors.join(" | ")); // each engine's words for "the old build's file is gone"
    await close();
  }, true);

  test("songs offline", async () => {
    // Every pack but Music is off, and today's match has this year's albums in it.
    const k = "2026-12-25";
    const { page, ctx, errors, close } = await player({ sw: true, save: { "mattillion:off-packs": JSON.stringify([...PACKS.map(([n]) => n).filter((n) => !n.endsWith(" Music")), OTHER_PACK]), "mattillion:dives": JSON.stringify({ [k]: { ids: ["album-2026", "f1-driver"], outcomes: [], playedOn: k } }) } });
    const files = Object.values(JSON.parse(readFileSync(join(site, "asset-manifest.json"), "utf8"))).filter((f) => f.file.includes("/answers/")), late = new Set(files.filter((f) => !f.v).map((f) => f.file.match(/(\w+)\.json\.js$/)[1])), isLate = (p) => late.has(p.alsoValid?.split("#")[0]);
    const kept = () => page.evaluate(async () => { let all = []; for (const k of await caches.keys()) all.push(...(await (await caches.open(k)).keys()).map((r) => r.url)); return all.filter((u) => u.includes("/answers/")).map((u) => u.match(/([\w-]+)(\.json)?\.\w+$/)[1]); });
    const t0 = Date.now(), all = files.length - late.size + 1;
    while ((await kept()).length < all && Date.now() - t0 < 40_000 * PATIENCE) await page.waitForTimeout(500);
    check("today's album list is kept, the other songs and albums aren't downloaded", (await kept()).filter((n) => late.has(n)).join() === "ALBUMS_2026", (await kept()).filter((n) => late.has(n)).join());
    if (ENGINE !== "webkit") await ctx.setOffline(true);
    server.kill("SIGSTOP");
    await page.reload();
    await queue(page);
    const p = await current(page), a = validAnswers(p).find((x) => x.tier === "deep-cut" && !p.answers.includes(x));
    await say(page, a.text);
    check("offline: today's album round still counts an answer from its list", p.id === "album-2026" && await page.getByText("+85 pts").waitFor({ timeout: 3000 * PATIENCE }).then(() => true, () => false), a.text);
    // Practice with only music on: prompts whose list never came make way for others.
    await page.reload();
    await page.getByRole("button", { name: "Practice" }).click();
    const got = [];
    for (let i = 0; i < 4; i++) {
      await input(page).waitFor({ timeout: 40_000 });
      const q = await current(page);
      got.push(q);
      await say(page, good(q));
      await page.getByRole("button", { name: "Next round" }).click({ timeout: 10_000 * PATIENCE });
    }
    check("offline: Practice deals music that this phone can judge", got.every((q) => q.category === "Music" && (!isLate(q) || q.alsoValid === "ALBUMS_2026")), got.map((q) => q.id).join(", "));
    server.kill("SIGCONT");
    check("songs offline: no page errors", !errors.filter((e) => !/Failed to load|ERR_|cannot parse response|Load failed|access control checks|connection was lost|NetworkError/i.test(e)).length, errors.join(" | "));
    await close();
  }, true);

  test("flaky network", async () => {
    const { page, ctx, close } = await player();
    const once = new Set();
    let dead = false;
    await ctx.route(/\/assets\/answers\//, (r) => { const u = r.request().url(); if (!dead && once.has(u)) return r.continue(); once.add(u); return r.abort(); });
    const until = async (loc) => { for (let i = 0; i < 60 && !(await loc.count()); i++) await page.clock.runFor(500), await page.waitForTimeout(50); return (await loc.count()) > 0; };
    await queue(page);
    check("answers that don't arrive the first time are asked for again", await until(input(page)));
    dead = true;
    await page.reload();
    await page.getByRole("button", { name: "Practice" }).click();
    check("no connection: it says so, and nothing is judged without its answers", (await until(page.getByRole("button", { name: "Try again" }))) && !(await input(page).count()));
    dead = false;
    await page.getByRole("button", { name: "Try again" }).click();
    check("...and Try again goes on", await until(input(page)));
    await close();
  });

  test("install", async () => {
    const m = JSON.parse(readFileSync(join(DIST, "manifest.webmanifest"), "utf8")), png = (f) => { const b = readFileSync(join(DIST, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
    check("manifest: name, start_url, standalone, 192 and 512 icons of the right size", !!m.name && m.start_url === "./" && m.display === "standalone" && ["192x192", "512x512"].every((s) => m.icons.some((i) => i.sizes === s)) && m.icons.every((i) => png(i.src) === i.sizes));
    check("apple-touch-icon is 180x180 and linked", png("apple-touch-icon.png") === "180x180" && readFileSync(join(DIST, "index.html"), "utf8").includes('rel="apple-touch-icon"'));
    // A list that imports the main bundle would start another build's whole game on top of this one after a deploy.
    const linked = readdirSync(join(DIST, "assets/answers")).filter((f) => /\bimport\b[^;`]{0,80}["'`]\.\.?\//.test(readFileSync(join(DIST, "assets/answers", f), "utf8").slice(0, 300)));
    check("answer lists stand alone", !linked.length, linked.slice(0, 5).join(", "));
    // The game's own file names no bank and no list, or every new prompt would make everyone download the game again.
    const game = readFileSync(join(DIST, readFileSync(join(DIST, "index.html"), "utf8").match(/assets\/index-[^"]+\.js/)[0]), "utf8");
    check("the game's file doesn't depend on the prompts", !/bank-[0-9a-f]{8}|[A-Z0-9_]{4,}\.json/.test(game));
    // Answers in the built files: a spread of hand answers and fun facts, long enough not to turn up by chance.
    const read = (dir) => readdirSync(join(DIST, dir)).filter((f) => /\.(js|txt)$/.test(f) && !/^common\b/.test(f)).map((f) => readFileSync(join(DIST, dir, f), "utf8")).join("\n").replace(/[A-Z0-9_]+\.json/g, ""); // list file names (BLACKPINK_SONGS.json) are no answers
    const open = ["lib/daily.ts", "lib/music.ts", "lib/scoring.ts", "components/StartScreen.tsx", "components/Climb.tsx", "lib/climb.ts"].map((f) => readFileSync(join(ROOT, "src", f), "utf8")).join("\n"); // pack and theme names ("Hearthstone") and the start screen ("China 2027 awaits"), the tower's zone names ("Control Center") and rank messages are no secret
    const all = PLAYABLE.flatMap((p) => p.answers.flatMap((a) => [a.text, a.funFact])).filter((t) => t && t.length >= 9 && /[a-z]/i.test(t) && !open.includes(t));
    // Whole words only: React's own "glyphOrientationHorizontal" isn't the answer "Orientation". "\\n" in a string ends a word too.
    const says = (js, t) => { for (let at = js.indexOf(t); at >= 0; at = js.indexOf(t, at + 1)) if ((!/\p{L}/u.test(js[at - 1] ?? "") || /\\[nrt]/.test(js.slice(at - 2, at))) && !/\p{L}/u.test(js[at + t.length] ?? "")) return true; return false; };
    // Seconds of searching: it lets the tests beside it run every 50 ms, or their waits run out while nobody looks at the page.
    const leaks = async (js, every) => {
      const out = [];
      for (let i = 0, t0 = Date.now(); i < all.length; i += every) {
        if (says(js, all[i])) out.push(all[i]);
        if (Date.now() - t0 > 50) { await new Promise((r) => setImmediate(r)); t0 = Date.now(); }
      }
      return out;
    };
    const found = [...new Set([...await leaks(read("assets"), 5), ...await leaks(read("assets/answers"), 60)])];
    check("no answer or fun fact in plain text in dist", !found.length, found.slice(0, 12).join(", "));
  });

  test("heavy", async () => {
    // The 225k-game list on a slow phone: whatever it costs must be paid before the clock starts.
    const { page, ctx, close } = await player({ at: "2026-12-24T12:00:00", save: { "mattillion:dives": JSON.stringify({ "2026-12-24": { ids: ["f1-driver", "video-game", "tv-show"], outcomes: [], playedOn: "2026-12-24" } }) } });
    await page.clock.resume();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.evaluate(() => { window.any = []; new PerformanceObserver((l) => any.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); });
    // Long tasks that overlap a round with its clock running (from when its answer box appeared).
    await page.evaluate(() => {
      window.long = []; let since = Infinity;
      new MutationObserver(() => { const on = !!document.querySelector("#answer"); since = on ? Math.min(since, performance.now()) : Infinity; }).observe(document.body, { childList: true, subtree: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.startTime > since) long.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] });
    });
    await queue(page);
    const starts = [], waits = [];
    for (let i = 0; i < 3; i++) {
      const t = Date.now();
      await input(page).waitFor({ timeout: 60_000 });
      waits.push(`${((Date.now() - t) / 1000).toFixed(1)} s`);
      await page.waitForTimeout(3000);
      starts.push((await page.locator("[role=timer]").innerText()).split("\n")[0]);
      if (i < 2) { await say(page, good(await current(page))); await page.getByRole("button", { name: "Next round" }).click({ timeout: 60_000 }); }
    }
    const long = await page.evaluate(() => long), worst = Math.max(0, ...long), any = Math.max(0, ...await page.evaluate(() => window.any));
    check("4x slower CPU: no freeze over 250 ms while the big lists load either", any < 250, `worst ${any} ms`);
    check("4x slower CPU: no freeze over 200 ms while a round's clock runs (225k games, 100k shows)", worst < 200, `worst ${worst} ms; clock 3 s in: ${starts.join("/")}; loading before each: ${waits.join(", ")}`);
    await close();
  }, true);

  test("heavy albums", async () => {
    // The biggest list of all (187,000 albums), on a slow phone and a slow connection, tapped at once. Chrome's own numbers for its "Fast 4G" and "Slow 4G".
    for (const [speed, kbps, latency, most] of [["Fast 4G", 8100, 165, 15], ["Slow 4G", 1440, 562.5, 40]]) {
      const { page, ctx, close } = await player({ at: null }); // the real clock: a faked one hides how long a file took
      await page.evaluate(() => { const k = new Date().toLocaleDateString("en-CA"); localStorage["mattillion:dives"] = JSON.stringify({ [k]: { ids: ["album-1m-streams", "f1-driver"], outcomes: [], playedOn: k } }); });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency, downloadThroughput: kbps * 125, uploadThroughput: kbps * 20 });
      await page.reload();
      await page.evaluate(() => { window.any = []; new PerformanceObserver((l) => any.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); });
      await queue(page);
      const t = Date.now();
      await input(page).waitFor({ timeout: 90_000 });
      const wait = (Date.now() - t) / 1000, file = await page.evaluate(() => { const e = performance.getEntriesByType("resource").find((x) => x.name.includes("/ALBUMS.json.js")); return { kb: Math.round(e.encodedBodySize / 1000), s: ((e.responseEnd - e.startTime) / 1000).toFixed(1) }; });
      const worst = Math.max(0, ...await page.evaluate(() => window.any));
      check(`${speed}, 4x slower CPU: the biggest album list is there in ${most} s, before the clock starts`, wait < most, `${wait.toFixed(1)} s from the tap; ${file.kb} KB in ${file.s} s; longest freeze ${worst} ms`);
      await close();
    }
  }, true);

  if (!tests.length) check(`a check called "${ONLY}"`, false);
  // Four at a time; the ones that load the machine or stop the server go alone. Two in WebKit: on Linux it draws on the processor, and on GitHub's slower machines four at once starved each other until every wait ran out.
  // The bomb tests come after the rest, together: their relay lives in this process, and the others' heavy work would hold up its messages.
  const bomb = (t) => t.name.startsWith("bomb");
  for (const pool of [tests.filter((t) => !t.alone && !bomb(t)), tests.filter((t) => !t.alone && bomb(t))])
    await Promise.all(Array.from({ length: ENGINE === "webkit" ? 2 : 4 }, async () => { for (let t; (t = pool.shift()); ) await run(t); }));
  for (const t of tests) if (t.alone) await run(t);
} finally {
  await browser.close();
  server.kill("SIGCONT"); server.kill();
  rmSync(site, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
