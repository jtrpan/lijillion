// Overwatch esports and community lists (OWL, OWCS, Overwatch World Cup, team rosters, casters).
// Main source: Liquipedia's Overwatch wiki (liquipedia.net/overwatch, MediaWiki API). Its API terms ask for at most one
// request every 2 s (action=parse much less often), so lp() waits before every uncached call and only uses action=query.
// Second source: the Overwatch Wiki (overwatch.fandom.com) esports pages.
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { CACHE, get, sleep } from "../lib.mjs";

const LP = "https://liquipedia.net/overwatch/api.php?";
/** One Liquipedia API call (action=query only), ≥ 2.5 s after the last uncached one. get() adds its own 1 s and caches a day. */
export async function lp(params) {
  const url = LP + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", CACHE);
  if (!(existsSync(file) && Date.now() - statSync(file).mtimeMs < 864e5)) await sleep(1500);
  return get(url);
}

/** Liquipedia's rendered HTML of one page (action=parse: their terms allow one every 30 s, so wait 31 s when uncached). */
export async function lpHtml(page) {
  const url = LP + new URLSearchParams({ format: "json", formatversion: "2", action: "parse", prop: "text", redirects: "1", page });
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", CACHE);
  if (!(existsSync(file) && Date.now() - statSync(file).mtimeMs < 864e5)) await sleep(30_000);
  return (await get(url)).parse.text;
}

export default {};
