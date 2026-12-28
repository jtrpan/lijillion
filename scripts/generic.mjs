// Writes src/data/generic.json: the words that are too easy to guess to count alone as somebody's name (docs/MATCHING_DESIGN.md, "Names").
//   node scripts/generic.mjs <WordNet dict folder> <US Census names folder>
// WordNet 3.1: https://wordnet.princeton.edu (its database files are also the npm package wordnet-db, folder dict/).
// Census: dist.all.last, dist.male.first and dist.female.first (1990; also inside the source archive of the PyPI package names 0.3.0).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { norm } from "../src/lib/match.ts";

const [WORDNET, CENSUS] = process.argv.slice(2);
if (!CENSUS) throw new Error("node scripts/generic.mjs <WordNet dict folder> <US Census names folder>");
const DATA = new URL("../src/data/", import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, DATA), "utf8"));

/** The 500 commonest last names in the US; first names that one man in 5,000 or one woman in 3,500 has. */
const LAST = 500, HIM = 0.02, HER = 0.03;
/** ...and a first name that this many players on our own NHL, NBA, NFL and MLB lists have ("Connor", "Sergei", "Mats"): the census is from 1990. */
const PLAYERS = 12;
/** The rarer first names: any man's in the census, a woman's that one in 20,000 has, and one that two players share. */
const SOME = 0.005;
/** First names that are common by now, or short for a common one, and that the census of 1990 misses. */
const TODAY = "aiden amir august brayden cade dante dominique elijah jaden jayden liam mac manny noah ollie paolo serge stu tristan vince".split(" ");
/** In the census too, but nicknames first: Doc Halladay, Geno Malkin, Moose Messier. */
const NICKNAMES = "buzz doc dutch geno moose naz tiny turbo".split(" ");
/** Dictionary words that nobody types by accident: the player comes to mind first (James Harden, George Springer, Devin Booker, Mickey Mantle, the Hulls). */
const KNOWN = new Set(["harden", "springer", "booker", "mantle", "hull"]);

/** Everyday words that WordNet leaves out (it only has nouns, verbs, adjectives and adverbs, in their basic form) or writes with a capital: small words,
 *  irregular forms, days, months, peoples, languages and the places everybody names first ("You", "What", "Children", "Friday", "German", "York"). */
const SMALL = new Set(`a albeit although am among amongst an and another any anybody anyone anything are aren't as at because been before behind below beneath beside between both but by
  can cannot could dear did does down during each either else ever every everybody everyone everything few for from had has have he her hers herself him himself his how however i if
  in into is it its itself last least less like many may me might mine more most much must my myself neither never no nobody none nor not nothing now of off on once one only onto or
  other others ought our ours ourselves out over own per same shall she should since so some somebody someone something somewhere still such than that the thee their theirs them
  themselves then there these they this those thou though through thru thus thy till to too toward towards under unless until unto up upon us versus via was we were what whatever
  when whenever where whereas whereby wherein whether which whichever while whilst who whoever whole whom whose why will with within without would ye yet you your yours yourself yourselves
  ah aha ahh aw aww aye duh eh gimme goin gonna gosh gotta haha hello hey hi hmm huh lol nah nope oh ohh ok okay oops ouch outta ugh uh um umm wanna whoa woah wow yeah yep yes yup
  arose became began begun beheld blew brought came caught children chose chosen dealt drank drew drove eaten fed feet fell felt fishermen fled flew flown forgave forgiven forgot fought found
  fucked fuckin gave gentlemen gone got gotten grandchildren grew heard held hid kept knew knives larvae led left lent lost made meant men met mice paid phenomena policemen rang rode ridden
  said sang sank sat seen sent shown showed slept slid sold spun spoke stolen stood stuck swore taken taught teeth threw told took went were withdrew woke women wore wrote wives wolves
  monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december christmas halloween
  african american arab arabian arabic asian australian austrian belgian brazilian british bulgarian californian canadian caribbean celtic chinese colombian croatian cuban czech
  danish dutch egyptian english ethiopian european finnish french georgian german greek hawaiian hebrew hispanic hungarian icelandic indian indonesian iranian iraqi irish islamic israeli
  italian jamaican japanese jewish kenyan korean kurdish latin latino lebanese malaysian mexican nigerian norwegian pakistani palestinian persian polish portuguese roman romanian russian
  saudi scottish serbian somali spanish swedish swiss syrian thai tibetan turkish ukrainian vietnamese viking welsh
  de del der el la los san santa st van von
  america britain canada china england europe france germany india ireland italy japan mexico russia scotland spain usa california texas london paris york`.split(/\s+/).map((w) => w.replace("'", "")));

