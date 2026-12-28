// Dev-only prompt editor: `npm run dev`, then open /editor.html.
// GET  /__editor/prompts      → every prompt (alsoValid = the name of its generated list in src/data/lists/)
// POST /__editor/save {prompt} → rewrites that prompt's block in prompts.ts (adds it if new), then runs the tests
// POST /__editor/delete {id}  → removes the block, then runs the tests
// Edits are line-based: untouched fields and answers keep their original lines and comments, so diffs stay small.
import { readFileSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";

const FILE = path.resolve("src/data/prompts.ts");
const POINTS = { miss: 0, plankton: 10, "too-clever": 15, schooler: 30, rare: 60, "deep-cut": 85, "one-in-a-krillion": 100 };
const HEADER = ["id", "category", "prompt", "hint", "names", "alone", "rules", "sources", "placeholder", "music", "alsoValid", "listAliases", "headByHand", "live", "nouns"];
const q = JSON.stringify;

async function load() {
  // ponytail: cache-busting re-import leaks one module copy per save; irrelevant for a dev tool.
  const mod = await import(pathToFileURL(FILE).href + "?t=" + Date.now());
  const lines = readFileSync(FILE, "utf8").split("\n");
  return { prompts: mod.PROMPTS, lines };
}

/** Line range [start, end] of a prompt block ("  {" … "  },"), or null. */
export function findBlock(lines, id) {
  const i = lines.indexOf(`    id: ${q(id)},`);
  if (i < 0) return null;
  let s = i, e = i;
  while (lines[s] !== "  {") s--;
  while (lines[e] !== "  },") e++;
  return [s, e];
}

const val = (k, v) => q(v);

function answerLines(a) {
  const parts = [`text: ${q(a.text)}`];
  if (a.aliases?.length) parts.push(`aliases: [${a.aliases.map(q).join(", ")}]`);
  parts.push(`tier: ${q(a.tier)}`, `points: ${POINTS[a.tier]}`);
  const extra = [a.note && `note: ${q(a.note)}`, a.funFact && `funFact: ${q(a.funFact)}`].filter(Boolean).join(", ");
  return extra ? [`      { ${parts.join(", ")},`, `        ${extra} },`] : [`      { ${parts.join(", ")} },`];
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = (a) => ({ text: a.text, aliases: a.aliases?.length ? a.aliases : undefined, tier: a.tier,
  funFact: a.funFact || undefined, note: a.note || undefined });

/** Source lines for prompt `p`, reusing the old block's lines wherever nothing changed. */
export function render(p, oldLines, oldPrompt, alsoValidName) {
  const out = ["  {"];
  const want = { ...p, alsoValid: alsoValidName, placeholder: p.placeholder || undefined, nouns: p.nouns || undefined,
    hint: p.hint || undefined, rules: p.rules || undefined };
  const done = new Set();
  let i = 1;
  // Header: keep line order and comments; rewrite only changed fields.
  let keep = true; // false while skipping the old lines of a field that was rewritten or dropped
  for (; oldLines && !oldLines[i].startsWith("    answers: ["); i++) {
    const m = oldLines[i].match(/^    (\w+): /);
    if (!m) { if (keep || /^ {4}\/\//.test(oldLines[i])) out.push(oldLines[i]); continue; }
    const k = m[1]; done.add(k);
    keep = want[k] !== undefined && same(oldPrompt[k], want[k]);
    if (want[k] === undefined) continue;
    out.push(keep ? oldLines[i] : `    ${k}: ${val(k, want[k])},`);
  }
  for (const k of HEADER) if (!done.has(k) && want[k] !== undefined) out.push(`    ${k}: ${val(k, want[k])},`);
  out.push("    answers: [");
  // Answers: map old answer text → its original lines (plus any comment lines above it).
  const old = new Map();
  let tail = []; // comments after the last answer
  if (oldLines) {
    let pending = [], cur = null, n = 0;
    for (i++; oldLines[i] !== "    ],"; i++) {
      const l = oldLines[i];
      if (/^ {6,}\/\//.test(l)) pending.push(l);
      else if (l.startsWith("      { ")) { cur = { pre: pending, lines: [l], ans: oldPrompt.answers[n++] }; pending = []; old.set(cur.ans.text, cur); }
      else cur.lines.push(l);
    }
    tail = pending;
  }
  for (const a of p.answers) {
    const o = old.get(a.text);
    if (o) out.push(...o.pre);
    out.push(...(o && same(clean(o.ans), clean(a)) ? o.lines : answerLines(a)));
  }
  out.push(...tail, "    ],", "  },");
  return out;
}

/** Old test expectations follow the edit (see sync-golden.mjs). A broken bank can't be judged: the tests then say why. */
const syncGolden = (id, before = []) => new Promise((res) =>
  execFile(process.execPath, ["--no-warnings", "scripts/sync-golden.mjs", id, JSON.stringify(before)], { timeout: 60000 }, () => res()));

function runTests() {
  return new Promise((res) =>
    execFile(process.execPath, ["--test", "src/lib/game.test.ts"], { timeout: 60000 }, (err, stdout, stderr) => {
      const text = stdout + stderr;
      const msgs = [...new Set(text.split("\n").filter((l) => /^\s+(\[[a-z0-9-]+\] |error:|Error|AssertionError|.*must|.*needs|.*collide)/i.test(l)).map((l) => l.trim()))];
      res({ ok: !err, errors: err ? (msgs.length ? msgs : text.split("\n").slice(-30)) : [] });
    }));
}

export async function save(p) {
  if (!/^[a-z0-9-]+$/.test(p.id ?? "")) throw new Error("id must be lowercase-with-dashes");
  const { prompts, lines } = await load();
  const oldPrompt = prompts.find((x) => x.id === p.id);
  // A renamed answer that keeps its old name as a spelling ("Baba" → "Baba Yaga"): list nicknames follow it.
  if (p.listAliases) p.listAliases = Object.fromEntries(Object.entries(p.listAliases).map(([k, t]) =>
    [k, p.answers.some((a) => a.text === t) ? t : (p.answers.find((a) => a.aliases?.includes(t))?.text ?? t)]));
  const blk = findBlock(lines, p.id);
  if (blk) {
    const oldLines = lines.slice(blk[0], blk[1] + 1);
    lines.splice(blk[0], blk[1] - blk[0] + 1, ...render(p, oldLines, oldPrompt, "alsoValid" in p ? p.alsoValid : oldPrompt.alsoValid));
  } else {
    // New prompts go just above the placeholders section (or at the end of the bank).
    let at = lines.findIndex((l) => l.startsWith("  // ── PLACEHOLDERS"));
    if (at < 0) at = lines.lastIndexOf("];");
    lines.splice(at, 0, ...render(p, null, null, p.alsoValid), "");
  }
  writeFileSync(FILE, lines.join("\n"));
  await syncGolden(p.id, oldPrompt?.answers.flatMap((a) => [a.text, ...(a.aliases ?? [])]));
}

async function remove(id) {
  const { lines } = await load();
  const blk = findBlock(lines, id);
  if (!blk) throw new Error("no prompt " + id);
  lines.splice(blk[0], blk[1] - blk[0] + 1);
  if (lines[blk[0]] === "" && lines[blk[0] - 1] === "") lines.splice(blk[0], 1);
  writeFileSync(FILE, lines.join("\n"));
  await syncGolden(id);
}

const body = (req) => new Promise((res) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => res(JSON.parse(s || "{}"))); });

export default function promptEditor() {
  return {
    name: "prompt-editor",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__editor", async (req, res) => {
        // The dev server listens on the LAN (--host); only this machine may read or write the bank.
        const ip = req.socket.remoteAddress ?? "";
        if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)) { res.statusCode = 403; return res.end("localhost only"); }
        const send = (o, code = 200) => { res.statusCode = code; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
        try {
          if (req.method === "GET" && req.url === "/prompts") {
            return send((await load()).prompts);
          }
          if (req.method === "POST" && req.url === "/save") {
            const { prompt, was } = await body(req);
            const now = (await load()).prompts.find((p) => p.id === prompt.id);
            if (now && JSON.stringify(now) !== was) return send({ ok: false, stale: true, errors: ["NOT saved: this prompt was changed somewhere else since you opened this page. Copy what you typed, refresh, and add it again."] });
            await save(prompt); return send(await runTests());
          }
          if (req.method === "POST" && req.url === "/delete") { await remove((await body(req)).id); return send(await runTests()); }
          send({ error: "unknown route" }, 404);
        } catch (e) { send({ ok: false, errors: [String(e.message ?? e)] }, 500); }
      });
    },
  };
}
