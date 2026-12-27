// what the checker does several times a day: a few more answers in one category
import { readFileSync, writeFileSync } from "node:fs"; const f = process.argv[2]; let s = readFileSync(f, "utf8"), n = 0;
s = s.replace(/category: "Our Campaign",[\s\S]*?answers: \[\n/g, (m) => (n++ < 5 ? `${m}      { text: "Zz test answer ${n}", tier: "rare", points: 60 },\n` : m)); writeFileSync(f, s); console.log("touched", Math.min(n, 5));
