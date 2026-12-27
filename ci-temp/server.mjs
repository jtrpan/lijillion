import { createServer } from "node:http"; import { readFileSync, existsSync, statSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { join, extname } from "node:path"; import { createHash } from "node:crypto";
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf", ".m4a": "audio/mp4", ".webmanifest": "application/manifest+json" };
/** Like GitHub Pages (gzip, ETag, max-age=600), on a shared slow line: `rate` bytes/s, `delay` ms per answer. */
export async function serve(port) {
  const s = { root: "", rate: Infinity, delay: 0, bytes: 0, log: [] }, zip = new Map(); let free = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = async (res, buf) => { for (let i = 0; i < buf.length; i += 4096) { const c = buf.subarray(i, i + 4096); if (s.rate < Infinity) { const now = Date.now(); free = Math.max(free, now) + (c.length / s.rate) * 1000; if (free - now > 2) await sleep(free - now); } s.bytes += c.length; if (!res.write(c)) await new Promise((r) => { res.once("drain", r); res.once("close", r); }); } res.end(); };
  const server = createServer(async (q, res) => {
    let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = join(s.root, p);
    await sleep(s.delay);
    if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404, { "content-type": "text/html" }); return res.end("nope"); }
    const raw = readFileSync(f), tag = `"${createHash("md5").update(raw).digest("hex")}"`, h = { "content-type": T[extname(f)] ?? "application/octet-stream", etag: tag, "cache-control": "max-age=600", vary: "Accept-Encoding" };
    if (q.headers["if-none-match"] === tag) { s.log.push([p, 304, 0]); s.bytes += 200; res.writeHead(304, h); return res.end(); }
    let body = raw; if (/text|json|script/.test(h["content-type"])) { body = zip.get(tag) ?? gzipSync(raw); zip.set(tag, body); h["content-encoding"] = "gzip"; }
    s.log.push([p, 200, body.length]); h["content-length"] = body.length; res.writeHead(200, h); await send(res, body);
  });
  await new Promise((r) => server.listen(port, r)); s.close = () => (server.closeAllConnections?.(), server.close()); return s;
}
