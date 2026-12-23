// D&D things that aren't spells: subclasses, feats, races, skills, backgrounds, weapons, armour, magic items, languages,
// gods, adventures, class features, combat actions, familiars. 5e names, 2014 rules (dnd5e.wikidot.com, SRD 5.1) and 2024
// rules (dnd2024.wikidot.com, SRD 5.2), test material and Critical Role included; the Forgotten Realms Wiki adds older editions.
// Everything is Team Wipe here (deep-cut); the heads are hand-tiered in prompts.ts.
import { api, category, flat, get, isCommonWord, key, noParen, wikiRedirects, wikitext, WP } from "../lib.mjs";
import { FR, unique } from "./inside.mjs";

const D14 = "https://dnd5e.wikidot.com", D24 = "https://dnd2024.wikidot.com", V2 = "https://api.open5e.com/v2";
const SRD = "document__key__in=srd-2014,srd-2024";
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
/** A Wikidot page's own content (no menus). */
const page = async (host, path) => {
  const t = await get(`${host}/${path}`, { text: true }), i = t.indexOf('id="page-content"'), j = t.indexOf('id="page-tags"');
  if (i < 0) throw new Error(`${host}/${path}: layout changed`);
  return t.slice(i, j > i ? j : undefined).split('class="footnotes-footer"')[0];
};
/** Links to pages of these namespaces: [{ ns, slug, name }]. */
const links = (html, ns) => [...html.matchAll(/<a href="\/([a-z-]+):([^"#]+)(?:#[^"]*)?"[^>]*>([\s\S]*?)<\/a>/g)].filter((m) => ns.test(m[1])).map((m) => ({ ns: m[1], slug: m[2], name: text(m[3]) })).filter((l) => l.name);
const headings = (html, levels = "1-6") => [...html.matchAll(new RegExp(`<h[${levels}][^>]*>([\\s\\S]*?)</h[1-6]>`, "g"))].map((m) => text(m[1]));
/** Table rows as arrays of cell texts. */
const rows = (html) => [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => text(c[1])));
const home = (host) => get(`${host}/`, { text: true });
const v2 = async (what, extra = SRD) => (await get(`${V2}/${what}/?limit=1000&${extra}`)).results;
const CLASS = /^(artificer|barbarian|bard|cleric|druid|fighter|monk|paladin|ranger|ranger-revised|ranger-ambuscade-ua|rogue|sorcerer|warlock|wizard|blood-hunter|mystic|psion|multisubclass)$/;
const title = (s) => s.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
/** 2024 playtest page (every Unearthed Arcana since the new rules): the h6 names under a heading. */
const playtest = async (from, to) => {
  const h = headings(await page(D24, "ua:all")), a = h.indexOf(from), b = h.indexOf(to, a + 1);
  if (a < 0 || b < 0) throw new Error("dnd2024.wikidot.com/ua:all: layout changed");
  return h.slice(a + 1, b).map((n) => n.replace(/\s*\(UA.*?\)$/, ""));
};
const srcs = "dnd5e.wikidot.com (2014 rules, every official book, test material) + dnd2024.wikidot.com (2024 rules)";
/** { list } with aliases kept only where they point at a kept name and aren't a name themselves; first one wins. */
const out = (source, names, pairs = [], more = {}) => {
  const l = unique(names.map((n) => n.trim()).filter((n) => key(n))), have = new Map(l.map((n) => [key(n), n])), aliases = {}, taken = new Set();
  for (const [a, n] of pairs) { const k = key(a); if (k.length > 1 && !have.has(k) && have.has(key(n)) && !taken.has(k)) { taken.add(k); aliases[a] = have.get(key(n)); } }
  return { source, tiers: flat("deep-cut", l), aliases, ...more };
};
/** Forgotten Realms Wiki categories: [names, alias pairs]. */
const fr = async (cats, drop = /$^/, fix = (n) => n) => {
  const pages = (await Promise.all(cats.map((c) => category(c, FR)))).flat().filter((p) => !/^(List of|Template:)/.test(p.title) && !drop.test(p.name));
  if (!pages.length) throw new Error(`Empty: ${cats}`);
  const al = await wikiRedirects([...new Set(pages.map((p) => p.title))], FR, /\/|#/);
  const pairs = Object.entries(al).map(([a, n]) => [fix(a), fix(n)]).filter(([a]) => !drop.test(a));
  return [pages.map((p) => fix(p.name)), pairs];
};
/** The other official worlds' own wikis (Eberron, Dragonlance): names only. */
const fan = async (host, cat, drop = /$^/, fix = (n) => n) => (await category(cat, `https://${host}.fandom.com`)).map((p) => fix(p.name)).filter((n) => !drop.test(n));
/** Everyday words ("Net", "Fire") count typed in full only, so a big list can't be fished with them. */
const wordsExact = (r) => { const l = r.tiers["deep-cut"]; return { ...r, tiers: flat("deep-cut", l.filter((n) => !isCommonWord(n))), exact: l.filter(isCommonWord), aliases: Object.fromEntries(Object.entries(r.aliases).filter(([a, n]) => !isCommonWord(a) && !isCommonWord(n))) }; };

// ── subclasses ──
const SUB_SKIP = /^(main|spell-list|infusions|blood-curse|mutagens|metamagic|eldritch-invocations?|spells|optional.*|.*:.*)$/;
const PRE = /^(?:(?:Path|Way|Circle|College|Oath|School|Order|Warrior|Mage) (?:of )?(?:the )?|The )/;
/** 2024 renames the word itself: "School of Evocation" → "Evoker". */
const SAME = { Abjurer: "Abjuration", Conjurer: "Conjuration", Diviner: "Divination", Enchanter: "Enchantment", Evoker: "Evocation", Illusionist: "Illusion", Necromancer: "Necromancy", Transmuter: "Transmutation", Bladesinger: "Bladesinging", Elements: "Four Elements" };
async function subclasses() {
  const l = [];
  for (const host of [D14, D24]) for (const { ns, slug, name } of links(await home(host), CLASS)) if (!SUB_SKIP.test(slug)) l.push({ ns, slug, host, name: noParen(name).replace(/ Revisited$/, "") });
  if (l.length < 200) throw new Error("wikidot menu changed");
  return l;
}

const adjunct = /^(Hit Points|Proficienc(y|ies)|Equipment|Quick Build|Features?|Class Features|.* Class Features|As a .*|Becoming .*|.* Subclass(es)?|(?!(Absorb|Beast|Sculpt|Signature|Share) ).*\bSpells( List)?|(Copying .*|Creating .*|Recovering |Expanded )?Spell|Table of Contents|Source.*|Multiclassing.*|Creating .*|.* Features|Core .*|Level \d+|Unearthed Arcana.*|Starting .*|Optional .*|.* Spells? (Known|Prepared|Table).*|Spell(casting)? (Ability|Slots)|Ritual Casting|Spellcasting Focus|Cantrips?|Preparing.*|.*\bKnown|(Learning|Preparing|Replacing) .*Spells?.*|Expanding and .*|Recovering Spell.*|Restriction.*|Tools Required|Metamagic Options|Maneuver Options|Arcane Shot Options|Firearm Properties|Shadow Sorcerer Quirks|Infusing an Item|Saving Throws|Skills|Tools|Weapons|Armor)$/i;

export default {
  async DND_SUBCLASSES() {
    const l = await subclasses(), pairs = [];
    for (const n of await playtest("Subclasses", "Spells")) { const m = n.match(/^(.+) \((\w+)\)$/); if (m) l.push({ ns: m[2].toLowerCase(), name: m[1] }); }
    for (const c of await v2("classes", "document__key__in=srd-2014,srd-2024,tdcs")) if (c.subclass_of) l.push({ ns: c.subclass_of.name.toLowerCase(), name: c.name });
    for (const slug of ["barbarian:juggernaut", "bard:tragedy", "cleric:blood", "cleric:moon", "druid:blighted", "monk:cobalt-soul", "paladin:open-sea", "sorcerer:runechild", "wizard:blood-magic", "fighter:gunslinger"]) {
      const t = await get(`${D14}/${slug}`, { text: true }).catch(() => ""); // Critical Role's own, not in the menu
      const m = t.match(/<div class="page-title[^>]*>[\s\S]*?<span>([^<]+)/); if (m) l.push({ ns: slug.split(":")[0], name: noParen(text(m[1]).replace(/^.*?: /, "")) });
    }
    // One answer per class and idea: "Way of Shadow" (2014) = "Warrior of Shadow" (2024), "Draconic Bloodline" = "Draconic Sorcery".
    const main = new Map(), keep = [];
    for (const x of l) {
      const name = x.name.replace(/ (Reborn|Revised)$/, ""), cls = title(x.ns.replace(/-revised|-ambuscade-ua/, "")), core = name.replace(PRE, "");
      if (/^(Artificer|Psionics|.*Expanded.*)$/.test(name)) continue;
      const short = cls === "Sorcerer" ? core.replace(/ Sorcery$/, "").replace(/ (Magic|Bloodline|Soul|Mind)$/, "") : core.replace(/ (Domain|Patron|Conclave)$/, ""), id = `${cls} ${key(SAME[short] ?? short)}`;
      if (!main.has(id)) { main.set(id, name); keep.push(name); }
      const to = main.get(id), forms = [name, core, short];
      pairs.push(...forms.map((f) => [f, to]));
      if (cls !== "Multisubclass") pairs.push(...forms.flatMap((f) => [[`${f} ${cls}`, to], [`${cls} ${f}`, to]]));
      if (cls === "Cleric") pairs.push([`Domain of ${short}`, to]);
      if (cls === "Wizard" && /^School of/.test(name)) pairs.push([`${short} School`, to]);
    }
    return out(`${srcs}: every subclass in the menus + the 2024 playtest page + open5e.com (SRD, Tal'Dorei)`, keep, pairs, { shortForms: "nicknames" });
  },

  async DND_FEATS() {
    const a = links(await home(D14), /^feat$/).filter((l) => l.slug !== "all").map((l) => noParen(l.name)), b = links(await page(D24, "feat:all"), /^feat$/).map((l) => noParen(l.name));
    if (a.length < 70 || b.length < 100) throw new Error(`feats: ${a.length}, ${b.length}`);
    const ua = (await playtest("Feats", "Backgrounds")).filter((n) => !/ Feats$|^Paths? of |^Epic Boons$/.test(n));
    const names = [...a, ...b, ...ua, ...(await v2("feats")).map((f) => f.name)];
    return out(`${srcs}: every feat, fighting style and epic boon + open5e.com (SRD 5.1, 5.2)`, names, names.flatMap((n) => { const m = n.match(/^Boon of (?:the )?(.+)$/); return m ? [[`${m[1]} Boon`, n]] : []; }));
  },

  async DND_RACES() {
    const a = links(await page(D14, "lineage"), /^lineage$/), b = links(await page(D24, "species:all"), /^species$/).map((l) => noParen(l.name));
    if (a.length < 50 || b.length < 30) throw new Error("species: layout changed");
    const flip = (n) => n.replace(/^(Genasi) \((\w+)\)$/, "$2 $1"), sub = [], pairs = [["Dark Elf", "Drow"]];
    // Subrace headings, with their race: "Stout" → "Stout Halfling".
    for (const [slug, name] of new Map(a.map((l) => [l.slug, flip(l.name)]))) {
      if (/^(custom|all)$/.test(slug)) continue;
      const last = name.split(/[ -]/).at(-1);
      for (const h of headings(await page(D14, `lineage:${slug}`)).filter((h) => !BOOKISH.test(h))) {
        const n = /\b(elf|elves|dwarf|halfling|gnome|human|orc|tiefling|dragonborn|aasimar|shifter|warforged|aven)\b/i.test(h) ? h : `${h} ${last}`;
        sub.push(n.replace(/Elves$/, "Elf")); if (n !== h) pairs.push([h, n]);
      }
    }
    const ua = (await playtest("Species", "Feats"));
    const [f, fp] = await fr(["Races", "Planetouched"], /^(Old One|Selûne's Children|Lith|Planetouched|D'hin'ni|Leomarh|Mur-zhagul|.*'s (blood|children))$/i);
    // These categories hold people too: only the kinds ("Sun elf", "Gold dwarf").
    const [k, kp] = await fr(["Elves", "Dwarves", "Halflings", "Gnomes", "Orcs", "Goblinoids", "Dragon-descended races"]);
    const kind = (n) => /(^|[ -])(elf|dwarf|halfling|gnome|orc|goblin|goblinoid|dragon)$|^(Drow|Avariel|Lythari|Duergar|Svirfneblin|Tanarukk|Orog|Blue)$/i.test(n) && !/^(Lolthbound|Dekanter|Grodd)/.test(n);
    return out(`${srcs}: every race/lineage/species and subrace + forgottenrealms.fandom.com: Category:Races (+ redirects) + open5e.com (SRD)`,
      [...a.map((l) => flip(l.name)).filter((n) => !/^(Custom|Common|Exotic|Monstrous|.*Specific|All.*)$/.test(n)), ...b, ...sub, ...ua, ...(await v2("species")).map((s) => s.name), ...f, ...k.filter(kind), ...await fan("eberron", "Races", /^(Angel|Archon|Mephit|Gargoyle)$/)].filter((n) => !/^(Dark Elf|Kender Revised|Jack the Gnome)$/i.test(n)), [...pairs, ...fp, ...kp.filter(([, n]) => kind(n))]);
  },

  async DND_SKILLS() {
    const l = (await v2("skills", "document__key__in=core,srd-2014,srd-2024")).map((s) => s.name).filter((n) => !/^(Culture|Engineering)$/.test(n)); // those two are Level Up's (A5E)
    if (l.length !== 18) throw new Error(`skills: ${l.length}`);
    return out("open5e.com: the 18 skills of the 5e core rules (same in 2014 and 2024)", l);
  },

  async DND_BACKGROUNDS() {
    const a = links(await home(D14), /^background$/).map((l) => noParen(l.name)), b = links(await page(D24, "background:all"), /^background$/).map((l) => noParen(l.name));
    if (a.length < 70 || b.length < 50) throw new Error("backgrounds: layout changed");
    return out(`${srcs}: every background + open5e.com (SRD)`, [...a, ...b, ...(await v2("backgrounds")).map((x) => x.name), ...WILDEMOUNT].filter((n) => !/^(Optional Features|Wildemount|Sword Coast|All .*)$/.test(n)));
  },

  async DND_WEAPONS() {
    const names = [];
    for (const [h, p] of [[D14, "weapons"], [D14, "firearms"], [D14, "explosives"], [D14, "siege-equipment"], [D24, "equipment:weapon"], [D24, "equipment:modern-firearms-and-explosives"]])
      for (const r of rows(await page(h, p))) if (r.length > 2 && !/^(Name|Type|Weapon|.*\bItem|Cost|.*Weapons?|Ammunition|Quick|Pack|\(d.*)$/.test(r[0]) && !/\(\d+\)|^\W*$/.test(r[0])) names.push(r[0]);
    for (const [n] of rows(await page(D14, "siege-equipment"))) if (n && !/Equipment/.test(n)) names.push(n.replace(/-/g, " "));
    const magic = (await itemRows()).filter((r) => /weapon|staff/i.test(r.type)).map((r) => r.name);
    const [f, fp] = await fr(["Weapons", "Simple weapons", "Martial weapons", "Exotic weapons", "Slashing weapons", "Piercing weapons", "Bludgeoning weapons"], /^(Arc welder|Archaic device|Adobe)$/);
    const fix = (n) => noParen(n.replace(/\s*\*.*$/, "")).replace(/^(.+), (\w+)$/, (_, a, b) => `${b[0].toUpperCase()}${b.slice(1)} ${a.toLowerCase()}`);
    return wordsExact(out(`${srcs}: weapon, firearm, explosive and siege tables + magic weapons + forgottenrealms.fandom.com: Category:Weapons and its proficiency and damage-type categories (+ redirects) + open5e.com (SRD)`,
      [...names.map(fix), ...(await v2("weapons")).map((w) => fix(w.name)), ...magic, ...f], fp.filter(([, n]) => n !== "Gloomwrought weapons")));
  },

  async DND_ARMOUR() {
    const names = [];
    for (const [h, p] of [[D14, "armor"], [D24, "equipment:armor"]]) for (const r of rows(await page(h, p))) if (r.length === 6 && !/^(Name|Armor)$/.test(r[0])) names.push(r[0].replace(/\*+$/, ""));
    if (names.length < 24) throw new Error("armour: layout changed");
    // The wiki's list of ordinary armours of every edition: '''[[Leather armor|Leather]]''' || 10 || ...
    const w = await wikitext("Armor", FR), pairs = [], all = [];
    for (const m of w.split(/==\s*(?:See also|Appendix|References)/i)[0].matchAll(/^\|\s*'''\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/gm)) { all.push(noParen(m[1])); if (m[2]) pairs.push([m[2], noParen(m[1])]); }
    const [f, fp] = await fr(["Armor", "Light armor", "Medium armor", "Heavy armor", "Shields"]);
    const magic = (await itemRows()).filter((r) => /armor|shield/i.test(r.type)).map((r) => r.name);
    const l = [...names.map((n) => (/^(Padded|Leather|Studded Leather|Hide|Splint|Plate|Half ?plate)$/i.test(n) ? `${n.replace(/^Halfplate$/, "Half Plate")} Armor` : n)), ...all, ...f, ...magic];
    const plain = new Set([...names, ...all].map(key)), bare = (n) => plain.has(key(n)) || plain.has(key(n.replace(/ armor$/i, "")));
    for (const n of unique(l)) { const m = n.match(/^(.+) (armou?r|mail)$/i); if (m && bare(n)) pairs.push([m[1], n], [`${m[1]} mail`, n], [`${m[1]} armor`, n]); if (/armor/i.test(n)) pairs.push([n.replace(/armor/gi, "armour"), n]); }
    return wordsExact(out(`${srcs}: armour tables + magic armour + forgottenrealms.fandom.com: Armor (list), Category:Armor, Light/Medium/Heavy armor, Shields (+ redirects)`, l, [...pairs, ...fp]));
  },

  async DND_MAGIC_ITEMS() {
    const [f, fp] = await fr(["Magic items"], /^(A Guide to Magic by Elminster)$/);
    const srd = (await get("https://api.open5e.com/v1/magicitems/?document__slug=wotc-srd&limit=500")).results.map((x) => x.name);
    const l = [...(await itemRows()).map((r) => r.name), ...srd.map((n) => n.replace(/, \+1, \+2, or \+3$| \(.*\)$/, "")), ...f];
    return wordsExact(out(`${srcs}: every magic item table + open5e.com (SRD) + forgottenrealms.fandom.com: Category:Magic items (+ redirects)`, l, [...l.flatMap(turned), ...fp]));
  },

  async DND_LANGUAGES() {
    const fix = (n) => (/\bsign lang/i.test(n) ? n : { Gnome: "Gnomish", Elven: "Elvish" }[n.replace(/ languages?$/i, "")] ?? n.replace(/ languages?$/i, "")), core = (await v2("languages", "document__key__in=core,srd-2014,srd-2024")).map((l) => l.name);
    if (core.length < 15) throw new Error("languages: open5e changed");
    const [f, fp] = await fr(["Languages", "Secret languages", "Sign languages", "Scripts", "Fiendish languages", "Elven languages", "Dwarven languages"], /dictionar|languages$|^(Adamant|Language)$|alphabet/i, fix);
    // "Speaks Common, Elvish, Gith": every tongue a monster in the free rules speaks.
    const spoken = (await get("https://api.open5e.com/v1/monsters/?document__slug=wotc-srd&limit=500")).results.flatMap((m) => m.languages.split(/,|\band\b|\bbut\b/)).map((s) => s.trim())
      .filter((s) => /^[A-Z][A-Za-z']+( [A-Z][a-z]+)?$/.test(s) && !/^(Understands|The|Any|One|All|Languages|Telepathy|Can)\b/i.test(s));
    const worlds = [...await fan("eberron", "Languages", /marks$/, fix), ...(await fan("dragonlance", "Languages", /^Languages$/, fix)).map((n) => n.replace(/^(\w+), ([\w' -]+)$/, "$2 $1"))]; // "Elvish, Sylvanesti"
    // Races' own tongues ("Common and Vedalken") on the lineage pages.
    const race = /^(Common|You|Your|The|Each|One|Two|DM|Dungeon|If|It|Its|They|Languages?|Exotic|Standard|In|This|When|Player|Choose|Any|And|Aarakocra's?)$/;
    for (const slug of new Set(links(await page(D14, "lineage"), /^lineage$/).map((l) => l.slug)))
      for (const m of text(await page(D14, `lineage:${slug}`)).matchAll(/speak,? read,? and write ([^.]+)\./g)) spoken.push(...(m[1].match(/\b[A-Z][A-Za-z'-]+(?: Cant)?/g) ?? []).filter((x) => !race.test(x)));
    return wordsExact(out(`open5e.com: the languages of the core rules and of every SRD monster + dnd5e.wikidot.com: the languages each race speaks + forgottenrealms.fandom.com: Category:Languages and its sub-categories (+ redirects) + eberron.fandom.com and dragonlance.fandom.com: Category:Languages`, [...core, ...spoken.map(fix), ...f, ...worlds],
      [...fp, ["Elven", "Elvish"], ["Elf", "Elvish"], ["Gnome", "Gnomish"], ["Orcish", "Orc"], ["Dwarven", "Dwarvish"], ["Dwarf", "Dwarvish"], ["Goblinoid", "Goblin"], ["Dragon", "Draconic"]]));
  },

  async DND_GODS() {
    const w = await wikitext("List of Dungeons & Dragons deities", WP), names = [], pairs = [];
    const un = (s) => noParen(s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\{\{(?:visible anchor|anchor|vanchor)\|([^}|]+)[^}]*\}\}/gi, "$1").replace(/\{\{[^{}]*\}\}/g, "").replace(/'''?/g, "").trim());
    const body = w.slice(w.indexOf("===Core ''D&D''-pantheons===")).split(/==\s*See also/)[0];
    for (const l of body.split("\n")) {
      if (!/^\*/.test(l)) continue;
      const m = l.match(/^\*+\s*(?:'''?)?(?:The )?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/), t = m ? un(m[2] ?? m[1]) : un(l.replace(/^\*+\s*/, "").replace(/<ref[\s\S]*$/, "").split(/,| [–—-] | \(|;|\./)[0]);
      if (t && t.length < 32 && !/\b(is|are|was|of the Realms)\b|Following|Path of/.test(t)) names.push(t);
      if (m?.[2] && un(m[1]) !== t) pairs.push([un(m[1]), t]);
    }
    const g = await wikitext("List of Greyhawk deities", WP);
    for (const m of g.matchAll(/^===\s*([^=]+?)\s*===/gm)) names.push(un(m[1].replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")));
    // The 5e Player's Handbook's Celtic, Egyptian, Greek and Norse gods: | Thor, god of storms and thunder | CG | ...
    const srd = (await get("https://api.open5e.com/v1/sections/?limit=200&document__slug=wotc-srd")).results.find((x) => x.slug === "pantheons").desc;
    const old = [...srd.matchAll(/^\|\s*(?:The )?([A-Z][^,|]+?)(?:,[^|]*)?\s*\|\s*(?:[LNC][GNE]|N)\s*\|/gm)].map((m) => m[1].trim());
    if (old.length < 60) throw new Error(`SRD pantheons: ${old.length}`);
    // Critical Role's Exandria (an official 5e setting) calls the same gods by title: the Dawnfather, the Wildmother.
    const cr = (await Promise.all(["Prime Deities", "Betrayer Gods"].map((c) => category(c, "https://criticalrole.fandom.com")))).flat().map((p) => p.name).filter((n) => !/Deities$|Gods$|predecessor|Athenaeum/.test(n));
    const eb = await fan("eberron", "Deities", /^(Dark Six|Sovereign Host|Draconic Prophecy|Path of .*|Cults of .*|The Duality|The Overthrown|Spirits of the Past|Three Faces of War)$/);
    names.push(...old, ...cr, ...eb, "Luxon");
    // Theros (Mythic Odysseys of Theros) is an official 5e world too.
    const theros = (await category("Theros gods", "https://mtg.fandom.com")).map((p) => p.name).filter((n) => !/^Theros/.test(n));
    if (theros.length < 15) throw new Error(`Theros: ${theros.length}`);
    names.push(...theros);
    if (names.length < 250) throw new Error(`gods: ${names.length}`);
    const [f, fp] = await fr(["Deities", "Greater deities"], /^(Deity|Proxy|Aspect|Avatar|Exarch|Portfolio|Demigod|Overgod|Null|Celestial Empire|Place spirit|Luminous being|God of the warren|Sq?uelaiche|.*(deity|pantheon|gods?|gods of .*))$/i);
    const good = [...f, ...names].map((n) => n.replace(/^(\S[^:,]+)[:,] .*$/, "$1")).filter((n) => !/\[\[|others$|^(Old Faith|The Beast)$/.test(n));
    const count = new Map(), first = (n) => n.replace(/^The /, "").split(" ")[0]; // "Corellon", "Garl", "Clangeddin" when only one god has it
    for (const n of unique(good)) count.set(first(n), (count.get(first(n)) ?? 0) + 1);
    for (const n of unique(good)) if (/ /.test(n.replace(/^The /, "")) && count.get(first(n)) === 1 && first(n).length > 3 && !/^(Great|Mother|Celestial|Earth|Water|Place|Queen|Red|Sea|World|Saint)$/.test(first(n))) fp.push([first(n), n]);
    const last = (n) => n.split(" ").at(-1);
    for (const n of unique(good)) if (/^\S+ \S+$/.test(n) && good.filter((x) => last(x) === last(n)).length < 3 && !isCommonWord(last(n))) fp.push([last(n), n]);
    return wordsExact(out("Wikipedia: List of Dungeons & Dragons deities, List of Greyhawk deities + open5e.com: SRD fantasy-historical pantheons + criticalrole.fandom.com: Prime Deities, Betrayer Gods + eberron.fandom.com: Category:Deities + mtg.fandom.com: Category:Theros gods + forgottenrealms.fandom.com: Category:Deities (+ redirects)", good, [...pairs, ...fp]));
  },

  async DND_ADVENTURES() {
    const w = await wikitext("List of Dungeons & Dragons adventures", WP), old = await wikitext("List of Dungeons & Dragons modules", WP), names = [];
    const un = (s) => s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/<ref[\s\S]*$/, "").replace(/\{\{sortname\|([^|}]*)\|(?:link=[^|}]*\|)?([^|}]*)[^}]*\}\}/g, "$1 $2").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/<br ?\/?>/g, " ").replace(/'''?|"/g, "").replace(/\s+/g, " ").trim();
    for (const m of w.matchAll(/^\s*\|\s*title\s*=\s*(.+)$/gm)) names.push(un(m[1]));
    for (const m of `${w}\n${old}`.matchAll(/^\|[^\n]*?\|\|\s*('{2,3}[^\n]*)$/gm)) names.push(un(m[1].split("||")[0]));
    if (names.length < 250) throw new Error(`adventures: ${names.length}`);
    const cat = await category("Dungeons & Dragons modules", WP);
    // The adventures inside each anthology: "* ''Salted Legacy'' (level 1) by ..." on the book's own page.
    const inside = [];
    for (const book of ANTHOLOGIES) for (const m of (await wikitext(book, WP)).matchAll(/^\*\s*(''.+)$/gm)) { const n = un(m[1].match(/^''.*?''(?!')/)?.[0] ?? "").replace(/''/g, "").trim(); if (n && n !== book) inside.push(n); }
    if (inside.length < 70) throw new Error(`anthologies: ${inside.length}`);
    const eds = ["1st", "2nd", "3rd", "3.x", "4th", "5th"].map((e) => `${e} edition adventures`), f = [];
    for (const c of eds) f.push(...(await category(c, FR)));
    const inBook = (t) => noParen(t.split("/").at(-1)); // "Candlekeep Mysteries/Book of the Raven"
    const re = Object.entries(await wikiRedirects([...new Set(f.map((p) => p.title))], FR, /\//)).map(([a, n]) => [a, inBook(n)]);
    const codes = [...old.matchAll(/^\|\s*([A-Z]{1,4}\d+(?:[–-]\d+)?)\s*\n\|[^\n]*?\|\|\s*('{2,3}[^\n|]*(?:\|[^\n|]+\]\])?[^\n|]*)/gm)].map((m) => [m[1], un(m[2])]);
    const drop = /Record Sheets|Screen$|Creature Catalogue|^(Adventure|Adventurers League|The Sundering|Map Pack|Explorer's Guide to Wildemount|Dungeon Crawl Classics|The Official RPGA Tournament Handbook|Classics Vol.*|Adventurer's Guild modules)$|module series|Character Sheets|^List of/i;
    return wordsExact(out("Wikipedia: List of Dungeons & Dragons adventures, List of Dungeons & Dragons modules, Category:Dungeons & Dragons modules, the pages of the 5e anthologies (each adventure inside) + forgottenrealms.fandom.com: Category:1st to 5th edition adventures (+ redirects)",
      [...names, ...inside, ...cat.map((p) => p.name), ...f.map((p) => inBook(p.title))].map((n) => n.replace(/ \((?:module|adventure|sourcebook)\)$/, "").replace(/^(The )?Sundering Adventure [IV]+: /, "").replace(/^Dreams of the Red Wizards: /, "").replace(/^(.+) – (?=[A-Z])/, "$1: ")).filter((n) => n.length > 2 && n.length < 70 && !drop.test(n)), [...codes, ...re]));
  },

  async DND_CLASS_FEATURES() {
    const seen = new Set(), names = [];
    const take = (hs) => { for (const h of hs) { const n = noParen(h.replace(/^\(Variant Feature\) /, "").replace(/^Level \d+:?\s*/i, "").replace(/^Channel Divinity: /, "").replace(/\s*\((Optional|UA.*|\d.*)\)\s*$/i, "")); if (n && n.length < 45 && !adjunct.test(n) && !/[.?]$/.test(n)) names.push(n); } };
    // "Twinned Spell.", "Archery (PHB).": options in bold inside a feature.
    // Not a paladin oath's tenets ("Honesty."), the warlock patrons under Pact of the Tome or the notes on a wizard's book.
    const bold = (html) => take([...html.replace(/<h[2-6][^>]*><span>(?:Tenets of|Your Spellbook)[\s\S]*?(?=<h[1-6])/g, "").matchAll(/<strong>(?:<em>)?([^<]{3,40})(?:<\/em>)?<\/strong>/g)].map((m) => text(m[1])).filter((n) => /\.$/.test(n) && !/^(The |(Copying|Replacing) )|^Darkvision/.test(n)).map((n) => noParen(n.replace(/\.$/, ""))));
    const base14 = ["artificer", "barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard", "blood-hunter"];
    for (const c of base14) { const t = await page(D14, c); take(headings(t, "2-6")); bold(t); }
    for (const c of base14.slice(0, 13)) take(headings(await page(D24, `${c}:main`), "2-6"));
    for (const s of await subclasses()) { const k = `${s.host}/${s.ns}:${s.slug}`; if (seen.has(k) || /-ua\b|^(mystic|multisubclass|ranger-)/.test(`${s.ns}:${s.slug}`) || s.slug.includes("-ua")) continue; seen.add(k); const t = await page(s.host, `${s.ns}:${s.slug}`); take(headings(t, "2-6")); bold(t); }
    // The pick-one options are features too: maneuvers, metamagic, invocations.
    for (const [h, p] of [[D14, "fighter:battle-master:maneuvers"], [D14, "warlock:eldritch-invocations"], [D24, "sorcerer:metamagic"], [D24, "warlock:eldritch-invocation"]]) take(headings(await page(h, p), "1-6"));
    if (names.length < 600) throw new Error(`features: ${names.length}`);
    return wordsExact(out(`${srcs}: the feature headings on every class and subclass page, plus maneuvers, metamagic and invocations`, names, names.flatMap((n) => (/ Spell$/.test(n) ? [[n.replace(/ Spell$/, ""), n]] : []))));
  },

  async DND_FAMILIARS() {
    // Find Familiar 2014 lists 15 animals; 2024 lets you pick any Beast of challenge rating 0; Pact of the Chain adds the odd ones.
    const w = await wikitext("Find familiar", FR), at = w.indexOf("Typical choices included"), end = w.indexOf("Familiars thus summoned", at), names = [], pairs = [];
    if (at < 0 || end < 0) throw new Error("Find familiar: page changed");
    for (const m of w.slice(at, end).replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) { const n = noParen(m[1]).replace(/^sphinxes/, "sphinx").replace(/^House cat$/i, "Cat"); if (/pact of/i.test(n)) continue; names.push(n); if (m[2]) pairs.push([m[2], n]); }
    const cr0 = (await v2("creatures")).filter((c) => c.type.key === "beast" && Number(c.challenge_rating ?? c.challenge_rating_decimal) === 0).map((c) => c.name);
    if (cr0.length < 20) throw new Error(`cr0: ${cr0.length}`);
    // The free rules leave out the CR 0 Beasts of the adventure books (Icewind Dale's fox and hare): the wiki's stat boxes have them.
    const beasts = (await Promise.all(["Beasts", "Animals"].map((c) => category(c, FR)))).flat().map((p) => p.title), more = [];
    for (let i = 0; i < beasts.length; i += 50) {
      const d = await api(FR, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: beasts.slice(i, i + 50).join("|") });
      for (const p of d.query.pages) { const t = p.revisions?.[0]?.slots?.main?.content ?? ""; if (/\|\s*challenge5e\s*=\s*0\s*(\n|<|\|)/.test(t) && /\|\s*type5e\s*=\s*(\[\[)?Beast/i.test(t)) more.push(noParen(p.title)); }
    }
    if (more.length < 30) throw new Error(`FR beasts of CR 0: ${more.length}`);
    pairs.push(["Rabbit", "Hare"], ["Bunny", "Hare"], ["Seagull", "Sea gull"]);
    return out("forgottenrealms.fandom.com: Find familiar (the forms it lists, all books) and every Beast page with 5e challenge rating 0 + open5e.com: every Beast of challenge rating 0 in the 2014 and 2024 rules", [...names.map((n) => n[0].toUpperCase() + n.slice(1)), ...cr0, ...more.filter((n) => n !== "House cat")], pairs);
  },
};

const BOOKISH = /Histor|Origins|Hungers|Hags?$|Memories|Quirk|Adjustments|Revised|Rising|Tinker's|Guide|Handbook|Mordenkainen|Volo|Plane Shift|Unearthed|Eberron:|Spelljammer|Ravnica|Theros|Tasha|Features?$|Ravenloft|community wiki|Navigation|Create a Page|Traits|Names?$|Variants?$|Campaign|Companion|Acquisitions|Fizban|Dragonlance|Exploring|Multiverse|Tortle Package|One Grung|Table of|Witchlight|Strixhaven|Bonus|Option|^Source|^Custom|Extra Life|Player|Adventure|Subrace|^Draconic Ancestry|Monsters|:|\d/i;

/** Explorer's Guide to Wildemount, "Adapting Backgrounds" (criticalrole.fandom.com has the table of contents). */
const WILDEMOUNT = ["Luxonborn", "Myriad Operative", "Revelry Pirate", "Cobalt Scholar", "Augen Trust Spy"];

const ANTHOLOGIES = ["Tales from the Yawning Portal", "Ghosts of Saltmarsh", "Candlekeep Mysteries", "Journeys through the Radiant Citadel", "Keys from the Golden Vault", "Quests from the Infinite Staircase", "Dragon Delves"];

let items;
/** "Potion of Invisibility" is an "Invisibility Potion" to everybody. */
const turned = (n) => { const m = n.match(/^(\w+) of (?:the )?(.+)$/); return m ? [[`${m[2]} ${m[1]}`, n]] : []; };
/** Every row of both magic item tables: { name, type }. */
async function itemRows() {
  if (items) return items;
  const l = [];
  for (const [h, p] of [[D14, "wondrous-items"], [D24, "magic-item:all"]]) for (const r of rows(await page(h, p))) if (r.length === 4 && r[0] !== "Item Name") l.push({ name: r[0].replace(/, \+1,.*$/, "").replace(/\*+$/, ""), type: r[1] });
  if (l.length < 1300) throw new Error(`magic items: ${l.length}`);
  return (items = l);
}
