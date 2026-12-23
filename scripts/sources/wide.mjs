// Wide lists for open-ended prompts (food, gear, teams…): whole Wikipedia/wiki categories + list pages merged, so a rare real answer is never rejected.
// Over-accepting here is deliberate (James, 2026-12-17): turning down a real niche answer is the worst thing the game can do.
import { readFileSync } from "node:fs";
import { api, category, flat, get, isCommonWord, key, noParen, wikiRedirects, wikitext } from "../lib.mjs";
import { FR, unique } from "./inside.mjs";

const W = "https://en.wikipedia.org/w";
const LP = "https://lol.fandom.com";
const un = (s) => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->|<[^>]+>/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/'''?|&nbsp;/g, " ").trim();
/** Names on a list page: the start of each bullet, and the first cell of each table row (later cells are countries and the like). */
const onPage = (t, stop) => {
  let first = false;
  return t.split(/\n==\s*(?:See also|References|External links|Further reading|Notes|Bibliography)/)[0].split(stop ?? /$^/)[0].split("\n").flatMap((l) => {
    const b = l.match(/^[*#]+\s*(.+)/);
    if (b) return [un(b[1]).split(/\s+[–-]\s+|\s*[—:,(]|\.\s|\.$|\bthumb\|/)[0]];
    if (/^\|-/.test(l)) first = true;
    else if (first && /^[|!]/.test(l)) {
      first = false;
      const c = l.match(/\[\[(?!File:|Image:)([^\]]+)\]\]/);
      return c && !/^[^[]*\|\|/.test(l) ? [un(`[[${c[1]}]]`)] : [];
    }
    return [];
  });
};
const JUNK = /^[-–{]|^from |found nationwide|^(List|Lists|Outline|History|Index|Category|Template|Portal|Glossary|Timeline) |^\d+$|https?:|^(See also|References|External links|Further reading|Notes|Canada|United States|Japan|Korea|Thailand|Vietnam|China)$| (cuisine|Awards?|Association|Museum|Festival)$/i;
/** cats: whole categories; pages: list pages. */
/** A category and its subcategories, `depth` levels down, minus people, places, books, tools and lists. */
async function tree(root, depth = 2, host = W) {
  // + categories shared with other cuisines (Congee, Hot pot pull in Indonesian and Sichuan dishes)
  const SKIP = /lists|chefs|cookbooks|restaurants|utensils|stores|companies|people|writers|television|festivals|museums|by city|stubs$|^(Congee|Hot pot)$|diaspora|fusion/i;
  const seen = new Set([root]);
  for (let level = [root], d = 0; d < depth; d++) {
    const next = [];
    for (const c of level)
      for (const m of (await api(host, { action: "query", list: "categorymembers", cmtitle: `Category:${c}`, cmtype: "subcat", cmlimit: "500" })).query.categorymembers) {
        const n = m.title.replace(/^Category:/, "");
        if (!seen.has(n) && !SKIP.test(n)) { seen.add(n); next.push(n); }
      }
    level = next;
  }
  return [...seen];
}
// A category tree also holds events, industries and businesses: "2007 Vietnam food scare", "Pho 75", "Calbee".
const TREE_JUNK = /\b(scare|crisis|production|industry|culture|consumption|festivals?|marketplace|bakery|alley|group|company|brewery|distillery)\b|\b(in|of) (Japan|Korea|South Korea|North Korea|Thailand|Vietnam)$|Kitchen$|Place$|^Pho \d|^Phở (Hòa|Ta)$|^Pho Oregon$|^(Hajime Sato|Hanaya Yohei|Curry Shop Shimizu|Diane's Place|Tao Bin|Thai-Denmark|Découverte du Sushi)$/i;
const wide = ({ cats = [], trees = [], pages = [], host = W, stop, drop, lists = [], aliases }) => async () => {
  const named = new Set(cats); // a subcategory from a tree may hold only subcategories
  for (const t of trees) cats = [...new Set([...cats, ...await tree(t, 2, host)])];
  const out = [], titles = [];
  for (const c of cats) {
    const l = await category(c, host);
    if (!l.length && named.has(c)) throw new Error(`Empty: Category:${c}`);
    out.push(...l.map((p) => p.name)); titles.push(...l.map((p) => p.title));
  }
  for (const p of pages) out.push(...onPage(await wikitext(p, host), stop));
  const names = unique([...lists.flatMap(listFile), ...out].map((n) => noParen(n.replace(/&amp;/g, "&").trim())).filter((n) => n.length > 1 && n.length < 46 && !JUNK.test(n) && !drop?.test(n) && !(trees.length && TREE_JUNK.test(n))));
  return { source: `${host.slice(8)}: ${[...cats.map((c) => `Category:${c}`), ...pages, ...lists.map((l) => `our list ${l}`)].join(" + ")}`,
    // "Rice", "Round": everyday words only count typed exactly, for a Wrister.
    tiers: flat("deep-cut", names.filter((n) => !isCommonWord(n))), exact: names.filter((n) => isCommonWord(n)), aliases: { ...await redirects([...new Set([...titles, ...names])], names, host, drop), ...aliases?.(names) } };
};
/** The wiki's own redirects to the category pages we took (Perogies → Pierogi, Sugar on snow → Maple taffy), minus words. */
async function redirects(titles, names, host, drop) {
  const have = new Map(names.map((n) => [key(n), n])), out = {};
  for (const [a, to] of Object.entries(await wikiRedirects(titles, host, drop ?? /$^/)))
    if (have.has(key(to)) && !have.has(key(a)) && !isCommonWord(a) && !JUNK.test(a) && !/^Lists? of|\bstate (snack|grain|food|dish|cooking)|^State |^National .* Day$|\((single|album|song|EP)\)|\btour\b|filmography|discography|etiquette|^@|Entertainment$|\bInc\.?$/i.test(a)) out[a] = have.get(key(to));
  return out;
}
const listFile = (n) => Object.values(JSON.parse(readFileSync(new URL(`../../src/data/lists/${n}.json`, import.meta.url), "utf8")).tiers).flat();
/** "2014 eBay data breach" is what people call "eBay breach" / "eBay hack" / "eBay". */
const hackNames = (names) => Object.fromEntries(names.flatMap((n) => {
  const s = n.replace(/^\d{4}(–\d+)? /, "").replace(/ (data |security )?(breach(es)?|leaks?|hacks?|hacking|cyber-?attacks?|ransomware attacks?|attacks?|incident|scandal|worm|virus|malware|ransomware|trojan|botnet)$/i, "");
  return s !== n && s.length > 3 ? [[s, n], [`${s} hack`, n], [`${s} breach`, n], [`${s} attack`, n]] : [[`${n} hack`, n], [`${n} breach`, n]];
}));

const lines = async (url) => (await get(url, { text: true })).replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<(br|\/p|\/li|\/h\d|\/div|\/td|\/a|\/span)[^>]*>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;|’/g, "'").replace(/&nbsp;|&reg;|[®™]/g, " ").split("\n").map((l) => l.trim()).filter(Boolean);
const FFN = "https://fastfoodnutrition.org/wendys";
/** Read off the articles named in each source (no list to fetch): only names printed there. */
const WENDYS_READ = `Superbar|Salad bar|Frescata|Fresh Stuffed Pita|Chicken Caesar pita|Classic Greek pita|Garden Veggie pita|Garden Ranch Chicken pita|Chicken Cordon Bleu Sandwich|Hot Stuffed Potatoes|Broccoli and cheese baked potato|Biggie Fries|Biggie Drink|Chili, Chips 'n Cheese|Carolina Classic|Country French Chicken Sandwich|Cheddar Lovers' Bacon Cheeseburger|Wendy Melt|Country Fried Steak Sandwich|Bacon Portabella Mushroom Melt|Bacon Mushroom Melt|Wild Mountain Chicken Sandwich|4-Alarm Spicy Chicken Sandwich|Bacon Fondue Fries|Queso Burger|Queso Chicken Sandwich|Queso Fries|Coffee Toffee Twisted Frosty|Twisted Frosty|BLT Cobb Salad|Chicken Asiago Ranch Flatbread|Original Fries|Big Classic|Super Value Menu|Dave's Deluxe|Fresh Salads to Go|Boneless Wings|Mac and cheese|Pretzel Bacon Cheeseburger|S'Awesome Sauce|Hot Honey Sauce`.split("|");
// Every one of these is named in at least one of the articles in the source line, as thrown on the ice at a hockey game.
const ICE_READ = `Hats|Octopus|Teddy bears|Hamburgers|Jerseys|Plastic rats|Catfish|Waffles|Beef|Rat traps|Lobster|Fish|Salmon|Rubber snakes|Shark|Dead duck|Bra|Water bottle|Beer bottle|Beer cups|Umbrella|Smoke bomb|Stink bomb|Flare|Orange pucks|Gophers|Prosthetic leg|Chicken|Paper airplanes|Alarm clock|Programs|Stick|Bench`.split("|");

export default {
  WENDYS_ITEMS: async () => {
    const menu = (await lines(FFN)), now = menu.flatMap((l, i) => (/^-? ?[\d-]+ calories/.test(menu[i + 1] ?? "") ? [l] : []));
    const all = await lines(`${FFN}/discontinued`);
    const old = all.flatMap((l, i) => (/^-? ?[\d-]+ calories/.test(all[i + 1] ?? "") ? [l] : []));
    if (now.length < 100 || old.length < 80) throw new Error(`Wendy's: ${now.length} + ${old.length}`);
    const names = unique([...now, ...old, ...WENDYS_READ].map((n) => noParen(n).replace(/, (Small|Small Cup|Plain|Kids' Meal|Jr\. Single)$/, "")));
    return { source: `${FFN} (today's menu) + ${FFN}/discontinued + discontinued items named by Stacker, AOL, Mental Floss, History Oasis, The Takeout and Chowhound`, tiers: flat("deep-cut", names),
      aliases: Object.fromEntries(names.flatMap((n) => [n.replace(/ (Sandwich|Cheeseburger|Burger|Salad|Frosty|Nutrition)$/, ""), n.replace(/\bJr\.? /, "Junior "), n.replace(/ Sandwich$/, " Burger")].filter((a) => a !== n && a.length > 4 && !names.includes(a)).map((a) => [a, n]))) };
  },
  PLATEUP_MAINS: async () => {
    const l = await lines("https://wiki.plateupgame.com/recipes"), from = l.indexOf("Eating Time");
    const names = unique(l.slice(from + 1).filter((n, i, a) => a[i - 1] === "Main" || a[i - 1] === "Dessert"));
    if (names.length < 18) throw new Error(`PlateUp: ${names.length}`);
    return { source: "wiki.plateupgame.com/recipes (the official wiki): every base recipe, mains and desserts", tiers: flat("deep-cut", names) };
  },
  BEAVERTAILS: async () => {
    const l = (await lines("https://beavertails.com/products")).filter((n) => !/^Salty/.test(n));
    const names = unique(l.filter((n, i, a) => /^BeaverTails.*Pastry$/.test(a[i - 1] ?? "") && n.length < 40));
    if (names.length < 10) throw new Error(`BeaverTails: ${names.length}`);
    return { source: "beavertails.com/products: every BeaverTails Pastry on the menu", tiers: flat("deep-cut", names) };
  },
  ICE_THROWS: async () => ({ source: "Read from CBC Sports (7 memorable things hockey fans have thrown on the ice), Mental Floss (10 Weird Things; Octopuses, Beef & Other Items), The Hockey News (Things thrown on the ice), Bleacher Report (Craziest Items)", tiers: flat("deep-cut", ICE_READ) }),
  ESPORTS_ORGS: async () => {
    const lol = (await category("Teams", LP)).map((p) => p.name);
    const wd = (await get("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent('SELECT DISTINCT ?l WHERE { ?x wdt:P31 wd:Q61974339; rdfs:label ?l FILTER(LANG(?l)="en") }'))).results.bindings.map((b) => b.l.value);
    const wp = [];
    for (const c of ["Counter-Strike teams", "Dota teams", "Valorant teams", "Overwatch League teams", "Call of Duty League teams", "Esports teams based in the United States", "Esports teams based in South Korea", "Esports teams based in China"]) wp.push(...(await category(c, W)).map((p) => p.name));
    const names = unique([...wp, ...wd, ...lol].map(noParen).filter((n) => !/^Q\d+$|^List of/.test(n)));
    const have = new Set(names.map((n) => n.toLowerCase()));
    return { source: "lol.fandom.com: Category:Teams + Wikidata: esports teams (Q61974339) + en.wikipedia.org: Counter-Strike, Dota, Valorant, Overwatch League, Call of Duty League, US, Korean and Chinese team categories",
      tiers: flat("deep-cut", names), aliases: Object.fromEntries(names.map((n) => [n.replace(/^Team | (Esports|Gaming|eSports|E-sports|Esports Club|Club)$/g, ""), n]).filter(([a, n]) => a !== n && a.length > 2 && !have.has(a.toLowerCase()))) };
  },
  FAMOUS_HACKS: wide({ cats: ["Cyberattacks", "Data breaches", "Computer worms", "Ransomware"], pages: ["List of data breaches", "List of cyberattacks"], drop: /Hack Team|Group$|Squad$|Hacktivista|Foundation$|notification laws|cell ?phone surveillance|^(Cyberattacks (by|against)|Data breaches in)|^(Anonymous|Anonplus|Antisec Movement|CyberBerkut|LulzRaft|Dark Basin|The Dark Overlord|World of Hell|Denis Periša|Park Jin Hyok|Stargazer Goblin|Li Yi Bar|Cyberterrorism|Cyberwarfare.*|Email hacking|Medical data breach|Record sealing|Anti-worm|Attack vector|Patriotic hacking|Stresser|Supply chain attack|Ransomware as a service|Initial access broker|No More Ransom|The Ransomware Hunting Team|U\.S\. Ransomware Task Force|Cyberattack|Ransomware|Data breach|Computer worm|zero-day|voice phishing|Various|Brute-force attack|Data center security|Unknown)$/i, aliases: hackNames }),
  BURGER_CHAINS: wide({ cats: ["Fast-food hamburger restaurants", "Hamburger restaurants", "Hamburger restaurants in the United States"], pages: ["List of hamburger restaurants"], drop: /Bodenstedt|franchisees/ }),
  BBQ_MEATS: wide({ cats: ["Barbecue", "Smoked meat", "Cuts of beef", "Cuts of pork", "Cuts of lamb", "Grilled skewers", "Sausages"], pages: ["List of sausages", "List of steak dishes"],
    drop: /grill|charcoal|starter|lighter|smoking|oven|griddle|iron$|\b(Inc|Company|Society|Farm|BBQGuys|circuit|horno|mangal|tandoor|shichirin|rotisserie|buccan)\b|^[-–']|^from |found nationwide|do not have|brand name|Barbecue in|Regional variations|Alliance|Affair of|sausage making|casing|Ardie|Schafer|Bugyou|Roštiljijada|^(Barbecue|Smoked meat|Sausage|Salumi|Round|St|Medallion|Corn on the cob|Quail eggs|Cut of .*|Beef alternative merchandising)$/i }),
  CANADIAN_FOODS: wide({ cats: ["Canadian cuisine", "Canadian desserts", "Canadian snack foods", "Cuisine of Quebec", "Cuisine of Newfoundland and Labrador", "Canadian confectionery", "Canadian drinks", "Indigenous cuisine in Canada", "Canadian cuisine stubs",
    ..."Alberta|British Columbia|Manitoba|New Brunswick|Ontario|Prince Edward Island|Saskatchewan|Nova Scotia|Yukon|Atlantic Canada|Western Canada".split("|").map((p) => `Cuisine of ${p}`),
    "Acadian cuisine", "Canadian Chinese cuisine", "First Nations cuisine in Canada", "Inuit cuisine", "Jewish Canadian cuisine", "Métis cuisine", "Canadian meat dishes", "Canadian seafood dishes", "Food made from maple"], pages: ["Canadian cuisine"], stop: /\n==+\s*(?:Food festivals|Festivals|Cultivars|Agricultur)/i, drop: /Brew|Factories|Food Guide|with the Wolfman|Oven$|grilling|^(Beauty's Luncheonette|Big 8 Beverages|Co-op Atlantic|Corby Spirit and Wine|East Coast Bakery|Eric Chong|Extra Foods|Inez Cook|Le Piment Rouge|Needs Convenience|Real Atlantic Superstore|Save-On-Foods|SaveEasy|Wok with Yan|Yukon Liquor Corporation|Cuisine of the Maritimes|Chinese restaurant|House dish|Jardin Tiki)$|^(AnnaLena|Back|Calgary|Labrador|West Coast|Brands|St\. Lawrence|La Binerie Mont-Royal|Le Riopelle|Clam garden|Liliget Feast House|Coffeehouses.*|Miscellaneous.*|Pizzerias|Condiments|Mr|Québécois dish|Doukhobour-Canadian|La Poutine Week|Reload|J\.P|hamburger|chow mein|Pancake|Donald Sutherland|Snacks|Cereal|Coffee|Bread|Toffee|Fast food|Alcohol Global.*|Non-alcoholic drinks|Pudding|Chocolate (bars|candy)|Candy\/sweets)$/ }),
  JAPANESE_FOODS: wide({ lists: ["JAPANESE_DISHES"], cats: ["Japanese cuisine", "Ramen", "Japanese desserts and sweets"], trees: ["Japanese cuisine"], pages: ["List of Japanese desserts and sweets", "List of Japanese condiments"], drop: /restaurant|museum|instant noodle brands/i }),
  DIM_SUM_ALL: wide({ lists: ["DIM_SUM"], cats: ["Dim sum"], drop: /^Dim sum|Restaurant$|as food$/i }),
  KITCHEN_TOOLS: wide({ lists: ["KITCHEN_UTENSILS"], cats: ["Kitchenware", "Cooking appliances", "Cookware and bakeware", "Food preparation utensils", "Kitchen knives", "Eating utensils", "Serving utensils"], pages: ["List of cooking appliances", "List of cooking vessels", "List of eating utensils"] }),
  SEASONINGS: wide({ lists: ["SPICES_AND_HERBS"], cats: ["Herbs", "Spices", "Herb and spice mixtures"], drop: /^Spinach dock$/i }), // a sorrel redirect: "Spinach" would match it
  EGG_DISHES: wide({ cats: ["Egg dishes"], pages: ["List of egg dishes"], drop: /^Egg pancake$/i }), // Danbing's redirect: "Pancake" would match it
  HOCKEY_GEAR: wide({ cats: ["Ice hockey equipment"], pages: ["Ice hockey equipment"], drop: /Compan|Corporation|Partners|resurfac|Zamboni|^(CCM|Bauer|Sherwood|New Balance|Warrior|Vaughn|Fischer|STX|True Temper|Ice hockey equipment)$/ }),
  PIZZA_TOPPINGS: async () => {
    const r = await wide({ cats: ["Cuts of beef", "Cuts of pork", "Smoked meat", "Edible fungi", "Leaf vegetables", "Condiments", "Salumi", "Hot sauces"], pages: ["List of vegetables", "List of culinary fruits", "List of sausages", "List of sauces", "List of types of seafood"] })();
    return { ...r, source: `${r.source} + our cheese and herb lists`, tiers: flat("deep-cut", unique([...r.tiers["deep-cut"], ...listFile("CHEESES"), ...listFile("SPICES_AND_HERBS")]).filter((n) => !/ice-cream|Company|Foods$|Sauces and Snacks|Gourmet|^(Ro-Tel|Salumeria|Salumi|Le Snak|Nali Sauce)$/i.test(n))) };
  },
  // "Anything from the series": every page on the Infinity Blade wiki.
  INFINITY_BLADE: async () => {
    const names = [];
    for (let from = ""; from !== undefined;) {
      const r = await get(`https://infinityblade.fandom.com/api.php?action=query&list=allpages&aplimit=500&apfilterredir=nonredirects&format=json&apfrom=${encodeURIComponent(from)}`);
      names.push(...r.query.allpages.map((p) => noParen(p.title)));
      from = r.continue?.apcontinue;
    }
    const ok = unique(names).filter((n) => !/ in Infinity Blade|^Archives|Wiki|\/|^(Goals|Mods|Keys|Currency|Codex|Dice|Box|Cardboard|Fortnite|Official Podcasts)$/.test(n));
    return { source: "Infinity Blade Wiki: every article", tiers: flat("deep-cut", ok.filter((n) => !isCommonWord(n))), exact: ok.filter((n) => isCommonWord(n)) };
  },
  OTTAWA_SPORTS_TEAMS: wide({ cats: ["Sports clubs and teams in Ottawa", "Ice hockey teams in Ottawa", "Soccer clubs in Ottawa", "Defunct sports clubs and teams in Ottawa"], drop: /^Ottawa (Senators|67's|Lynx)$/ }),
  // Songs and albums that redirect to their artist aren't the artist.
  YG_ARTISTS: wide({ cats: ["YG Entertainment artists"], drop: /discography|^(Rosario|Rain Song|Time and Fallen Leaves|My Type|Awesome Phone Song|Oddatelier|103%|You and I|Blue Rose|4:44|PSY [Ff]rom [Tt]he PSYcho World!|Final Love Song|Roses are rosie|Be with Me|Chiquita|P\.K|YG Treasure Box)$/ }),
  DND_CLASSES: async () => {
    const fr = (await category("Classes", FR)).filter((p) => !/^(Class|Subclass|List of|Divine domain|Kit|Spellscar)/.test(p.name));
    // Template:Class catches Witch, Diviner, Abjurer, Hierophant, Wild mage, etc. not filed directly in Category:Classes.
    const tplTitles = [];
    for (let cont = {}; ; ) {
      const j = await api(FR, { action: "query", list: "embeddedin", eititle: "Template:Class", einamespace: "0", eilimit: "500", ...cont });
      for (const x of j.query?.embeddedin ?? []) tplTitles.push(x.title);
      if (!j.continue) break;
      cont = Object.fromEntries(Object.entries(j.continue).filter(([k]) => k !== "continue"));
    }
    const tplOk = tplTitles.filter((t) => !/\((specialty priest|kit|priest)\)$/i.test(t));
    const tplNames = tplOk.map(noParen).filter((n) => !/^(Class|Subclass|List of|Divine domain|Kit|Spellscar|Chosen|Nemesis)$/.test(n));
    const wpCat = (await category("Dungeons & Dragons character classes", W)).filter((p) => !/^(Character class|Psionics|Red Wizards|List of)/.test(p.name));
    const wpR = await api(W, { action: "query", titles: "Character class (Dungeons & Dragons)", prop: "redirects", rdlimit: "max" });
    const wpRedirs = (wpR.query.pages[0]?.redirects ?? [])
      .map((r) => noParen(r.title))
      .filter((n) => n && !/^(Prestige|List of|Character class|Class|Classes|D&D|Dungeon|Epic destiny|PC Expert|Shamani|Soulknives|Totemists)/i.test(n));
    const names = unique([...fr.map((p) => p.name), ...tplNames, ...wpCat.map((p) => p.name), ...wpRedirs, "Runepriest"]);
    const have = new Set(names.map(key));
    const frRedirects = await wikiRedirects([...new Set([...fr.map((p) => p.title), ...tplOk])], FR);
    const aliases = { "Fighting-Man": "Fighter" }; // OD&D (1974) Fighter name on Wikipedia's Character class (D&D) page
    const DROP_ALIAS = /^(Domain|Character kit|Gypsy|Gypsy-bard|Wizardry|Sorcery|Sorcerous|Artifice|Artificing|Red Wizard|Red Wizards|Wizard of Thay)$/i;
    for (const [a, target] of Object.entries(frRedirects)) {
      if (DROP_ALIAS.test(a) || have.has(key(a))) continue;
      aliases[a] = target;
      have.add(key(a));
    }
    // Every subclass counts here too: our DND_SUBCLASSES list and its short forms ("Twilight Cleric", "School of Evocation").
    const sub = JSON.parse(readFileSync(new URL("../../src/data/lists/DND_SUBCLASSES.json", import.meta.url), "utf8")), owner = new Map(names.map((n) => [key(n), n]));
    for (const n of sub.tiers["deep-cut"]) if (!have.has(key(n))) { names.push(n); have.add(key(n)); owner.set(key(n), n); }
    for (const k of Object.keys(aliases)) have.add(key(k));
    for (const [a, n] of Object.entries(sub.aliases)) if (!have.has(key(a)) && owner.has(key(n))) { aliases[a] = owner.get(key(n)); have.add(key(a)); }
    return { source: "our list DND_SUBCLASSES (dnd5e.wikidot.com, dnd2024.wikidot.com) + forgottenrealms.fandom.com: Category:Classes + Template:Class (+ redirects) + Wikipedia Category:Dungeons & Dragons character classes, Character class (D&D) redirects/OD&D table & Player's Handbook 3 (Runepriest)", tiers: flat("deep-cut", names), aliases };
  },
  // + rivers, lakes and fish, and everything with a swim speed in the free rules (giant frogs, lizardfolk, giant toads).
  DND_SEA_MONSTERS: async () => {
    const r = await wide({ host: FR, cats: ["Aquatic creatures", "Creatures found in seas and oceans", "Swimming creatures", "Creatures found in freshwater lakes", "Creatures found in rivers", "Fish"], drop: /^(Fish|Snowy owlbear)$/ })();
    const swim = (await get("https://api.open5e.com/v2/creatures/?limit=1000&document__key__in=srd-2014,srd-2024")).results.filter((m) => m.speed.swim).map((m) => m.name).filter((n) => !/(Gold|Green|White) Dragon|Bear$|^Flying/.test(n)); // these can swim but live on land
    if (swim.length < 60) throw new Error(`swimmers: ${swim.length}`);
    const have = new Set([...r.tiers["deep-cut"], ...r.exact].map(key)), fresh = [...new Set(swim)].filter((n) => !have.has(key(n)));
    r.tiers["deep-cut"].push(...fresh.filter((n) => !isCommonWord(n)));
    r.exact.push(...fresh.filter((n) => isCommonWord(n)));
    for (const n of swim) delete r.aliases[n];
    return { ...r, source: `${r.source} + open5e.com: SRD monsters with a swim speed (2014 and 2024)` };
  },
};
