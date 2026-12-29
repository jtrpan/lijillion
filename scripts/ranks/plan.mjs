// Which number ranks which prompt (scripts/rank.mjs). `by`: the file in this folder and how to read a row of it, or several of them.
// `keep`: answers that stay where they are, with the reason. `at`: one answer, the tier it gets, and why the number is silly for it. `sizes`: how many a tier holds. A prompt that isn't here is judged by hand: no public number says how well its answers are known.
/** Overwatch: how often a hero gets picked, now and two years ago, times how often people read about them. Picks alone put Tracer last. */
const OW = ["ow-heroes", (r) => (r.pick + r.pick2025) * (r.reads || 1400)];
const DL = ["deadlock-heroes", (r) => r.matches], BUY = ["deadlock-items", (r) => r.bought];
const LOL = ["lol-champions", (r) => r.pick + r.pick2025];
const role = (a, b, part) => ["lol-champions", (r) => (r[a] ?? 0) + (b ? (r[b] ?? 0) / part : 0) + (r.pick + r.pick2025) / 100];
/** Spells that a class only gets through a subclass: knowing that is worth more than the spell's name. */
const only = (why, ...names) => Object.fromEntries(names.map((n) => [n, why]));
const SPELL = ["dnd-spells", (r, _, d) => 1 / Math.sqrt((r.place / 580) * (r.inLevel / d.levels[r.level]))];
const sum = (r) => Object.values(r).reduce((a, b) => a + b, 0), APEX = ["apex-legends", sum], VAL = ["valorant-agents", sum];
const reads = (r) => r.reads, F1 = ["f1-drivers", reads];
export const PLAN = {
  "overwatch-hero": { by: OW }, "ow-tank": { by: OW }, "ow-support": { by: OW }, "ow-damage": { by: OW }, "ow-new-hero": { by: OW }, "ow-launch-hero": { by: OW }, "ow-late-hero": { by: OW },
  "ow-low-health": { by: OW }, "ow-armor-hero": { by: OW },

  "deadlock-hero": { by: DL }, "deadlock-brawler": { by: DL }, "deadlock-marksman": { by: DL }, "deadlock-assassin": { by: DL }, "deadlock-mystic": { by: DL }, "deadlock-healer": { by: DL }, "deadlock-first-hero": { by: DL },
  "deadlock-woman": { by: DL }, "deadlock-new-hero": { by: DL },
  "deadlock-weapon-item": { by: BUY }, "deadlock-vitality-item": { by: BUY, sizes: { rare: 22 } }, "deadlock-spirit-item": { by: BUY }, "deadlock-active-item": { by: BUY },

  "f1-driver": { by: F1, at: { "Arvid Lindblad": ["rare", "one season so far: read about because he is new"] } }, "f1-winner": { by: F1 }, "f1-pole": { by: F1 }, "f1-champion": { by: F1, keep: { "Michael Schumacher": "seven titles, and as good as level with Verstappen" } }, "f1-rookie": { by: F1 }, "f1-red-bull-driver": { by: F1 }, "f1-junior-team-driver": { by: F1 }, "f1-ferrari-driver": { by: F1 },
  "f1-alonso-team-mate": { by: F1 }, "f1-canadian-gp-winner": { by: F1 }, "f1-winner-no-title": { by: F1 }, "f1-podium-no-win": { by: F1 },

  // League: only prompts where a champion's fame decides. For "from Ionia", "a yordle" or "isn't human" or "can stun you" you'd say Teemo or Annie, not the champion with the most games.
  "lol-assassin": { by: LOL, keep: { Kassadin: "what the word stands for", Evelynn: "what the word stands for" } }, "lol-fighter": { by: LOL, keep: { Nasus: "everybody has fed one", Tryndamere: "everybody has fed one" } },
  "lol-marksman": { by: role("bot") }, "lol-support": { by: role("support") }, "lol-mage": { by: role("mid", "support", 3) },
  "lol-champ-two-part-name": { by: LOL }, "lol-since-2020": { by: LOL },

  "apex-legend": { by: APEX }, "apex-skirmisher": { by: APEX }, "apex-assault": { by: APEX }, "apex-support": { by: APEX }, "apex-recon": { by: APEX }, "apex-early-legend": { by: APEX },

  "valorant-agent": { by: VAL }, "valorant-duelist": { by: VAL }, "valorant-controller": { by: VAL }, "valorant-sentinel": { by: VAL }, "valorant-initiator": { by: VAL }, "valorant-woman": { by: VAL }, "valorant-launch-agent": { by: VAL },


  // D&D: what players pick, not what comes to mind, so the hand's order stands and only the everyday spells come down (`tail`, scripts/rank.mjs). Not for "does COLD damage"
  // or "that HEALS": Glyph of Warding is popular, but knowing that it can be cold is the point.
  "dnd-spell": { by: SPELL, tail: 60 }, "dnd-abjuration-spell": { by: SPELL, tail: 60 }, "dnd-conjuration-spell": { by: SPELL, tail: 60 }, "dnd-enchantment-spell": { by: SPELL, tail: 60 }, "dnd-evocation-spell": { by: SPELL, tail: 60 }, "dnd-necromancy-spell": { by: SPELL, tail: 60 }, "dnd-transmutation-spell": { by: SPELL, tail: 60 }, "dnd-bard-spell": { by: SPELL, tail: 60 }, "dnd-cleric-spell": { by: SPELL, tail: 60, keep: only("only some domains get it", "Charm Person", "Disguise Self", "Mirror Image", "Dimension Door", "Polymorph", "Scorching Ray", "Faerie Fire", "Suggestion", "Thunderwave", "Shatter", "Speak with Animals", "Hold Monster") }, "dnd-druid-spell": { by: SPELL, tail: 60, keep: only("only some circles get it", "Misty Step", "Invisibility", "Mirror Image", "Greater Invisibility") }, "dnd-paladin-spell": { by: SPELL, tail: 60, keep: only("only some oaths get it", "Misty Step", "Hold Person", "Counterspell", "Hold Monster", "Dimension Door", "Speak with Animals") }, "dnd-ranger-spell": { by: SPELL, tail: 60 }, "dnd-sorcerer-spell": { by: SPELL, tail: 60 }, "dnd-warlock-spell": { by: SPELL, tail: 60, keep: only("only some patrons give it", "Faerie Fire", "Sleep", "Scorching Ray", "Command", "Blindness/Deafness", "Detect Thoughts", "Greater Invisibility") }, "dnd-wizard-spell": { by: SPELL, tail: 60 }, "dnd-artificer-spell": { by: SPELL, tail: 60 },
};
