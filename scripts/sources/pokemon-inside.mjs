// Pokémon by how they look and what they do. Looks (pokemon-looks.json: species ids per body part, colour or animal) were
// tagged from all 1,025 official artworks, checked against Bulbapedia's Biology sections; the Pokédex colour and every
// regional form's artwork count too. Borderline ones are IN: a wrong "no" is worse than a kind "yes".
import { readFileSync } from "node:fs";
import { byQuantile, category, key } from "../lib.mjs";
import { RANKED, oneNidoran, pokeRows, species } from "./pokemon.mjs";

const LOOKS = JSON.parse(readFileSync(`${import.meta.dirname}/pokemon-looks.json`, "utf8"));
const ART = "Official artwork (PokéAPI sprites) + Bulbapedia Biology sections";
const FORM = { alola: "Alolan", galar: "Galarian", hisui: "Hisuian", paldea: "Paldean", mega: "Mega", gmax: "Gigantamax", primal: "Primal" };
const ANY = () => true;
const ranked = async (source, all, forms1 = ANY) => {
  const entries = oneNidoran(all);
  if (entries.length < 6) throw new Error(`Only ${entries.length}: ${source}`);
  // "Alolan Marowak" and "Mega Audino" are the species too.
  const forms = Map.groupBy(await pokeRows("pokemon.csv"), (r) => Number(r.species_id));
  // Every form's own name too ("Origin Giratina", "Wash Rotom"), unless only some forms fit (`forms1`: sizes).
  const also = (s) => [...s.typed, ...s.forms.filter((f) => forms1(f.pokemon)).flatMap((f) => f.names), ...(forms1 !== ANY ? [] : regional(s))];
  const regional = (s) => [...new Set(forms.get(s.id).map((r) => FORM[r.identifier.split("-").find((w) => FORM[w])]).filter(Boolean))].map((f) => `${f} ${s.name}`);
  return { source: `${source}: ${all.length} Pokémon; ${RANKED.by}`,
    ...byQuantile(entries.map((s) => ({ name: s.name, aliases: also(s), score: s.score })), { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
};
const pick = (source, keep) => async () => ranked(source, (await species()).filter(keep));
const look = (tag) => pick(`${ART}: ${tag}`, (s) => LOOKS[tag].includes(s.id));
/** Every form's height (dm) and weight (hg). Gigantamax sizes are unknown in the games. */
// Gigantamax / Eternamax heights are in the games ("28.0+ m"), their weights aren't. They count typed in full only
// (`exact`): "Pikachu" alone isn't 3 m.
const size = (label, keep, bigger = false) => async () => {
  const all = await pokeRows("pokemon.csv"), sp = await species(), huge = (r) => /-gmax|-eternamax/.test(r.identifier);
  const forms = Map.groupBy(all.filter((r) => !huge(r) && !/-totem|-starter/.test(r.identifier)), (r) => Number(r.species_id));
  const big = all.filter((r) => huge(r) && keep(Number(r.height), NaN)).flatMap((r) => {
    const s = sp.find((x) => x.id === Number(r.species_id));
    return s && !forms.get(s.id).some((f) => keep(Number(f.height), Number(f.weight))) ? [`${/eternamax/.test(r.identifier) ? "Eternamax" : "Gigantamax"} ${s.name}`] : [];
  });
  const out = await ranked(`PokéAPI database (pokemon.csv): ${label}`, sp.filter((s) => forms.get(s.id).some((f) => keep(Number(f.height), Number(f.weight)))),
    // A species that's big enough stays big enough as a Gigantamax.
    (id) => all.some((r) => r.id === id && (huge(r) ? bigger : keep(Number(r.height), Number(r.weight)))));
  return big.length ? { ...out, exact: big } : out;
};
/** A Bulbapedia category of species pages, "Pikachu (Pokémon)". */
const bulba = (...cats) => async () => {
  const names = new Set((await Promise.all(cats.map((c) => category(c, "https://bulbapedia.bulbagarden.net/w")))).flat().map((p) => key(p.title.replace(/ \(Pokémon\)$/, ""))));
  return ranked(`Bulbapedia: ${cats.map((c) => `Category:${c}`).join(" + ")}`, (await species()).filter((s) => names.has(key(s.name))));
};
const evolution = (label, keep) => async () => {
  const ids = new Set((await pokeRows("pokemon_evolution.csv")).filter(keep).map((r) => Number(r.evolved_species_id)));
  return ranked(`PokéAPI database (pokemon_evolution.csv): ${label}`, (await species()).filter((s) => ids.has(s.id)));
};
const raw = async () => new Map((await pokeRows("pokemon_species.csv")).map((r) => [Number(r.id), r]));

let LEARNERS;
/** Moves of one type, best known first: how many species can learn it, with old generations ahead. */
const moves = (type) => async () => {
  const id = (await pokeRows("types.csv")).find((t) => t.identifier === type).id;
  const names = new Map((await pokeRows("move_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.move_id, r.name]));
  if (!LEARNERS) {
    LEARNERS = new Map();
    for (const r of await pokeRows("pokemon_moves.csv")) LEARNERS.set(r.move_id, (LEARNERS.get(r.move_id) ?? new Set()).add(r.pokemon_id));
  }
  const entries = (await pokeRows("moves.csv")).filter((m) => m.type_id === id && Number(m.id) < 10000 && names.has(m.id))
    .map((m) => ({ name: names.get(m.id), aliases: names.get(m.id) === "High Jump Kick" ? ["Hi Jump Kick"] : [], score: (LEARNERS.get(m.id)?.size ?? 0) / Number(m.generation_id) }));
  const best = [...Map.groupBy(entries, (e) => key(e.name)).values()].map((g) => g[0]);
  return { source: `PokéAPI database (moves.csv, pokemon_moves.csv): ${best.length} ${type}-type moves; familiarity = Pokémon that learn it ÷ generation`,
    ...byQuantile(best, { cuts: { plankton: 0, schooler: 0.18, rare: 0.45 } }) };
};

const TYPES = ["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy"];
export default {
  ...Object.fromEntries(Object.keys(LOOKS).map((t) => [`POKEMON_LOOK_${t.toUpperCase().replace("-", "_")}`, look(t)])),
  ...Object.fromEntries(TYPES.map((t) => [`POKEMON_${t.toUpperCase()}_MOVES`, moves(t)])),
  POKEMON_TINY: size("under 0.4 m", (h) => h < 4),
  POKEMON_GIANT: size("3 m or more", (h) => h >= 30, true),
  POKEMON_LIGHT: size("1 kg or less", (_, w) => w <= 10),
  POKEMON_HEAVY: size("over 460 kg", (_, w) => w > 4600, true),
  POKEMON_MEGA: async () => {
    const ids = new Set((await pokeRows("pokemon.csv")).filter((r) => /-mega(-|$)/.test(r.identifier)).map((r) => Number(r.species_id)));
    return ranked("PokéAPI database (pokemon.csv): species with a Mega Evolution (X/Y to Legends: Z-A)", (await species()).filter((s) => ids.has(s.id)));
  },
  POKEMON_TRADE_EVOLUTIONS: evolution("species you get by trading", (r) => ["2"].includes(r.evolution_trigger_id)),
  POKEMON_NO_EVOLUTION: async () => {
    const all = await raw(), size = Map.groupBy([...all.values()], (r) => r.evolution_chain_id);
    return ranked("PokéAPI database (pokemon_species.csv): species alone in their evolution chain", (await species()).filter((s) => size.get(all.get(s.id).evolution_chain_id).length === 1));
  },
  POKEMON_BABIES: async () => { const all = await raw(); return pick("PokéAPI database (pokemon_species.csv): is_baby", (s) => all.get(s.id).is_baby === "1")(); },
  POKEMON_EEVEELUTIONS: async () => { const all = await raw(); return pick("PokéAPI database (pokemon_species.csv): evolves from Eevee", (s) => all.get(s.id).evolves_from_species_id === "133")(); },
  POKEMON_FOSSILS: bulba("Fossil Pokémon"),
  POKEMON_ULTRA_BEASTS: bulba("Ultra Beasts"),
  POKEMON_PARADOX: bulba("Paradox Pokémon"),
};
