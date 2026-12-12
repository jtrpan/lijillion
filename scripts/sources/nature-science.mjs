// Nature & science lists (animals, plants, rocks, space, the body, the periodic table).
// Familiarity: Wikipedia page views for named things, word frequency (Zipf) for common nouns, sitelinks for taxa.
import { byQuantile, get, key, noParen, pageviews, sparql, wikidata, wordnet, zipf } from "../lib.mjs";

/** Score entries ({ name, title?, aliases }) by Wikipedia page views of `title` (default: the name). */
async function byViews(entries) {
  const pv = await pageviews(entries.map((e) => e.title ?? e.name));
  return entries.map((e) => ({ ...e, score: pv.get(e.title ?? e.name)?.views ?? -1 }));
}

export default {
  async CHEMICAL_ELEMENTS() {
    // PubChem's periodic table (NIH): all 118 elements. Familiarity = Wikipedia page views of each element's article.
    const d = await get("https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON");
    const cols = d.Table.Columns.Column;
    const rows = d.Table.Row.map((r) => Object.fromEntries(cols.map((c, i) => [c, r.Cell[i]])));
    const TITLE = { Mercury: "Mercury (element)" };
    const ALT = { Aluminum: ["Aluminium"], Sulfur: ["Sulphur"], Cesium: ["Caesium"] };
    const entries = await byViews(rows.map((r) => ({ name: r.Name, title: TITLE[r.Name] ?? r.Name, aliases: ALT[r.Name] ?? [] })));
    return { source: "PubChem periodic table (pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON), ranked by Wikipedia page views (60 days)",
      ...byQuantile(entries, { cuts: { plankton: 0 } }) };
  },
};
