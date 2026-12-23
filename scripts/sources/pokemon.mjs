// Pokémon, from PokéAPI's own database files (github.com/PokeAPI/pokeapi, data/v2/csv): 6 static CSVs, not 1,000 API calls.
// Familiarity = Wikidata sitelinks (how many language Wikipedias have an article): Pikachu 84, Bulbasaur 48, Iron Hands 2.
// Ties go to the older generation. (Word frequency didn't work: "Iron Hands" is two common words.)
import { readFileSync } from "node:fs";
import { byQuantile, fetched, get, key, noParen, sparql } from "../lib.mjs";

const CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/";
const SOURCE = "PokéAPI database (github.com/PokeAPI/pokeapi data/v2/csv: pokemon_species, pokemon_species_names, pokemon, pokemon_types, types)";
const rows = async (file) => {
  const [head, ...lines] = (await get(CSV + file, { text: true })).trim().split("\n");
  const cols = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
};

/** What people type (by hand): the matcher never fixes a word under 5 letters, and ♀/♂ can't be typed. */
const TYPED = {
  "Nidoran♀": ["Female Nidoran", "Nidoran Female", "Nidoran F", "Nidoran Girl"], "Nidoran♂": ["Male Nidoran", "Nidoran Male", "Nidoran M", "Nidoran Boy"],
  Eevee: ["Evee", "Eeve"], Charizard: ["Zard"], Tyranitar: ["TTar"], Greninja: ["Ash Greninja"], Lugia: ["Shadow Lugia"], Porygon2: ["Porygon 2"],
};
/** Both Nidorans have the same letters, so byQuantile would drop one: they become one answer that both names reach. */
const oneNidoran = (list) => {
  const [a, b] = list.filter((s) => s.name.startsWith("Nidoran") && s.name.length === 8);
  return b ? list.filter((s) => s !== b).map((s) => (s === a ? { ...a, typed: [...a.typed, ...b.typed] } : s)) : list;
};

