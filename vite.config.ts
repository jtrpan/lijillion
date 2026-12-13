import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-ignore: plain-JS dev tool, no types needed
import promptEditor from "./scripts/prompt-editor.mjs";
import { unveil } from "./src/lib/veil.ts";

const VEIL = fileURLToPath(new URL("./src/lib/veil.ts", import.meta.url));

/** Production builds ship the prompt bank and the answer lists veiled (see src/lib/veil.ts), so the bundle doesn't spoil answers. */
function veilAnswers(): Plugin {
  const wrap = (json: string, exports: string) => `import { unveil } from ${JSON.stringify(VEIL)};\nconst d = JSON.parse(unveil(${JSON.stringify(unveil(json))}));\n${exports}`;
  return {
    name: "mattillion-veil",
    apply: "build",
    enforce: "pre",
    // Lists become virtual modules ("\0veil:…"), so Vite's JSON plugin never sees the veiled text.
    async resolveId(source, importer) {
      if (!/\/data\/lists\/[^/]+\.json$/.test(source)) return;
      const r = await this.resolve(source, importer, { skipSelf: true });
      return r && "\0veil:" + r.id + ".js"; // must not end in .json
    },
    load(id) {
      if (id.startsWith("\0veil:")) return wrap(readFileSync(id.slice(6, -3), "utf8"), "export default d;");
    },
    async transform(_code, id) {
      const file = id.split("?")[0];
      if (!file.endsWith("/src/data/prompts.ts")) return;
      const m = await import(pathToFileURL(file).href + "?veil=" + Date.now());
      return wrap(JSON.stringify(m), Object.keys(m).map((n) => `export const ${n} = d.${n};`).join("\n"));
    },
  };
}

// base "./" = relative asset paths, so the same build works on Vercel, Netlify or a GitHub Pages sub-path.
// promptEditor: dev-only (`npm run edit`), serves the /__editor API behind editor.html.
// asset-manifest.json lists every chunk, so the service worker can precache all answer lists for offline play.
// Answer lists keep the same file name across deploys (no content hash): a tab or installed app opened before a deploy
// still finds them. With hashed names it got a 404, and the game quietly judged with the hand answers only.
export default defineConfig({ base: "./", build: { manifest: "asset-manifest.json", rollupOptions: { output: {
  chunkFileNames: (c) => (c.facadeModuleId?.startsWith("\0veil:") ? "assets/lists/[name].js" : "assets/[name]-[hash].js") } } }, plugins: [veilAnswers(), react(), tailwindcss(), promptEditor()] });
