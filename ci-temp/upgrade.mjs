// From the live build to this one, with a game open: node ci-temp/upgrade.mjs <engine> <old dist> <new dist>   (run from the repo)
import { createRequire } from "node:module"; import { resolve } from "node:path"; import { serve } from "./server.mjs";
import "../src/lib/lists-node.ts"; import { PLAYABLE } from "../src/lib/daily.ts"; import { validAnswers } from "../src/lib/scoring.ts";
const [engine, OLD, NEW] = process.argv.slice(2), SLOW = engine === "webkit" ? 4 : engine === "firefox" ? 2 : 1;
const browser = await createRequire(import.meta.url)("playwright")[engine].launch(); let failed = 0;
const ok = (n, x, d = "") => { if (!x) failed++; console.log(`${x ? "PASS" : "FAIL"}  ${engine}: ${n}${d ? ` [${d}]` : ""}`); };
const seen = (l, t = 8000) => l.first().waitFor({ timeout: t * SLOW }).then(() => true, () => false), isNew = (p) => p.evaluate(() => typeof lijillion === "object");
const open = async (port, opts = {}, plug) => { const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, ...opts }); await plug?.(ctx); const page = await ctx.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text())); await page.addInitScript(() => { delete window.RTCPeerConnection; }); await page.goto(`http://localhost:${port}/`); return { ctx, page, errors }; };
const question = async (page) => { const h = page.locator("h2.jumbo-text"); await h.waitFor({ timeout: 40_000 }); const t = await h.innerText(); return PLAYABLE.find((p) => p.prompt === t); };
const round = async (page, fromList) => { await page.getByPlaceholder(/./).first().waitFor({ timeout: 60_000 }); const p = await question(page), a = (fromList && p.alsoValid && validAnswers(p).find((x) => x.tier === "deep-cut" && !p.answers.includes(x))) || p.answers.find((x) => x.tier !== "miss" && x.tier !== "one-in-a-krillion"); await page.locator("#answer").fill(a.text); await page.locator("#answer").press("Enter"); const hit = await seen(page.getByText(/^\+\d+/)); await page.getByRole("button", { name: /Next round|See the results/ }).click(); return hit; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n, false, String(e.message).split("\n").slice(0, 3).join(" ")); } };

