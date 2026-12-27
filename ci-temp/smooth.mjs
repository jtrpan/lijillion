// Frames drawn in each half second after a screen opens: node ci-temp/smooth.mjs <engine> name=dist...
import { createRequire } from "node:module"; import { serve } from "./server.mjs"; import { resolve } from "node:path";
const [engine, ...dirs] = process.argv.slice(2), s = await serve(4500), browser = await createRequire(import.meta.url)("playwright")[engine].launch();
const watch = (page) => page.evaluate(() => new Promise((done) => { const n = Array(12).fill(0), t0 = performance.now(); let last = t0, gap = 0; const f = () => { const t = performance.now(); gap = Math.max(gap, t - last); last = t; if (t - t0 > 6000) return done(`${n.map((x) => x * 2).join(" ")} fps, longest gap ${Math.round(gap)} ms`); n[Math.floor((t - t0) / 500)]++; requestAnimationFrame(f); }; requestAnimationFrame(f); }));
for (let i = 1; i <= 3; i++) for (const [name, dir] of dirs.map((x) => x.split("="))) {
  s.root = resolve(dir); const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, serviceWorkers: "block" }), page = await ctx.newPage(); await page.goto("http://localhost:4500/"); await page.getByRole("button", { name: "Queue Up" }).waitFor();
  console.log(`${engine} ${name} ${i} start: ${await watch(page)}`); await page.getByRole("button", { name: "Queue Up" }).click(); await page.locator("#answer").waitFor({ timeout: 60_000 }); console.log(`${engine} ${name} ${i} round: ${await watch(page)}`); await ctx.close(); }
await browser.close(); process.exit(0);
