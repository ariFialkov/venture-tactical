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

function tier(key, name, pUp, up, pDown, downLo) {
  const meanUp = (up[0] + up[1]) / 2;
  const meanDown = (1 - pUp * meanUp) / pDown; // makes the mean factor exactly 1
  const down = [downLo, 2 * meanDown - downLo];
  return { key, name, pUp, up, pDown, down, pBust: Math.max(0, +(1 - pUp - pDown).toFixed(6)), };
}
// Results keep coming for as long as a business is held, so each one is a small move:
// big single swings would compound into almost-certain decay with a rare jackpot.
export const TIERS = [
  tier('steady', 'Steady', 0.6, [1.02, 1.08], 0.4, 0.88),
  tier('growth', 'Growth', 0.55, [1.08, 1.24], 0.45, 0.69),
  tier('moonshot', 'Moonshot', 0.4, [1.3, 1.9], 0.52, 0.534),
];

/** The factor a roll u in [0,1) gives in a tier. 0 means the business goes bust. */
export function factor(u, t) {
  if (u < t.pUp) return t.up[0] + (t.up[1] - t.up[0]) * (u / t.pUp);
  if (u < t.pUp + t.pDown) return t.down[0] + (t.down[1] - t.down[0]) * ((u - t.pUp) / t.pDown);
  return 0;
}

/**
 * The value of a business after a report. `room` is the most this business may be worth
 * without the player's net worth passing the cap. Near the cap the good outcomes are
 * replaced by a single jump to the cap, with its chance set so the bet stays fair.
 */
export function report(u, t, v, room = Infinity) {
  if (v * t.up[1] <= room) return v * factor(u, t);
  if (room <= v) return v;
  const meanUp = (t.up[0] + t.up[1]) / 2;
  const low = v * ((1 - t.pUp * meanUp) / (1 - t.pUp)); // mean of the not-up outcomes
  const p = (v - low) / (room - low);
  if (u < p) return room;
  return v * factor(t.pUp + ((u - p) / (1 - p)) * (1 - t.pUp), t);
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
