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
  const form = new Map((await rows("pokemon.csv")).filter((r) => r.is_default === "1").map((r) => [r.id, r.species_id]));
  const types = new Map();
  for (const r of await rows("pokemon_types.csv")) if (form.has(r.pokemon_id)) types.set(form.get(r.pokemon_id), [...(types.get(form.get(r.pokemon_id)) ?? []), typeName.get(r.type_id)]);
  ALL = (await rows("pokemon_species.csv")).map((r) => ({ id: Number(r.id), name: names.get(r.id), gen: Number(r.generation_id),
    legendary: r.is_legendary === "1", mythical: r.is_mythical === "1", types: types.get(r.id) ?? [] })).filter((s) => s.name);
  const links = new Map((await sparql(`SELECT DISTINCT ?l ?n WHERE { ?p wdt:P1685 []; wikibase:sitelinks ?n; rdfs:label ?l FILTER(lang(?l)="en") }`))
    .map((r) => [key(r.l), Number(r.n)]));
  for (const s of ALL) s.score = (links.get(key(s.name)) ?? 0) + (10 - s.gen) / 100;
  return ALL;
}

const list = (what, keep, cuts = { plankton: 0, schooler: 0.1, rare: 0.35 }) => async () => {
  const entries = (await species()).filter(keep).map((s) => ({ name: s.name, aliases: [], score: s.score }));
  return { source: `${SOURCE}: ${entries.length} ${what}; familiarity = Wikidata sitelinks (P1685 Pokémon index items)`, ...byQuantile(entries, { cuts }) };
};
const type = (t) => list(`species whose normal form is ${t} type`, (s) => s.types.includes(t));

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
