// Track "places": geography, Canada and Ottawa lists. Helpers come from ../lib.mjs; anything extra lives here.
import { between, clean, flat, link, wikitext } from "../lib.mjs";

export default {
  async OTTAWA_NEIGHBOURHOODS() {
    // Neighbourhoods + outlying communities INSIDE the City of Ottawa. Only the neighbourhood sections, the historical
    // names and the "main communities" (minus the cities of Ottawa and Gatineau themselves); no streets, no airport.
    const t = await wikitext("List of neighbourhoods in Ottawa");
    const out = [];
    const add = (title, name) => name && out.push({ title, name: name.replace(/,\s*(Ottawa|Ontario).*$/, "").trim() });
    for (const l of between(t, "==Old City of Ottawa==", "==Business improvement areas==").split("\n").filter((l) => /^\*[^*]/.test(l))) {
      const k = link(l);
      if (k && l.trim().startsWith("*[[")) add(k.title, k.name);
      else if (!k) add(undefined, clean(l.slice(1)));
    }
    // Historical names: the text before the dash ("Ashburnham – residential area ...")
    for (const l of between(t, "==Historical neighbourhoods==", "== Main communities ==").split("\n").filter((l) => /^\*/.test(l)))
      add(undefined, clean(l.slice(1).split(/\s+[–-]\s+/)[0]).replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1"));
    for (const l of between(t, ";Former cities", "==See also").split("\n").filter((l) => /^\*/.test(l))) {
      const k = link(l);
      if (k && !/^(Ottawa|Gatineau)$/.test(k.name)) add(k.title, k.name);
    }
    for (const n of ["Chinatown", "Little Italy", "Somerset Village", "Westboro Village"]) add(n === "Little Italy" ? "Little Italy, Ottawa" : n === "Chinatown" ? "Chinatown, Ottawa" : undefined, n);
    const entries = out.filter((e) => e.name.length > 2);
    const names = [...new Set(entries.map((e) => e.name))];
    const aliases = Object.fromEntries(entries.flatMap((e) => e.title && e.title !== e.name ? [[e.title, e.name]] : []));
    return {
      source: "Wikipedia: List of neighbourhoods in Ottawa (neighbourhood sections, historical names, former municipalities and villages; not the cities of Ottawa/Gatineau, streets or the airport)",
      tiers: flat("deep-cut", names),
      aliases,
    };
  },

  async OTTAWA_O_TRAIN_STATIONS() {
    const page = await wikitext("List of O-Train stations");
    const parse = (text) => [...text.matchAll(/\{\{\s*octs\s*\|\s*([^}|]+)(?:\|[^}]*)?\}\}/gi)]
      .map(([, name]) => clean(name));
    const open = parse(between(page, "==Stations==", "==Under construction=="));
    const construction = parse(between(page, "==Under construction==", "==Proposed stations=="));
    if (!open.length || !construction.length) throw new Error("Wikipedia O-Train station tables are missing");
    const names = [...new Set([...open, ...construction])];
    return {
      source: "Wikipedia: List of O-Train stations, operated and under-construction tables (all station names from the station template)",
      tiers: flat("deep-cut", names),
    };
  },
};
