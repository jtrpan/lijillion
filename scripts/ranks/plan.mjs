// Which number ranks which prompt (scripts/rank.mjs). `by`: the file in this folder and how to read a row of it, or several of them.
// `keep`: answers that stay where they are, with the reason. `at`: one answer, the tier it gets, and why the number is silly for it. `sizes`: how many a tier holds. A prompt that isn't here is judged by hand: no public number says how well its answers are known.
/** Overwatch: how often a hero gets picked, now and two years ago, times how often people read about them. Picks alone put Tracer last. */
const OW = ["ow-heroes", (r) => (r.pick + r.pick2025) * (r.reads || 1400)];
const DL = ["deadlock-heroes", (r) => r.matches], BUY = ["deadlock-items", (r) => r.bought];
const reads = (r) => r.reads, F1 = ["f1-drivers", reads];
export const PLAN = {
  "overwatch-hero": { by: OW }, "ow-tank": { by: OW }, "ow-support": { by: OW }, "ow-damage": { by: OW }, "ow-new-hero": { by: OW }, "ow-launch-hero": { by: OW }, "ow-late-hero": { by: OW },
  "ow-low-health": { by: OW }, "ow-armor-hero": { by: OW },

  "deadlock-hero": { by: DL }, "deadlock-brawler": { by: DL }, "deadlock-marksman": { by: DL }, "deadlock-assassin": { by: DL }, "deadlock-mystic": { by: DL }, "deadlock-healer": { by: DL }, "deadlock-first-hero": { by: DL },
  "deadlock-woman": { by: DL }, "deadlock-new-hero": { by: DL },
  "deadlock-weapon-item": { by: BUY }, "deadlock-vitality-item": { by: BUY, sizes: { rare: 22 } }, "deadlock-spirit-item": { by: BUY }, "deadlock-active-item": { by: BUY },

  "f1-driver": { by: F1, at: { "Arvid Lindblad": ["rare", "one season so far: read about because he is new"] } }, "f1-winner": { by: F1 }, "f1-pole": { by: F1 }, "f1-champion": { by: F1, keep: { "Michael Schumacher": "seven titles, and as good as level with Verstappen" } }, "f1-rookie": { by: F1 }, "f1-red-bull-driver": { by: F1 }, "f1-junior-team-driver": { by: F1 }, "f1-ferrari-driver": { by: F1 },
  "f1-alonso-team-mate": { by: F1 }, "f1-canadian-gp-winner": { by: F1 }, "f1-winner-no-title": { by: F1 }, "f1-podium-no-win": { by: F1 },
};
