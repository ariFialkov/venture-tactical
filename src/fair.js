// Outcome engine.
//
// NOTE: in this client-only build the seed lives in the browser. For real-money
// play the seed and every roll MUST move to a server; the commit/reveal flow
// (hash shown before the round, seed revealed after) stays the same.
//
// How a round pays:
//
//   - A fee of 1 - RTP is taken from the stake once, when the round starts. The rest is
//     the player's capital.
//   - Every business the player starts gets a result every few seconds until it is sold.
//     Each result multiplies the business's value by a factor drawn from its risk tier. Every tier's
//     factor has a mean of exactly 1, so buying, holding and selling are all fair bets.
//   - The player's final payout is whatever their cash and businesses are worth when the
//     round ends: when they cash out, when a rival firm buys them out, or when they are
//     the last firm standing. The end of the round never depends on rolls still to come.
//
// Because every bet after the fee is fair, the long-run return is RTP for every way of
// playing. The risk tier changes how wide the spread of results is, never the average.
//
// The rolls are fixed before the round: roll(k, q) depends only on the committed seed,
// the deal number k and the report number q, not on timing or on anything else.
export const RTP = 0.96;
export const CAP = 500; // net worth is capped at this multiple of the stake

// A result is one of: a breakout (rare, big), a gain or a loss, each a multiple f of the
// business's base. The base is what was put into the business, or its current value if
// that is lower:
//
//     value after = value + base * (f - 1)        base = min(put in, value)
//
// So a healthy business moves in steps of its original size, while a struggling one
// shrinks in proportion and never goes below zero. The game pays a breakout's gain
// straight into the player's cash, where later results cannot take it back.
// The size of the losses is solved so that the mean of f is exactly 1, which makes every
// result an even bet whatever the base is.
// Breakouts are skewed: most are near the low end of their range, a few are far bigger
// (the roll is raised to the power `skew` before it picks a point in the range).
export function tier(key, name, pBoom, boom, skew, pUp, up, downLo) {
  const pDown = +(1 - pBoom - pUp).toFixed(6);
  const good = pBoom * (boom[0] + (boom[1] - boom[0]) / (skew + 1)) + pUp * ((up[0] + up[1]) / 2);
  const meanDown = (1 - good) / pDown;
  const down = [downLo, 2 * meanDown - downLo];
  const pGood = pBoom + pUp;
  return { key, name, pBoom, boom, skew, pUp, up, pDown, down, pGood, meanDown };
}
export const TIERS = [
  tier('steady', 'Steady', 0.02, [1.5, 3], 2, 0.58, [1.02, 1.09], 0.78),
  tier('growth', 'Growth', 0.06, [2, 8], 2.5, 0.48, [1.08, 1.26], 0.35),
  tier('moonshot', 'Moonshot', 0.03, [4, 50], 4, 0.28, [1.15, 1.6], 0.1),
];


// Every company has its own odds. Its district sets the kind of company it is (the
// archetypes below, in the order tech, industry, health, retail, finance, suburbs) and
// each company then varies around that: how often it breaks out and how far, how often
// it gains and by how much. The losses are solved last, as always, so that the mean of
// f is exactly 1 for every single company. Choosing where to buy changes the shape of
// the ride, never the average.
export const ARCH = [
  { band: 2, pBoom: 0.03, boom: [4, 50], skew: 4, pUp: 0.28, up: [1.15, 1.6] },
  { band: 0, pBoom: 0.04, boom: [1.8, 5], skew: 2, pUp: 0.54, up: [1.08, 1.22] },
  { band: 0, pBoom: 0.03, boom: [3, 14], skew: 3, pUp: 0.52, up: [1.06, 1.2] },
  { band: 1, pBoom: 0.06, boom: [2, 8], skew: 2.5, pUp: 0.48, up: [1.1, 1.28] },
  { band: 1, pBoom: 0.07, boom: [2, 11], skew: 2.5, pUp: 0.42, up: [1.12, 1.38] },
  { band: 0, pBoom: 0.05, boom: [1.6, 4], skew: 2, pUp: 0.55, up: [1.06, 1.18] },
];
const r2 = (x) => Math.round(x * 100) / 100;
/** The odds of one company: archetype `a` varied by the random source `rnd`. */
export function companyTier(a, rnd = () => 0.5) {
  const j = (lo, hi) => lo + (hi - lo) * rnd();
  const band = TIERS[a.band];
  const pBoom = Math.max(0.01, r2(a.pBoom * j(0.55, 1.45)));
  const b0 = Math.round((1 + (a.boom[0] - 1) * j(0.8, 1.2)) * 10) / 10;
  const boom = [b0, Math.max(b0 + 0.5, Math.round((1 + (a.boom[1] - 1) * j(0.55, 1.45)) * 2) / 2)];
  const u0 = r2(1 + (a.up[0] - 1) * j(0.7, 1.3));
  const up = [u0, r2(u0 + (a.up[1] - a.up[0]) * j(0.65, 1.35))];
  let pUp = r2(a.pUp + j(-0.07, 0.07));
  let t = tier(band.key, band.name, pBoom, boom, a.skew, pUp, up, 0);
  const floor = a.band === 2 ? 0.14 : 0.3; // how deep the average loss may go
  while (t.meanDown < floor && pUp > 0.05) t = tier(band.key, band.name, pBoom, boom, a.skew, (pUp = r2(pUp - 0.01)), up, 0);
  const w = Math.min(t.meanDown - 0.03, 0.97 - t.meanDown, j(0.1, 0.22));
  return tier(band.key, band.name, pBoom, boom, a.skew, pUp, up, t.meanDown - w);
}

const lerp = (r, x) => r[0] + (r[1] - r[0]) * x;
/** The multiple f a roll u in [0,1) gives in a tier. */
export function factor(u, t) {
  if (u < t.pBoom) return lerp(t.boom, Math.pow(u / t.pBoom, t.skew));
  if (u < t.pGood) return lerp(t.up, (u - t.pBoom) / t.pUp);
  return lerp(t.down, (u - t.pGood) / t.pDown);
}

/**
 * The value of a business after a result. `cost` is what was put into it. `room` is the
 * most it may be worth without the player's net worth passing the cap: near the cap the
 * good outcomes are replaced by a single jump to the cap, with its chance set so the bet
 * stays even.
 */
export function report(u, t, v, cost, room = Infinity) {
  const base = Math.min(cost, v);
  if (v + base * (t.boom[1] - 1) <= room) return v + base * (factor(u, t) - 1);
  if (room <= v) return v;
  const low = v + base * (t.meanDown - 1); // mean of the losing outcomes
  const p = (v - low) / (room - low);
  if (u < p) return room;
  return v + base * (factor(t.pGood + ((u - p) / (1 - p)) * t.pDown, t) - 1);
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

/** roll(k, q): the roll for report q of deal k, fixed by the round's hash. */
export function roller(hash) {
  const h0 = parseInt(hash.slice(0, 8), 16);
  return (k, q) => {
    const r = mulberry32((h0 ^ Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(q + 1, 0x85ebca6b)) >>> 0);
    r();
    return r();
  };
}

/** Fix a round's rolls from the committed server seed, the client seed and the round number. */
export async function drawRound(serverSeed, clientSeed, nonce) {
  const hash = await sha256Hex(`${serverSeed}:${clientSeed}:${nonce}`);
  return { hash, roll: roller(hash) };
}