const census = (f) => readFileSync(join(CENSUS, f), "latin1").trim().split("\n").map((l) => l.trim().split(/\s+/)).map(([name, share, , rank]) => ({ name: name.toLowerCase(), share: +share, rank: +rank }));
const common = json("common.json").words.split(" ");

// WordNet's data files keep the case: "crosby" and "kane" are only in there as Crosby and Kane, "bishop" and "cane" are words.
const lower = new Set();
for (const pos of ["noun", "verb", "adj", "adv"])
  for (const line of readFileSync(join(WORDNET, `data.${pos}`), "latin1").split("\n")) {
    if (!line || line.startsWith(" ")) continue;
    const w = line.split(" ");
    for (let i = 0; i < parseInt(w[3], 16); i++) lower.add(w[4 + 2 * i].replace(/\(.*\)$/, ""));
  }
const isWord = (w) => [w, w.replace(/ies$/, "y"), w.replace(/es$/, ""), w.replace(/([^s])s$/, "$1")].some((x) => lower.has(x));
const surnames = new Set(census("dist.all.last").map((x) => x.name));
/** "Attacking", "robbed", "biggest": a form of an everyday word, unless somebody's called that ("Manning"). */
const isForm = (w) => { const m = /^(.{2,}?)(ed|ing|est|er)$/.exec(w); return !!m && !surnames.has(w) && [m[1], m[1] + "e", m[1].replace(/(.)\1$/, "$1"), m[1].replace(/i$/, "y")].some((x) => x.length > 2 && lower.has(x)); };
const everyday = (w) => isWord(w) || SMALL.has(w) || SMALL.has(w.replace(/s$/, "")) || isForm(w);

const firsts = new Map();
const people = new Set(readdirSync(new URL("lists/", DATA)).filter((f) => /_PLAYERS\.json$|_GOALIES\.json$|_QUARTERBACKS\.json$|^MLB_|^NHL_/.test(f) && !/TEAM|ARENA|PRESIDENT|STANLEY/.test(f)).flatMap((f) => Object.values(json(`lists/${f}`).tiers).flat()).filter((n) => n.includes(" ")));
for (const n of people) { const f = norm(n.split(" ")[0]); firsts.set(f, (firsts.get(f) ?? 0) + 1); }

const names = new Set([
  ...census("dist.male.first").filter((x) => x.share >= HIM).map((x) => x.name),
  ...census("dist.female.first").filter((x) => x.share >= HER).map((x) => x.name),
  ...[...firsts].filter(([f, n]) => n >= PLAYERS && f.length > 2).map(([f]) => f),
  ...TODAY,
  ...json("james.json").words.map((w) => w.toLowerCase()).filter((w) => !everyday(w)),
]);
for (const w of KNOWN) names.delete(w);
const lasts = new Set(census("dist.all.last").filter((x) => x.rank <= LAST && !names.has(x.name) && !KNOWN.has(x.name)).map((x) => x.name));
// Every other first name that isn't one of a kind: on its own it's a guess too ("Braden", "Antti", "Yannick"), unless somebody goes by it.
const shared = new Set([...census("dist.male.first").map((x) => x.name), ...census("dist.female.first").filter((x) => x.share >= SOME).map((x) => x.name), ...[...firsts].filter(([f, n]) => n > 1 && f.length > 1).map(([f]) => f)]);
for (const w of [...names, ...lasts, ...KNOWN, ...NICKNAMES]) shared.delete(w);
const proper = common.filter((w) => KNOWN.has(w) || !everyday(w));
writeFileSync(new URL("generic.json", DATA), JSON.stringify({
  about: `Too easy to guess to count alone as somebody's name. names: common first names (US Census 1990: ${HIM}% of men, ${HER}% of women), first names of ${PLAYERS}+ players on our lists, and james.json's. lasts: the rest of the ${LAST} commonest US last names. firsts: the other first names that several people have. proper: the words of common.json that aren't in the dictionary in lower case (WordNet 3.1) and aren't a small word, a day, a month, a people, a famous place or a form of a word; all the others are everyday words. Made by scripts/generic.mjs.`,
  names: [...names].sort().join(" "),
  lasts: [...lasts].sort().join(" "),
  firsts: [...shared].sort().join(" "),
  proper: proper.join(" "),
}) + "\n");
console.log(`${names.size} first names, ${lasts.size} last names, ${shared.size} other first names, ${common.length - proper.length} everyday words, ${proper.length} words that aren't`);
