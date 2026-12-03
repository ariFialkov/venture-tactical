import '@fontsource/lilita-one/latin-400.css';
import * as THREE from 'three';
import { createScene, FIRMS, SECTORS } from './scene.js';
import { CITIES } from './cities.js';
import { ic, rich, hydrate } from './icons.js';
import { RTP, CAP, TIERS, ARCH, companyTier, mulberry32, report, drawRound, randomSeed, sha256Hex } from './fair.js';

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
// Every city has its own cast of rival firms: invented names, poking fun at the local giants.
const RIVAL_NAMES = {
  newyork: ['Tinyhard', 'Purplebush', 'Silverman Bags', 'Lemon Brothers', 'KP Organ'],
  sanfrancisco: ['Gargle', 'Pear Computer', 'Facepalm', 'Salesfarce', 'Unter'],
  london: ['Floyds of London', 'Petrolhead plc', 'Clamshell Oil', 'Earl Grey Capital', 'Crumpet & Sons'],
  paris: ['Louis Baguette', 'Société Générique', 'Croissant Agricole', 'Totale Fatigue', "L'Ordinaire"],
  tokyo: ['Softbunk', 'Mitsubento', 'Sumo Tomo', 'Toyoyo Motors', 'Nippon Noodle'],
  hongkong: ['Cafe Pacific', 'Swine Group', 'Dim Sum Capital', 'Lucky Dragon', 'Kowloon Tycoon'],
  dubai: ['Emir-Rates Bank', 'Burj Al Loan', 'Mirage Estates', 'Sand Dollar Fund', 'Camel Case Tech'],
  sydney: ['Kangaroo Air', 'Commonstealth', 'Big Hole Mining', 'Macquarium', 'Vegemight'],
};
function drawCity() {
  const ids = Object.keys(CITIES).filter((id) => id !== store.city);
  store.city = ids[(Math.random() * ids.length) | 0];
  (RIVAL_NAMES[store.city] || []).forEach((n, i) => (FIRMS[i + 1].name = n));
}
drawCity();
let hover = null; // what the mouse is over on the map
const world = createScene($('c'), store.city, (hit) => onPick(hit), (hit) => (hover = hit));
// rival sizes as multiples of the stake: an even spread around the player's starting size
function dealRivals() {
  const sizes = [0.6, 0.75, 0.9, 1.1, 1.3].sort(() => Math.random() - 0.5);
  FIRMS.forEach((_, i) => i && (rivals[i] = sizes[i - 1] * (0.94 + Math.random() * 0.12)));
}
const rivals = FIRMS.map(() => 1);
dealRivals();
FIRMS.forEach((_, i) => i && world.setValue(i, rivals[i])); // value as a multiple of the stake
let state = 'lobby';
let R = null; // the running round
let shown = 0; // eased net worth for display
let clock = 0;
let timers = [];
const after = (s, fn) => timers.push({ t: clock + s, fn });

