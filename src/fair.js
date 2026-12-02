// Outcome engine: every round's result is fixed before the round starts.
//
// NOTE: in this client-only build the seed lives in the browser. For real-money
// play the seed + outcome draw MUST move to a server; the commit/reveal flow
// below (hash shown before the round, seed revealed after) stays the same.

// A round is a scripted ladder of exit offers, fixed before the round starts:
//
//   - with probability P_OFFER a first offer arrives, worth V1_LO..V1_HI times the stake
//     (mean 0.96 / P_OFFER, so "always take the first offer" returns exactly 96%);
//   - each time an offer is declined, the next one is g times bigger (g drawn in
//     G_LO..G_HI) with probability q = (1 - S) / (g - S); otherwise that offer was the peak;
//   - past the peak the value falls. With probability R1 a rescue offer comes at D_LO..D_HI
//     of the peak (expected rescue value S = R1 * mean(D) of the peak), and after that,
//     rarely, one more. Otherwise the company goes to zero.
//
// q is chosen so that declining an offer on the way up has the same expected value as
// taking it. Every strategy that never refuses a rescue offer therefore returns 96%;
// refusing rescue offers returns less.
export const RTP = 0.96;
export const P_OFFER = 0.92;
const V1_LO = 0.55;
const V1_HI = (2 * RTP) / P_OFFER - V1_LO;
const G_LO = 1.35;
const G_HI = 2.1;
const R1 = 0.6;
const D_LO = 0.3;
const D_HI = 0.7;
const S = (R1 * (D_LO + D_HI)) / 2;
const R2 = 0.35;
const CAP = 250;
const r4 = (x) => Math.round(x * 10000) / 10000;

/** Build the offer ladder from a random stream. All values are multiples of the stake. */
export function buildScript(r) {
  const s = { ups: [], downs: [], flop: 0 };
  if (r() >= P_OFFER) {
    s.flop = r4(0.4 + 0.5 * r()); // never attracts a buyer: peaks here, then fails
    return s;
  }
  let v = V1_LO + (V1_HI - V1_LO) * r();
  s.ups.push(r4(v));
  for (;;) {
    const g = G_LO + (G_HI - G_LO) * r();
    const q = (1 - S) / (g - S);
    if (v * g > CAP || r() >= q) break;
    v *= g;
    s.ups.push(r4(v));
  }
  if (r() < R1) {
    const w = v * (D_LO + (D_HI - D_LO) * r());
    s.downs.push(r4(w));
    if (r() < R2) s.downs.push(r4(w * (0.3 + 0.3 * r())));
  }
  return s;
}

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

/** Draw the round's script. Pure function of the three inputs. */
export async function drawOutcome(serverSeed, clientSeed, nonce) {
  const h = await sha256Hex(`${serverSeed}:${clientSeed}:${nonce}`);
  const script = buildScript(mulberry32(parseInt(h.slice(0, 8), 16) ^ parseInt(h.slice(8, 16), 16)));
  // Separate stream for the cosmetic side (path noise, which events fire).
  return { script, hash: h, rnd: mulberry32(parseInt(h.slice(16, 24), 16)) };
}
