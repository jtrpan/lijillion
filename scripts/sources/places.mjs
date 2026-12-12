// Track "places": geography, Canada and Ottawa lists. Helpers come from ../lib.mjs; anything extra lives here.
import { api, between, byQuantile, clean, get, key, link, noParen, pageviews, sparql, wikidata, wikitext, zipf, isCommonWord } from "../lib.mjs";

/** Wikipedia page views (60 days) as a familiarity score for { title } entries. */
async function withViews(entries) {
  const pv = await pageviews(entries.map((e) => e.title ?? e.name));
  return entries.map((e) => ({ ...e, score: Math.max(0, pv.get(e.title ?? e.name)?.views ?? 0) }));
}

export default {
  async OTTAWA_HOODS() {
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
    const scored = await withViews(out.filter((e) => e.name.length > 2));
    return { source: "Wikipedia: List of neighbourhoods in Ottawa (neighbourhood sections, historical names, former municipalities and villages; not the cities of Ottawa/Gatineau, streets or the airport)",
      ...byQuantile(scored, { cuts: { plankton: 0 } }) };
  },
};
