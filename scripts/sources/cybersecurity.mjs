// MITRE CAPEC is the purpose-built catalog of adversary attack patterns.
const URL = "https://capec.mitre.org/data/xml/capec_latest.xml";
const xmlText = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();

export default {
  async CAPEC_ATTACK_TYPES() {
    const response = await fetch(URL);
    if (!response.ok) throw new Error(`CAPEC download failed: HTTP ${response.status}`);
    const xml = await response.text();
    const patterns = [];
    for (const [, attrs, body] of xml.matchAll(/<Attack_Pattern\b([^>]*)>([\s\S]*?)<\/Attack_Pattern>/g)) {
      const id = attrs.match(/\bID="(\d+)"/)?.[1];
      const name = attrs.match(/\bName="([^"]+)"/)?.[1];
      if (!id || !name || /^DEPRECATED:/i.test(name)) continue;
      const aliases = [...body.matchAll(/<Alternate_Term>[\s\S]*?<Term>([\s\S]*?)<\/Term>[\s\S]*?<\/Alternate_Term>/g)]
        .map((m) => xmlText(m[1].replace(/<[^>]+>/g, ""))).filter(Boolean);
      patterns.push({ name: xmlText(name), aliases });
    }
    const nameKeys = new Set(patterns.map((p) => p.name.toLowerCase()));
    const owner = new Map();
    for (const p of patterns) for (const a of p.aliases) {
      const k = a.toLowerCase();
      if (!nameKeys.has(k)) owner.set(k, (owner.get(k) ?? 0) + 1);
    }
    const aliases = {};
    for (const p of patterns) for (const a of p.aliases)
      if (!nameKeys.has(a.toLowerCase()) && owner.get(a.toLowerCase()) === 1) aliases[a] = p.name;
    return { source: `${URL}: ${patterns.length} non-deprecated CAPEC attack patterns`,
      method: "Canonical attack-pattern names from MITRE's complete CAPEC XML catalog; unique official alternate terms are aliases.",
      tiers: { "deep-cut": patterns.map((p) => p.name) }, aliases };
  },
};
