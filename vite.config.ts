import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// base "./" = relative asset paths, so the same build works on Vercel, Netlify or a GitHub Pages sub-path.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()] });
