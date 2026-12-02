// Outcome engine: every round's result is fixed before the round starts.
//
// NOTE: in this client-only build the seed lives in the browser. For real-money
// play the seed + outcome draw MUST move to a server; the commit/reveal flow
// below (hash shown before the round, seed revealed after) stays the same.

// Each band is a range of payout multiples; the result is drawn uniformly inside
// its band, so payouts are uneven amounts and never zero.
export const TIERS = [
  { lo: 0.04, hi: 0.4, p: 0.58, name: 'Wind-down sale' },
  { lo: 0.4, hi: 0.95, p: 0.1403, name: 'Fire sale' },
  { lo: 1.05, hi: 1.6, p: 0.135, name: 'Acqui-hire' },
  { lo: 1.6, hi: 2.6, p: 0.083, name: 'Strategic acquisition' },
  { lo: 2.6, hi: 4, p: 0.036, name: 'Private-equity buyout' },
  { lo: 4, hi: 7, p: 0.017, name: 'IPO' },
  { lo: 7, hi: 15, p: 0.0062, name: 'Blockbuster IPO' },
  { lo: 15, hi: 40, p: 0.002, name: 'Unicorn exit' },
  { lo: 40, hi: 120, p: 0.0005, name: 'Decacorn exit' },
];

export const RTP = TIERS.reduce((s, t) => s + ((t.lo + t.hi) / 2) * t.p, 0);

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(str) {
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  // Insecure-context fallback (plain http on a LAN): non-cryptographic, dev only.
  let out = '';
  for (let k = 0; k < 8; k++) {
    let h = 0x811c9dc5 ^ (k * 0x9e3779b1);
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

/** Draw the round result. Pure function of the three inputs. */
export async function drawOutcome(serverSeed, clientSeed, nonce) {
  const h = await sha256Hex(`${serverSeed}:${clientSeed}:${nonce}`);
  const u = parseInt(h.slice(0, 13), 16) / 16 ** 13;
  let acc = 0;
  let tier = TIERS[0];
  for (const t of TIERS) {
    acc += t.p;
    if (u < acc) {
      tier = t;
      break;
    }
  }
  // Where inside the band the result lands (independent hex digits).
  const v = parseInt(h.slice(21, 32), 16) / 16 ** 11;
  const m = Math.round((tier.lo + (tier.hi - tier.lo) * v) * 10000) / 10000;
  // Separate stream for the cosmetic script (path noise, which events fire).
  return { tier, m, hash: h, rnd: mulberry32(parseInt(h.slice(13, 21), 16)) };
}
