// Answers ship veiled (rot13 letters, rot5 digits) so a peek at the bundle or devtools doesn't spoil them.
// Not security: it only stops accidental spoilers. Same function both ways; gzip compresses it as well as plain text.
// Byte by byte through a table, so it's quick on a phone.
const FLIP = new Uint8Array(256).map((_, n) =>
  n >= 48 && n <= 57 ? 48 + ((n - 48 + 5) % 10) : n >= 65 && n <= 90 ? 65 + ((n - 65 + 13) % 26) : n >= 97 && n <= 122 ? 97 + ((n - 97 + 13) % 26) : n,
);
export const unveil = (s: string) => {
  const b = new TextEncoder().encode(s); // accents and emoji are bytes ≥ 128 in UTF-8: left alone
  for (let i = 0; i < b.length; i++) b[i] = FLIP[b[i]];
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(b);
};

/** Puts a piece of an object back (vite.config.ts cuts big lists up, so a phone can read them a bit at a time): arrays grow, objects are filled in. */
export const join = (into: any, piece: any) => {
  for (const k in piece) {
    const v = piece[k];
    if (Array.isArray(v)) for (const x of v) (into[k] ??= []).push(x);
    else if (v && typeof v === "object") join((into[k] ??= {}), v);
    else into[k] = v;
  }
  return into;
};
