import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-ignore: plain-JS dev tool, no types needed
import promptEditor from "./scripts/prompt-editor.mjs";
import { unveil } from "./src/lib/veil.ts";

const VEIL = fileURLToPath(new URL("./src/lib/veil.ts", import.meta.url));

/** Adds a version to each answer list in asset-manifest.json: the lists keep their names, so this is how sw.js sees which ones changed. */
function listVersions(): Plugin {
  return { name: "lijillion-list-versions", apply: "build", writeBundle({ dir }) {
    const file = `${dir}/asset-manifest.json`, m = JSON.parse(readFileSync(file, "utf8")) as Record<string, { file: string; v?: string }>;
    for (const f of Object.values(m)) if (f.file.startsWith("assets/answers/")) {
      const js = readFileSync(`${dir}/${f.file}`, "utf8");
      if (/^\s*import\b/.test(js)) throw new Error(`${f.file} imports another file: see veilAnswers() for why it must stand alone`);
      f.v = createHash("sha1").update(js).digest("hex").slice(0, 8);
    }
    writeFileSync(file, JSON.stringify(m));
  } };
}

/** Production builds ship the prompt bank and the answer lists veiled (see src/lib/veil.ts), so the bundle doesn't spoil answers. */
function veilAnswers(): Plugin {
  // The lists carry their own copy of unveil(). Importing it would point them at the main bundle, and a list from another
  // build (a deploy during a match, an old cached copy) would then start that build's whole game on top of the running one.
  const own = stripTypeScriptTypes(readFileSync(VEIL, "utf8")).replace("export const", "const");
  const wrap = (json: string, exports: string, code = `import { unveil } from ${JSON.stringify(VEIL)};`) => `${code}\nconst d = JSON.parse(unveil(${JSON.stringify(unveil(json))}));\n${exports}`;
  return {
    name: "lijillion-veil",
    apply: "build",
    enforce: "pre",
    // Lists become virtual modules ("\0veil:…"), so Vite's JSON plugin never sees the veiled text.
    async resolveId(source, importer) {
      if (!/\/data\/lists\/[^/]+\.json$/.test(source)) return;
      const r = await this.resolve(source, importer, { skipSelf: true });
      return r && "\0veil:" + r.id + ".js"; // must not end in .json
    },
    load(id) {
      if (id.startsWith("\0veil:")) return wrap(readFileSync(id.slice(6, -3), "utf8"), "export default d;", own);
    },
    async transform(_code, id) {
      const file = id.split("?")[0];
      if (!file.endsWith("/src/data/prompts.ts")) return;
      const m = await import(pathToFileURL(file).href + "?veil=" + Date.now());
      // Held-back prompts (placeholder: true) are never dealt, so their text doesn't ship either. Nor do `sources` and `rules`:
      // the game never shows them, only whoever edits the file does.
      type Raw = { placeholder?: boolean; sources?: unknown; rules?: unknown };
      const bank = { ...m, PROMPTS: m.PROMPTS.filter((p: Raw) => !p.placeholder).map(({ sources: _s, rules: _r, ...p }: Raw) => p) };
      return wrap(JSON.stringify(bank), Object.keys(m).map((n) => `export const ${n} = d.${n};`).join("\n"));
    },
  };
}

// base "./" = relative asset paths, so the same build works on Vercel, Netlify or a GitHub Pages sub-path.
// promptEditor: dev-only (`npm run edit`), serves the /__editor API behind editor.html.
// asset-manifest.json lists every chunk, so the service worker can precache all answer lists for offline play.
// Answer lists keep the same file name across deploys (no content hash): a tab or installed app opened before a deploy
// still finds them. With hashed names it got a 404, and the game quietly judged with the hand answers only.
export default defineConfig({ base: "./", build: { manifest: "asset-manifest.json", rollupOptions: { output: {
  chunkFileNames: (c) => (c.facadeModuleId?.startsWith("\0veil:") ? "assets/answers/[name].js" : "assets/[name]-[hash].js") } } }, plugins: [veilAnswers(), listVersions(), react(), tailwindcss(), promptEditor()] });
