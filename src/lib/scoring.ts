import { ROASTS, type Prompt, type Tier } from "../data/prompts.ts";
import { key, match, POINTS, type How } from "./match.ts";

export { distance, key, norm, validAnswers } from "./match.ts";

export const SECONDS = 25;
export const MAX_POINTS = 700;

/** Hockey night: every answer is a shot, rarer answers are prettier goals. Tier ids are the old ocean names (saved games use them). */
export const TIERS: Record<Tier, { label: string; points: number; square: string; icon: string; means: string }> = {
  miss: { label: "Off the Post", points: 0, square: "⬛", icon: "🔔", means: "wrong, or not on the list" },
  plankton: { label: "Empty Netter", points: 10, square: "⬜", icon: "🥅", means: "the answer everyone gives (easy goal into an empty net)" },
  "too-clever": { label: "Spin-o-rama", points: 15, square: "🟫", icon: "🌀", means: "the \"clever\" pick everyone thinks of (a flashy spin move)" },
  schooler: { label: "Wrister", points: 30, square: "🟩", icon: "🏒", means: "a common answer (an ordinary wrist shot)" },
  rare: { label: "Snipe", points: 60, square: "🟦", icon: "🎯", means: "a rare answer (a precise shot into a corner)" },
  "deep-cut": { label: "Bar Down", points: 85, square: "🟪", icon: "💥", means: "very rare (in off the crossbar)" },
  "one-in-a-krillion": { label: "The Michigan", points: 100, square: "🟨", icon: "🚨", means: "the one secret best answer (a lacrosse-style goal from behind the net, hockey's rarest)" },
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
  message: string;
  /** Not a final answer: "check your spelling", the clock keeps running. */
  retry?: boolean;
}

/** A corrected answer (typo or part of a name) never scores above this, unless it's one letter off a long name. */
export const CORRECTION_CAP: Tier = "rare";

const line = (lines: string[], a = "") => lines[Math.floor(Math.random() * lines.length)].replaceAll("{a}", a);

function outcome(p: Prompt, input: string, tier: Tier, message: string, matched?: string): Outcome {
  return { id: p.id, input, tier, points: TIERS[tier].points, matched, message };
}

export const timeoutOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.timeout));
export const refreshOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.refresh));

export const retryOutcome = (p: Prompt, input: string, message = "Check your spelling!"): Outcome => ({ ...outcome(p, input, "miss", message), retry: true });

/**
 * Score one answer. With `canRetry`, a risky correction (a typo or part of a name that would score above a Snipe,
 * or a typo that fits two answers) asks "check your spelling" instead of guessing; without it, it's capped or missed.
 */
export function judge(p: Prompt, raw: string, { canRetry = false } = {}): Outcome {
  const input = raw.trim();
  if (!input) return timeoutOutcome(p);
  const m = match(p, input);
  if (m.kind === "hit") {
    const { a, how } = m;
    let tier = a.tier;
    const corrected = how === "fuzzy" || how === "partial";
    if (corrected && tier !== "miss" && POINTS[tier] > POINTS[CORRECTION_CAP] && !(how === "fuzzy" && m.dist! <= 1 && m.long)) {
      if (canRetry) return retryOutcome(p, input, how === "partial" ? "Full name, please!" : undefined);
      tier = CORRECTION_CAP;
    }
    const lines = tier === "miss" ? ROASTS.wrong : ROASTS[tier];
    const message = tier === a.tier ? (a.note ?? line(lines, a.text)) : `${line(lines, a.text)} (Spelling fixed, so it counts as a ${TIERS[tier].label}.)`;
    return { ...outcome(p, input, tier, message, a.text), how };
  }
  // Part of two names ("New York": Rangers or Islanders) needs more words; a typo that fits two needs a fix.
  if (m.kind === "ambiguous" && canRetry)
    return retryOutcome(p, input, m.options.some((a) => key(a.text).includes(key(input))) ? "Which one? Be more specific!" : undefined);
  const k = key(input);
  if (k === "asa" || k === "enamiasa") return outcome(p, input, "miss", line(ROASTS.asa));
  // Like Krillion: not on the list = no goal. (Gaps get fixed by growing the lists, not by trusting any input.)
  return outcome(p, input, "miss", line(ROASTS.wrong, input));
}

/**
 * No list holds every Twitch channel, so a miss on a `live: "twitch"` prompt asks IVR (api.ivr.fi, a public, CORS-open
 * Twitch lookup; only the typed name is sent). A real channel (500+ followers, has streamed, not banned: so squatted
 * words like "banana" don't count) is a Bar Down. Offline or down: undefined, and the miss stands.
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
  { min: 450, title: "One in a Matthew", verdict: "Hall of Fame. Frame this next to the Displates. Asa would be proud." },
  { min: 351, title: "Hat Trick", verdict: "Hats on the ice. Alex is checking for a phone under the table." },
  { min: 251, title: "Top Six", verdict: "First-unit power play. Garrick raises a tankard." },
  { min: 151, title: "Third Liner", verdict: "Solid minutes. Nobody's writing chants about it." },
  { min: 0, title: "Healthy Scratch", verdict: "Watching from the press box tonight. Tomorrow's a new game." },
];
export const rankFor = (points: number) => RANKS.find((r) => points >= r.min)!;

export const shareText = (label: string, os: Outcome[]) => {
  const pts = total(os);
  return `Mattillion — ${label}\n🚨 ${pts} points · ${rankFor(pts).title}\n${os.map((o) => TIERS[o.tier].square).join("")}`;
};
