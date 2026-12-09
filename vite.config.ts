import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// @ts-ignore: plain-JS dev tool, no types needed
import promptEditor from "./scripts/prompt-editor.mjs";

// base "./" = relative asset paths, so the same build works on Vercel, Netlify or a GitHub Pages sub-path.
// promptEditor: dev-only (`npm run edit`), serves the /__editor API behind editor.html.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss(), promptEditor()] });
