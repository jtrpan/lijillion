import { defineConfig, minifySync, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-ignore: plain-JS dev tool, no types needed
import promptEditor from "./scripts/prompt-editor.mjs";
import { answersFile } from "./src/lib/files-built.ts";
import { unveil } from "./src/lib/veil.ts";

const at = (f: string) => fileURLToPath(new URL(f, import.meta.url));
const VEIL = at("./src/lib/veil.ts"), BANK = at("./src/data/prompts.ts"), LISTS = at("./src/data/lists/"), COMMON = at("./src/data/common.json"), GENERIC = at("./src/data/generic.json");
const sha = (s: string) => createHash("sha1").update(s).digest("hex");
const js = JSON.stringify;

/**
 * Production builds ship the answers veiled (src/lib/veil.ts), so the files don't spoil them, and in parts, so an update only downloads
 * what it changed and the first screen waits for none of them:
 *   assets/index-<hash>.js    the game; the same file until the code changes
 *   assets/bank-<hash>.js     every prompt's id, category, text and list name, the texts and schedules of prompts.ts, and the version of every file below
 *   assets/answers/<category>.txt    the rest of that category's prompts, answers included
 *   assets/answers/<LIST>.json.js    a generated list
 *   assets/answers/common.txt    the words that are never autocorrected, and the names that are too easy to guess
 * The answer files keep their names from build to build (a tab opened before a deploy still finds them), so they start with their
 * version: "//1a2b3c". After that a line is one piece: veiled JSON, in quotes. Big lists are cut up, so a phone can read them a bit at a time.
 * The lists are scripts too, because that is how builds before 27 Dec 2026 load them, in tabs still open. They stand alone:
 * importing the game's own files would start another build's whole game on top of the running one.
 */
function answers(): Plugin {
  const veiled = (x: unknown) => js(unveil(js(x)));
  const file = (lines: string[], head = "", tail = "") => { const text = `${head}${lines.join("\n")}\n${tail}`, v = sha(text).slice(0, 6); return { v, text: `//${v}\n${text}` }; };
  type List = { name: string; shortForms?: string; say?: string; known?: number; nicknames?: Record<string, string>; tiers?: Record<string, string[]>; exact?: string[]; aliases?: Record<string, string>; works?: string[]; artists?: string[] };
  const cut = <T,>(l: T[], n = 1500) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));
  const pieces = ({ name, shortForms, say, known, nicknames, tiers = {}, exact = [], aliases = {}, works = [], artists = [] }: List) => [
    { name, shortForms, say, known, nicknames, tiers: {} }, // where it came from (source, date, query) stays in src/data/lists
    ...Object.entries(tiers).flatMap(([t, names]) => cut(names).map((x) => ({ tiers: { [t]: x } }))),
    ...cut(exact).map((x) => ({ exact: x })),
    ...cut(works).map((x) => ({ works: x })),
    ...cut(artists).map((x) => ({ artists: x })),
    ...cut(Object.entries(aliases)).map((x) => ({ aliases: Object.fromEntries(x) })),
  ];
  type Raw = { id: string; category: string; prompt: string; alsoValid?: string; placeholder?: boolean; sources?: unknown; rules?: unknown };
  let bank = "", names: string[] = [], out = new Map<string, { v: string; text: string }>();
  const unused = new Set<string>();
  return {
    name: "lijillion-answers",
    apply: "build",
    enforce: "pre",
    async buildStart() {
      const m = await import(pathToFileURL(BANK).href + "?build=" + Date.now());
      out = new Map();
      names = Object.keys(m);
      // Held-back prompts (placeholder: true) are never dealt, so their text doesn't ship either. Nor do `sources` and `rules`:
      // the game never shows them, only whoever edits the file does.
      const prompts = (m.PROMPTS as Raw[]).filter((p) => !p.placeholder), files: Record<string, string[]> = {};
      const same = new Map<string, string>();
      for (const { id, category, sources: _s, rules: _r, ...body } of prompts) {
        const f = answersFile(category);
        if ((same.get(f) ?? category) !== category) throw new Error(`"${category}" and "${same.get(f)}" would share ${f}`);
        same.set(f, category);
        (files[f] ??= []).push(veiled([id, body]));
      }
      for (const f in files) out.set(f, file(files[f]));
      const { words } = JSON.parse(readFileSync(COMMON, "utf8")), { names: easy, lasts, firsts, proper } = JSON.parse(readFileSync(GENERIC, "utf8"));
      out.set("common.txt", file([veiled({ words, names: easy, lasts, firsts, proper })])); // one piece: tabs from before 29 Dec 2026 add up the words of each
      const used = new Set(prompts.map((p) => p.alsoValid?.split("#")[0]));
      const head = `${minifySync("veil.js", stripTypeScriptTypes(readFileSync(VEIL, "utf8")).replaceAll("export const", "const")).code}\nexport default[\n`;
      for (const f of readdirSync(LISTS)) {
        const list = JSON.parse(readFileSync(LISTS + f, "utf8")) as List;
        out.set(`${f}.js`, file(pieces(list).map((x) => veiled(x) + ","), head, "].map(s=>JSON.parse(unveil(s))).reduce(join,{})\n"));
        if (!used.has(list.name)) unused.add(`${f}.js`); // no prompt asks for it: there for older tabs, not saved for offline play
      }
      const light = { ...m, PROMPTS: prompts.map(({ id, category, prompt, alsoValid }) => ({ id, category, prompt, alsoValid })) };
      const versions = Object.fromEntries([...out].filter(([f]) => !unused.has(f)).map(([f, { v }]) => [f, v]));
      bank = `globalThis.lijillion={bank:${veiled(light)},files:${js(versions)}};\n`;
    },
    // Dev reads src/data directly; a build reads the files above.
    async resolveId(source, importer) {
      if (source === "./files.ts" && importer?.endsWith("/lists-browser.ts")) return this.resolve("./files-built.ts", importer, { skipSelf: true });
    },
    load(id) {
      if (id.split("?")[0] === BANK) return `import { unveil } from ${js(VEIL)};\ndeclare const lijillion: { bank: string };\nconst d = JSON.parse(unveil(lijillion.bank));\n${names.map((n) => `export const ${n} = d.${n};`).join("\n")}`;
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: `assets/bank-${sha(bank).slice(0, 8)}.js`, source: bank });
      for (const [f, { text }] of out) this.emitFile({ type: "asset", fileName: `assets/answers/${f}`, source: text });
      // For a tab opened before 27 Dec 2026 that hasn't started a game yet. Delete this line in January.
      this.emitFile({ type: "asset", fileName: "assets/common-DM_eSMMP.js", source: `export default ${readFileSync(COMMON, "utf8")}` });
    },
    // The bank runs first (module scripts keep their order), and both download at once. The game's own file never names it, or every new prompt would rename the game too.
    transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script type="module"/, `<script type="module" crossorigin src="./assets/bank-${sha(bank).slice(0, 8)}.js"></script>\n    $&`) },
    /** asset-manifest.json: every file sw.js saves for offline play, with the version of the ones whose names never change. */
    writeBundle({ dir }) {
      const path = `${dir}/asset-manifest.json`;
      type Entry = { file: string; css?: string[]; assets?: string[]; v?: string };
      const built = Object.values(JSON.parse(readFileSync(path, "utf8")) as Record<string, Entry>).map(({ file, css, assets }): Entry => ({ file, css, assets }));
      const all = [...built, ...[...out].filter(([f]) => !unused.has(f)).map(([f, { v }]): Entry => ({ file: `assets/answers/${f}`, v }))];
      writeFileSync(path, js({ ...all }));
    },
  };
}

// base "./" = relative asset paths, so the same build works on Vercel, Netlify or a GitHub Pages sub-path.
// promptEditor: dev-only (`npm run edit`), serves the /__editor API behind editor.html.
// asset-manifest.json: what the service worker saves for offline play.
// target: Vite's own default (Safari 16.4, Chrome 111, Firefox 114) left older ones with see-through cards and buttons, though the game itself runs there.
export default defineConfig({ base: "./", build: { manifest: "asset-manifest.json", target: ["safari15.4", "chrome105", "edge105", "firefox104"] }, plugins: [answers(), react(), tailwindcss(), promptEditor()] });