// =====================================================================
// Districts set the risk. Businesses spread on their own.
// =====================================================================
// Kind of company by district: tech, industry, health, retail, finance, then the suburbs.
const DIST_TIER = ARCH.map((a) => a.band);
const KINDS = [
  [['Labs', 'tech', 'Software'], ['Robotics', 'tech', 'Robotics'], ['Cloud', 'tech', 'Data centre'], ['Studios', 'ent', 'Game studio']],
  [['Motors', 'factory', 'Car maker'], ['Foundry', 'factory', 'Metalworks'], ['Energy', 'energy', 'Power company'], ['Freight', 'transport', 'Logistics']],
  [['Clinic', 'health', 'Private clinic'], ['Pharma', 'health', 'Drug maker'], ['Academy', 'edu', 'Private school'], ['Dental', 'health', 'Dental group']],
  [['Bakery', 'retail', 'Bakery'], ['Market', 'retail', 'Grocer'], ['Cinema', 'ent', 'Cinema'], ['Hotel', 'hospitality', 'Hotel'], ['Kitchen', 'hospitality', 'Restaurant']],
  [['Capital', 'finance', 'Investment firm'], ['Bank', 'finance', 'Bank'], ['Insurance', 'finance', 'Insurer'], ['Estates', 'realestate', 'Property agent']],
  [['Farm', 'agri', 'Farm'], ['Gardens', 'agri', 'Garden centre'], ['Diner', 'hospitality', 'Diner'], ['Homes', 'realestate', 'House builder']],
];
const FIRST = ['Luna', 'Orbit', 'Maple', 'Harbor', 'Cobalt', 'Juniper', 'Nova', 'Pine', 'Atlas', 'Ember', 'Willow', 'Quartz', 'Tandem', 'Beacon', 'Copper', 'Indigo', 'Sable', 'Drift', 'Marlow', 'Tully', 'Osprey', 'Fennel', 'Kite', 'Bramble', 'Saffron', 'Anchor', 'Pebble', 'Lantern', 'Summit', 'Clover'];
const zoneOf = (b) => {
  const z = world.info(b).sector;
  return z < 0 ? 5 : z;
};
const tierOf = (b) => DIST_TIER[zoneOf(b)];
/** A company's own odds: its district's kind of company, varied by a number fixed by where it stands. */
function profOf(b) {
  if (b.prof) return b.prof;
  let h = 2166136261;
  for (const c of `${store.city}:${Math.round(b.x * 10)}:${Math.round(b.z * 10)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (b.prof = companyTier(ARCH[zoneOf(b)], mulberry32(h)));
}
/** The business inside a building. Its name and trade are decoration; profOf() gives its odds. */
function bizOf(b) {
  if (b.biz) return b.biz;
  const [noun, icon, kind] = pick(KINDS[zoneOf(b)]);
  return (b.biz = { name: `${pick(FIRST)} ${noun}`, icon, kind, place: world.info(b).place });
}
const netWorth = () => R.cash + R.biz.reduce((s, x) => s + x.value, 0);
const minBuy = () => R.stake * 0.02;
const pctRange = (r) => `${Math.round(Math.abs(r[0] - 1) * 100)}–${Math.round(Math.abs(r[1] - 1) * 100)}%`;
const tierTag = (t) => `<span class="tier t-${TIERS[t].key}">${ic(TIER_IC[t])} ${TIERS[t].name}</span>`;
const pc = (f) => Math.round(Math.abs(f - 1) * 100);
const oddsMini = (T) => `<span class="om gold">${ic('gem')}${Math.round(T.pBoom * 100)}%</span><span class="om pos">${ic('up')}${Math.round(T.pUp * 100)}%</span><span class="om neg">${ic('down')}${Math.round(T.pDown * 100)}%</span>`;
function oddsChips(T) {
  return `<div class="odds"><span class="gold">${ic('gem')}<b>${Math.round(T.pBoom * 100)}%</b>+${pc(T.boom[0])}–${pc(T.boom[1])}%</span><span class="pos">${ic('up')}<b>${Math.round(T.pUp * 100)}%</b>+${pc(T.up[0])}–${pc(T.up[1])}%</span><span class="neg">${ic('down')}<b>${Math.round(T.pDown * 100)}%</b>−${pc(T.down[1])}–${pc(T.down[0])}%</span></div>`;
}

// ---------- territory ----------
// Every firm's buildings on the map are its value made visible: UNIT buildings for each
// 1x of the stake. A business claims the free buildings nearest to where it was started,
// one at a time, and lets go of the furthest ones when it shrinks.
const UNIT = 40;
const MAX_CLUSTER = 420;
let turf = []; // rival territories: { firm, order, claimed, w }
function orderFrom(p) {
  return world
    .all()
    .map((b) => ({ b, d: (b.x - p.x) ** 2 + (b.z - p.z) ** 2 }))
    .sort((a, c) => a.d - c.d)
    .slice(0, 1100)
    .map((o) => o.b);
}
function setupTurf() {
  turf = [];
  for (let i = 1; i < FIRMS.length; i++) turf.push({ firm: i, order: orderFrom(world.firmPos(i)), claimed: [], w: 1 });
}
function claim(c, b, firm) {
  world.assign(b, firm);
  b.cl = c;
  c.claimed.push(b);
}
function unclaim(c) {
  const b = c.claimed.pop();
  b.cl = null;
  world.assign(b, -1);
}
/** Move a territory one building toward its target size. Returns true if it changed. */
function stepTurf(c, firm, target) {
  if (c.claimed.length < target) {
    for (const b of c.order) {
      if (b.owner < 0) return claim(c, b, firm), true;
      // running into another of your own businesses links the two
      if (!firm && !c.hub && b.cl && b.cl !== c && !b.cl.hub && b.cl.links && !c.links.has(b.cl)) {
        c.links.add(b.cl);
        b.cl.links.add(c);
        linked(c, b.cl);
      }
    }
  } else if (c.claimed.length > Math.max(target, firm ? 0 : 1)) return unclaim(c), true;
  return false;
}
let turfT = 0;
function spread(dt) {
  turfT += dt;
  if (turfT < 0.05) return;
  turfT = 0;
  const alive = (i) => !R || R.alive[i];
  for (let i = 1; i < FIRMS.length; i++) {
    const mine = turf.filter((c) => c.firm === i);
    const W = mine.reduce((s, c) => s + c.w, 0);
    for (const c of mine) stepTurf(c, i, alive(i) ? Math.min(MAX_CLUSTER, Math.round((rivals[i] * UNIT * c.w) / W)) : 0);
  }
  if (!R) return;
  // your cash is territory too: it sits around your headquarters
  stepTurf(R.hub, 0, clamp(Math.round((R.cash / R.stake) * UNIT), 1, MAX_CLUSTER));
  if (!R.over) for (const x of R.biz) stepTurf(x, 0, sizeOf(x));
}
const sizeOf = (x) => clamp(Math.round((x.value / R.stake) * UNIT), 1, MAX_CLUSTER);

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
  const el = document.createElement('button');
  el.className = 'lbl sector';
  el.onclick = () => R && openSheet({ type: 'market' });
  labelsEl.appendChild(el);
  return el;
});
function relabel() {
  SECTORS.forEach((s, i) => {
    const p = R ? R.pace[i] : 1;
    sectorLabels[i].innerHTML = `${ZI[i]} <b>${world.sectorName(i)}</b> ${tierTag(DIST_TIER[i])}${p > 1 ? `<em class="pos">${ic('fire')}</em>` : p < 1 ? `<em class="cold">${ic('ice')}</em>` : ''}`;
  });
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
  while (feed.children.length > 2) feed.firstChild.remove();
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
  $('cityTitle').textContent = CITIES[store.city].name;
  $('cityTitle').classList.toggle('long', CITIES[store.city].name.length > 9);
  $('cityName').textContent = CITIES[store.city].name;
  const broke = store.balance < STAKES[0];
  $('startBtn').disabled = broke;
  $('refill').classList.toggle('hidden', !broke);
  $('startStake').textContent = `$${store.stake}`;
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
  R = { stake, proof, roll, cash: stake * RTP, biz: [], sold: [], k: 0, t: 0, history: [], frac: 0.5, pace: SECTORS.map(() => 1), paceAt: 0, over: false, ending: false, hinted: false, alive: FIRMS.map(() => true), huntAt: FIRST_HUNT, huntFrom: 0, bid: null, reason: '' };
  R.hub = { hub: true, order: orderFrom(world.firmPos(0)), claimed: [], links: new Set() };
  shown = netWorth();
  state = 'round';
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  for (const id of ['hud', 'board', 'dock']) $(id).classList.remove('hidden');
  $('breakLabel').textContent = `Stake ${fmt0(stake)}`;
  world.setValue(0, RTP);
  world.focusHQ();


}

const top = (b) => world.buildingTop(b, new THREE.Vector3());
const paceOf = (b) => (zoneOf(b) < 5 ? R.pace[zoneOf(b)] : 1);
const speedOf = (x) => paceOf(x.b) * (1 + 0.5 * Math.min(2, x.links.size));
const gap = (x) => (3.2 + Math.random() * 0.6) / speedOf(x);

function newBiz(b, d, tier, amount, T) {
  const x = { b, d, tier, T, cost: amount, value: amount, q: 0, k: R.k++, next: 0, hist: [], last: 1, banked: 0, claimed: [], order: orderFrom(b), links: new Set() };
  x.next = R.t + 2.2;
  x.chip = chip(`office t-${TIERS[tier].key}`, () => openSheet({ type: 'biz', x }));
  R.biz.push(x);
  return x;
}

/** Start a business in a free building with part of your cash. */
function plant(b, amount) {
  if (!R || R.over || R.ending || !b || b.owner >= 0) return;
  amount = Math.min(amount, R.cash);
  if (amount < minBuy()) return;
  R.cash -= amount;
  const x = newBiz(b, bizOf(b), tierOf(b), amount, profOf(b));
  claim(x, b, 0);
  world.arc(world.firmPos(0), top(b), FIRMS[0].color);
  floater(top(b), '−' + fmt(amount), 'neg');
  openSheet({ type: 'biz', x });
  return x;
}
/** Start one near the middle of a district (the Start panel's one-tap way in). */
function plantIn(z) {
  const c = world.padLabel(z, v3);
  let free = world.all().filter((b) => b.owner < 0 && world.info(b).sector === z);
  if (!free.length) {
    // rivals hold the whole district: push one of them off a building
    const held = world.all().filter((b) => b.owner > 0 && b.cl && world.info(b).sector === z);
    if (!held.length) return toast('District is full', '');
    const b = pick(held);
    b.cl.claimed.splice(b.cl.claimed.indexOf(b), 1);
    b.cl = null;
    world.assign(b, -1);
    free = [b];
  }
  // next to a business you already have there if possible, so they join up
  const near = R.biz.find((x) => zoneOf(x.b) === z);
  const p = near ? near.claimed[near.claimed.length - 1] : { x: c.x, z: c.z };
  free.sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - ((b.x - p.x) ** 2 + (b.z - p.z) ** 2));
  const b = free[Math.min(free.length - 1, near ? 3 : (Math.random() * 12) | 0)];
  const x = plant(b, R.cash * R.frac);
  if (x) world.focusOn(top(b));
}

function linked(a, b) {
  world.arc(top(a.b), top(b.b), 0xffd54a);
  toast(`{i:partner} <b>${a.d.name}</b> + <b>${b.d.name}</b> joined: 50% faster`, 'you');
}

function release(x) {
  while (x.claimed.length) unclaim(x);
  for (const o of x.links) o.links.delete(x);
  x.chip.remove();
  R.biz.splice(R.biz.indexOf(x), 1);
  R.sold.push(x);
  if (sheet && sheet.x === x && !R.over) openSheet({ type: R.biz.length ? 'portfolio' : 'market' });
}

function sell(x, quiet) {
  if (!R || R.over || !R.biz.includes(x)) return;
  const v = x.value;
  R.cash += v;
  x.soldFor = v;
  if (!quiet) {
    floater(top(x.b), '+' + fmt(v), 'pos');
    world.arc(top(x.b), world.firmPos(0), 0xffd54a);
  }
  release(x);
}

function doReport(x) {
  const T = x.T;
  const before = x.value;
  const base = Math.min(x.cost, before);
  const room = CAP * R.stake - (netWorth() - before);
  const after_ = report(R.roll(x.k, x.q++), T, before, x.cost, room);
  const d = after_ - before;
  const f = 1 + d / base;
  x.hist.push(f);
  x.last = f;
  x.next = R.t + gap(x);
  const pos = top(x.b);
  if (d >= base * (T.boom[0] - 1) - 1e-9) {
    // a breakout: the gain is paid straight into cash, where nothing can take it back
    R.cash += d;
    x.banked += d;
    floater(pos, '+' + fmt(d), 'gold');
    world.burst(pos, [0xffd54a, 0xffb81f, 0xffffff], 60, { speed: 8, up: 10, size: 0.2, life: 2 });
    world.arc(pos, world.firmPos(0), 0xffd54a);
    world.shake(0.5);
    toast(`{i:gem} <b>${x.d.name}</b> breakout!`, 'gold', d);
    return;
  }
  x.value = after_;
  floater(pos, (d >= 0 ? '+' : '−') + fmt(Math.abs(d)), d >= 0 ? 'pos' : 'neg');
  world.burst(pos, d >= 0 ? 0x0fae7c : 0xef4b5f, 8);
  if (x.value < R.stake * 0.004) {
    // nothing left worth running: close it and return the last few cents
    toast(`{i:down} <b>${x.d.name}</b> closed`, 'neg', x.value + x.banked - x.cost);
    sell(x, true);
  }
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
  if (by > 0) {
    // the winner inherits the territory
    const W = turf.filter((c) => c.firm === by).reduce((s, c) => s + c.w, 0);
    for (const c of turf.filter((c) => c.firm === i)) {
      c.firm = by;
      c.w = (W * rivals[i]) / Math.max(0.01, rivals[by] - rivals[i]);
      c.claimed.forEach((b) => world.assign(b, by));
    }
  }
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
    toast(`{i:warn} <b>${FIRMS[pred].name}</b> is coming for you!`, 'neg');
    return;
  }
  if (A.length === 1) {
    eliminate(prey, -1);
    toast(`{i:crown} Last firm standing!`, 'pos');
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
    toast(`{i:shield} Escaped! <b>${FIRMS[pred].name}</b> turns on ${FIRMS[prey].name}`, 'pos');
    return nextHunt(3);
  }
  R.buyer = pred;
  world.arc(world.firmPos(pred), world.firmPos(0), FIRMS[pred].color);
  endRound('bought');
}

/** Buy a rival outright. Its territory becomes a Growth business of yours and it is out of the race. */
function takeover(i) {
  if (!R || R.over || R.ending || !R.alive[i]) return;
  const p = cents(rivals[i] * R.stake);
  if (p > R.cash) return;
  const theirs = turf.filter((c) => c.firm === i);
  const main = theirs[0];
  const seed = main.claimed[0] || main.order.find((b) => b.owner < 0);
  R.cash -= p;
  eliminate(i, -1);
  const x = newBiz(seed, { name: FIRMS[i].name, icon: 'rivals', kind: 'Rival firm you took over', place: world.info(seed).place }, 1, p, companyTier(ARCH[3]));
  x.order = main.order;
  for (const c of theirs) {
    for (const b of c.claimed) claim(x, b, 0);
    c.claimed = [];
  }
  if (!x.claimed.length) claim(x, seed, 0);
  turf = turf.filter((c) => c.firm !== i);
  world.arc(world.firmPos(0), top(seed), FIRMS[0].color);
  world.shake(0.4);
  toast(`{i:crown} You took over <b>${FIRMS[i].name}</b>`, 'you', -p);
  if (!R.bid) nextHunt(Math.max(R.huntAt - R.t, 8));
  openSheet({ type: 'biz', x });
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
  for (const x of [...R.biz]) if (R.t >= x.next) doReport(x);
  if (!R.biz.length && R.cash < minBuy()) return endRound('broke');
  if (!aliveRivals().length) return endRound('won');
  if (R.bid) {
    if (R.t >= R.bid.until) resolveBid();
  } else if (R.t >= R.huntAt) hunt();
  if (R.t >= R.paceAt) {
    // one district heats up and one goes quiet; this only changes how often results come in
    R.paceAt = R.t + 18;
    const z = SECTORS.map((_, i) => i).sort(() => Math.random() - 0.5);
    R.pace = SECTORS.map((_, i) => (i === z[0] ? 1.5 : i === z[1] ? 0.7 : 1));
    relabel();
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
  const who = reason === 'broke' ? 'Out of capital' : reason === 'won' ? 'Last firm standing!' : `${FIRMS[R.buyer].name} buys you out`;
  card(`<div class="card offer ${v >= R.stake ? '' : 'rescue'}"><div class="who">${who}</div><div class="amt">${fmt(v)}</div>${multLine(v)}<div class="off-btns"><button class="cta gold" id="collect">Collect ${fmt(v)}</button></div></div>`);
  $('collect').onclick = finish;
}

function askCashOut() {
  if (!R || R.over || R.ending) return;
  const v = cents(netWorth());

  card(`<div class="card offer"><div class="who">Cash out now?</div><div class="amt" id="liveAmt">${fmt(v)}</div><div id="liveMult">${multLine(v)}</div><div class="off-btns"><button class="cta gold" id="collect">Cash out</button><button class="cta hold" id="keep">Keep playing</button></div></div>`);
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
  const back = (x) => (x.soldFor + x.banked) / x.cost;
  const deals = [...R.sold].sort((a, b) => back(b) - back(a));
  const best = deals.length ? `Best: ${deals[0].d.name} ×${back(deals[0]).toFixed(2)}${deals.length > 1 ? ` · worst: ${deals[deals.length - 1].d.name} ×${back(deals[deals.length - 1]).toFixed(2)}` : ''}` : 'You made no deals this round.';
  $('resLine').innerHTML = `${fmt0(stake)} stake → <b>${fmt(paid)}</b> paid out<br><span class="res-best">${best}</span>`;
  const rolls = [...R.sold].sort((a, b) => a.k - b.k).map((x) => `Deal ${x.k + 1} · ${x.d.name} (${TIERS[x.tier].name}): ${x.hist.map((f) => '×' + f.toFixed(3)).join(', ') || 'sold before its first result'}`);
  $('resProof').innerHTML = `Commit (shown before the round): ${proof.commit}<br>Seed: ${proof.seed}<br>Client seed: ${proof.client} · Round: ${proof.nonce}<br>SHA-256("seed:client:round") = ${proof.hash.slice(0, 16)}… fixes the roll for every deal and report.<br>${rolls.join('<br>')}`;
  after(m > 1 ? 1.4 : 0.5, () => $('result').classList.remove('hidden'));
}

function backToLobby() {
  world.mark(null);
  for (const id of ['result', 'hud', 'board', 'actions', 'dock', 'sheet']) $(id).classList.add('hidden');
  $('feed').innerHTML = '';
  labelsEl.querySelectorAll('.lbl.office').forEach((el) => el.remove());
  $('lobby').classList.remove('hidden');
  timers = [];
  R = null;
  sheet = null;
  state = 'lobby';
  newCity();
}

/** Draw another city and deal it afresh (between rounds only). */
function newCity() {
  if (R) return;
  drawCity();
  save();
  world.setCity(store.city);
  world.reset();
  dealRivals();
  FIRMS.forEach((_, i) => i && world.setValue(i, rivals[i]));
  setupTurf();
  relabel();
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
  world.mark(s.b || (s.x && s.x.b) || null);
  if (s.x && s.focus) world.focusOn(top(s.x.b));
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
  if (hit && hit.b) {
    const b = hit.b;
    if (b.owner === 0 && b.cl) return openSheet(b.cl.hub ? { type: 'portfolio' } : { type: 'biz', x: b.cl });
    if (b.owner > 0) return R.alive[b.owner] ? openSheet({ type: 'rival', i: b.owner }) : closeSheet();
    return openSheet({ type: 'site', b });
  }
  if (hit && hit.firm === 0) return openSheet({ type: 'portfolio' });
  if (hit && hit.firm > 0) return R.alive[hit.firm] ? openSheet({ type: 'rival', i: hit.firm }) : closeSheet();
  closeSheet();
}

const head = (icon, title, sub) => `<div class="sh-head"><div class="sh-hm"><div class="sh-title">${ic(icon)} ${title}</div><div class="sh-sub">${sub}</div></div><button class="icon-btn" data-act="close" aria-label="Close">${ic('x')}</button></div>`;
const stats = (list) => `<div class="sh-stats">${list.map(([k, v, c]) => `<div><span>${k}</span><span class="b ${c || ''}">${v}</span></div>`).join('')}</div>`;
const dot = (i) => `<span class="dot" style="background:${hex(FIRMS[i].color)}"></span>`;
const gain = (x) => (x.value >= x.cost ? 'pos' : 'neg');
const FRACS = [[0.25, 'Quarter'], [0.5, 'Half'], [1, 'All in']];

const VIEWS = {
  market() {
    const amt = R.cash * R.frac;
    const no = amt < minBuy();
    const pickAmt = `<div class="seg">${FRACS.map(([f, l]) => `<button class="${R.frac === f ? 'on' : ''}" data-act="frac" data-i="${f}">${l}<i>${fmt(R.cash * f)}</i></button>`).join('')}</div>`;
    const rows = SECTORS.map((_, z) => z)
      .sort((a, b) => DIST_TIER[a] - DIST_TIER[b])
      .map((z) => `<div class="row2"><div class="r-m"><div class="r-t">${ZI[z]} ${world.sectorName(z)}</div><div class="r-s">${tierTag(DIST_TIER[z])}${R.pace[z] > 1 ? ` <span class="pos">${ic('fire')} Booming</span>` : R.pace[z] < 1 ? ` <span class="cold">${ic('ice')} Quiet</span>` : ''}</div></div><button class="mini" data-act="plantin" data-i="${z}" ${no ? 'disabled' : ''}>Buy <i>${fmt(amt)}</i></button></div>`)
      .join('');
    const r = smallestRival();
    const rp = r ? cents(rivals[r] * R.stake) : 0;
    const rival = r ? `<div class="row2" data-act="rival" data-i="${r}"><div class="r-m"><div class="r-t">${dot(r)} ${FIRMS[r].name}</div><div class="r-s">${tierTag(1)} Smallest rival</div></div><button class="mini red" data-act="takeover" data-i="${r}" ${rp > R.cash ? 'disabled' : ''}>Take over <i>${fmt(rp)}</i></button></div>` : '';
    return head('expand', 'Buy in', `${fmt(R.cash)} cash`) + pickAmt + rows + rival;
  },
  portfolio() {
    const rows = R.biz
      .map((x, i) => `<div class="row2" data-act="mine" data-i="${i}"><div class="r-m"><div class="r-t">${ic(x.d.icon)} ${x.d.name}</div><div class="r-s">${tierTag(x.tier)} ${x.claimed.length} building${x.claimed.length > 1 ? 's' : ''}${x.links.size ? ` · ${ic('partner')} joined` : ''}</div></div><span class="r-v ${gain(x)}">${fmt(x.value)}</span><button class="mini" data-act="sell" data-i="${i}">Sell</button></div>`)
      .join('');
    const inv = R.biz.reduce((s, x) => s + x.value, 0);
    return head('portfolio', 'Your businesses', `${fmt(inv)} invested · ${fmt(R.cash)} cash`) + (rows || `<div class="sh-empty">${ic('building')} Nothing yet</div>`);
  },
  biz() {
    const x = sheet.x;
    return (
      head(x.d.icon, x.d.name, `${x.d.kind} · ${x.d.place}`) +
      stats([['Worth now', fmt(x.value), gain(x)], ['You put in', fmt(x.cost)], x.banked ? ['Banked', fmt(x.banked), 'gold'] : ['Territory', `${x.claimed.length} building${x.claimed.length > 1 ? 's' : ''}`]]) +
      `<div class="hist">${tierTag(x.tier)}${x.links.size ? `<span class="link-b">${ic('partner')} Joined · ×${(1 + 0.5 * Math.min(2, x.links.size)).toFixed(1)} speed</span>` : ''}${x.hist.slice(-5).map((f) => `<span class="${f >= x.T.boom[0] - 1e-6 ? 'gold' : f >= 1 ? 'pos' : 'neg'}">${f >= 1 ? '+' : '−'}${Math.abs(Math.round((f - 1) * 100))}%</span>`).join('')}</div>` +
      `<button class="act dark" data-act="sellthis"><span class="a-l">Sell for ${fmt(x.value)}</span><span class="a-c ${gain(x)}">${x.value >= x.cost ? '+' : '−'}${fmt(Math.abs(x.value - x.cost))}</span></button>` +
      oddsChips(x.T)
    );
  },
  site() {
    const b = sheet.b;
    const d = bizOf(b);
    const t = tierOf(b);
    const tooLittle = R.cash < minBuy();
    return (
      head(d.icon, d.name, `${d.kind} · ${d.place}`) +
      stats([['Risk here', tierTag(t)], ['Pace', paceOf(b) > 1 ? 'Booming' : paceOf(b) < 1 ? 'Quiet' : 'Normal'], ['Your cash', fmt(R.cash)]]) +
      oddsChips(profOf(b)) +
      `<div class="sh-sec">Buy in with</div><div class="grid2 g3">${FRACS.map(([f, l]) => `<button class="act tile" data-act="plant" data-i="${f}" ${tooLittle ? 'disabled' : ''}><span class="a-l">${l}</span><span class="a-c">${fmt(R.cash * f)}</span></button>`).join('')}</div>` +
      (tooLittle ? `<div class="sh-empty">No spare cash</div>` : '')
    );
  },
  rival() {
    const i = sheet.i;
    const p = cents(rivals[i] * R.stake);
    const nw = netWorth();
    const big = p > nw;
    return (
      head('rivals', FIRMS[i].name, big ? 'Bigger than you' : 'Smaller than you') +
      stats([['Worth', fmt(p)], ['You', fmt(nw), big ? 'neg' : 'pos'], ['Your cash', fmt(R.cash)]]) +
      `<button class="act red" data-act="takeover" data-i="${i}" ${p > R.cash ? 'disabled' : ''}><span class="a-l">Take over ${FIRMS[i].name}</span><span class="a-c">${p > R.cash ? `Need ${fmt(p - R.cash)} more cash` : fmt(p)}</span></button>`

    );
  },
};

function renderSheet() {
  if (!sheet || !R) return;
  if (sheet.type === 'rival' && !R.alive[sheet.i]) return closeSheet();
  if (sheet.type === 'biz' && !R.biz.includes(sheet.x)) return closeSheet();
  if (sheet.type === 'site' && sheet.b.owner >= 0) return closeSheet();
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
  else if (act === 'frac') R.frac = i;
  else if (act === 'plantin') plantIn(i);
  else if (act === 'plant') plant(sheet.b, R.cash * i);
  else if (act === 'mine') R.biz[i] && openSheet({ type: 'biz', x: R.biz[i], focus: true });
  else if (act === 'sell') R.biz[i] && sell(R.biz[i]);
  else if (act === 'sellthis') sell(sheet.x);
  else if (act === 'rival') openSheet({ type: 'rival', i });
  else if (act === 'takeover') takeover(i);
  renderSheet();
};

// ---------- rival firms (simulated) ----------
let botT = 0;
function ambient(dt) {
  botT -= dt;
  if (botT > 0) return;
  botT = 0.35 + Math.random() * 0.8;
  const live = R ? aliveRivals() : [1, 2, 3, 4, 5];
  if (!live.length) return;
  const i = pick(live);
  if (!Number.isFinite(rivals[i])) rivals[i] = 1;
  rivals[i] = R && !R.ending ? clamp(rivals[i] * Math.exp(0.09 * (Math.random() * 2 - 1) + 0.022), 0.15, CAP) : rivals[i] * Math.exp(0.03 * (Math.random() * 2 - 1));
  world.setValue(i, rivals[i]);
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
  if (R.ending || !prey) text = R.reason === 'won' ? 'Last firm standing!' : 'Round over';
  else if (R.bid) {
    cls = 'hot';
    text = `${ic('warn')} <b>${FIRMS[R.bid.pred].name}</b> buys you out in ${left}s! Outgrow ${FIRMS[prey].name} · ${fmt(rivals[prey] * R.stake)}`;
  } else if (nw / R.stake < rivals[prey]) {
    cls = 'warn';
    text = `${ic('warn')} You're smallest! ${left}s to outgrow <b>${FIRMS[prey].name}</b> · ${fmt(rivals[prey] * R.stake)}`;
  } else text = `Takeover in ${left}s · smallest: <b>${FIRMS[prey].name}</b> ${fmt(rivals[prey] * R.stake)}`;
  el.className = 'threat-strip ' + cls;
  if (el.dataset.t !== text) $('threatText').innerHTML = el.dataset.t = text;
  $('huntBar').style.width = (R.ending ? 0 : clamp((R.huntAt - R.t) / Math.max(0.1, R.huntAt - R.huntFrom), 0, 1) * 100).toFixed(1) + '%';
}

