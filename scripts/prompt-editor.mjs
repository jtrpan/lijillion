// Dev-only prompt editor: `npm run dev`, then open /editor.html.
// GET  /__editor/prompts      → every prompt (alsoValid sent as its rosters.ts name)
// POST /__editor/save {prompt} → rewrites that prompt's block in prompts.ts (adds it if new), then runs the tests
// POST /__editor/delete {id}  → removes the block, then runs the tests
// Edits are line-based: untouched fields and answers keep their original lines and comments, so diffs stay small.
import { readFileSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";

const FILE = path.resolve("src/data/prompts.ts");
const POINTS = { miss: 0, plankton: 10, "too-clever": 15, schooler: 30, rare: 60, "deep-cut": 85, "one-in-a-krillion": 100 };
const HEADER = ["id", "category", "prompt", "hint", "closed", "placeholder", "alsoValid"];
const q = JSON.stringify;

async function load() {
  // ponytail: cache-busting re-import leaks one module copy per save; irrelevant for a dev tool.
  const mod = await import(pathToFileURL(FILE).href + "?t=" + Date.now());
  const lines = readFileSync(FILE, "utf8").split("\n");
  return { prompts: mod.PROMPTS, lines };
}

/** Line range [start, end] of a prompt block ("  {" … "  },"), or null. */
function findBlock(lines, id) {
  const i = lines.indexOf(`    id: ${q(id)},`);
  if (i < 0) return null;
  let s = i, e = i;
  while (lines[s] !== "  {") s--;
  while (lines[e] !== "  },") e++;
  return [s, e];
}

const val = (k, v) => (k === "alsoValid" ? v : q(v));

function answerLines(a) {
  const parts = [`text: ${q(a.text)}`];
  if (a.aliases?.length) parts.push(`aliases: [${a.aliases.map(q).join(", ")}]`);
  parts.push(`tier: ${q(a.tier)}`, `points: ${POINTS[a.tier]}`);
  const extra = a.funFact ? `funFact: ${q(a.funFact)}` : a.note ? `note: ${q(a.note)}` : "";
  return extra ? [`      { ${parts.join(", ")},`, `        ${extra} },`] : [`      { ${parts.join(", ")} },`];
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = (a) => ({ text: a.text, aliases: a.aliases?.length ? a.aliases : undefined, tier: a.tier,
  funFact: a.funFact || undefined, note: a.note || undefined });

/** Source lines for prompt `p`, reusing the old block's lines wherever nothing changed. */
function render(p, oldLines, oldPrompt, alsoValidName) {
  const out = ["  {"];
  const want = { ...p, alsoValid: alsoValidName, closed: p.closed || undefined, placeholder: p.placeholder || undefined,
    hint: p.hint || undefined };
  const done = new Set();
  let i = 1;
  // Header: keep line order and comments; rewrite only changed fields.
  for (; oldLines && !oldLines[i].startsWith("    answers: ["); i++) {
    const m = oldLines[i].match(/^    (\w+): /);
    if (!m) { out.push(oldLines[i]); continue; }
    const k = m[1]; done.add(k);
    const before = k === "alsoValid" ? alsoValidName : oldPrompt[k];
    if (want[k] === undefined) continue;
    out.push(same(before, want[k]) ? oldLines[i] : `    ${k}: ${val(k, want[k])},`);
  }
  for (const k of HEADER) if (!done.has(k) && want[k] !== undefined) out.push(`    ${k}: ${val(k, want[k])},`);
  out.push("    answers: [");
  // Answers: map old answer text → its original lines (plus any comment lines above it).
  const old = new Map();
  if (oldLines) {
    let pending = [], cur = null, n = 0;
    for (i++; oldLines[i] !== "    ],"; i++) {
      const l = oldLines[i];
      if (/^ {6,}\/\//.test(l)) pending.push(l);
      else if (l.startsWith("      { ")) { cur = { pre: pending, lines: [l], ans: oldPrompt.answers[n++] }; pending = []; old.set(cur.ans.text, cur); }
      else cur.lines.push(l);
    }
  }
  for (const a of p.answers) {
    const o = old.get(a.text);
    if (o) out.push(...o.pre);
    out.push(...(o && same(clean(o.ans), clean(a)) ? o.lines : answerLines(a)));
  }
  out.push("    ],", "  },");
  return out;
}

function runTests() {
  return new Promise((res) =>
    execFile(process.execPath, ["--test", "src/lib/game.test.ts"], { timeout: 60000 }, (err, stdout, stderr) => {
      const text = stdout + stderr;
      const msgs = [...new Set(text.split("\n").filter((l) => /^\s+(error:|Error|AssertionError|.*must|.*needs|.*collide)/i.test(l)).map((l) => l.trim()))];
      res({ ok: !err, errors: err ? (msgs.length ? msgs : text.split("\n").slice(-30)) : [] });
    }));
}

async function save(p) {
  if (!/^[a-z0-9-]+$/.test(p.id ?? "")) throw new Error("id must be lowercase-with-dashes");
  const { prompts, lines } = await load();
  const oldPrompt = prompts.find((x) => x.id === p.id);
  const blk = findBlock(lines, p.id);
  if (blk) {
    const oldLines = lines.slice(blk[0], blk[1] + 1);
    const av = oldLines.find((l) => l.startsWith("    alsoValid: "))?.match(/: (\w+)/)[1];
    lines.splice(blk[0], blk[1] - blk[0] + 1, ...render(p, oldLines, oldPrompt, av));
  } else {
    // New prompts go just above the placeholders section (or at the end of the bank).
    let at = lines.findIndex((l) => l.startsWith("  // ── PLACEHOLDERS"));
    if (at < 0) at = lines.lastIndexOf("];");
    lines.splice(at, 0, ...render(p, null, null, undefined), "");
  }
  writeFileSync(FILE, lines.join("\n"));
}

async function remove(id) {
  const { lines } = await load();
  const blk = findBlock(lines, id);
  if (!blk) throw new Error("no prompt " + id);
  lines.splice(blk[0], blk[1] - blk[0] + 1);
  if (lines[blk[0]] === "" && lines[blk[0] - 1] === "") lines.splice(blk[0], 1);
  writeFileSync(FILE, lines.join("\n"));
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
            const { prompts, lines } = await load();
            return send(prompts.map((p) => {
              const b = findBlock(lines, p.id);
              const av = lines.slice(b[0], b[1]).find((l) => l.startsWith("    alsoValid: "))?.match(/: (\w+)/)[1];
              return { ...p, alsoValid: av };
            }));
          }
          if (req.method === "POST" && req.url === "/save") { await save((await body(req)).prompt); return send(await runTests()); }
          if (req.method === "POST" && req.url === "/delete") { await remove((await body(req)).id); return send(await runTests()); }
          send({ error: "unknown route" }, 404);
        } catch (e) { send({ ok: false, errors: [String(e.message ?? e)] }, 500); }
      });
    },
  };
}