let ALL, URLS;
const RANKED = { by: "familiarity = Wikidata sitelinks" };
/** Every species: { id, name, gen, legendary, mythical, types: ["fire", "flying"] } (types of its default form). */
async function species() {
  if (ALL) { fetched.push(...URLS); return ALL; }
  const before = fetched.length;
  const names = new Map((await rows("pokemon_species_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.pokemon_species_id, r.name]));
  const typeName = new Map((await rows("types.csv")).map((r) => [r.id, r.identifier]));
  // Every form counts (James): Alolan Rattata and Mega Gyarados are both Dark. types = the default form's; anyTypes = any form's.
  const pokemon = await rows("pokemon.csv");
  const byForm = new Map(pokemon.map((r) => [r.id, r]));
  const types = new Map(), anyTypes = new Map(), regional = new Map(); // species → { type → "Alolan" } when only a regional form has it
  const REGION = { alola: "Alolan", galar: "Galarian", hisui: "Hisuian", paldea: "Paldean", mega: "Mega", gmax: "Gigantamax", primal: "Primal" };
  const formTypes = new Map(); // pokemon id → its types
  for (const r of await rows("pokemon_types.csv")) {
    const f = byForm.get(r.pokemon_id), t = typeName.get(r.type_id);
    if (!f) continue;
    formTypes.set(r.pokemon_id, [...(formTypes.get(r.pokemon_id) ?? []), t]);
    if (f.is_default === "1") types.set(f.species_id, [...(types.get(f.species_id) ?? []), t]);
    anyTypes.set(f.species_id, new Set([...(anyTypes.get(f.species_id) ?? []), t]));
    const reg = REGION[f.identifier.split("-").find((w) => REGION[w])];
    if (reg) regional.set(f.species_id, { ...regional.get(f.species_id), [t]: reg });
  }
  // Form names count as the species: "Primal Groudon", "Crowned Zacian", and Showdown's order too ("Giratina Origin").
  const formPokemon = new Map((await rows("pokemon_forms.csv")).map((r) => [r.id, r.pokemon_id])), forms = new Map();
  for (const r of await rows("pokemon_form_names.csv")) {
    const pid = formPokemon.get(r.pokemon_form_id), sid = byForm.get(pid)?.species_id, sp = names.get(sid);
    const n = noParen(r.pokemon_name || `${r.form_name} ${sp}`).replace(/’/g, "'"), full = noParen(r.form_name ?? "").replace(/’/g, "'");
    if (r.local_language_id !== "9" || !sp || !n || key(n) === key(sp)) continue;
    const rest = n.replace(sp, "").replace(/\s+/g, " ").trim(), out = [n, ...(rest && n.includes(sp) ? [`${sp} ${rest}`] : [])];
    if (full && !full.includes(sp) && !n.includes(full)) out.push(`${full} ${sp}`, `${sp} ${full}`); // "Dusk Mane Necrozma" (named "Dusk Necrozma")
    // "Three-Segment Dudunsparce", "Rapidash Galar" (Showdown's names), "Gmax Pikachu".
    for (const x of out.filter((x) => !/^Gigantamax Form|Gigantamax Form$|(?:lolan|alarian|isuian|aldean) Form/.test(x))) {
      const short = x.replace(/ (?:Forme?|Style|Size)\b/, "");
      const region = x.replace("Alolan", "Alola").replace("Galarian", "Galar").replace("Hisuian", "Hisui").replace("Paldean", "Paldea");
      for (const y of [short, region, ...(x.startsWith("Gigantamax ") ? [x.replace("Gigantamax", "Gmax"), x.replace("Gigantamax", "G-Max")] : []), x.replace(/^(Mega .*) [XY]$/, "$1")]) if (key(y) !== key(sp) && !out.some((o) => key(o) === key(y))) out.push(y);
    }
    forms.set(sid, [...(forms.get(sid) ?? []), { names: out, types: formTypes.get(pid) ?? [], pokemon: pid }]);
  }
  ALL = (await rows("pokemon_species.csv")).map((r) => ({ id: Number(r.id), name: names.get(r.id), gen: Number(r.generation_id),
    legendary: r.is_legendary === "1", mythical: r.is_mythical === "1", types: types.get(r.id) ?? [], anyTypes: [...(anyTypes.get(r.id) ?? [])],
    regional: regional.get(r.id) ?? {}, forms: forms.get(r.id) ?? [], typed: TYPED[names.get(r.id)] ?? [] })).filter((s) => s.name);
  // RANK=saved: Wikidata is blocked (403) on some machines; POKEMON.json keeps its order, best known first, so reuse that.
  const saved = process.env.RANK === "saved" && Object.values(JSON.parse(readFileSync(new URL("../../src/data/lists/POKEMON.json", import.meta.url), "utf8")).tiers).flat();
  const links = new Map(saved ? saved.map((n, i) => [key(n), 2000 - i]) : (await sparql(`SELECT DISTINCT ?l ?n WHERE { ?p wdt:P1685 []; wikibase:sitelinks ?n; rdfs:label ?l FILTER(lang(?l)="en") }`))
    .map((r) => [key(r.l), Number(r.n)]));
  for (const s of ALL) s.score = (links.get(key(s.name)) ?? 0) + (10 - s.gen) / 100;
  URLS = fetched.slice(before);
  if (saved) RANKED.by += " (their order as saved in POKEMON.json, 2026-12-18)";
  return ALL;
}

export { RANKED, rows as pokeRows, species, oneNidoran, CSV };
const list = (what, keep, cuts = { plankton: 0, schooler: 0.1, rare: 0.35 }, alias = () => []) => async () => {
  const entries = oneNidoran((await species()).filter(keep)).map((s) => ({ name: s.name, aliases: [...alias(s), ...s.typed, ...s.forms.flatMap((f) => f.names)], score: s.score }));
  return { source: `${SOURCE}: ${entries.length} ${what}; ${RANKED.by} (P1685 Pokémon index items)`, ...byQuantile(entries, { cuts }) };
};
/** Moves or abilities (a PokéAPI table + its English names), older generation = more familiar. */
const byGen = (what, table, idCol, keep, cuts) => async () => {
  const names = new Map((await rows(`${idCol.replace("_id", "")}_names.csv`)).filter((r) => r.local_language_id === "9").map((r) => [r[idCol], r.name]));
  const entries = (await rows(table)).filter((r) => names.has(r.id) && keep(r)).map((r) => ({ name: names.get(r.id), aliases: [], score: 10 - Number(r.generation_id) }));
  return { source: `PokéAPI database (${table}): ${entries.length} ${what}; familiarity = the generation it came in`, ...byQuantile(entries, { cuts }) };
};
// A regional form only counts under its own name too: "Alolan Raticate" as well as "Raticate".
// A form's name counts only where that form has the type: "Wash Rotom" is Water, "Heat Rotom" isn't.
const type = (t) => async () => {
  const keep = (s) => s.anyTypes.includes(t);
  const entries = oneNidoran((await species()).filter(keep)).map((s) => ({ name: s.name, score: s.score,
    aliases: [...s.typed.filter((t) => !/^(?:Ash|Shadow) /.test(t)), ...(s.regional[t] && !s.types.includes(t) ? [`${s.regional[t]} ${s.name}`] : []), ...s.forms.filter((f) => f.types.includes(t)).flatMap((f) => f.names)] }));
  return { source: `${SOURCE}: ${entries.length} species with a ${t}-type form (every form counts: regional, Mega, Gigantamax, Primal...); ${RANKED.by}`,
    ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
};

export default {
  POKEMON: list("species (Gens 1-9)", () => true),
  POKEMON_GEN1: list("Generation I species (Kanto, #1-151)", (s) => s.gen === 1),
  POKEMON_LEGENDARY: list("Legendary and Mythical species", (s) => s.legendary || s.mythical, { plankton: 0, schooler: 0.15, rare: 0.45 }),
  POKEMON_FIRE: type("fire"),
  POKEMON_WATER: type("water"),
  POKEMON_GRASS: type("grass"),
  POKEMON_ELECTRIC: type("electric"),
  POKEMON_PSYCHIC: type("psychic"),
  POKEMON_GHOST: type("ghost"),
  POKEMON_DRAGON: type("dragon"),
  POKEMON_BUG: type("bug"),
  POKEMON_GEN2: list("Generation II species (Johto, #152-251)", (s) => s.gen === 2),
  POKEMON_GEN3: list("Generation III species (Hoenn, #252-386)", (s) => s.gen === 3),
  POKEMON_GEN4: list("Generation IV species (Sinnoh, #387-493)", (s) => s.gen === 4),
  POKEMON_GEN5: list("Generation V species (Unova, #494-649)", (s) => s.gen === 5),
  POKEMON_GEN6: list("Generation VI species (Kalos, #650-721)", (s) => s.gen === 6),
  POKEMON_GEN7: list("Generation VII species (Alola, #722-809)", (s) => s.gen === 7),
  POKEMON_GEN8: list("Generation VIII species (Galar and Hisui, #810-905)", (s) => s.gen === 8),
  POKEMON_GEN9: list("Generation IX species (Paldea, #906+)", (s) => s.gen === 9),
  POKEMON_MOVES: byGen("moves from the main games, Z-Moves and Max Moves included", "moves.csv", "move_id", (r) => Number(r.id) < 10000,
    { plankton: 0, schooler: 0.18, rare: 0.45 }),
  POKEMON_ABILITIES: byGen("main-series abilities", "abilities.csv", "ability_id", (r) => r.is_main_series === "1", { plankton: 0, schooler: 0.25, rare: 0.5 }),
  async POKE_BALLS() {
    const names = new Map((await rows("item_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.item_id, r.name]));
    const balls = (await rows("items.csv")).filter((r) => ["33", "34", "39"].includes(r.category_id) && names.has(r.id)).map((r) => names.get(r.id));
    return ["PokéAPI database (items.csv, item categories standard / special / Apricorn balls)", { "deep-cut": [...new Set(balls)], aliases: {} }];
  },
  POKEMON_FAIRY: type("fairy"),
  POKEMON_STEEL: type("steel"),
  POKEMON_ICE: type("ice"),
  POKEMON_ROCK: type("rock"),
  POKEMON_GROUND: type("ground"),
  POKEMON_FIGHTING: type("fighting"),
  POKEMON_POISON: type("poison"),
  POKEMON_DARK: type("dark"),
  POKEMON_NORMAL: type("normal"),
  POKEMON_FLYING: type("flying"),
};
