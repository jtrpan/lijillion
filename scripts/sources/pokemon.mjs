// Pokémon, from PokéAPI's own database files (github.com/PokeAPI/pokeapi, data/v2/csv): 6 static CSVs, not 1,000 API calls.
// Familiarity = Wikidata sitelinks (how many language Wikipedias have an article): Pikachu 84, Bulbasaur 48, Iron Hands 2.
// Ties go to the older generation. (Word frequency didn't work: "Iron Hands" is two common words.)
import { byQuantile, get, key, sparql } from "../lib.mjs";

const CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/";
const SOURCE = "PokéAPI database (github.com/PokeAPI/pokeapi data/v2/csv: pokemon_species, pokemon_species_names, pokemon, pokemon_types, types)";
const rows = async (file) => {
  const [head, ...lines] = (await get(CSV + file, { text: true })).trim().split("\n");
  const cols = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
};

let ALL;
/** Every species: { id, name, gen, legendary, mythical, types: ["fire", "flying"] } (types of its default form). */
async function species() {
  if (ALL) return ALL;
  const names = new Map((await rows("pokemon_species_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.pokemon_species_id, r.name]));
  const typeName = new Map((await rows("types.csv")).map((r) => [r.id, r.identifier]));
  // Every real form counts (Alolan Rattata is Dark, Hoopa Unbound is Dark), not megas, Gigantamax or totems: a battle-only
  // transformation doesn't make Gyarados a Dark type. types = the default form's; anyTypes = any form's.
  const pokemon = (await rows("pokemon.csv")).filter((r) => !/-(mega|gmax|totem|primal|eternamax)(-|$)/.test(r.identifier));
  const byForm = new Map(pokemon.map((r) => [r.id, r]));
  const types = new Map(), anyTypes = new Map(), regional = new Map(); // species → { type → "Alolan" } when only a regional form has it
  const REGION = { alola: "Alolan", galar: "Galarian", hisui: "Hisuian", paldea: "Paldean" };
  for (const r of await rows("pokemon_types.csv")) {
    const f = byForm.get(r.pokemon_id), t = typeName.get(r.type_id);
    if (!f) continue;
    if (f.is_default === "1") types.set(f.species_id, [...(types.get(f.species_id) ?? []), t]);
    anyTypes.set(f.species_id, new Set([...(anyTypes.get(f.species_id) ?? []), t]));
    const reg = REGION[f.identifier.split("-").find((w) => REGION[w])];
    if (reg) regional.set(f.species_id, { ...regional.get(f.species_id), [t]: reg });
  }
  ALL = (await rows("pokemon_species.csv")).map((r) => ({ id: Number(r.id), name: names.get(r.id), gen: Number(r.generation_id),
    legendary: r.is_legendary === "1", mythical: r.is_mythical === "1", types: types.get(r.id) ?? [], anyTypes: [...(anyTypes.get(r.id) ?? [])],
    regional: regional.get(r.id) ?? {} })).filter((s) => s.name);
  const links = new Map((await sparql(`SELECT DISTINCT ?l ?n WHERE { ?p wdt:P1685 []; wikibase:sitelinks ?n; rdfs:label ?l FILTER(lang(?l)="en") }`))
    .map((r) => [key(r.l), Number(r.n)]));
  for (const s of ALL) s.score = (links.get(key(s.name)) ?? 0) + (10 - s.gen) / 100;
  return ALL;
}

const list = (what, keep, cuts = { plankton: 0, schooler: 0.1, rare: 0.35 }, alias = () => []) => async () => {
  const entries = (await species()).filter(keep).map((s) => ({ name: s.name, aliases: alias(s), score: s.score }));
  return { source: `${SOURCE}: ${entries.length} ${what}; familiarity = Wikidata sitelinks (P1685 Pokémon index items)`, ...byQuantile(entries, { cuts }) };
};
/** Moves or abilities (a PokéAPI table + its English names), older generation = more familiar. */
const byGen = (what, table, idCol, keep, cuts) => async () => {
  const names = new Map((await rows(`${idCol.replace("_id", "")}_names.csv`)).filter((r) => r.local_language_id === "9").map((r) => [r[idCol], r.name]));
  const entries = (await rows(table)).filter((r) => names.has(r.id) && keep(r)).map((r) => ({ name: names.get(r.id), aliases: [], score: 10 - Number(r.generation_id) }));
  return { source: `PokéAPI database (${table}): ${entries.length} ${what}; familiarity = the generation it came in`, ...byQuantile(entries, { cuts }) };
};
// A regional form only counts under its own name too: "Alolan Raticate" as well as "Raticate".
const type = (t) => list(`species with a ${t}-type form (regional and other forms count; megas, Gigantamax and totems don't)`, (s) => s.anyTypes.includes(t),
  undefined, (s) => (s.regional[t] && !s.types.includes(t) ? [`${s.regional[t]} ${s.name}`] : []));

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
