import { ROASTS, type Prompt, type Tier } from "../data/prompts.ts";
import { index, key, match, type How } from "./match.ts";

export { distance, key, norm, search, validAnswers } from "./match.ts";

export const SECONDS = 25;
export const MAX_POINTS = 700;

/** Lijillion, set in Lijiang Tower: every answer is a fight moment, rarer answers are bigger plays. Tier ids are the old ocean names (saved games use them). */
export const TIERS: Record<Tier, { label: string; points: number; square: string; icon: string; means: string }> = {
  miss: { label: "Whiff", points: 0, square: "⬛", icon: "💨", means: "wrong, or not on the list" },
  plankton: { label: "Body Shot", points: 10, square: "⬜", icon: "🔫", means: "the answer everyone gives (anyone can land a body shot)" },
  "too-clever": { label: "Boop", points: 15, square: "🟫", icon: "🌀", means: "the \"clever\" pick everyone thinks of (everyone tries to boop someone off the edge)" },
  schooler: { label: "Final Blow", points: 30, square: "🟩", icon: "⚔️", means: "a common answer (a normal kill)" },
  rare: { label: "Headshot", points: 60, square: "🟦", icon: "🎯", means: "a rare answer (a precise one)" },
  "deep-cut": { label: "Team Wipe", points: 85, square: "🟪", icon: "💥", means: "very rare (the whole enemy team, gone)" },
  "one-in-a-krillion": { label: "Play of the Game", points: 100, square: "🟨", icon: "🎆", means: "the one secret best answer (the highlight everyone watches after the match)" },
};

export interface Outcome {
  id: string;
  input: string;
  tier: Tier;
  points: number;
  /** The answer it matched (canonical spelling), if any. */
  matched?: string;
  /** How it matched (exact name, alias, typo, part of a name...). */
  how?: How;
  /** An everyday word that pays less than the full name does: the screen says why. */
  capped?: boolean;
  message: string;
  /** Not a final answer: "check your spelling", the clock keeps running. */
  retry?: boolean;
  /** Wrong guesses made on the way (they only cost time): the result screen offers "should count!" for them. */
  misses?: string[];
}

export const CAPPED = "One everyday word pays a Final Blow at most; the full name pays more";

const line = (lines: string[], a = "") => lines[Math.floor(Math.random() * lines.length)].replaceAll("{a}", a);

function outcome(p: Prompt, input: string, tier: Tier, message: string, matched?: string): Outcome {
  return { id: p.id, input, tier, points: TIERS[tier].points, matched, message };
}

export const timeoutOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.timeout));
export const refreshOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.refresh));

export const retryOutcome = (p: Prompt, input: string, message = "Check your spelling!"): Outcome => ({ ...outcome(p, input, "miss", message), retry: true });

/**
 * Score one answer. With `canRetry`, a typo or part of a name that fits two answers asks "Which one?" / "check your
 * spelling" instead of guessing; without it, that's a miss. Any other fix scores in full.
 */
export function judge(p: Prompt, raw: string, { canRetry = false } = {}): Outcome {
  const input = raw.trim();
  if (!input) return timeoutOutcome(p);
  const m = match(p, input);
  if (m.kind === "hit") {
    // A fixed typo or part of a name scores the answer's full tier (James: "typo fixes do not alter the score").
    const { a, how } = m;
    const lines = a.tier === "miss" ? ROASTS.wrong : ROASTS[a.tier];
    const capped = (index(p).exact.get(key(a.text))?.a.points ?? 0) > a.points;
    return { ...outcome(p, input, a.tier, a.note ?? line(lines, a.text), a.text), how, ...(capped && { capped }) };
  }
  // Part of two names ("New York": Rangers or Islanders) needs more words; a typo that fits two needs a fix.
  if (m.kind === "ambiguous" && canRetry)
    return retryOutcome(p, input, m.options.some((a) => key(a.text).includes(key(input))) ? "Which one? Be more specific!" : undefined);
  const k = key(input);
  if (k === "asa" || k === "enamiasa") return outcome(p, input, "miss", line(ROASTS.asa));
  // Like Krillion: not on the list = a whiff. (Gaps get fixed by growing the lists, not by trusting any input.)
  return outcome(p, input, "miss", line(ROASTS.wrong, input));
}

/**
 * No list holds every Twitch channel, so a miss on a `live: "twitch"` prompt asks IVR (api.ivr.fi, a public, CORS-open
 * Twitch lookup; only the typed name is sent). A real channel (500+ followers, has streamed, not banned: so squatted
 * words like "banana" don't count) is a Team Wipe (deep-cut). Offline or down: undefined, and the miss stands.
 */
export async function liveCheck(p: Prompt, raw: string): Promise<Outcome | undefined> {
  const login = raw.toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (p.live !== "twitch" || !/^[a-z0-9_]{3,25}$/.test(login)) return;
  try {
    const r = await fetch(`https://api.ivr.fi/v2/twitch/user?login=${login}`, { signal: AbortSignal.timeout(4000) });
    const u = ((await r.json()) as { displayName: string; followers: number; banned: boolean; lastBroadcast?: { startedAt?: string } }[])[0];
    if (!u || u.banned || u.followers < 500 || !u.lastBroadcast?.startedAt) return;
    return outcome(p, raw.trim(), "deep-cut", `${line(ROASTS["deep-cut"], u.displayName)} (Checked live: ${u.followers.toLocaleString("en")} followers on Twitch.)`, u.displayName);
  } catch {
    return;
  }
}

export const total = (os: Outcome[]) => os.reduce((s, o) => s + o.points, 0);

export const RANKS = [
  { min: 450, title: "Lijiang Legend", verdict: "Hall of Fame. Frame this next to the Displates. Asa would be proud." },
  { min: 351, title: "Top 500", verdict: "Fireworks over the Night Market. Alex is checking for a phone under the table." },
  { min: 251, title: "Diamond", verdict: "Carrying the lobby. The whole party raises a tankard." },
  { min: 151, title: "Gold", verdict: "Solid games. Nobody's clipping it." },
  { min: 0, title: "Bronze", verdict: "Bronze 5 tonight. Tomorrow's a new match." },
];
export const rankFor = (points: number) => RANKS.find((r) => points >= r.min)!;

/** Gold or better is a win. */
export const won = (points: number) => rankFor(points) !== RANKS.at(-1);
/** On fire: the last two answers were both Headshots or better. */
export const onFire = (os: Outcome[]) => os.length > 1 && os.slice(-2).every((o) => o.points >= TIERS.rare.points);

export const shareText = (label: string, os: Outcome[]) => {
  const pts = total(os);
  return `Lijillion — ${label}\n🎆 ${pts} points · ${rankFor(pts).title}\n${os.map((o) => TIERS[o.tier].square).join("")}`;
};
