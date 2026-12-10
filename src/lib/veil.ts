// Answers ship veiled (rot13 letters, rot5 digits) so a peek at the bundle or devtools doesn't spoil them.
// Not security: it only stops accidental spoilers. Same function both ways; gzip compresses it as well as plain text.
export const unveil = (s: string) =>
  s.replace(/[a-zA-Z0-9]/g, (c) => {
    const n = c.charCodeAt(0);
    if (n <= 57) return String((n - 48 + 5) % 10);
    const base = n <= 90 ? 65 : 97;
    return String.fromCharCode(base + ((n - base + 13) % 26));
  });
