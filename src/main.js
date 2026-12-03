import * as THREE from 'three';
import { createScene, FIRMS, SECTORS } from './scene.js';
import { CITIES } from './cities.js';
import { ic, rich, hydrate } from './icons.js';
import { RTP, REPORTS, CAP, TIERS, report, drawRound, randomSeed, sha256Hex } from './fair.js';

const $ = (id) => document.getElementById(id);
const fmt = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = (x) => '$' + x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const cents = (x) => Math.round(x * 100) / 100;

const STAKES = [10, 25, 50, 100, 250];
const BUYERS = ['Monolith Holdings', 'Apex Global', 'Meridian Partners', 'Titan & Rowe'];
const TIER_IC = ['shield', 'raise', 'rocket'];

// ---------- persistent state ----------
const store = JSON.parse(localStorage.getItem('vt.state') || 'null') || { balance: 1000, nonce: 0, clientSeed: randomSeed().slice(0, 12), stake: 25 };
const save = () => localStorage.setItem('vt.state', JSON.stringify(store));

// ---------- world ----------
// Every round is played in a randomly drawn city (never the same one twice in a row).
function drawCity() {
  const ids = Object.keys(CITIES).filter((id) => id !== store.city);
  store.city = ids[(Math.random() * ids.length) | 0];
}
drawCity();
const world = createScene($('c'), store.city, (hit) => onPick(hit));
// rival sizes as multiples of the stake: an even spread around the player's starting size
function dealRivals() {
  const sizes = [0.6, 0.75, 0.9, 1.1, 1.3].sort(() => Math.random() - 0.5);
  FIRMS.forEach((_, i) => i && (rivals[i] = sizes[i - 1] * (0.94 + Math.random() * 0.12)));
}
const rivals = FIRMS.map(() => 1);
dealRivals(); // value as a multiple of the stake
let state = 'lobby';
let R = null; // the running round
let shown = 0; // eased net worth for display
let clock = 0;
let timers = [];
const after = (s, fn) => timers.push({ t: clock + s, fn });

// =====================================================================
// Businesses: every building holds one (a few are vacant lots)
// =====================================================================
// Everything here except the risk tier is decoration.
const KINDS = [
  // by district type: tech, industry, health, retail, finance, then the suburbs
  [['Labs', 'tech', 'Software'], ['Robotics', 'tech', 'Robotics'], ['Cloud', 'tech', 'Data centre'], ['Studios', 'ent', 'Game studio'], ['Media', 'ent', 'Streaming']],
  [['Motors', 'factory', 'Car maker'], ['Foundry', 'factory', 'Metalworks'], ['Energy', 'energy', 'Power company'], ['Freight', 'transport', 'Logistics'], ['Builders', 'construction', 'Construction']],
  [['Clinic', 'health', 'Private clinic'], ['Pharma', 'health', 'Drug maker'], ['Academy', 'edu', 'Private school'], ['Dental', 'health', 'Dental group'], ['Tutors', 'edu', 'Tutoring']],
  [['Bakery', 'retail', 'Bakery'], ['Market', 'retail', 'Grocer'], ['Cinema', 'ent', 'Cinema'], ['Hotel', 'hospitality', 'Hotel'], ['Kitchen', 'hospitality', 'Restaurant'], ['Outfitters', 'retail', 'Clothing']],
  [['Capital', 'finance', 'Investment firm'], ['Bank', 'finance', 'Bank'], ['Insurance', 'finance', 'Insurer'], ['Estates', 'realestate', 'Property agent'], ['Pay', 'finance', 'Payments']],
  [['Farm', 'agri', 'Farm'], ['Gardens', 'agri', 'Garden centre'], ['Diner', 'hospitality', 'Diner'], ['Homes', 'realestate', 'House builder'], ['Depot', 'transport', 'Bus depot'], ['Stores', 'retail', 'Corner shop']],
];
const FIRST = ['Luna', 'Orbit', 'Maple', 'Harbor', 'Cobalt', 'Juniper', 'Nova', 'Pine', 'Atlas', 'Ember', 'Willow', 'Quartz', 'Tandem', 'Beacon', 'Copper', 'Indigo', 'Sable', 'Drift', 'Marlow', 'Tully', 'Osprey', 'Fennel', 'Kite', 'Bramble', 'Saffron', 'Anchor', 'Pebble', 'Lantern', 'Summit', 'Clover'];
// how the tiers are spread in each kind of district: [steady, growth, moonshot]
const TILT = [[0.2, 0.4, 0.4], [0.45, 0.4, 0.15], [0.5, 0.35, 0.15], [0.35, 0.45, 0.2], [0.3, 0.45, 0.25], [0.6, 0.3, 0.1]];

function bizOf(b) {
  if (b.biz) return b.biz;
  const inf = world.info(b);
  const z = inf.sector < 0 ? 5 : inf.sector;
  const size = (0.07 + 0.1 * Math.pow(inf.h, 1.4)) * (0.65 + 0.7 * Math.random());
  if (Math.random() < 0.06) return (b.biz = { vacant: true, name: 'Vacant lot', icon: 'construction', kind: 'Empty site', place: inf.place, frac: clamp(size * 0.6, 0.05, 1.2) });
  const [noun, icon, kind] = pick(KINDS[z]);
  const w = TILT[z];
  const r = Math.random();
  return (b.biz = {
    name: `${pick(FIRST)} ${noun}`,
    icon,
    kind,
    place: inf.place,
    tier: r < w[0] ? 0 : r < w[0] + w[1] ? 1 : 2,
    frac: clamp(size, 0.05, 4),
    staff: Math.round(3 + inf.h * inf.h * 14 * (0.4 + Math.random())),
    founded: 2024 - ((Math.random() * Math.random() * 70) | 0),
    floors: Math.max(1, Math.round(inf.h * 4)),
  });
}
const priceOf = (b) => Math.max(0.01, cents(R.stake * bizOf(b).frac));
const netWorth = () => R.cash + R.biz.reduce((s, x) => s + x.value, 0);
const owned = (b) => R.biz.find((x) => x.sites.includes(b));
const pctRange = (r) => `${Math.round(Math.abs(r[0] - 1) * 100)}–${Math.round(Math.abs(r[1] - 1) * 100)}%`;
const tierTag = (t) => `<span class="tier t-${TIERS[t].key}">${ic(TIER_IC[t])} ${TIERS[t].name}</span>`;
function oddsLine(t) {
  const T = TIERS[t];
  const lo = [T.down[1], T.down[0]];
  return `Each report: <b class="pos">${Math.round(T.pUp * 100)}%</b> up ${pctRange(T.up)} · <b class="neg">${Math.round(T.pDown * 100)}%</b> down ${pctRange(lo)}${T.pBust ? ` · <b class="neg">${Math.round(T.pBust * 100)}%</b> bust` : ''}`;
}
const pips = (left, n = REPORTS) => `<span class="rp">${Array.from({ length: n }, (_, k) => `<i class="${k < n - left ? 'on' : ''}"></i>`).join('')}</span>`;