let hudT = 0;
/** One short line of guidance at the edge of the screen, only when it is needed. */
function renderHint() {
  let h = '';
  const b = hover && hover.b;
  if (R && !R.over && !R.ending && !$('actions').firstChild) {
    if (b && b.owner < 0) h = `Tap to buy in ${tierTag(tierOf(b))} ${oddsMini(profOf(b))}`;
    else if (b && b.owner === 0 && b.cl && !b.cl.hub) h = `${b.cl.d.name} · ${fmt(b.cl.value)}`;
    else if (b && b.owner > 0 && R.alive[b.owner]) h = `${FIRMS[b.owner].name} · ${fmt(rivals[b.owner] * R.stake)}`;
    else if (R.t < 2.2 && !R.k && !sheet) h = 'Tap any building to buy in';
  }
  const el = $('hint');
  if (h && el.dataset.h !== h) el.innerHTML = el.dataset.h = h;
  el.classList.toggle('show', !!h);
}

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
  $('income').textContent = R.biz.length ? `cash · ${R.biz.length} business${R.biz.length > 1 ? 'es' : ''} spreading` : 'cash to invest';
  renderThreat(nw);
  renderHint();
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
  for (const x of R.biz) {
    const h = `${fmt(x.value)}${ic(x.last >= 1 ? 'up' : 'down')}`;
    if (x.chipHtml !== h) x.chip.innerHTML = x.chipHtml = h;
    x.chip.classList.toggle('down', x.value < x.cost);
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
  spread(dt);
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
  if (R) for (const x of R.biz) place(x.chip, world.buildingTop(x.b, v3));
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
  '<tr><th>Typical company</th><th>Breakout</th><th>Up</th><th>Down</th></tr>' +
  [0, 4, 3, 2, 1, 5].map((z) => { const T = companyTier(ARCH[z]); return `<tr><td><b>${['Tech', 'Industry', 'Health', 'Retail', 'Finance', 'Suburbs'][z]}</b><br>${tierTag(ARCH[z].band)}</td><td><b>${Math.round(T.pBoom * 100)}%</b><br>+${pc(T.boom[0])}–${pc(T.boom[1])}%</td><td><b>${Math.round(T.pUp * 100)}%</b><br>+${pc(T.up[0])}–${pc(T.up[1])}%</td><td><b>${Math.round(T.pDown * 100)}%</b><br>−${pc(T.down[1])}–${pc(T.down[0])}%</td></tr>`; }).join('');
$('rtp').textContent = `Long-run return to player: ${(RTP * 100).toFixed(0)}%, the same for every company and every way of playing. The ${Math.round((1 - RTP) * 100)}% fee is taken once, at the start; every result after that is an even bet. Net worth is capped at ${CAP}× the stake.`;
$('shuffle').onclick = () => {
  $('shuffle').classList.remove('spin');
  void $('shuffle').offsetWidth;
  $('shuffle').classList.add('spin');
  newCity();
};
$('hqBtn').onclick = () => world.focusHQ();
$('mapBtn').onclick = () => world.overview();
document.querySelectorAll('#dock [data-go]').forEach((b) => (b.onclick = () => (b.dataset.go === 'cashout' ? askCashOut() : sheet && sheet.type === b.dataset.go ? closeSheet() : openSheet({ type: b.dataset.go }))));

hydrate();
setupTurf();
relabel();
world.setValue(0, RTP);
renderLobby();
newCommit();
requestAnimationFrame(frame);

(function intro() {
  const el = $('intro');
  const img = el.querySelector('img');
  const go = () => {
    const a = img.getBoundingClientRect();
    const b = document.querySelector('img.brand').getBoundingClientRect();
    const k = b.height / a.height;
    img.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${k})`;
    el.classList.add('out');
    document.body.classList.remove('booting');
    setTimeout(() => el.remove(), 950);
  };
  const start = () => setTimeout(go, 1500);
  if (img.complete) start();
  else img.onload = img.onerror = start;
})();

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
    tierOf,
    profOf,
    plant,
    plantIn,
    sell,
    takeover,
    rivals,
    tick,
    ambient,
    spread,
    setCity(id) {
      store.city = id;
      (RIVAL_NAMES[id] || []).forEach((n, i) => (FIRMS[i + 1].name = n));
      world.setCity(id);
      setupTurf();
      relabel();
      renderLobby();
    },
  };
