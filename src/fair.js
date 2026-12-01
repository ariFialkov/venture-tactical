// Outcome engine: every round's result is fixed before the round starts.
//
// NOTE: in this client-only build the seed lives in the browser. For real-money
// play the seed + outcome draw MUST move to a server; the commit/reveal flow
// below (hash shown before the round, seed revealed after) stays the same.

export const TIERS = [
  { m: 0, p: 0.525, name: 'Bankruptcy' },
  { m: 0.5, p: 0.14, name: 'Fire sale' },
  { m: 1.2, p: 0.14, name: 'Acqui-hire' },
  { m: 2, p: 0.1, name: 'Strategic acquisition' },
  { m: 3, p: 0.05, name: 'Private-equity buyout' },
  { m: 5, p: 0.03, name: 'IPO' },
  { m: 10, p: 0.0125, name: 'Blockbuster IPO' },
  { m: 25, p: 0.002, name: 'Unicorn exit' },
  { m: 100, p: 0.0005, name: 'Decacorn exit' },
];

export const RTP = TIERS.reduce((s, t) => s + t.m * t.p, 0);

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
  // Separate stream for the cosmetic script (path noise, which events fire).
  return { tier, hash: h, rnd: mulberry32(parseInt(h.slice(13, 21), 16)) };
}
