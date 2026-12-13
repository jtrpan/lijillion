import { api, category, flat, wikitext } from "../lib.mjs";

const host = "https://elderscrolls.fandom.com";

export default {
  async ELDER_SCROLLS_GAMES() {
    const listed = await category("Games", host);
    const titles = [...new Set(listed.map(({ title }) => title).filter((title) =>
      /^(?:The|An) Elder Scrolls\b/.test(title) &&
      title !== "The Elder Scrolls" &&
      title !== "The Elder Scrolls: Call to Arms"
    ))];
    const result = await api(host, {
      action: "query",
      prop: "categories",
      titles: titles.join("|"),
      cllimit: "max",
    });
    const pages = Object.values(result.query.pages);
    const missing = titles.filter((title) => !pages.some((page) => page.title === title));
    if (missing.length) throw new Error(`Missing Elder Scrolls game pages: ${missing.join(", ")}`);

    const names = pages
      .filter((page) => !page.missing)
      .filter((page) => !(page.categories ?? []).some(({ title }) =>
        /Canceled Games|Expansion Packs|Official plug-ins/i.test(title)
      ))
      .map((page) => page.title)
      .sort();
    const wikipedia = await wikitext("List of The Elder Scrolls video games");
    const titleRows = [...wikipedia.matchAll(/^\|title=\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/gm)];
    const travelsOblivion = titleRows
      .map(([, target, label]) => label ?? target.split("#")[0])
      .find((title) => title === "The Elder Scrolls Travels: Oblivion");
    const mobileOblivion = "The Elder Scrolls IV: Oblivion (Mobile)";
    if (!travelsOblivion || !names.includes(mobileOblivion))
      throw new Error("The published Oblivion mobile game is missing from its source pages");

    return [
      "Elder Scrolls Wiki Category:Games, excluding canceled projects, expansions, and tabletop games; Wikipedia: List of The Elder Scrolls video games for the Oblivion Mobile title",
      { ...flat("deep-cut", names), aliases: { [travelsOblivion]: mobileOblivion } },
    ];
  },
};