// ---------- map labels ----------
const labelsEl = $('labels');
const firmLabels = FIRMS.map((f, i) => {
  const el = document.createElement('button');
  el.className = 'lbl firm' + (i ? '' : ' me');
  el.style.background = hex(f.color);
  el.onclick = () => R && openSheet(i ? { type: 'rival', i } : { type: 'portfolio' });
  labelsEl.appendChild(el);
  return el;
});
const ZI = ['tech', 'factory', 'health', 'retail', 'finance'].map((n) => ic(n));
const sectorLabels = SECTORS.map(() => {
  const el = document.createElement('div');
  el.className = 'lbl sector';
  labelsEl.appendChild(el);
  return el;
});
function relabel() {
  SECTORS.forEach((s, i) => (sectorLabels[i].innerHTML = `${ZI[i]} <b>${world.sectorName(i)}</b>`));
}
function seedMarket() {
  for (let k = 0; k < 45; k++) {
    const z = (Math.random() * SECTORS.length) | 0;
    if (world.freeIn(z).length > 10) world.addHolding(1 + (k % 5), z);
  }
  FIRMS.forEach((_, i) => world.setValue(i, rivals[i]));
}
const v3 = new THREE.Vector3();
const scr = { x: 0, y: 0, visible: true };
function place(el, pos) {
  world.project(pos, scr);
  el.style.transform = `translate(${scr.x.toFixed(1)}px,${scr.y.toFixed(1)}px) translate(-50%,-50%)`;
  el.style.display = scr.visible ? '' : 'none';
}
function chip(cls, onclick) {
  const el = document.createElement('button');
  el.className = 'lbl ' + cls;
  el.onclick = onclick;
  labelsEl.appendChild(el);
  return el;
}
/** A number that floats up from a point on the map. */
function floater(pos, text, cls) {
  world.project(pos, scr);
  if (!scr.visible) return;
  const el = document.createElement('div');
  el.className = 'float ' + cls;
  el.textContent = text;
  el.style.left = scr.x + 'px';
  el.style.top = scr.y + 'px';
  labelsEl.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

// ---------- UI helpers ----------
function toast(text, cls, amount) {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  const d = amount == null ? '' : `<span class="d ${amount >= 0 ? 'pos' : 'neg'}">${amount >= 0 ? '+' : '−'}${fmt(Math.abs(amount))}</span>`;
  el.innerHTML = `<span class="t">${rich(text)}</span>${d}`;
  const feed = $('feed');
  feed.appendChild(el);
  while (feed.children.length > 3) feed.firstChild.remove();
  setTimeout(() => el.classList.add('gone'), 4200);
  setTimeout(() => el.remove(), 4800);
}

function renderLobby() {
  $('balance').textContent = fmt0(store.balance);
  if (!STAKES.includes(store.stake) || store.stake > store.balance) store.stake = [...STAKES].reverse().find((s) => s <= store.balance) || STAKES[0];
  $('stakes').innerHTML = '';
  for (const s of STAKES) {
    const b = document.createElement('button');
    b.className = 'stake' + (s === store.stake ? ' on' : '');
    b.textContent = '$' + s;
    b.disabled = s > store.balance;
    b.onclick = () => {
      store.stake = s;
      save();
      renderLobby();
    };
    $('stakes').appendChild(b);
  }
  $('cityTag').innerHTML = `${ic('pin')} This round: <b>${CITIES[store.city].name}</b>`;
  $('cityName').textContent = CITIES[store.city].name;
  const broke = store.balance < STAKES[0];
  $('startBtn').disabled = broke;
  $('refill').classList.toggle('hidden', !broke);
  $('startStake').textContent = `stake $${store.stake}`;
}

let pending = null; // { seed, commit } for the next round
async function newCommit() {
  const seed = randomSeed();
  pending = { seed, commit: await sha256Hex(seed) };
  $('commit').textContent = pending.commit.slice(0, 24) + '…';
}

// =====================================================================
// The round
// =====================================================================
async function startRound() {
  if (state !== 'lobby' || !pending || store.balance < store.stake) return;
  state = 'starting';
  const stake = store.stake;
  store.balance = cents(store.balance - stake);
  store.nonce++;
  save();
  const proof = { ...pending, client: store.clientSeed, nonce: store.nonce };
  const { hash, roll } = await drawRound(proof.seed, proof.client, proof.nonce);
  proof.hash = hash;
  R = { stake, proof, roll, cash: stake * RTP, biz: [], sold: [], k: 0, t: 0, history: [], listings: [], over: false, ending: false, hinted: false, alive: FIRMS.map(() => true), huntAt: FIRST_HUNT, huntFrom: 0, bid: null, reason: '' };
  dealRivals();
  FIRMS.forEach((_, i) => i && world.setValue(i, rivals[i]));
  shown = netWorth();
  const all = world.all().filter((b) => b.owner < 0);
  R.minFrac = Math.min(...all.map((b) => (bizOf(b).vacant ? 9 : bizOf(b).frac)));
  state = 'round';
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  for (const id of ['hud', 'board', 'dock']) $(id).classList.remove('hidden');
  $('breakLabel').textContent = `Stake ${fmt0(stake)}`;
  world.setValue(0, RTP);
  refreshListings();
  toast(`You have ${fmt(R.cash)} to invest. Grow fast: every few seconds the biggest firm swallows the smallest.`, 'you');
  openSheet({ type: 'market' });
}

/** A handful of businesses for sale are flagged on the map so there is always somewhere to start. */
function refreshListings() {
  R.listings = R.listings.filter((l) => l.b.owner < 0);
  const pool = world.all().filter((b) => b.owner < 0 && !bizOf(b).vacant && !R.listings.some((l) => l.b === b));
  for (let t = 0; t < 3; t++) {
    let have = R.listings.filter((l) => bizOf(l.b).tier === t);
    while (have.length < (t === 2 ? 1 : 2)) {
      const ofTier = pool.filter((b) => bizOf(b).tier === t && !have.some((l) => l.b === b));
      // one you can afford right now if there is one, one a bit of a stretch
      // one modest buy and one that takes a big share of your cash, in a named district when possible
      const budget = Math.max(R.cash, R.stake * 0.1);
      const band = have.length ? [0.4, 1] : [0.12, 0.4];
      let from = ofTier.filter((b) => priceOf(b) >= budget * band[0] && priceOf(b) <= budget * band[1]);
      if (!from.length) from = ofTier.filter((b) => priceOf(b) <= budget);
      const central = from.filter((b) => world.info(b).sector >= 0);
      const b = pick(central.length ? central : from.length ? from : ofTier);
      if (!b) break;
      const l = { b, el: chip(`sale t-${TIERS[t].key}`, () => openSheet({ type: 'biz', b })) };
      l.el.innerHTML = `${ic(TIER_IC[t])} ${fmt(priceOf(b))}`;
      R.listings.push(l);
      have = R.listings.filter((x) => bizOf(x.b).tier === t);
    }
  }
  for (const l of [...labelsEl.querySelectorAll('.lbl.sale')]) if (!R.listings.some((x) => x.el === l)) l.remove();
}

const top = (b) => world.buildingTop(b, new THREE.Vector3());
const sizeFor = (x) => clamp(0.8 + 0.3 * Math.sqrt(x.value / Math.max(0.01, x.cost)), 0.75, 2.2);

function why(b) {
  const p = priceOf(b);
  if (p > R.cash) return `Need ${fmt(p - R.cash)} more cash`;
  return '';
}

function buy(b) {
  const d = bizOf(b);
  if (!R || R.over || R.ending || d.vacant || b.owner >= 0 || why(b)) return;
  const p = priceOf(b);
  R.cash -= p;
  const x = { b, d, tier: d.tier, cost: p, value: p, left: REPORTS, q: 0, k: R.k++, next: R.t + 3, hist: [], sites: [b] };
  x.chip = chip('office', () => openSheet({ type: 'biz', b }));
  R.biz.push(x);
  world.assign(b, 0);
  world.arc(world.firmPos(0), top(b), FIRMS[0].color);
  floater(top(b), '−' + fmt(p), 'neg');
  toast(`Bought {i:${d.icon}} <b>${d.name}</b> · ${TIERS[d.tier].name}`, 'you', -p);
  refreshListings();
  openSheet({ type: 'biz', b });
}

/** A vacant lot extends one of your businesses: more capital in it, and two more reports. */
function expand(b, x) {
  if (!R || R.over || R.ending || !bizOf(b).vacant || b.owner >= 0 || why(b) || !R.biz.includes(x)) return;
  const p = priceOf(b);
  R.cash -= p;
  x.cost += p;
  x.value += p;
  if (x.left === 0) x.next = R.t + 3;
  x.left = Math.min(REPORTS, x.left + 2);
  x.sites.push(b);
  world.assign(b, 0);
  world.arc(top(x.b), top(b), FIRMS[0].color);
  floater(top(b), '−' + fmt(p), 'neg');
  toast(`{i:${x.d.icon}} <b>${x.d.name}</b> expands into a new site`, 'you', -p);
  openSheet({ type: 'biz', b: x.b });
}

function release(x) {
  x.sites.forEach((s) => {
    world.assign(s, -1);
    world.grow(s, 1);
  });
  x.chip.remove();
  R.biz.splice(R.biz.indexOf(x), 1);
  R.sold.push(x);
}

function sell(x, quiet) {
  if (!R || R.over || !R.biz.includes(x)) return;
  const v = x.value;
  R.cash += v;
  x.soldFor = v;
  floater(top(x.b), '+' + fmt(v), 'pos');
  world.arc(top(x.b), world.firmPos(0), 0xffd54a);
  release(x);
  if (!quiet) {
    toast(`Sold {i:${x.d.icon}} <b>${x.d.name}</b> ${v >= x.cost ? 'at a profit' : 'at a loss'}`, v >= x.cost ? 'pos' : 'neg', v - x.cost);
    if (sheet && sheet.type === 'biz' && sheet.b === x.b) openSheet({ type: 'portfolio' });
  }
}

function doReport(x) {
  const before = x.value;
  const room = CAP * R.stake - (netWorth() - before);
  const after_ = report(R.roll(x.k, x.q++), TIERS[x.tier], before, room);
  const f = after_ / before;
  x.hist.push(f);
  x.value = after_;
  x.left--;
  x.next = R.t + 2.7 + Math.random() * 0.8;
  const pos = top(x.b);
  if (after_ <= 0) {
    floater(pos, 'Bust', 'neg');
    world.burst(pos, 0xef4b5f, 26);
    world.shake(0.5);
    toast(`{i:burst} <b>${x.d.name}</b> went bust`, 'neg', -before);
    x.soldFor = 0;
    release(x);
    if (sheet && sheet.type === 'biz' && sheet.b === x.b) openSheet({ type: 'portfolio' });
    return;
  }
  const d = after_ - before;
  floater(pos, (d >= 0 ? '+' : '−') + fmt(Math.abs(d)), d >= 0 ? 'pos' : 'neg');
  world.burst(pos, d >= 0 ? 0x0fae7c : 0xef4b5f, d >= 0 ? Math.min(40, 8 + f * 6) : 8);
  x.sites.forEach((s) => world.grow(s, sizeFor(x)));
  if (f >= 2) toast(`{i:rocket} <b>${x.d.name}</b> takes off: ×${f.toFixed(2)}`, 'pos', d);
  else if (x.left === 0) toast(`{i:check} <b>${x.d.name}</b> has matured at ${fmt(after_)}`, after_ >= x.cost ? 'pos' : 'neg');
}

// ---------- the takeover race ----------
// Every few seconds the biggest rival swallows the smallest firm left. If that is you,
// you are bought out for what you are worth and the round ends.
const FIRST_HUNT = 22;
const HUNT_GAP = 11;
const BID_TIME = 7;
const aliveRivals = () => FIRMS.map((_, i) => i).filter((i) => i && R.alive[i]);
const mySize = () => netWorth() / R.stake;
const smallestRival = () => aliveRivals().sort((a, b) => rivals[a] - rivals[b])[0];
const biggestRival = (not) => aliveRivals().filter((i) => i !== not).sort((a, b) => rivals[b] - rivals[a])[0];
const nextHunt = (gap) => {
  R.huntFrom = R.t;
  R.huntAt = R.t + gap;
};

function eliminate(i, by) {
  R.alive[i] = false;
  world.collapse(i);
  firmLabels[i].style.display = 'none';
  for (const b of world.all()) if (b.owner === i) world.assign(b, by);
  if (sheet && sheet.type === 'rival' && sheet.i === i) closeSheet();
}

function hunt() {
  const A = aliveRivals();
  if (!A.length) return endRound('won');
  const prey = smallestRival();
  if (mySize() < rivals[prey]) {
    const pred = biggestRival();
    R.bid = { pred, until: R.t + BID_TIME };
    nextHunt(BID_TIME);
    world.arc(world.firmPos(pred), world.firmPos(0), FIRMS[pred].color, null, 1.2);
    world.shake(0.3);
    toast(`{i:warn} <b>${FIRMS[pred].name}</b> is coming for you: you are the smallest firm left`, 'neg');
    return;
  }
  if (A.length === 1) {
    eliminate(prey, -1);
    toast(`{i:crown} <b>${FIRMS[prey].name}</b> folds. You are the last firm standing`, 'pos');
    return endRound('won');
  }
  const pred = biggestRival(prey);
  world.arc(world.firmPos(pred), world.firmPos(prey), FIRMS[pred].color);
  rivals[pred] += rivals[prey];
  eliminate(prey, pred);
  world.setValue(pred, rivals[pred]);
  toast(`{i:rivals} <b>${FIRMS[pred].name}</b> swallows <b>${FIRMS[prey].name}</b>`, '');
  nextHunt(HUNT_GAP + Math.random() * 3);
}

function resolveBid() {
  const { pred } = R.bid;
  R.bid = null;
  const prey = smallestRival();
  if (prey && mySize() >= rivals[prey]) {
    toast(`{i:shield} You outgrew <b>${FIRMS[prey].name}</b>. ${FIRMS[pred].name} turns on them instead`, 'pos');
    return nextHunt(3);
  }
  R.buyer = pred;
  world.arc(world.firmPos(pred), world.firmPos(0), FIRMS[pred].color);
  endRound('bought');
}

/** Buy a rival outright. It joins your portfolio as a Growth business and is out of the race. */
function takeover(i) {
  if (!R || R.over || R.ending || !R.alive[i]) return;
  const p = cents(rivals[i] * R.stake);
  if (p > R.cash) return;
  const site = world.rivalBuilding(i) || pick(world.all().filter((b) => b.owner < 0));
  R.cash -= p;
  eliminate(i, -1);
  const d = { name: FIRMS[i].name, icon: 'rivals', kind: 'Rival firm you took over', place: world.info(site).place };
  const x = { b: site, d, tier: 1, cost: p, value: p, left: REPORTS, q: 0, k: R.k++, next: R.t + 3, hist: [], sites: [site] };
  x.chip = chip('office', () => openSheet({ type: 'biz', b: site }));
  R.biz.push(x);
  world.assign(site, 0);
  world.arc(world.firmPos(0), top(site), FIRMS[0].color);
  world.shake(0.4);
  toast(`{i:crown} You took over <b>${d.name}</b>`, 'you', -p);
  if (!R.bid) nextHunt(Math.max(R.huntAt - R.t, 8));
  openSheet({ type: 'biz', b: site });
}

function endRound(reason) {
  if (R.ending) return;
  R.ending = true;
  R.reason = reason;
  after(1.3, () => closing(reason));
}

function tick(dt) {
  R.t += dt;
  if (R.ending) return;
  for (const x of [...R.biz]) if (x.left > 0 && R.t >= x.next) doReport(x);
  const active = R.biz.some((x) => x.left > 0);
  const nw = netWorth();
  if (!active && nw < R.stake * R.minFrac) return endRound('broke');
  if (!aliveRivals().length) return endRound('won');
  if (R.bid) {
    if (R.t >= R.bid.until) resolveBid();
  } else if (R.t >= R.huntAt) hunt();
  if (!R.biz.length && !R.hinted && R.t > 10 && !R.k) {
    R.hinted = true;
    toast('Tap a coloured price tag on the map to see a business for sale', 'you');
  }
}

// ---------- cashing out ----------
function card(html) {
  closeSheet();
  $('actions').innerHTML = rich(html);
  $('actions').classList.remove('hidden');
  $('dock').classList.add('hidden');
}
function uncard() {
  $('actions').innerHTML = '';
  $('actions').classList.add('hidden');
  $('dock').classList.remove('hidden');
}
const multLine = (v) => `<div class="off-row ${v >= R.stake ? 'pos' : 'neg'}">${(v / R.stake).toFixed(2)}× your ${fmt0(R.stake)} stake</div>`;

/** The round is over: every deal is done and every business has matured (or the money ran out). */
function closing(reason) {
  const v = cents(netWorth());
  if (v <= 0) return finish();
  const who = reason === 'broke' ? 'Forced out · not enough capital left for another deal' : reason === 'won' ? 'Last firm standing · the city is yours' : `${FIRMS[R.buyer].name} buys you out`;
  card(`<div class="card offer ${v >= R.stake ? '' : 'rescue'}"><div class="who">${who}</div><div class="amt">${fmt(v)}</div>${multLine(v)}<div class="off-btns"><button class="cta gold" id="collect">Collect ${fmt(v)}</button></div></div>`);
  $('collect').onclick = finish;
}

function askCashOut() {
  if (!R || R.over || R.ending) return;
  const v = cents(netWorth());
  const live = R.biz.filter((x) => x.left > 0).length;
  const bits = [R.biz.length ? `Sells your ${R.biz.length > 1 ? `${R.biz.length} businesses` : 'business'} at today's value` : 'You hold no businesses', live ? `${live} still ${live > 1 ? 'have' : 'has'} reports to come` : ''].filter(Boolean);
  card(`<div class="card offer"><div class="who">Cash out and end the round?</div><div class="amt" id="liveAmt">${fmt(v)}</div><div id="liveMult">${multLine(v)}</div><div class="off-btns"><button class="cta gold" id="collect">Cash out</button><button class="cta hold" id="keep">Keep playing</button></div><div class="off-risk">${bits.join(' · ')}.</div></div>`);
  $('collect').onclick = () => {
    R.ending = true;
    R.reason = 'cashout';
    finish();
  };
  $('keep').onclick = uncard;
}

function finish() {
  if (!R || R.over) return;
  for (const x of [...R.biz]) sell(x, true);
  R.over = true;
  const { stake, proof } = R;
  const paid = cents(R.cash);
  const m = paid / stake;
  store.balance = cents(store.balance + paid);
  save();
  state = 'result';
  closeSheet();
  $('actions').classList.add('hidden');
  $('dock').classList.add('hidden');
  if (m > 1) world.confetti();
  world.setValue(0, m);
  $('balance').textContent = fmt0(store.balance);
  $('resEmoji').innerHTML = ic(paid === 0 ? 'burst' : m < 1 ? 'down' : m >= 10 ? 'gem' : m >= 3 ? 'rocket' : 'check');
  $('resEmoji').className = 'res-emoji ' + (m < 1 ? 'loss' : 'win');
  $('resTitle').textContent = R.reason === 'won' ? 'Last firm standing' : R.reason === 'bought' ? `Bought out by ${FIRMS[R.buyer].name}` : R.reason === 'broke' && paid > 0 ? 'Forced out' : paid === 0 ? 'Wiped out' : m < 0.6 ? 'A rough round' : m < 1 ? 'Closed a little down' : m < 1.5 ? 'A tidy profit' : m < 3 ? 'A great run' : m < 10 ? 'A blockbuster' : 'A legendary run';
  $('resMult').textContent = m.toFixed(2) + '×';
  $('resMult').classList.toggle('loss', m < 1);
  const deals = [...R.sold].sort((a, b) => b.soldFor / b.cost - a.soldFor / a.cost);
  const best = deals.length ? `Best deal: ${deals[0].d.name} ×${(deals[0].soldFor / deals[0].cost).toFixed(2)}${deals.length > 1 ? ` · worst: ${deals[deals.length - 1].d.name} ×${(deals[deals.length - 1].soldFor / deals[deals.length - 1].cost).toFixed(2)}` : ''}` : 'You made no deals this round.';
  $('resLine').innerHTML = `${fmt0(stake)} stake → <b>${fmt(paid)}</b> paid out<br><span class="res-best">${best}</span>`;
  const rolls = [...R.sold].sort((a, b) => a.k - b.k).map((x) => `Deal ${x.k + 1} · ${x.d.name} (${TIERS[x.tier].name}): ${x.hist.map((f) => '×' + f.toFixed(3)).join(', ') || 'sold before its first report'}`);
  $('resProof').innerHTML = `Commit (shown before the round): ${proof.commit}<br>Seed: ${proof.seed}<br>Client seed: ${proof.client} · Round: ${proof.nonce}<br>SHA-256("seed:client:round") = ${proof.hash.slice(0, 16)}… fixes the roll for every deal and report.<br>${rolls.join('<br>')}`;
  after(m > 1 ? 1.4 : 0.5, () => $('result').classList.remove('hidden'));
}

function backToLobby() {
  world.mark(null);
  for (const id of ['result', 'hud', 'board', 'actions', 'dock', 'sheet']) $(id).classList.add('hidden');
  $('feed').innerHTML = '';
  labelsEl.querySelectorAll('.lbl.sale, .lbl.office').forEach((el) => el.remove());
  $('lobby').classList.remove('hidden');
  timers = [];
  R = null;
  sheet = null;
  state = 'lobby';
  drawCity();
  save();
  world.setCity(store.city);
  world.reset();
  dealRivals();
  relabel();
  seedMarket();
  world.setValue(0, RTP);
  newCommit();
  renderLobby();
}

// =====================================================================
// Panels
// =====================================================================
let sheet = null;
let sheetHtml = '';
const dockOn = (id) => document.querySelectorAll('#dock [data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === id));
function openSheet(s) {
  if (!R || R.over || R.ending) return;
  sheet = s;
  sheetHtml = '';
  world.mark(s.b || null);
  if (s.b && s.focus) world.focusOn(top(s.b));
  dockOn(s.type);
  $('sheet').classList.remove('hidden', 'pop');
  void $('sheet').offsetWidth;
  $('sheet').classList.add('pop');
  renderSheet();
}
function closeSheet() {
  sheet = null;
  world.mark(null);
  dockOn('');
  $('sheet').classList.add('hidden');
}
function onPick(hit) {
  if (!R || R.over || R.ending || !$('actions').classList.contains('hidden')) return;
  if (hit && hit.b) return openSheet({ type: 'biz', b: hit.b });
  if (hit && hit.firm === 0) return openSheet({ type: 'portfolio' });
  if (hit && hit.firm > 0) return R.alive[hit.firm] ? openSheet({ type: 'rival', i: hit.firm }) : closeSheet();
  closeSheet();
}

const head = (icon, title, sub) => `<div class="sh-head"><div class="sh-hm"><div class="sh-title">${ic(icon)} ${title}</div><div class="sh-sub">${sub}</div></div><button class="icon-btn" data-act="close" aria-label="Close">${ic('x')}</button></div>`;
const stats = (list) => `<div class="sh-stats">${list.map(([k, v, c]) => `<div><span>${k}</span><span class="b ${c || ''}">${v}</span></div>`).join('')}</div>`;
const dot = (i) => `<span class="dot" style="background:${hex(FIRMS[i].color)}"></span>`;
const gain = (x) => (x.value >= x.cost ? 'pos' : 'neg');

const VIEWS = {
  rival() {
    const i = sheet.i;
    const p = cents(rivals[i] * R.stake);
    const nw = netWorth();
    const big = p > nw;
    return (
      head('rivals', FIRMS[i].name, big ? 'Bigger than you' : 'Smaller than you') +
      stats([['Worth', fmt(p)], ['You', fmt(nw), big ? 'neg' : 'pos'], ['Your cash', fmt(R.cash)]]) +
      `<button class="act red" data-act="takeover" data-i="${i}" ${p > R.cash ? 'disabled' : ''}><span class="a-l">Take over ${FIRMS[i].name}</span><span class="a-c">${p > R.cash ? `Need ${fmt(p - R.cash)} more cash` : fmt(p)}</span><span class="a-h">It becomes a ${TIERS[1].name} business of yours · ${REPORTS} reports</span></button>` +
      `<div class="sh-note">Every few seconds the biggest rival swallows the smallest firm left, and grows by its size. Take a rival over yourself and nobody else can feed on it.</div>`
    );
  },
  market() {
    const rows = R.listings
      .map((l, i) => ({ l, i, d: bizOf(l.b), p: priceOf(l.b) }))
      .sort((a, b) => a.d.tier - b.d.tier || a.p - b.p)
      .map(({ i, d, p, l }) => `<div class="row2" data-act="view" data-i="${i}"><div class="r-m"><div class="r-t">${ic(d.icon)} ${d.name}</div><div class="r-s">${tierTag(d.tier)} ${d.kind} · ${d.place}</div></div><button class="mini" data-act="buy" data-i="${i}" ${why(l.b) ? 'disabled' : ''}>Buy <i>${fmt(p)}</i></button></div>`)
      .join('');
    const r = smallestRival();
    const rp = r ? cents(rivals[r] * R.stake) : 0;
    const rival = r ? `<div class="row2" data-act="rival" data-i="${r}"><div class="r-m"><div class="r-t">${dot(r)} ${FIRMS[r].name}</div><div class="r-s">${tierTag(1)} Rival firm · the smallest left</div></div><button class="mini red" data-act="takeover" data-i="${r}" ${rp > R.cash ? 'disabled' : ''}>Take over <i>${fmt(rp)}</i></button></div>` : '';
    return head('expand', 'Market', `${fmt(R.cash)} cash · tap any building on the map to buy it`) + rows + rival;
  },
  portfolio() {
    const rows = R.biz
      .map((x, i) => `<div class="row2" data-act="mine" data-i="${i}"><div class="r-m"><div class="r-t">${ic(x.d.icon)} ${x.d.name}</div><div class="r-s">${tierTag(x.tier)} ${x.left ? `${pips(x.left)} ${x.left} to come` : 'Matured'}</div></div><span class="r-v ${gain(x)}">${fmt(x.value)}</span><button class="mini" data-act="sell" data-i="${i}">Sell</button></div>`)
      .join('');
    const inv = R.biz.reduce((s, x) => s + x.value, 0);
    return head('portfolio', 'Portfolio', `${fmt(inv)} in ${R.biz.length} business${R.biz.length === 1 ? '' : 'es'} · ${fmt(R.cash)} cash`) + (rows || `<div class="sh-note">You do not own anything yet. Open the <b>Market</b> or tap a building on the map.</div>`) + (R.biz.length ? `<div class="sh-note">Selling pays today's value and frees the cash for another deal.</div>` : '');
  },
  biz() {
    const b = sheet.b;
    const d = bizOf(b);
    const x = owned(b);
    if (x) {
      const live = x.left > 0;
      return (
        head(x.d.icon, x.d.name, `${x.d.kind} · ${x.d.place}${x.sites.length > 1 ? ` · ${x.sites.length} sites` : ''}`) +
        stats([['Worth now', fmt(x.value), gain(x)], ['You paid', fmt(x.cost)], ['Reports', live ? `${pips(x.left)} ${x.left} to come` : 'Matured']]) +
        `<div class="hist">${tierTag(x.tier)}${x.hist.map((f) => `<span class="${f >= 1 ? 'pos' : 'neg'}">${f >= 1 ? '+' : '−'}${Math.abs(Math.round((f - 1) * 100))}%</span>`).join('')}</div>` +
        `<button class="act ${live ? 'dark' : ''}" data-act="sellthis"><span class="a-l">Sell for ${fmt(x.value)}</span><span class="a-c ${gain(x)}">${x.value >= x.cost ? '+' : '−'}${fmt(Math.abs(x.value - x.cost))}</span><span class="a-h">${live ? 'Lock in today\'s value before the next report' : 'Its value will not change any more'}</span></button>` +
        (live ? `<div class="sh-note">${oddsLine(x.tier)}</div>` : '')
      );
    }
    if (b.owner > 0) return head('lock', d.vacant ? 'Building site' : d.name, `${d.kind} · ${d.place}`) + `<div class="sh-note">Owned by <b>${FIRMS[b.owner].name}</b>. It is not for sale.</div>`;
    const p = priceOf(b);
    const no = why(b);
    if (d.vacant) {
      const mine = [...R.biz].sort((a, c) => c.value - a.value).slice(0, 3);
      return (
        head('construction', 'Vacant lot', `${d.place} · ${fmt(p)}`) +
        (mine.length
          ? mine.map((x) => `<button class="act" data-act="expand" data-i="${R.biz.indexOf(x)}" ${no ? 'disabled' : ''}><span class="a-l">${ic(x.d.icon)} Expand ${x.d.name}</span><span class="a-c">${no || fmt(p)}</span><span class="a-h">${TIERS[x.tier].name} · adds ${fmt(p)} to its value and 2 more reports</span></button>`).join('')
          : `<div class="sh-note">An empty site. Once you own a business you can expand it into this lot.</div>`) +
        ''
      );
    }
    const T = TIERS[d.tier];
    return (
      head(d.icon, d.name, `${d.kind} · ${d.place}`) +
      stats([['Risk', tierTag(d.tier)], ['Price', fmt(p)], ['Best case', fmt(p * T.best)]]) +
      `<div class="sh-note">${oddsLine(d.tier)}</div>` +
      `<div class="facts"><span>${ic('team')} ${d.staff} staff</span><span>${ic('building')} ${d.floors} floor${d.floors > 1 ? 's' : ''}</span><span>${ic('flag')} Since ${d.founded}</span></div>` +
      `<button class="act" data-act="buythis" ${no ? 'disabled' : ''}><span class="a-l">Buy ${d.name}</span><span class="a-c">${no || fmt(p)}</span><span class="a-h">${REPORTS} reports, then it matures · sell whenever you like</span></button>`
    );
  },
};

function renderSheet() {
  if (!sheet || !R) return;
  if (sheet.type === 'rival' && !R.alive[sheet.i]) return closeSheet();
  const html = VIEWS[sheet.type]();
  if (html === sheetHtml) return;
  sheetHtml = html;
  $('sheet').innerHTML = html;
}
$('sheet').onclick = (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !R || el.disabled) return;
  const i = +el.dataset.i;
  const act = el.dataset.act;
  if (act === 'close') closeSheet();
  else if (act === 'view') R.listings[i] && openSheet({ type: 'biz', b: R.listings[i].b, focus: true });
  else if (act === 'buy') R.listings[i] && buy(R.listings[i].b);
  else if (act === 'mine') R.biz[i] && openSheet({ type: 'biz', b: R.biz[i].b, focus: true });
  else if (act === 'sell') R.biz[i] && sell(R.biz[i]);
  else if (act === 'sellthis') owned(sheet.b) && sell(owned(sheet.b));
  else if (act === 'buythis') buy(sheet.b);
  else if (act === 'expand') R.biz[i] && expand(sheet.b, R.biz[i]);
  else if (act === 'rival') openSheet({ type: 'rival', i });
  else if (act === 'takeover') takeover(i);
  renderSheet();
};

// ---------- ambient market (simulated rival firms) ----------
const WIRE = ['{rival} buys {biz}', '{rival} sells {biz} at a profit', '{biz} posts record results', '{rival} is shopping in {place}', '{biz} misses its forecast', 'Rents are rising in {place}', '{rival} walks away from a deal', '{biz} opens a second site', 'Quiet day on the {city} exchange', '{rival} takes a loss on {biz}'];
function wireSay(text) {
  const el = $('wireText');
  el.style.opacity = 0;
  setTimeout(() => {
    el.textContent = text;
    el.style.opacity = 1;
  }, 250);
}
let botT = 0;
let wireT = 0;
function ambient(dt) {
  botT -= dt;
  if (botT <= 0) {
    botT = 0.35 + Math.random() * 0.8;
    const live = R ? aliveRivals() : [1, 2, 3, 4, 5];
    if (!live.length) return;
    const i = pick(live);
    const s = (Math.random() * SECTORS.length) | 0;
    if (Math.random() < 0.62 && world.freeIn(s).length > 10) {
      const spot = world.addHolding(i, s);
      if (Math.random() < 0.4) world.arc(world.firmPos(i), spot, FIRMS[i].color);
    } else world.removeHolding(i);
    // rival firms drift around the same sort of value the player has
    if (!Number.isFinite(rivals[i])) rivals[i] = 1;
    rivals[i] = R && !R.ending ? clamp(rivals[i] * Math.exp(0.09 * (Math.random() * 2 - 1) + 0.022), 0.15, CAP) : rivals[i] * Math.exp(0.03 * (Math.random() * 2 - 1));
    world.setValue(i, rivals[i]);
  }
  wireT -= dt;
  if (wireT <= 0) {
    wireT = 3.6;
    const z = (Math.random() * SECTORS.length) | 0;
    wireSay(
      pick(WIRE)
        .replace('{rival}', FIRMS[1 + ((Math.random() * 5) | 0)].name)
        .replace('{biz}', `${pick(FIRST)} ${pick(pick(KINDS))[0]}`)
        .replace('{place}', world.sectorName(z))
        .replace('{city}', CITIES[store.city].name),
    );
  }
}

// ---------- HUD ----------
const spark = $('spark').getContext('2d');
function drawSpark() {
  const h = R.history;
  const W = 200;
  const H = 44;
  const top_ = Math.max(R.stake * 1.15, ...h) * 1.05;
  const y = (v) => H - 2 - (v / top_) * (H - 4);
  spark.clearRect(0, 0, W, H);
  spark.strokeStyle = '#c3cbe0';
  spark.setLineDash([3, 3]);
  spark.beginPath();
  spark.moveTo(0, y(R.stake));
  spark.lineTo(W, y(R.stake));
  spark.stroke();
  spark.setLineDash([]);
  if (h.length < 2) return;
  const up = h[h.length - 1] >= R.stake;
  spark.strokeStyle = up ? '#0fae7c' : '#4563ff';
  spark.lineWidth = 2.2;
  spark.lineJoin = 'round';
  spark.beginPath();
  h.forEach((v, i) => (i ? spark.lineTo((i / (h.length - 1)) * W, y(v)) : spark.moveTo(0, y(v))));
  spark.stroke();
  spark.lineTo(W, H);
  spark.lineTo(0, H);
  spark.closePath();
  spark.globalAlpha = 0.12;
  spark.fillStyle = spark.strokeStyle;
  spark.fill();
  spark.globalAlpha = 1;
}

function renderThreat(nw) {
  const el = $('threat');
  const prey = smallestRival();
  const left = Math.max(0, Math.ceil(R.huntAt - R.t));
  let cls = '';
  let text = '';
  if (R.ending || !prey) text = R.reason === 'won' ? 'You are the last firm standing' : 'The round is over';
  else if (R.bid) {
    cls = 'hot';
    text = `${ic('warn')} <b>${FIRMS[R.bid.pred].name}</b> buys you out in ${left}s unless you outgrow ${FIRMS[prey].name} (${fmt(rivals[prey] * R.stake)})`;
  } else if (nw / R.stake < rivals[prey]) {
    cls = 'warn';
    text = `${ic('warn')} You are the smallest firm. Takeover in ${left}s: outgrow <b>${FIRMS[prey].name}</b> (${fmt(rivals[prey] * R.stake)})`;
  } else text = `Next takeover in ${left}s · smallest: <b>${FIRMS[prey].name}</b> (${fmt(rivals[prey] * R.stake)})`;
  el.className = 'threat-strip ' + cls;
  if (el.dataset.t !== text) $('threatText').innerHTML = el.dataset.t = text;
  $('huntBar').style.width = (R.ending ? 0 : clamp((R.huntAt - R.t) / Math.max(0.1, R.huntAt - R.huntFrom), 0, 1) * 100).toFixed(1) + '%';
}

let hudT = 0;
function renderHud(dt) {
  const nw = netWorth();
  shown += (nw - shown) * Math.min(1, dt * 6);
  $('val').textContent = fmt(shown);
  $('val').className = 'hud-value' + (shown >= R.stake ? ' up' : '');
  $('mult').textContent = (shown / R.stake).toFixed(2) + '×';
  $('cash').textContent = fmt(R.cash);
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.3;
  const live = R.biz.filter((x) => x.left > 0).length;
  $('income').textContent = R.biz.length ? `cash · ${live ? `${live} reporting` : 'all matured'}` : 'cash to invest';
  renderThreat(nw);
  R.history.push(nw);
  if (R.history.length > 400) R.history.splice(0, 2);
  drawSpark();
  world.setValue(0, clamp(nw / R.stake, 0.15, 14));
  const rows = FIRMS.map((f, i) => ({ f, i, val: i ? rivals[i] * R.stake : nw })).filter((r) => R.alive[r.i]).sort((a, b) => b.val - a.val);
  $('board').innerHTML = rows.map((r, n) => `<div class="row${r.i ? '' : ' me'}"><span class="n">${n + 1}</span><span class="dot" style="background:${hex(r.f.color)}"></span><span class="nm">${r.i ? r.f.name : 'You'}</span><span class="v">${fmt0(cents(r.val))}</span></div>`).join('');
  $('rank').textContent = `#${rows.findIndex((r) => r.i === 0) + 1} of ${rows.length} left`;
  $('ladder').innerHTML = rows.map((r) => `<i class="${r.i ? '' : 'me'}" style="background:${hex(r.f.color)}"></i>`).join('');
  if (R.over) return;
  if ($('liveAmt') && !R.ending) {
    $('liveAmt').textContent = fmt(cents(nw));
    $('liveMult').innerHTML = multLine(nw);
  }
  if (R.listings.some((l) => l.b.owner >= 0)) refreshListings();
  for (const l of R.listings) l.el.classList.toggle('off', !!why(l.b));
  for (const x of R.biz) {
    const h = `${fmt(x.value)}${x.left ? pips(x.left) : ic('check')}`;
    if (x.chipHtml !== h) x.chip.innerHTML = x.chipHtml = h;
    x.chip.className = `lbl office ${x.left ? '' : 'done'} ${x.value < x.cost ? 'down' : ''}`;
  }
  renderSheet();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;

  for (let i = timers.length - 1; i >= 0; i--)
    if (timers[i].t <= clock) {
      const [t] = timers.splice(i, 1);
      if (R) t.fn();
    }

  if (R && state === 'round' && !R.over) tick(dt);
  ambient(dt);
  world.update(dt);
  if (R) renderHud(dt);

  const scale = R ? R.stake : store.stake;
  FIRMS.forEach((f, i) => {
    const val = i ? rivals[i] * scale : R ? shown : RTP * scale;
    firmLabels[i].textContent = `${i ? f.name : 'You'} · ${fmt0(Math.round(val * (val < 100 ? 100 : 1)) / (val < 100 ? 100 : 1))}`;
    place(firmLabels[i], world.firmTop(i, v3));
    if (R && !R.alive[i]) firmLabels[i].style.display = 'none';
  });
  SECTORS.forEach((_, i) => place(sectorLabels[i], world.padLabel(i, v3)));
  if (R) {
    for (const x of R.biz) place(x.chip, world.buildingTop(x.b, v3));
    for (const l of R.listings) place(l.el, world.buildingTop(l.b, v3));
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------
$('startBtn').onclick = startRound;
$('againBtn').onclick = backToLobby;
$('refill').onclick = () => {
  store.balance = 1000;
  save();
  renderLobby();
};
$('infoBtn').onclick = () => $('info').classList.remove('hidden');
$('infoClose').onclick = () => $('info').classList.add('hidden');
$('info').onclick = (e) => e.target.id === 'info' && $('info').classList.add('hidden');
$('paytable').innerHTML =
  '<tr><th>Risk tier</th><th>Report goes up</th><th>Report goes down</th><th>Best case</th></tr>' +
  TIERS.map((T, t) => `<tr><td>${tierTag(t)}</td><td><b>${Math.round(T.pUp * 100)}%</b><br>+${pctRange(T.up)}</td><td><b>${Math.round(T.pDown * 100)}%</b><br>−${pctRange([T.down[1], T.down[0]])}${T.pBust ? `<br><b>${Math.round(T.pBust * 100)}%</b> bust` : ''}</td><td>×${T.best.toFixed(1)}</td></tr>`).join('');
$('rtp').textContent = `Long-run return to player: ${(RTP * 100).toFixed(0)}%, the same for every tier and every way of playing. The ${Math.round((1 - RTP) * 100)}% fee is taken once, at the start; every report after that is an even bet. Net worth is capped at ${CAP}× the stake.`;
$('hqBtn').onclick = () => world.focusHQ();
$('mapBtn').onclick = () => world.overview();
document.querySelectorAll('#dock [data-go]').forEach((b) => (b.onclick = () => (b.dataset.go === 'cashout' ? askCashOut() : sheet && sheet.type === b.dataset.go ? closeSheet() : openSheet({ type: b.dataset.go }))));

hydrate();
relabel();
seedMarket();
world.setValue(0, RTP);
renderLobby();
newCommit();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// test hook (dev only)
if (import.meta.env.DEV)
  window.__vt = {
    store,
    get R() {
      return R;
    },
    get state() {
      return state;
    },
    netWorth: () => (R ? netWorth() : 0),
    world,
    bizOf,
    buy,
    sell,
    expand,
    takeover,
    rivals,
    tick,
    ambient,
    setCity(id) {
      store.city = id;
      world.setCity(id);
      relabel();
      seedMarket();
      renderLobby();
    },
  };