await part("an installed game", async () => {
  const s = await serve(4701); s.root = resolve(OLD);
  const { ctx, page, errors } = await open(4701);
  await page.getByRole("button", { name: "Queue Up" }).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60_000 }); await page.reload();
  await page.getByRole("button", { name: "Queue Up" }).click(); ok("the live build: a round of today's match", await round(page));
  await page.waitForTimeout(3000); const before = await page.evaluate(() => localStorage["mattillion:dives"]);
  s.root = resolve(NEW); // the deploy
  ok("mid-match in the open tab, the next round still judges right", await round(page));
  await page.reload(); await page.getByRole("button", { name: /Queue Up|Resume/ }).waitFor();
  ok("the next open is the new build", await isNew(page)); ok("...with today's match to go on with", (await page.getByRole("button", { name: "Resume today's match" }).count()) === 1, before.slice(0, 80));
  await page.getByRole("button", { name: "Resume today's match" }).click(); let hits = 0; for (let i = 0; i < 5; i++) hits += await round(page, true); ok("...and the other five rounds", hits === 5, `${hits}/5`);
  ok("the scoreboard", await seen(page.getByText("Scoreboard")));
  let all = false; for (const end = Date.now() + 90_000; !all && Date.now() < end; await page.waitForTimeout(1000)) all = await page.evaluate(async () => !!(await caches.match("./lists-saved"))); ok("everything is saved for offline play", all);
  const c = await page.evaluate(async () => { const k = await caches.keys(), u = (await (await caches.open(k[0])).keys()).map((r) => r.url); return { k, n: u.length, old: u.filter((x) => x.includes("/answers/") && x.includes("?")).length, unused: u.filter((x) => /ANIME/.test(x)).length }; }); ok("one cache, no leftovers of old answer files", c.k.length === 1 && !c.old, JSON.stringify(c));
  s.root = "/nowhere"; s.close(); await page.reload(); ok("offline: opens", await seen(page.getByRole("button", { name: "Practice" }))); await page.getByRole("button", { name: "Practice" }).click(); ok("offline: a practice round", await round(page, true));
  const bad = errors.filter((e) => !/Failed to load|ERR_|cannot parse response|Load failed|access control|connection was lost|NetworkError|could not connect/i.test(e)); ok("no page errors", !bad.length, bad.slice(0, 3).join(" | ").slice(0, 300)); await ctx.close();
});
await part("a tab opened before the deploy, nothing saved", async () => {
  const s = await serve(4702); s.root = resolve(OLD); const { ctx, page, errors } = await open(4702, { serviceWorkers: "block" }); await page.getByRole("button", { name: "Practice" }).waitFor(); await page.waitForTimeout(2000);
  s.root = resolve(NEW); await page.getByRole("button", { name: "Practice" }).click(); let hits = 0; for (let i = 0; i < 7; i++) hits += await round(page, true); ok("an old tab starts and plays a whole practice match on the new files", hits === 7 && !(await isNew(page)), `${hits}/7`); ok("...without errors", !errors.length, errors.slice(0, 3).join(" | ").slice(0, 300)); await ctx.close(); s.close();
});
await part("Nerf This! across builds", async () => {
  const a = await serve(4703), b = await serve(4704); a.root = resolve(OLD); b.root = resolve(NEW);
  for (const [hostPort, guestPort, n] of [[4703, 4704, "live build hosts, new build joins"], [4704, 4703, "new build hosts, live build joins"]]) {
    const subs = new Set(), plug = (ctx) => ctx.routeWebSocket(/\/mqtt$/, (ws) => { ws.onMessage((m) => { const t = m[0] >> 4; if (t === 1) ws.send(Buffer.from([0x20, 2, 0, 0])); if (t === 8) subs.add(ws), ws.send(Buffer.from([0x90, 3, 0, 1, 0])); if (t === 3) for (const x of subs) x.send(m); if (t === 12) ws.send(Buffer.from([0xd0, 0])); }); ws.onClose(() => subs.delete(ws)); });
    const o = { serviceWorkers: "block" }, h = await open(hostPort, o, plug), g = await open(guestPort, o, plug);
    for (const [q, name] of [[h, "James"], [g, "Berke"]]) { await q.page.getByRole("button", { name: "Nerf This!" }).click(); await q.page.getByLabel("Your name").fill(name); }
    await h.page.getByRole("button", { name: "Host a lobby" }).click(); const code = await h.page.getByTestId("code").innerText(); await g.page.getByLabel("Lobby code").fill(code); await g.page.getByRole("button", { name: "Join the lobby" }).click(); await g.page.getByTestId("code").waitFor({ timeout: 20_000 });
    await h.page.getByRole("button", { name: "Start the show" }).click(); let passes = 0; const used = new Set(); const bomb = (q) => q.page.getByPlaceholder("You've got the bomb!");
    const tried = []; for (const end = Date.now() + 60_000 * SLOW; passes < 6 && Date.now() < end; ) for (const q of [h, g]) if (await bomb(q).count()) { const p = await question(q.page), x = validAnswers(p).find((y) => y.tier !== "one-in-a-krillion" && !used.has(p.id + y.text)); if (!x) { await q.page.waitForTimeout(300); continue; } used.add(p.id + x.text); await q.page.locator("#answer").fill(x.text); await q.page.locator("#answer").press("Enter"); if (await bomb(q).waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false)) passes++; else tried.push(`${q === h ? "host" : "guest"} "${x.text}": ${(await q.page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160)}`); } else await q.page.waitForTimeout(100);
    if (tried.length) console.log("not passed on:", tried.slice(0, 6).join("\n   "));
    const text = async (q) => (await q.page.locator("h2.jumbo-text").innerText({ timeout: 5000 }).catch(() => "")); const [x, y] = [await text(h), await text(g)];
    ok(`Nerf This!: ${n}, six right answers in a row`, passes >= 6, `${passes}`); ok("...both see the same question", !!x && x === y, x === y ? "" : `${x} / ${y}`); const e = [...h.errors, ...g.errors]; ok("...no errors", !e.length, e.slice(0, 3).join(" | ").slice(0, 300)); await h.ctx.close(); await g.ctx.close();
  }
});
console.log(failed ? `${failed} failed` : "All passed"); process.exit(failed ? 1 : 0);
