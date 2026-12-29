import { ROASTS, type Prompt, type Tier } from "../data/prompts.ts";
import { getList, getWorks } from "./lists.ts";
import { key, match, untailed, type How } from "./match.ts";
import { statOf } from "./works.ts";
import { checkMusic } from "./musicbrainz.ts";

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
  message: string;
  /** Not a final answer: "“Smith” is too common on its own", the clock keeps running. Costs only time. */
  retry?: boolean;
  /** Misspelled, or a last name that several people here have: this goes in the box, and it scores when the player sends that. */
  fixed?: string;
  /** The word it asks the rest of the name for, or that several people here are called. */
  asked?: string;
  /** How much of it to select in the box, when a host sends it back (see loose()). */
  loose?: number;
  /** What it says over the box about `fixed`, when that isn't a spelling mistake or a last name: whose song it is. */
  tip?: string;
  /** Wrong guesses made on the way (they only cost time): the result screen offers "should count!" for them. */
  misses?: string[];
}

const line = (lines: string[], a = "") => lines[Math.floor(Math.random() * lines.length)].replaceAll("{a}", a);

function outcome(p: Prompt, input: string, tier: Tier, message: string, matched?: string): Outcome {
  return { id: p.id, input, tier, points: TIERS[tier].points, matched, message };
}

export const timeoutOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.timeout));
export const refreshOutcome = (p: Prompt) => outcome(p, "", "miss", line(ROASTS.refresh));

export const retryOutcome = (p: Prompt, input: string, message = "Check your spelling!"): Outcome => ({ ...outcome(p, input, "miss", message), retry: true });

/** Why an answer is still in the box: nothing has been sent yet. It doesn't say that there are more Tkachuks: whoever wants the other one has to know that he exists. */
export const tipFor = (o: Outcome) => (o.retry ? o.message : o.tip ? o.tip : o.asked ? `${o.fixed}? Send it, or change the first name.` : "Spelling fixed. If that's the one, send it.");
/** The part of what's in the box that the player is most likely to change, from the start: "Matthew" of Matthew Tkachuk, all of "Smith". */
export const loose = (o: Outcome) => o.loose ?? (!o.asked ? 0 : o.fixed && !o.retry ? Math.max(0, o.fixed.indexOf(o.asked) - 1) : (o.fixed ?? o.input).length);

/** What a word that's too easy to guess gets, whether or not the list has it: nobody finds out by trying. */
const generic = (p: Prompt, word: string) => `“${word}” is too common on its own. ${/\bartist\b/.test(p.prompt) ? "A band, a singer, a rapper? Add that." : /\bpodcast\b/.test(p.prompt) ? "Add “podcast” if it is one." : p.names === "titles" ? "Be more specific!" : "First and last name, please."}`;

/**
 * Score one answer. Any fix (a typo, part of a name) scores in full: how it was typed never changes the points (James, twice).
 * `fixed` comes with the points: whoever plays shows that in the box first, and only the second Enter counts. With `canRetry`, one word that
 * isn't enough asks for the rest instead: "“Smith” is too common on its own". Without it, that's a miss, and it takes the full name:
 * "Doug" after "Smith" is as easy a guess (James). `asTyped`: no spelling fix, they've turned it down.
 */
export function judge(p: Prompt, raw: string, { canRetry = false, asTyped = false } = {}): Outcome {
  const input = raw.trim();
  if (!input) return timeoutOutcome(p);
  let m = match(p, input);
  const works = !!getWorks(p.alsoValid), list = getList(p.alsoValid);
  if (asTyped && (m.kind === "generic" || (m.kind === "hit" && !m.shared)) && m.fix) m = { kind: "none" };
  if (m.kind === "hit") {
    const { a, how, fix, shared } = m;
    const lines = a.tier === "miss" ? ROASTS.wrong : ROASTS[a.tier];
    const said = a.note ?? line(lines, a.text), stat = a.points ? statOf(a) ?? list?.stat?.(a.text) : undefined;
    return { ...outcome(p, input, a.tier, stat ? `${said} (${stat}.)` : said, a.text), how,
      ...(fix && a.points && (works && shared ? { fixed: fix, tip: `${fix}? Send it, or change who it's by.` } : { fixed: fix, asked: shared })) };
  }
  // The music lists know more than who counts: "Drake is a man", "not by Adele".
  const why = m.kind === "none" ? m.why ?? list?.near?.(key(input)) ?? list?.near?.(key(untailed(p, input) ?? "")) : canRetry ? undefined : list?.near?.(key(input));
  if (why) return outcome(p, input, "miss", why);
  if (canRetry && m.kind === "generic" && works) {
    const title = input[0].toUpperCase() + input.slice(1);
    return { ...retryOutcome(p, input, `“${title}” could be anybody's. Whose is it?${/\balbum\b/.test(p.prompt) ? " (Or add “soundtrack”.)" : ""}`), fixed: `${title} by ` };
  }
  if (canRetry && m.kind === "generic") {
    const word = m.fix ?? (input === input.toLowerCase() ? input[0].toUpperCase() + input.slice(1) : input);
    return { ...retryOutcome(p, input, generic(p, word)), ...(p.names !== "titles" && { asked: word }), ...(m.fix ? { fixed: m.fix } : list?.alone && { fixed: `${word} ` }) };
  }
  if (canRetry && m.kind === "ambiguous") return retryOutcome(p, input, "Which one? Be more specific!");
  const k = key(input);
  if (k === "asa" || k === "enamiasa") return outcome(p, input, "miss", line(ROASTS.asa));
  if (works && p.live && !/ by | - /i.test(input)) return outcome(p, input, "miss", `“${input}” isn't on the list. Add “by” and the artist, and it gets looked up.`);
  // Like Krillion: not on the list = a whiff. (Gaps get fixed by growing the lists, not by trusting any input.)
  return outcome(p, input, "miss", line(ROASTS.wrong, input));
}

/** Who the live check asks. */
export const liveAt = (p: Prompt) => (p.live === "twitch" ? "Twitch" : "MusicBrainz");

/**
 * No list holds every album or every Twitch channel. Songs and albums are looked up on MusicBrainz, once we know whose (musicbrainz.ts):
 * that comes back as a Team Wipe, or as a miss that says why. A miss on a `live: "twitch"` prompt asks IVR (api.ivr.fi, a public, CORS-open
 * Twitch lookup; only the typed name is sent). A real channel (500+ followers, has streamed, not banned: so squatted
 * words like "banana" don't count) is a Team Wipe (deep-cut). Offline or down: undefined, and the miss stands.
 */
export async function liveCheck(p: Prompt, raw: string): Promise<Outcome | undefined> {
  if (p.live && p.live !== "twitch") {
    const found = await checkMusic(p.live, raw);
    if (!found) return;
    if (!found.name) return outcome(p, raw.trim(), "miss", found.say);
    return outcome(p, raw.trim(), "deep-cut", `${line(ROASTS["deep-cut"], found.name)} (Checked live on MusicBrainz: ${found.say}.)`, found.name);
  }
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
