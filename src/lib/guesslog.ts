// Every guess goes to James's Google Form, which fills his private Google Sheet: no server, and nothing secret in this file.
// Only on the live site (never in dev or tests). Offline or blocked: the guess is lost and the game doesn't notice.
import type { Outcome } from "./scoring.ts";

const FORM = "https://docs.google.com/forms/d/e/1FAIpQLSdW5BVUkflG-m-Rr5IVOQoa2QJ_mo-vOrnxAoQDhArtGBwduw/formResponse"; // "" = off
const FIELD = "entry.1744540661";
export const LOGGING = !!FORM;
/** The suggestion box has its own form and sheet. */
const FEEDBACK_FORM = "https://docs.google.com/forms/d/e/1FAIpQLScUAln_2ERdcoSF_EAgTHfXL8V0HHh9XB01AKplQ9XuawjqGw/formResponse";
const FEEDBACK_FIELD = "entry.1128026227";

/** A random tag per browser, so one player's guesses can be told apart without asking for a name. */
function player(): string {
  const STORE = "mattillion:player";
  try {
    const had = localStorage.getItem(STORE);
    if (had) return had;
    const tag = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
    localStorage.setItem(STORE, tag);
    return tag;
  } catch {
    return "private";
  }
}

const clean = (s: string, max = 100) => s.replace(/[|\s]+/g, " ").trim().slice(0, max);
/** player | match | round | prompt | guess | points | matched answer */
export const guessRow = (who: string, where: string, round: string, prompt: string, guess: string, o: Pick<Outcome, "tier" | "points" | "retry" | "fixed" | "matched">) =>
  [who, clean(where), clean(round), clean(prompt), clean(guess), o.retry || o.fixed ? "asked again" : o.tier === "miss" ? "whiff" : o.points, clean(o.matched ?? o.fixed ?? "-")].join(" | ");

export function logGuess(where: string, round: string, prompt: string, guess: string, o: Outcome) {
  if (!LOGGING || location.hostname !== "jtrpan.ca") return;
  const body = new URLSearchParams({ [FIELD]: guessRow(player(), where, round, prompt, guess, o) });
  fetch(FORM, { method: "POST", mode: "no-cors", keepalive: true, body }).catch(() => undefined);
}

/** player | name | what they wrote */
export const feedbackRow = (who: string, name: string, text: string) => [who, clean(name) || "-", clean(text, 1000)].join(" | ");

/** False: it didn't get out (offline or blocked), so they can try again. Google never says more than that. */
export const sendFeedback = (name: string, text: string): Promise<boolean> =>
  location.hostname !== "jtrpan.ca"
    ? Promise.resolve(true)
    : fetch(FEEDBACK_FORM, { method: "POST", mode: "no-cors", body: new URLSearchParams({ [FEEDBACK_FIELD]: feedbackRow(player(), name, text) }) }).then(() => true, () => false);
