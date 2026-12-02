import * as THREE from 'three';
import { createScene, FIRMS, SECTORS } from './scene.js';
import { CITIES } from './cities.js';
import { TIERS, RTP, drawOutcome, randomSeed, sha256Hex } from './fair.js';

const $ = (id) => document.getElementById(id);
const fmt = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = (x) => '$' + x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const pick = (arr, r = Math.random) => arr[(r() * arr.length) | 0];
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(2 * Math.PI * r());

const STAKES = [10, 25, 50, 100, 250];
const START = 0.3; // your HQ + seed cash are worth 30% of the stake on day one
const EXIT_SECS = 9;
const MAX_OFFICES = 9;
const CLIENTS = ['Acme Robotics', 'Bluebird Health', 'Sunrise Foods', 'Polar Logistics', 'Maple Bank', 'Zephyr Air', 'Lumen Media', 'Coral Hotels'];
const BUYERS = ['Monolith Holdings', 'Apex Global', 'Meridian Partners', 'Titan & Rowe'];

// ---------- content ----------
const GOOD = [
  ['{sector} boom lifts your {place} offices', 'sector'],
  ['{client} signs a major contract with your {place} office', 'sector'],
  ['Your {place} team ships a hit product', 'sector'],
  ['Analysts upgrade your company', 'hq'],
  ['{client} names you its exclusive partner', 'hq'],
  ['Regulators clear your expansion plans', 'hq'],
];
const BAD = [
  // text, button, kind
  ['{rival} is bidding for your {asset}', 'Fight it off', 'rival'],
  ['{rival} is poaching the team at your {asset}', 'Counter-offer', 'rival'],
  ['{rival} is undercutting prices near your {asset}', 'Match them', 'rival'],
  ['{client} is about to pull its contract from your {asset}', 'Renegotiate', 'client'],
  ['An audit is about to freeze your {asset}', 'Call the lawyers', 'audit'],
];
const BAD_DONE = { rival: '{rival} hits your {asset}', client: '{client} walks away from your {asset}', audit: 'Audit freezes your {asset}' };
const FATAL = [
  '{rival} completes a hostile takeover — the board ousts you',
  'Creditors call in every loan at once',
  'Fraud scandal at {client} wipes out your books',
  'A market crash triggers a run on your shares',
];
const RUMOURS = ['Unusual trading in your shares', 'Journalists are camped outside your HQ', 'The board calls an emergency meeting', 'Bankers request a meeting', 'Your name is trending on the financial wires', 'Lawyers are seen entering your HQ'];
const WIRE = [
  '{rival} opens a new {sector} office',
  '{rival} signs {client}',
  '{rival} sells its {sector} stake',
  '{sector} index edges {dir} {n}%',
  '{rival} raises a fresh funding round',
  '{client} is shopping for a new partner',
  'Rumours of a bid for {rival}',
  '{rival} and {rival2} end merger talks',
];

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
const rivals = FIRMS.map((_, i) => (i ? 0.5 + Math.random() * 0.6 : START)); // value as a multiple of the stake
let state = 'lobby';
let R = null; // the running round
let shown = 0; // eased net worth for display
let clock = 0;
let timers = [];
const after = (s, fn) => timers.push({ t: clock + s, fn });

function fill(tpl, ctx = {}) {
  const rival = ctx.rival ?? 1 + ((Math.random() * 5) | 0);
  let rival2 = 1 + ((Math.random() * 5) | 0);
  if (rival2 === rival) rival2 = (rival % 5) + 1;
  const sector = ctx.sector ?? (Math.random() * SECTORS.length) | 0;
  return tpl
    .replace('{rival2}', FIRMS[rival2].name)
    .replace('{rival}', FIRMS[rival].name)
    .replace('{sector}', SECTORS[sector].name)
    .replace('{place}', world.sectorName(sector))
    .replace('{asset}', ctx.asset || 'HQ')
    .replace('{client}', ctx.client || pick(CLIENTS))
    .replace('{dir}', Math.random() < 0.5 ? 'up' : 'down')
    .replace('{n}', (0.4 + Math.random() * 3).toFixed(1));
}

// ---------- map labels (these are the tappable entities) ----------
const labelsEl = $('labels');
const firmLabels = FIRMS.map((f, i) => {
  const el = document.createElement('button');
  el.className = 'lbl firm' + (i ? '' : ' me');
  el.style.background = hex(f.color);
  el.onclick = () => R && openSheet(i ? { type: 'rival', i } : { type: 'hq', tab: 'overview' });
  labelsEl.appendChild(el);
  return el;
});
const sectorLabels = SECTORS.map((s, i) => {
  const el = document.createElement('button');
  el.className = 'lbl sector';
  el.onclick = () => R && openSheet({ type: 'sector', i });
  labelsEl.appendChild(el);
  return el;
});
function relabel() {
  SECTORS.forEach((s, i) => (sectorLabels[i].innerHTML = `${s.icon} <b>${world.sectorName(i)}</b> <span>· ${s.name}</span><i class="heat"></i>`));
}
function seedMarket() {
  for (let k = 0; k < 45; k++) world.addHolding(1 + (k % 5), (Math.random() * SECTORS.length) | 0);
  FIRMS.forEach((_, i) => world.setValue(i, rivals[i]));
}
const v3 = new THREE.Vector3();
const scr = { x: 0, y: 0, visible: true };
function place(el, pos) {
  world.project(pos, scr);
  el.style.transform = `translate(${scr.x.toFixed(1)}px,${scr.y.toFixed(1)}px) translate(-50%,-50%)`;
  el.style.display = scr.visible ? '' : 'none';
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
  if (R && !R.over) R.log.push({ t: R.t, text, cls, amount });
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  const d = amount == null ? '' : `<span class="d ${amount >= 0 ? 'pos' : 'neg'}">${amount >= 0 ? '+' : '−'}${fmt(Math.abs(amount))}</span>`;
  el.innerHTML = `<span class="t"></span>${d}`;
  el.firstChild.textContent = text;
  const feed = $('feed');
  feed.appendChild(el);
  while (feed.children.length > 3) feed.firstChild.remove();
  setTimeout(() => el.classList.add('gone'), 5200);
  setTimeout(() => el.remove(), 5800);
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
  $('cityTag').textContent = `${CITIES[store.city].flag} This round: ${CITIES[store.city].name}`;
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
// Industries
// =====================================================================
// The five sectors form a supply chain: each one is stronger when you also
// own its supplier. Your company's core industry earns the most.
const IND = [
  { product: 'software', office: 'studio', use: 'Launch product', useHint: 'Lifts every office you own' },
  { product: 'power', office: 'plant', use: 'Supply contract', useHint: 'Lifts this plant and the Tech offices it powers' },
  { product: 'medicines', office: 'lab', use: 'Clinical trial', useHint: '55% chance of a breakthrough worth 3× the cost' },
  { product: 'consumer goods', office: 'store', use: 'Flash sale', useHint: 'Turns stock into cash right now' },
  { product: 'financial services', office: 'branch', use: 'Hedge risk', useHint: 'Automatically blocks the next threat' },
];
const SUPPLIER = { 0: 1, 3: 0, 4: 3, 2: 4, 1: 2 }; // customer -> its supplier
const CUSTOMER = { 1: 0, 0: 3, 3: 4, 4: 2, 2: 1 };
const LINK = { 0: 'Energy powers Tech', 3: 'Tech runs Retail', 4: 'Retail feeds Finance', 2: 'Finance funds Biotech', 1: 'Biotech fuels Energy' }; // keyed by customer
const RIVAL_SECTOR = [-1, 0, 4, 3, 2, 1]; // what each rival firm does

// =====================================================================
// Round simulation
// =====================================================================
// The payout multiple is fixed by drawOutcome() before the round starts.
// plan() lays out a growth curve and a list of market shocks that lead to a
// pre-exit net worth near that result; the exit deal (premium / haircut) or the
// crash then lands on it exactly. Player moves shift value between cash and
// assets and push net worth above or below the curve for a while (R.offset).

const netWorth = () => R.cash + R.assets.reduce((s, a) => s + a.value, 0);
const unit = () => Math.max(0.03 * R.stake, 0.07 * netWorth()); // price scale for moves
const hqAsset = () => R.assets[0];
const present = (s) => R.core === s || R.assets.some((a) => a.sector === s && a.kind !== 'property');
/** Industry multiplier of an asset: core business +50%, supplier owned +30%. */
function syn(a) {
  if (a.sector < 0 || a.kind === 'property') return 1;
  return 1 + (a.sector === R.core ? 0.5 : 0) + (present(SUPPLIER[a.sector]) ? 0.3 : 0);
}
const synTags = (s) => [s === R.core ? 'Core +50%' : '', present(SUPPLIER[s]) ? 'Chain +30%' : ''].filter(Boolean).join(' · ');
const yieldOf = (a) => 0.02 * (1 + 0.12 * R.dept.eng) * (1 + 0.1 * (a.lv - 1)) * syn(a);
const payoff = () => 1 + 0.15 * R.dept.sales; // Sales team makes every move pay more
const legalMul = () => Math.pow(0.75, R.dept.legal);
const isSub = (i) => R.assets.some((a) => a.kind === 'sub' && a.firm === i);
const isAlly = (i) => R.allies[i] > R.t;

function plan(M, rnd, S) {
  const bust = M === 0;
  const prem = bust ? 1 : M < 1 ? clamp(Math.exp(-0.18 + 0.1 * gauss(rnd)), 0.68, 1) : clamp(Math.exp(0.1 + 0.16 * gauss(rnd)), 0.78, 1.5);
  const P = bust ? clamp(Math.exp(0.05 + 0.55 * gauss(rnd)), 0.4, 3.2) : M / prem; // pre-exit multiple
  const T = bust ? 45 + rnd() * 80 : 70 + rnd() * 45 + 12 * Math.log10(Math.max(1, M));
  const total = Math.log(P / START);
  let drift = Math.max(0.25, 0.65 * total + 0.15);
  const events = [];
  for (let t = 10 + rnd() * 4; t < T - 6; t += 8 + rnd() * 5) events.push({ t, j: (rnd() < 0.55 ? 1 : -1) * (0.06 + 0.16 * rnd()) });
  if (events.length) {
    // shift the shocks so that drift + shocks add up to the planned total
    const shift = (total - drift - events.reduce((s, e) => s + e.j, 0)) / events.length;
    for (const e of events) e.j = clamp(e.j + shift, -0.4, 0.45);
    for (const e of events) if (Math.abs(e.j) < 0.03) e.j = 0; // too small to be news
  }
  drift = total - events.reduce((s, e) => s + e.j, 0);
  const phase = rnd() * 6.28;
  const curve = (t) => {
    const u = clamp(t / T, 0, 1);
    return drift * Math.pow(u, 0.8) + 0.035 * Math.sin(u * 19 + phase) * Math.sin(Math.PI * u);
  };
  // "Exit buzz": sometimes the end is telegraphed, sometimes it is a surprise; false alarms happen too
  const buzz = [];
  if (rnd() < 0.65) buzz.push({ t0: T - (12 + rnd() * 14), t1: T, peak: 1 });
  if (rnd() < 0.6 && T > 60) {
    const t0 = 15 + rnd() * (T - 50);
    buzz.push({ t0, t1: t0 + 10 + rnd() * 8, peak: 0.35 + rnd() * 0.4, fade: true });
  }
  return { T, P, events, curve, buzz, base0: S * START };
}

async function startRound() {
  if (state !== 'lobby' || !pending || store.balance < store.stake) return;
  state = 'round';
  const stake = store.stake;
  store.balance -= stake;
  store.nonce++;
  save();
  const proof = { seed: pending.seed, commit: pending.commit, client: store.clientSeed, nonce: store.nonce };
  const { tier, rnd } = await drawOutcome(proof.seed, proof.client, proof.nonce);
  world.reset();
  R = {
    stake,
    tier,
    rnd,
    proof,
    t: 0,
    paused: true,
    ...plan(tier.m, rnd, stake),
    jsum: 0,
    offset: 0,
    boosts: [],
    core: -1,
    cash: stake * 0.05,
    assets: [{ id: 'hq', kind: 'hq', name: 'HQ', sector: -1, value: stake * 0.18, lv: 1, trend: 0, prev: stake * 0.18 }],
    dept: { eng: 0, sales: 0, legal: 0 },
    cool: {},
    allies: {},
    hedge: false,
    threat: null,
    income: 0,
    demand: 1,
    buzzLevel: 0,
    heat: SECTORS.map(() => 1),
    heatPhase: SECTORS.map(() => Math.random() * 6.28),
    history: [],
    log: [],
    nextId: 1,
    over: false,
  };
  SECTORS.forEach((_, i) => (R.heat[i] = 1 + 0.55 * Math.sin(R.heatPhase[i])));
  shown = netWorth();
  rivals.forEach((_, i) => i && (rivals[i] = 0.35 + Math.random() * 0.5));
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  $('feed').innerHTML = '';
  world.overview();
  // founding choice: which industry is your company in?
  const el = $('foundList');
  el.innerHTML = '';
  $('foundSub').textContent = `Welcome to ${CITIES[store.city].name}. Your ${fmt0(stake)} buys a headquarters and your first premises. What does your company do?`;
  SECTORS.forEach((sec, i) => {
    const [hw, hc] = heatWord(R.heat[i]);
    const b = document.createElement('button');
    b.className = 'found';
    b.innerHTML = `<span class="f-i">${sec.icon}</span><span class="f-m"><b>${sec.name}</b><span>Sells ${IND[i].product} · based in ${world.sectorName(i)}</span><span class="f-l">${LINK[i]} · ${LINK[CUSTOMER[i]]}</span></span><span class="f-h ${hc}">${hw}</span>`;
    b.onclick = () => found(i);
    el.appendChild(b);
  });
  $('found').classList.remove('hidden');
}

function found(sector) {
  if (!R || R.core >= 0) return;
  R.core = sector;
  $('found').classList.add('hidden');
  const free = world.freeIn(sector);
  const b = free.sort((x, y) => y.h - x.h)[(Math.random() * Math.min(6, free.length)) | 0];
  if (b) {
    world.assign(b, 0);
    addAsset({ kind: 'office', b, sector, name: world.sectorName(sector), value: R.stake * 0.07 });
  } else R.cash += R.stake * 0.07;
  shown = netWorth();
  R.paused = false;
  for (const id of ['hud', 'board', 'dock']) $(id).classList.remove('hidden');
  $('breakLabel').textContent = `Break-even ${fmt0(R.stake)} · ${SECTORS[sector].icon} ${SECTORS[sector].name} company`;
  world.focusHQ();
  toast(`You founded a ${SECTORS[sector].name} company: an HQ and a ${IND[sector].office} in ${world.sectorName(sector)}`, 'you');
  after(3, () => toast(`Tip: ${LINK[sector]} — own your supplier for a +30% chain bonus`, 'you'));
  after(7, () => toast('Tap any building to buy it, or use the menu below', 'you'));
}

// ---------- money movement ----------
function spend(cost, sunk = true) {
  R.cash -= cost;
  if (sunk) R.offset -= cost; // money that left the company (fees, campaigns)
}
/** Value that builds up on an asset over a few seconds (the visible pay-off of a move). */
function boost(amount, secs, asset) {
  amount *= payoff();
  R.boosts.push({ left: amount, rate: amount / secs, asset });
}
/** Change an asset's value now, with a floating number on the map. */
function bump(asset, amount) {
  const applied = Math.max(amount, -asset.value * 0.7);
  asset.value += applied;
  floater(assetPos(asset), (applied >= 0 ? '+' : '−') + fmt(Math.abs(applied)), applied >= 0 ? 'pos' : 'neg');
  return applied;
}
function assetPos(a) {
  return a.kind === 'hq' ? world.firmPos(0) : a.kind === 'sub' ? world.firmPos(a.firm) : world.buildingTop(a.b, new THREE.Vector3());
}
const assetName = (a) => (a.kind === 'hq' ? 'HQ' : a.kind === 'sub' ? a.name : a.kind === 'property' ? `${a.name} property` : `${a.name} ${IND[a.sector].office}`);
const floors = (b) => Math.max(2, Math.round(world.info(b).h * 4));
/** Asking price of a building: bigger and better-located costs more. */
const priceOf = (b) => unit() * (0.5 + 0.2 * Math.min(world.info(b).h, 7)) * (world.info(b).sector < 0 ? 0.7 : 1);

function addAsset(a) {
  Object.assign(a, { id: 'a' + R.nextId++, lv: 1, trend: 0, prev: a.value });
  if (a.b) {
    a.chip = document.createElement('button');
    a.chip.className = 'lbl office';
    a.chip.onclick = () => openSheet({ type: 'asset', id: a.id });
    labelsEl.appendChild(a.chip);
  }
  R.assets.push(a);
  return a;
}
function removeAsset(a, toFirm = -1) {
  R.assets.splice(R.assets.indexOf(a), 1);
  if (a.chip) a.chip.remove();
  if (a.b) {
    world.grow(a.b, 0);
    world.assign(a.b, toFirm);
  }
}

// ---------- player moves ----------
const cooling = (key) => Math.max(0, (R.cool[key] || 0) - R.t);
const roll = (chance) => Math.random() < chance;
const fx = (pos, color = 0xffd54a, n = 14) => world.burst(pos, color, n);

const MOVES = {
  /** Buy a specific free building (tapped on the map, or picked for you in a district). */
  buy(b) {
    const cost = priceOf(b);
    const info = world.info(b);
    if (info.owner >= 0 || cost > R.cash) return;
    spend(cost, false);
    world.assign(b, 0);
    const a = addAsset(info.sector < 0 ? { kind: 'property', b, sector: -1, name: info.place, value: cost } : { kind: 'office', b, sector: info.sector, name: info.place, value: cost });
    boost(cost * 0.3 * syn(a), 6, a);
    const pos = assetPos(a);
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => fx(pos));
    toast(a.kind === 'property' ? `Bought property in ${a.name}` : `Opened a ${IND[a.sector].office} in ${a.name}`, 'you');
    openSheet({ type: 'asset', id: a.id });
  },
  openOffice(sector) {
    const free = world.freeIn(sector).filter((b) => priceOf(b) <= R.cash);
    if (free.length) MOVES.buy(pick(free));
  },
  blitz(sector) {
    const cost = unit() * 0.5;
    const mine = R.assets.filter((a) => a.sector === sector && a.b);
    spend(cost);
    mine.forEach((a) => boost((cost * 1.6) / mine.length, 8, a));
    R.cool['blitz' + sector] = R.t + 16;
    world.burst(world.padPos(sector), [0xff4f9a, 0xffd54a, 0x4f6bff], 26, { up: 9 });
    toast(`Marketing blitz in ${world.sectorName(sector)}`, 'you', -cost);
  },
  upgrade(a) {
    const cost = Math.max(0.03 * R.stake, a.value * 0.5);
    spend(cost, false);
    a.value += cost;
    a.lv++;
    boost(cost * 0.35, 6, a);
    world.grow(a.b, 1 + 0.28 * (a.lv - 1));
    fx(assetPos(a));
    toast(`${assetName(a)} upgraded to level ${a.lv}`, 'you');
  },
  sell(a) {
    const got = a.value * 0.92;
    R.cash += got;
    R.offset -= a.value * 0.08;
    toast(a.kind === 'sub' ? `Spun off ${a.name}` : `Sold your ${assetName(a)}`, 'you', got);
    removeAsset(a);
    if (sheet && sheet.type === 'asset') openSheet({ type: 'portfolio' });
  },
  /** Each kind of asset has its own special move. */
  use(a) {
    const cost = unit() * 0.4;
    R.cool['use' + a.id] = R.t + 20;
    const pos = assetPos(a);
    if (a.kind === 'sub') {
      const got = a.value * 0.15;
      a.value -= got;
      R.cash += got;
      return toast(`${a.name} paid you a dividend`, 'pos', got);
    }
    if (a.kind === 'property' || a.sector === 3) {
      spend(cost);
      R.cash += cost * 1.4;
      R.offset += cost * 1.4;
      fx(pos, 0x12b886, 18);
      return toast(a.kind === 'property' ? `Leased out your ${assetName(a)}` : `Flash sale at your ${assetName(a)}`, 'pos', cost * 0.4);
    }
    spend(cost);
    if (a.sector === 0) {
      const offs = R.assets.filter((x) => x.b);
      offs.forEach((x) => boost((cost * 1.6) / offs.length, 8, x));
      fx(pos, 0x4f6bff, 22);
      toast(`Product launch from your ${assetName(a)}`, 'you', -cost);
    } else if (a.sector === 1) {
      const fed = R.assets.filter((x) => x.sector === CUSTOMER[1]);
      boost(cost * (fed.length ? 0.8 : 1.4), 8, a);
      fed.forEach((x) => {
        boost(cost / fed.length, 8, x);
        world.arc(pos, assetPos(x), 0xffb300);
      });
      toast(fed.length ? 'Supply contract: your plant now powers your Tech offices' : 'Supply contract signed', 'you', -cost);
    } else if (a.sector === 2) {
      if (roll(0.55)) {
        boost(cost * 3, 6, a);
        fx(pos, 0x12b886, 30);
        toast(`Breakthrough at your ${assetName(a)}!`, 'pos');
      } else toast(`Trial failed at your ${assetName(a)}`, 'neg', -cost);
    } else {
      R.hedge = true;
      toast('Hedge in place: the next threat is covered', 'you', -cost);
    }
  },
  hire(dept) {
    const cost = unit() * 0.8 * (1 + 0.3 * R.dept[dept]);
    spend(cost);
    R.dept[dept]++;
    boost(cost * 1.4, 10, hqAsset());
    fx(world.firmPos(0), 0x4f6bff, 16);
    toast({ eng: 'Engineers hired — income +12%', sales: 'Sales team hired — every move pays 15% more', legal: 'Lawyers hired — defending costs 25% less' }[dept], 'you', -cost);
  },
  raise(share) {
    const nw = netWorth();
    const got = nw * share;
    const assets = nw - R.cash;
    if (assets <= 0) return;
    // new investors: cash comes in, existing holdings are diluted
    R.assets.forEach((a) => (a.value *= 1 - (got * 0.85) / assets));
    R.cash += got;
    R.offset += got * 0.15;
    R.cool.raise = R.t + (share > 0.3 ? 40 : 25);
    world.burst(world.firmPos(0), [0x12b886, 0xffd54a], 30, { up: 10 });
    toast('Funding round closed — cash in, holdings diluted', 'you', got);
  },
  pivot(sector) {
    const cost = unit() * 1.5;
    spend(cost);
    R.core = sector;
    R.cool.pivot = R.t + 40;
    boost(cost * 1.3, 10, hqAsset());
    $('breakLabel').textContent = `Break-even ${fmt0(R.stake)} · ${SECTORS[sector].icon} ${SECTORS[sector].name} company`;
    toast(`Pivoted: you are now a ${SECTORS[sector].name} company`, 'you', -cost);
    openSheet({ type: 'hq', tab: 'strategy' });
  },
  trade(i) {
    const cost = unit() * 0.5;
    const rs = RIVAL_SECTOR[i];
    const linked = SUPPLIER[R.core] === rs || CUSTOMER[R.core] === rs;
    spend(cost);
    R.cool['trade' + i] = R.t + 15;
    boost(cost * (linked ? 2.2 : 1.35), 8, hqAsset());
    world.arc(world.firmPos(0), world.firmPos(i), 0x12b886, () => R && !R.over && world.arc(world.firmPos(i), world.firmPos(0), 0xffd54a));
    toast(linked ? `Trade deal with ${FIRMS[i].name} — a natural fit for your supply chain` : `Trade deal with ${FIRMS[i].name}`, 'you', -cost);
  },
  poach(i) {
    const cost = unit() * 0.6;
    spend(cost);
    R.cool['poach' + i] = R.t + 12;
    world.arc(world.firmPos(0), world.firmPos(i), FIRMS[0].color, () => {
      if (!R || R.over) return;
      if (roll(0.7)) {
        boost(cost * 1.9, 8, hqAsset());
        rivals[i] *= 0.9;
        world.arc(world.firmPos(i), world.firmPos(0), 0x12b886);
        toast(`Poached ${FIRMS[i].name}'s best people`, 'pos');
      } else toast(`${FIRMS[i].name} talked its team into staying`, 'neg', -cost);
    });
  },
  /** Hostile bid for one rival-owned building (a tapped one, or any of theirs). */
  bid(i, target) {
    const b = target || world.rivalBuilding(i);
    if (!b) return;
    const cost = target ? priceOf(b) * 1.3 : unit() * 1.2;
    R.cool['bid' + i] = R.t + 14;
    spend(cost); // held in escrow until the bid resolves
    const pos = world.buildingTop(b, new THREE.Vector3());
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => {
      if (!R || R.over) return;
      const info = world.info(b);
      if (roll(0.5) && info.owner === i) {
        world.assign(b, 0);
        const a = addAsset(info.sector < 0 ? { kind: 'property', b, sector: -1, name: info.place, value: cost } : { kind: 'office', b, sector: info.sector, name: info.place, value: cost });
        R.offset += cost * 1.5;
        bump(a, cost * 0.5);
        rivals[i] *= 0.9;
        fx(pos, 0xffd54a, 20);
        toast(`Hostile bid won — ${FIRMS[i].name}'s ${info.place} building is yours`, 'pos');
      } else {
        R.cash += cost * 0.6;
        R.offset += cost * 0.6;
        fx(pos, 0xff5263, 12);
        toast(`${FIRMS[i].name} fought off your bid`, 'neg', -cost * 0.4);
      }
    });
    closeSheet();
  },
  partner(i) {
    const cost = unit() * 0.5;
    spend(cost);
    R.allies[i] = R.t + 45;
    boost(cost * 1.3, 8, hqAsset());
    world.arc(world.firmPos(0), world.firmPos(i), 0x12b886);
    toast(`Partnership with ${FIRMS[i].name} — they won't move against you for a while`, 'you', -cost);
  },
  /** Take a rival over entirely: friendly merger (needs a partnership) or hostile takeover. */
  acquire(i, hostile) {
    const cost = unit() * (hostile ? 2.2 : 3);
    spend(cost);
    R.cool['acq' + i] = R.t + 25;
    world.arc(world.firmPos(0), world.firmPos(i), hostile ? 0xff5263 : 0x12b886, () => {
      if (!R || R.over) return;
      if (roll(hostile ? 0.35 : 0.8)) {
        const a = addAsset({ kind: 'sub', firm: i, sector: RIVAL_SECTOR[i], name: FIRMS[i].name, value: cost });
        R.offset += cost * (hostile ? 1.9 : 1.45);
        bump(a, cost * (hostile ? 0.9 : 0.45));
        delete R.allies[i];
        world.burst(world.firmPos(i), [0xffd54a, 0x4f6bff], 40, { up: 11 });
        toast(`${hostile ? 'Hostile takeover' : 'Merger'} complete — ${FIRMS[i].name} is now your subsidiary`, 'pos');
      } else {
        const back = hostile ? 0.5 : 0.8;
        R.cash += cost * back;
        R.offset += cost * back;
        toast(hostile ? `${FIRMS[i].name}'s board rejected your takeover` : `Merger talks with ${FIRMS[i].name} fell through`, 'neg', -cost * (1 - back));
      }
    });
  },
  defend() {
    const th = R.threat;
    if (!th || th.defended || th.cost > R.cash) return;
    spend(th.cost);
    th.defended = true;
    world.burst(assetPos(th.asset), 0x4f6bff, 16, { up: 7 });
    renderThreat();
  },
};

// =====================================================================
// Sheets: every screen of the bottom menu
// =====================================================================
let sheet = null;
let sheetM = null; // model of what is on screen
const heatWord = (h) => (h > 1.25 ? ['▲ Hot', 'pos'] : h < 0.8 ? ['▼ Cooling', 'neg'] : ['● Steady', '']);

function openSheet(s) {
  if (!R || R.over || R.paused) return;
  sheet = s;
  let mark = null;
  if (s.type === 'sector') world.focusOn(world.padPos(s.i));
  else if (s.type === 'rival') world.focusOn(world.firmPos(s.i));
  else if (s.type === 'building') world.focusOn((mark = s.b));
  else if (s.type === 'asset') {
    const a = R.assets.find((x) => x.id === s.id);
    if (a) world.focusOn(assetPos(a));
    if (a && a.b) mark = a.b;
  } else if (s.type === 'hq') world.focusHQ();
  world.mark(mark);
  dockOn({ portfolio: 'portfolio', asset: 'portfolio', districts: 'districts', sector: 'districts', building: 'districts', rivals: 'rivals', rival: 'rivals', hq: 'hq', pivot: 'hq' }[s.type]);
  renderSheet(true);
}
const dockOn = (id) => document.querySelectorAll('#dock [data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === id));
function closeSheet() {
  dockOn('');
  sheet = null;
  world.mark(null);
  $('sheet').classList.add('hidden');
}

/** Something on the map was tapped. */
function onPick(hit) {
  if (!R || R.over || R.paused) return;
  if (!hit) return closeSheet();
  if (hit.firm != null) return openSheet(hit.firm ? { type: 'rival', i: hit.firm } : { type: 'hq', tab: 'overview' });
  const mine = R.assets.find((a) => a.b === hit.b);
  openSheet(mine ? { type: 'asset', id: mine.id } : { type: 'building', b: hit.b });
}

/**
 * Collects a sheet's HTML. Live values go through dyn()/btn() so that a
 * refresh can patch them in place; the rest forms the "skeleton" and only a
 * change there causes a re-render (re-rendering under a finger loses the tap).
 */
function builder() {
  const B = { html: '', skel: '', vals: {}, fns: {}, n: 0 };
  B.raw = (h) => {
    B.html += h;
    B.skel += h;
    return B;
  };
  B.dyn = (text, cls = '') => {
    const k = 'k' + B.n++;
    B.vals[k] = { text, cls };
    B.html += `<span data-k="${k}" class="${cls}">${text}</span>`;
    B.skel += `<${k}>`;
    return B;
  };
  const reg = (o) => {
    const k = 'k' + B.n++;
    const off = o.off || (o.cost > R.cash ? 'Not enough cash' : '');
    B.fns[k] = () => !off && o.fn();
    B.vals[k] = { off, text: off && !(o.mini && off === 'Not enough cash') ? off : o.cost ? fmt(o.cost) : o.free || '', hint: o.hint || '' };
    B.skel += `<btn ${k} ${o.label}>`;
    return [k, off];
  };
  /** Big action button: label, cost pill, one line of explanation. */
  B.act = (o) => {
    const [k, off] = reg(o);
    B.html += `<button class="act ${o.cls || ''}" data-b="${k}" ${off ? 'disabled' : ''}><span class="a-l">${o.label}</span><span class="a-c">${B.vals[k].text}</span><span class="a-h">${o.hint || ''}</span></button>`;
    return B;
  };
  /** Small inline button used inside list rows. */
  B.mini = (o) => {
    const [k, off] = reg({ ...o, mini: true });
    B.html += `<button class="mini ${o.cls || ''}" data-b="${k}" ${off ? 'disabled' : ''} title="${o.hint || ''}">${o.label}<i>${B.vals[k].text}</i></button>`;
    return B;
  };
  /** Tappable row that opens another sheet. */
  B.go = (target, inner) => {
    const k = 'k' + B.n++;
    B.fns[k] = () => openSheet(target);
    B.raw(`<div class="row2" data-b="${k}">`);
    inner();
    return B.raw('</div>');
  };
  B.head = (title, sub, back) => {
    B.raw(`<div class="sh-head">${back ? '<button class="icon-btn" data-back>‹</button>' : ''}<div class="sh-hm"><div class="sh-title">${title}</div><div class="sh-sub">`);
    B.dyn(sub);
    B.back = back;
    return B.raw('</div></div><button class="icon-btn" data-x>✕</button></div>');
  };
  B.stats = (list) => {
    B.raw('<div class="sh-stats">');
    for (const [k, v, c] of list) B.raw(`<div><span>${k}</span>`).dyn(v, 'b ' + (c || '')).raw('</div>');
    return B.raw('</div>');
  };
  B.sec = (t) => B.raw(`<div class="sh-sec">${t}</div>`);
  B.note = (t) => B.raw(`<div class="sh-note">${t}</div>`);
  return B;
}

const dot = (i) => `<span class="dot" style="background:${hex(FIRMS[i].color)}"></span>`;
const trendTxt = (a) => fmt(a.value) + (a.trend > 0.002 ? ' ▲' : a.trend < -0.006 ? ' ▼' : '');
const trendCls = (a) => 'r-v ' + (a.trend > 0.002 ? 'pos' : a.trend < -0.006 ? 'neg' : '');
const useLabel = (a) => (a.kind === 'sub' ? 'Dividend' : a.kind === 'property' ? 'Lease out' : IND[a.sector].use);
const useHint = (a) => (a.kind === 'sub' ? 'Take 15% of its value as cash' : a.kind === 'property' ? 'Turns rent into cash right now' : IND[a.sector].useHint);
function useBtn(a) {
  const cd = cooling('use' + a.id);
  return { label: useLabel(a), cost: a.kind === 'sub' ? 0 : unit() * 0.4, free: 'Free', hint: useHint(a), fn: () => MOVES.use(a), off: cd ? `${Math.ceil(cd)}s` : a.sector === 4 && R.hedge ? 'Active' : '' };
}
const upBtn = (a) => ({ label: 'Upgrade', cost: Math.max(0.03 * R.stake, a.value * 0.5), hint: 'Adds floors: more value, +10% income', fn: () => MOVES.upgrade(a), off: a.lv >= 5 ? 'Max' : '' });
const sellBtn = (a) => ({ label: a.kind === 'sub' ? 'Spin off' : 'Sell', free: fmt(a.value * 0.92), cls: 'ghost', hint: 'Cash it out (8% fee)', fn: () => MOVES.sell(a) });
/** How a sector relates to the player's core business. */
function relation(s) {
  if (s === R.core) return 'Your core business';
  if (SUPPLIER[R.core] === s) return `Supplies you: ${LINK[R.core]}`;
  if (CUSTOMER[R.core] === s) return `Buys from you: ${LINK[s]}`;
  return 'Outside your supply chain';
}

/** The industry web: who supplies whom, and where you are present. */
function webSvg() {
  const order = [1, 0, 3, 4, 2]; // around the ring, supplier -> customer
  const pt = (k) => [150 + 96 * Math.sin((k / 5) * Math.PI * 2), 112 - 84 * Math.cos((k / 5) * Math.PI * 2)];
  let out = '<svg class="web" viewBox="0 0 300 228">';
  order.forEach((s, k) => {
    const [x1, y1] = pt(k);
    const [x2, y2] = pt((k + 1) % 5);
    const c = order[(k + 1) % 5];
    const on = present(s) && present(c);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l = Math.hypot(dx, dy);
    const a = [x1 + (dx / l) * 30, y1 + (dy / l) * 30, x2 - (dx / l) * 34, y2 - (dy / l) * 34];
    out += `<line x1="${a[0]}" y1="${a[1]}" x2="${a[2]}" y2="${a[3]}" class="${on ? 'on' : ''}" marker-end="url(#ar${on ? 'On' : ''})"/>`;
  });
  order.forEach((s, k) => {
    const [x, y] = pt(k);
    out += `<g class="${present(s) ? 'have' : ''} ${s === R.core ? 'core' : ''}"><circle cx="${x}" cy="${y}" r="25"/><text x="${x}" y="${y + 2}" class="ic">${SECTORS[s].icon}</text><text x="${x}" y="${y + 40}">${SECTORS[s].name}</text></g>`;
  });
  return out + '<defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#c3cbe0"/></marker><marker id="arOn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#12b886"/></marker></defs></svg>';
}

const PAGES = {
  // ---------------- Portfolio: everything you own, by category ----------------
  portfolio(B) {
    B.head('🏢 Portfolio', `Net worth ${fmt(netWorth())} · earning ${fmt(R.income)}/s`);
    const row = (a, label) =>
      B.go({ type: 'asset', id: a.id }, () => {
        B.raw(`<div class="r-m"><div class="r-t">${label}</div></div>`).dyn(trendTxt(a), trendCls(a));
        B.raw('<div class="r-b">');
        if (a.kind !== 'hq') B.mini(useBtn(a));
        if (a.b) B.mini({ ...upBtn(a), label: '⬆' });
        if (a.kind !== 'hq') B.mini({ ...sellBtn(a), label: 'Sell', free: '' });
        else B.mini({ label: 'Manage', fn: () => openSheet({ type: 'hq', tab: 'overview' }) });
        B.raw('</div>');
      });
    B.sec('Headquarters');
    row(hqAsset(), `★ HQ · ${SECTORS[R.core].icon} ${SECTORS[R.core].name} company`);
    SECTORS.forEach((sec, s) => {
      const list = R.assets.filter((a) => a.kind === 'office' && a.sector === s);
      if (!list.length) return;
      B.sec(`${sec.icon} ${sec.name}<em>${synTags(s)}</em>`);
      list.forEach((a) => row(a, `${a.name} ${IND[s].office}${a.lv > 1 ? ' · Lv ' + a.lv : ''}`));
    });
    const props = R.assets.filter((a) => a.kind === 'property');
    if (props.length) B.sec('🏠 Real estate');
    props.forEach((a) => row(a, `${a.name}${a.lv > 1 ? ' · Lv ' + a.lv : ''}`));
    const subs = R.assets.filter((a) => a.kind === 'sub');
    if (subs.length) B.sec('🤝 Subsidiaries');
    subs.forEach((a) => row(a, `${dot(a.firm)} ${a.name} · ${SECTORS[a.sector].name}`));
    B.act({ label: '＋ Buy more', free: 'Districts', cls: 'soft', hint: 'Pick a district, or tap any building on the map', fn: () => openSheet({ type: 'districts' }) });
  },

  // ---------------- Districts ----------------
  districts(B) {
    B.head('🏙️ Districts', 'Tap one to fly there');
    SECTORS.forEach((sec, i) => {
      const n = R.assets.filter((a) => a.sector === i && a.b).length;
      B.go({ type: 'sector', i }, () => {
        B.raw(`<div class="r-m"><div class="r-t">${sec.icon} ${world.sectorName(i)} · ${sec.name}</div><div class="r-s">${relation(i)}${n ? ` · ${n} of yours` : ''}</div></div>`);
        B.dyn(heatWord(R.heat[i])[0], 'r-v ' + heatWord(R.heat[i])[1]);
      });
    });
    B.note('Buildings outside these districts can be bought as real estate: tap one on the map.');
  },
  sector(B, s) {
    const i = s.i;
    const mine = R.assets.filter((a) => a.sector === i && a.b);
    const cd = cooling('blitz' + i);
    const free = world.freeIn(i);
    const cheapest = free.reduce((m, b) => Math.min(m, priceOf(b)), Infinity);
    B.head(`${SECTORS[i].icon} ${world.sectorName(i)}`, `${SECTORS[i].name} district · ${relation(i)}`, { type: 'districts' });
    B.stats([['Market', ...heatWord(R.heat[i])], ['Your offices', String(mine.length)], ['Bonus', synTags(i) || 'None']]);
    B.act({ label: `Open a ${IND[i].office}`, cost: cheapest, hint: 'Buys a building here for you (price depends on its size)', fn: () => MOVES.openOffice(i), off: R.assets.length > MAX_OFFICES ? 'Portfolio is full' : !free.length ? 'No free buildings' : '' });
    B.act({ label: 'Marketing blitz', cost: unit() * 0.5, hint: 'Boosts the value of your offices here', fn: () => MOVES.blitz(i), off: !mine.length ? 'Needs an office here' : cd ? `Ready in ${Math.ceil(cd)}s` : '' });
    B.note('👆 Or tap any building in this district to buy that exact one.');
  },

  // ---------------- A building tapped on the map ----------------
  building(B, s) {
    const info = world.info(s.b);
    const sec = info.sector;
    const where = sec < 0 ? `${info.place} · real estate` : `${SECTORS[sec].icon} ${info.place} · ${SECTORS[sec].name} district`;
    if (info.owner > 0) {
      const i = info.owner;
      B.head(`${dot(i)} ${FIRMS[i].name}'s building`, where);
      B.stats([['Size', `${floors(s.b)} floors`], ['Owner', isSub(i) ? 'Subsidiary' : isAlly(i) ? 'Partner' : 'Rival']]);
      B.act({ label: 'Hostile bid for this building', cost: priceOf(s.b) * 1.3, hint: '50% chance · win it at 1.5× what you paid', fn: () => MOVES.bid(i, s.b), off: isSub(i) ? 'Already your subsidiary' : isAlly(i) ? 'They are your partner' : R.assets.length > MAX_OFFICES ? 'Portfolio is full' : '' });
      B.act({ label: `See ${FIRMS[i].name}`, free: '›', cls: 'soft', hint: 'Trade, partner, poach, merge…', fn: () => openSheet({ type: 'rival', i }) });
      return;
    }
    B.head(sec < 0 ? '🏠 Building for sale' : `${SECTORS[sec].icon} Building for sale`, where);
    B.stats([['Size', `${floors(s.b)} floors`], ['Use', sec < 0 ? 'Rental property' : IND[sec].office[0].toUpperCase() + IND[sec].office.slice(1)], ['Bonus', sec < 0 ? 'None' : synTags(sec) || 'None']]);
    B.act({ label: sec < 0 ? 'Buy as real estate' : `Open a ${IND[sec].office} here`, cost: priceOf(s.b), hint: sec < 0 ? 'Earns rent; no industry bonus' : relation(sec), fn: () => MOVES.buy(s.b), off: R.assets.length > MAX_OFFICES ? 'Portfolio is full' : '' });
  },

  // ---------------- One of your assets ----------------
  asset(B, s) {
    const a = R.assets.find((x) => x.id === s.id);
    if (!a) return false;
    if (a.kind === 'hq') return PAGES.hq(B, { tab: 'overview' });
    const title = a.kind === 'sub' ? `${dot(a.firm)} ${a.name}` : a.kind === 'property' ? `🏠 ${assetName(a)}` : `${SECTORS[a.sector].icon} ${assetName(a)}`;
    const sub = a.kind === 'sub' ? `Subsidiary · ${SECTORS[a.sector].name}` : a.kind === 'property' ? `Real estate · Level ${a.lv}` : `Level ${a.lv} · ${synTags(a.sector) || 'No industry bonus'}`;
    B.head(title, sub, { type: 'portfolio' });
    B.stats([['Value', fmt(a.value)], ['Earning', fmt(a.value * yieldOf(a) * R.demand) + '/s'], ['Trend', (a.trend >= 0 ? '▲ ' : '▼ ') + Math.abs(a.trend * 100).toFixed(1) + '%/s', a.trend >= 0 ? 'pos' : 'neg']]);
    B.act(useBtn(a));
    if (a.b) B.act(upBtn(a));
    B.act(sellBtn(a));
  },

  // ---------------- Rivals ----------------
  rivals(B) {
    B.head('⚔️ Rival firms', 'Deal with them, raid them or buy them');
    for (let i = 1; i < FIRMS.length; i++) {
      const sub = isSub(i);
      B.go({ type: 'rival', i }, () => {
        B.raw(`<div class="r-m"><div class="r-t">${dot(i)} ${FIRMS[i].name}</div><div class="r-s">${SECTORS[RIVAL_SECTOR[i]].icon} ${SECTORS[RIVAL_SECTOR[i]].name} · `).dyn(sub ? 'Subsidiary' : isAlly(i) ? `Partner ${Math.ceil(R.allies[i] - R.t)}s` : 'Rival').raw('</div></div>');
        B.dyn(fmt(rivals[i] * R.stake), 'r-v');
        B.raw('<div class="r-b">');
        if (!sub) {
          B.mini({ label: 'Trade', cost: unit() * 0.5, fn: () => MOVES.trade(i), off: cooling('trade' + i) ? `${Math.ceil(cooling('trade' + i))}s` : '' });
          B.mini({ label: 'Partner', cost: unit() * 0.5, fn: () => MOVES.partner(i), off: isAlly(i) ? '✓' : '' });
        }
        B.mini({ label: 'More ›', fn: () => openSheet({ type: 'rival', i }) });
        B.raw('</div>');
      });
    }
  },
  rival(B, s) {
    const i = s.i;
    const rs = RIVAL_SECTOR[i];
    const ally = isAlly(i);
    const sub = R.assets.find((a) => a.kind === 'sub' && a.firm === i);
    const linked = SUPPLIER[R.core] === rs || CUSTOMER[R.core] === rs;
    B.head(`${dot(i)} ${FIRMS[i].name}`, `${SECTORS[rs].icon} ${SECTORS[rs].name} firm · ${sub ? 'your subsidiary' : ally ? `partner for ${Math.ceil(R.allies[i] - R.t)}s` : 'rival'}`, { type: 'rivals' });
    B.stats([['Worth', fmt(rivals[i] * R.stake)], ['vs you', rivals[i] * R.stake > netWorth() ? 'Ahead' : 'Behind', rivals[i] * R.stake > netWorth() ? 'neg' : 'pos'], ['Supply chain', linked ? 'Linked to you' : 'No link', linked ? 'pos' : '']]);
    if (sub) {
      B.act(useBtn(sub)).act(sellBtn(sub));
      return;
    }
    const cd = (k) => (cooling(k + i) ? `Ready in ${Math.ceil(cooling(k + i))}s` : '');
    B.sec('Work with them');
    B.act({ label: 'Trade deal', cost: unit() * 0.5, hint: linked ? 'Linked industry: pays much more' : 'Sell them your ' + IND[R.core].product, fn: () => MOVES.trade(i), off: cd('trade') });
    B.act({ label: 'Form a partnership', cost: unit() * 0.5, hint: 'They stop attacking you for 45s · unlocks a merger', fn: () => MOVES.partner(i), off: ally ? 'Already partners' : '' });
    B.act({ label: 'Merge with them', cost: unit() * 3, hint: '80% chance · they become your subsidiary', fn: () => MOVES.acquire(i, false), off: !ally ? 'Partner with them first' : cd('acq') });
    B.sec('Go after them');
    B.act({ label: 'Poach their talent', cost: unit() * 0.6, cls: 'red', hint: '70% chance · grows your HQ', fn: () => MOVES.poach(i), off: ally ? 'They are your partner' : cd('poach') });
    B.act({ label: 'Hostile bid for a building', cost: unit() * 1.2, cls: 'red', hint: '50% chance · or tap one of their buildings', fn: () => MOVES.bid(i), off: ally ? 'They are your partner' : R.assets.length > MAX_OFFICES ? 'Portfolio is full' : cd('bid') });
    B.act({ label: 'Hostile takeover', cost: unit() * 2.2, cls: 'red', hint: '35% chance · cheaper than a merger, far riskier', fn: () => MOVES.acquire(i, true), off: ally ? 'They are your partner' : cd('acq') });
  },

  // ---------------- HQ: the control centre ----------------
  hq(B, s) {
    const tab = s.tab || 'overview';
    B.head('★ Headquarters', `${SECTORS[R.core].icon} ${SECTORS[R.core].name} company · sells ${IND[R.core].product}`);
    B.raw('<div class="tabs">');
    for (const [id, name] of [['overview', 'Overview'], ['strategy', 'Strategy'], ['team', 'Team'], ['finance', 'Finance'], ['inbox', 'Inbox']]) {
      const k = 'k' + B.n++;
      B.fns[k] = () => openSheet({ type: 'hq', tab: id });
      B.raw(`<button class="${id === tab ? 'on' : ''}" data-b="${k}">${name}${id === 'inbox' && R.threat && !R.threat.defended ? ' <i>!</i>' : ''}</button>`);
    }
    B.raw('</div>');
    const sum = (f) => R.assets.filter(f).reduce((t, a) => t + a.value, 0);

    if (tab === 'overview') {
      B.stats([['Net worth', fmt(netWorth())], ['Cash', fmt(R.cash)], ['Income', fmt(R.income) + '/s', 'pos']]);
      B.sec('Where your money is');
      const line = (label, v, target) =>
        B.go(target, () => {
          B.raw(`<div class="r-m"><div class="r-t">${label}</div></div>`).dyn(fmt(v), 'r-v');
        });
      line('★ Headquarters', hqAsset().value, { type: 'hq', tab: 'team' });
      line(`🏢 Offices (${R.assets.filter((a) => a.kind === 'office').length})`, sum((a) => a.kind === 'office'), { type: 'portfolio' });
      line(`🏠 Real estate (${R.assets.filter((a) => a.kind === 'property').length})`, sum((a) => a.kind === 'property'), { type: 'portfolio' });
      line(`🤝 Subsidiaries (${R.assets.filter((a) => a.kind === 'sub').length})`, sum((a) => a.kind === 'sub'), { type: 'rivals' });
      B.sec('In effect');
      const allies = FIRMS.map((f, i) => (i && isAlly(i) ? `${f.name} ${Math.ceil(R.allies[i] - R.t)}s` : '')).filter(Boolean);
      B.raw('<div class="sh-note">').dyn([`Engineers Lv ${R.dept.eng} · Sales Lv ${R.dept.sales} · Legal Lv ${R.dept.legal}`, allies.length ? `🤝 Partners: ${allies.join(', ')}` : 'No partnerships', R.hedge ? '🛡️ Hedge active' : ''].filter(Boolean).join('<br>')).raw('</div>');
    } else if (tab === 'strategy') {
      B.raw(webSvg());
      B.note(`<b>Core +50%:</b> offices in your own industry (${SECTORS[R.core].name}).<br><b>Chain +30%:</b> any office whose supplier you also own. Arrows turn green when a link is working for you.<br>Next link to build: <b>${present(SUPPLIER[R.core]) ? LINK[CUSTOMER[R.core]] : LINK[R.core]}</b>.`);
      B.act({ label: 'Pivot to another industry…', free: '›', cls: 'soft', hint: 'Change what your company does', fn: () => openSheet({ type: 'pivot' }) });
    } else if (tab === 'team') {
      const hire = (d, label, hint) => B.act({ label: `${label} · Lv ${R.dept[d]}`, cost: unit() * 0.8 * (1 + 0.3 * R.dept[d]), hint, fn: () => MOVES.hire(d), off: R.dept[d] >= 4 ? 'Max level' : '' });
      hire('eng', 'Hire engineers', '+12% income from everything you own');
      hire('sales', 'Hire a sales team', 'Every move you make pays 15% more');
      hire('legal', 'Hire lawyers', 'Defending against threats costs 25% less');
    } else if (tab === 'finance') {
      const cd = cooling('raise');
      B.stats([['Cash', fmt(R.cash)], ['Income', fmt(R.income) + '/s', 'pos']]);
      B.act({ label: 'Seed round', free: '+' + fmt(netWorth() * 0.2), hint: 'Cash now for a small slice of the company', fn: () => MOVES.raise(0.2), off: cd ? `Ready in ${Math.ceil(cd)}s` : '' });
      B.act({ label: 'Growth round', free: '+' + fmt(netWorth() * 0.45), hint: 'A lot of cash, a lot of dilution', fn: () => MOVES.raise(0.45), off: cd ? `Ready in ${Math.ceil(cd)}s` : '' });
      B.note('Tip: stores and properties can turn stock and rent into cash from the Portfolio.');
    } else {
      const th = R.threat;
      if (th && !th.ally) {
        B.sec('Needs your attention');
        if (th.defended) B.note(`🛡️ Defence in place for your ${assetName(th.asset)}.`);
        else B.act({ label: th.button, cost: th.cost, cls: 'red', hint: '⚠️ ' + th.text, fn: MOVES.defend });
      }
      B.sec('Latest');
      B.raw('<div class="log">');
      if (!R.log.length) B.raw('<div class="sh-note">Nothing yet.</div>');
      R.log.slice(-18).reverse().forEach((l) => B.raw(`<div class="${l.cls}"><i>${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')}</i><span>${l.text}</span>${l.amount == null ? '' : `<b class="${l.amount >= 0 ? 'pos' : 'neg'}">${l.amount >= 0 ? '+' : '−'}${fmt(Math.abs(l.amount))}</b>`}</div>`));
      B.raw('</div>');
    }
  },
  pivot(B) {
    const cd = cooling('pivot');
    B.head('Pivot your company', 'Your core industry earns +50%', { type: 'hq', tab: 'strategy' });
    SECTORS.forEach((sec, i) => {
      if (i === R.core) return;
      const n = R.assets.filter((a) => a.sector === i).length;
      B.act({ label: `${sec.icon} Become a ${sec.name} company`, cost: unit() * 1.5, hint: `Sell ${IND[i].product} · you hold ${n} asset${n === 1 ? '' : 's'} there`, fn: () => MOVES.pivot(i), off: cd ? `Ready in ${Math.ceil(cd)}s` : '' });
    });
  },
};

function sheetModel() {
  const B = builder();
  if (PAGES[sheet.type](B, sheet) === false) return null;
  return B;
}

function renderSheet(fresh) {
  const el = $('sheet');
  if (!sheet || !R || R.over) return el.classList.add('hidden');
  const m = sheetModel();
  if (!m) return closeSheet();
  sheetM = m;
  const scroll = fresh ? 0 : el.scrollTop;
  el.innerHTML = m.html;
  el.classList.remove('hidden');
  el.scrollTop = scroll;
  if (fresh) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  el.querySelector('[data-x]').onclick = closeSheet;
  const back = el.querySelector('[data-back]');
  if (back) back.onclick = () => openSheet(sheetM.back);
  el.querySelectorAll('[data-b]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        if (!R || R.over) return;
        sheetM.fns[b.dataset.b]();
        if (sheet) renderSheet();
      })
  );
}

/** Patch live numbers into the existing nodes; rebuild only if the layout itself changed. */
function refreshSheet() {
  const el = $('sheet');
  if (!sheet || !R || R.over) return;
  const m = sheetModel();
  if (!m) return closeSheet();
  if (m.skel !== sheetM.skel) return renderSheet();
  sheetM = m;
  el.querySelectorAll('[data-k]').forEach((n) => {
    const v = m.vals[n.dataset.k];
    if (n.innerHTML !== v.text) n.innerHTML = v.text;
    if (n.className !== v.cls) n.className = v.cls;
  });
  el.querySelectorAll('button[data-b]').forEach((n) => {
    const v = m.vals[n.dataset.b];
    if (!v) return;
    n.disabled = !!v.off;
    const c = n.querySelector('.a-c, i');
    if (c && c.textContent !== v.text) c.textContent = v.text;
    const h = n.querySelector('.a-h');
    if (h && h.textContent !== v.hint) h.textContent = v.hint;
  });
}

// ---------- market shocks ----------
function raiseThreat(ev) {
  const offices = R.assets.filter((a) => a.kind !== 'hq');
  const asset = offices.length && Math.random() < 0.75 ? pick(offices) : hqAsset();
  const [tpl, button, kind] = pick(BAD);
  const foes = [1, 2, 3, 4, 5].filter((i) => !isSub(i));
  const rival = foes.length ? pick(foes) : 1;
  const client = pick(CLIENTS);
  const ctx = { rival, client, asset: assetName(asset) };
  const th = { ev, asset, kind, rival, ctx, text: fill(tpl, ctx), button, cost: unit() * 0.4 * legalMul(), until: ev.t, defended: false };
  if (kind === 'rival' && R.allies[rival] > R.t) {
    th.defended = true;
    th.ally = true;
    toast(`${FIRMS[rival].name} was eyeing your ${assetName(asset)} — your partnership held`, 'pos');
  }
  else if (R.hedge) {
    R.hedge = false;
    th.defended = true;
    toast(`Your hedge covers a threat to your ${assetName(asset)}`, 'pos');
  }
  R.threat = th;
  renderThreat();
}

function renderThreat() {
  const el = $('actions');
  const th = R && R.threat;
  if (!th || th.ally) return el.classList.add('hidden');
  el.innerHTML = th.defended
    ? `<div class="card threat ok"><div class="th-t">🛡️ Defence in place for your ${assetName(th.asset)}</div><div class="timer"><i id="tbar"></i></div></div>`
    : `<div class="card threat"><div class="th-t">⚠️ ${th.text}</div><button class="cta sm" id="defBtn" ${th.cost > R.cash ? 'disabled' : ''}>${th.button} · ${fmt(th.cost)}</button><div class="timer"><i id="tbar"></i></div></div>`;
  el.classList.remove('hidden');
  const b = $('defBtn');
  if (b) b.onclick = MOVES.defend;
}

function fireEvent(ev) {
  if (!ev.j) return;
  const before = R.base0 * Math.exp(R.curve(R.t) + R.jsum);
  R.jsum += ev.j;
  const delta = before * (Math.exp(ev.j) - 1);
  if (ev.j > 0) {
    // good news lands on one of your districts, or on the HQ
    const sectors = [...new Set(R.assets.filter((a) => a.sector >= 0).map((a) => a.sector))];
    let [tpl, where] = pick(GOOD);
    if (!sectors.length) [tpl, where] = pick(GOOD.filter((g) => g[1] === 'hq'));
    const sector = sectors.length ? pick(sectors) : 0;
    const hit = where === 'sector' ? R.assets.filter((a) => a.sector === sector) : [hqAsset()];
    hit.forEach((a) => bump(a, delta / hit.length));
    const p = assetPos(hit[0]);
    world.burst(p, 0xffd54a, clamp(delta / R.stake, 0.1, 1) * 40, { up: 8 });
    toast(fill(tpl, { sector }), 'pos', delta);
    return;
  }
  const th = R.threat && R.threat.ev === ev ? R.threat : null;
  R.threat = null;
  renderThreat();
  const asset = th && R.assets.includes(th.asset) ? th.asset : hqAsset();
  const ctx = th ? th.ctx : { asset: assetName(asset) };
  const from = th && th.kind === 'rival' ? world.firmPos(th.rival) : null;
  let loss = delta;
  if (th && th.defended) {
    // the blow is mostly absorbed; the market claws the rest back slowly
    loss = delta * 0.25;
    R.offset += loss - delta;
    if (!th.ally) toast(`You held off the worst of it at your ${assetName(asset)}`, 'pos', loss);
  } else toast(fill(BAD_DONE[th ? th.kind : 'audit'], ctx), 'neg', delta);
  const land = () => {
    if (!R || R.over) return;
    world.burst(assetPos(asset), th && th.defended ? 0x4f6bff : 0xff5263, 14, { up: 5 });
    if (!th || !th.defended) world.shake(0.4);
  };
  if (from) {
    world.arc(from, assetPos(asset), 0xff5263, land, 0.6);
    rivals[th.rival] *= th.defended ? 0.97 : 1.12;
  } else land();
  bump(asset, loss);
}


// ---------- per-frame simulation ----------
function tick(dt) {
  const t0 = R.t;
  R.t += dt;
  for (const ev of R.events) {
    if (!ev.warned && ev.j < 0 && R.t >= ev.t - 6) {
      ev.warned = true;
      raiseThreat(ev);
    }
    if (!ev.fired && R.t >= ev.t) {
      ev.fired = true;
      fireEvent(ev);
    }
  }

  // sector heat drifts over time; hot districts take a bigger share of growth
  SECTORS.forEach((_, i) => (R.heat[i] = 1 + 0.55 * Math.sin(R.t / (8 + i * 1.7) + R.heatPhase[i]) + 0.2 * Math.sin(R.t / 3.1 + i)));

  R.base = R.base0 * Math.exp(R.curve(R.t) + R.jsum);
  const growth = Math.max(0, R.base - R.base0 * Math.exp(R.curve(t0) + R.jsum)) / dt;
  R.offset *= Math.exp(-dt / 14);
  R.offset = clamp(R.offset, -0.3 * R.base, 0.6 * R.base);

  for (let i = R.boosts.length - 1; i >= 0; i--) {
    const b = R.boosts[i];
    const amt = Math.min(b.left, b.rate * dt);
    b.left -= amt;
    R.offset += amt;
    if (R.assets.includes(b.asset)) b.asset.value += amt;
    if (b.left <= 1e-9) R.boosts.splice(i, 1);
  }

  // income: assets pay cash; how much depends on how strong the market is
  const full = R.assets.reduce((s, a) => s + a.value * yieldOf(a), 0);
  const inc = clamp(0.7 * growth, 0.45 * full, 1.25 * full);
  R.demand = full ? inc / full : 1;
  R.income += (inc - R.income) * Math.min(1, dt * 2);
  R.cash += inc * dt;

  // whatever growth is left shows up as assets appreciating (or sliding)
  let rest = R.base + R.offset - netWorth();
  const w = R.assets.map((a) => a.value * (a.sector < 0 ? 1 : rest >= 0 ? R.heat[a.sector] * syn(a) : (2.1 - R.heat[a.sector]) / syn(a)));
  const wsum = w.reduce((s, x) => s + x, 0) || 1;
  R.assets.forEach((a, i) => {
    const d = Math.max((rest * w[i]) / wsum, -a.value * 0.5);
    a.value += d;
  });
  rest = R.base + R.offset - netWorth();
  if (rest < 0) R.cash = Math.max(0, R.cash + rest);

  for (const a of R.assets) {
    a.trend += ((a.value - a.prev) / dt / Math.max(a.value, 1e-6) - a.trend) * Math.min(1, dt * 1.5);
    a.prev = a.value;
  }

  // exit buzz
  let buzz = 0;
  for (const b of R.buzz)
    if (R.t > b.t0 && R.t < b.t1 + 6) {
      const u = (R.t - b.t0) / (b.t1 - b.t0);
      const lvl = b.fade ? b.peak * Math.sin(Math.PI * clamp(u, 0, 1)) : b.peak * clamp(u, 0, 1) ** 0.7;
      if (R.t < b.t1 || !b.fade) buzz = Math.max(buzz, lvl);
      if (!b.said && u > 0.35) {
        b.said = true;
        toast(pick(RUMOURS), 'you');
      }
    }
  R.buzzLevel += (buzz - R.buzzLevel) * Math.min(1, dt * 2);

  world.setValue(0, netWorth() / R.stake);
  if (R.t >= R.T) endGame();
}

// ---------- endings ----------
function endGame() {
  R.over = true;
  R.threat = null;
  closeSheet();
  $('dock').classList.add('hidden');
  $('actions').classList.add('hidden');
  world.focusHQ();
  if (R.tier.m === 0) return crash();
  const { tier, stake } = R;
  const nw = netWorth();
  const final = stake * tier.m;
  const prem = final / nw - 1;
  const ipo = /IPO/.test(tier.name);
  R.final = { nw, prem };
  const who = ipo ? 'The exchange approves your listing' : `${pick(BUYERS, R.rnd)} makes an offer for your company`;
  const line = prem >= 0.005 ? `<b class="pos">+${(prem * 100).toFixed(0)}% ${ipo ? 'first-day pop' : 'deal premium'}</b>` : prem <= -0.005 ? `<b class="neg">−${(-prem * 100).toFixed(0)}% ${ipo ? 'priced below book' : 'due-diligence haircut'}</b>` : '<b>At book value</b>';
  R.deadline = clock + EXIT_SECS;
  const el = $('actions');
  el.innerHTML = `<div class="card offer"><div class="who">${who} · ${tier.name}</div><div class="off-row"><span>Net worth ${fmt(nw)}</span>${line}</div><div class="amt">${fmt(final)}</div><button class="cta gold" id="exitBtn">${ipo ? 'Ring the bell' : 'Sign the deal'} — exit at ${tier.m}× your stake</button><div class="timer"><i id="tbar"></i></div></div>`;
  $('exitBtn').onclick = takeExit;
  el.classList.remove('hidden');
  toast(ipo ? 'IPO day!' : 'An acquirer is at the table', 'pos');
}

function takeExit() {
  if (!R || !R.deadline) return;
  R.deadline = 0;
  $('actions').classList.add('hidden');
  const m = R.tier.m;
  // the deal price becomes your final valuation
  const k = (R.stake * m) / netWorth();
  R.cash *= k;
  R.assets.forEach((a) => (a.value *= k));
  world.setValue(0, m);
  if (m > 1) world.confetti();
  after(m > 1 ? 1.8 : 0.7, () => finish(m));
}

function crash() {
  const rival = 1 + ((Math.random() * 5) | 0);
  const text = fill(pick(FATAL, R.rnd), { rival });
  world.arc(world.firmPos(rival), world.firmPos(0), 0xff5263, () => {
    if (!R) return;
    world.collapse(0);
    toast(text, 'neg', -netWorth());
    rivals[rival] *= 1.35;
    // offices are seized
    [...R.assets].forEach((a, k) => a.b && setTimeout(() => R && R.assets.includes(a) && removeAsset(a, rival), 200 + k * 180));
    R.cash = 0;
    R.assets.forEach((a) => (a.value = 0));
    world.setValue(0, 0);
  });
  after(4.8, () => finish(0));
}

function finish(m) {
  const { stake, tier, proof } = R;
  const payout = Math.round(stake * m * 100) / 100;
  store.balance = Math.round((store.balance + payout) * 100) / 100;
  save();
  state = 'result';
  $('balance').textContent = fmt0(store.balance);
  $('resEmoji').textContent = m === 0 ? '💥' : m < 1 ? '📉' : m >= 10 ? '🦄' : m >= 3 ? '🚀' : '🤝';
  $('resTitle').textContent = m === 0 ? 'It all came crashing down' : tier.name;
  $('resMult').textContent = m + '×';
  $('resMult').classList.toggle('loss', m < 1);
  $('resLine').textContent = m === 0 ? `You lost your ${fmt0(stake)} stake` : `${fmt0(stake)} stake → ${fmt(payout)} paid out`;
  $('resProof').innerHTML = `Commit (shown before the round): ${proof.commit}<br>Seed: ${proof.seed}<br>Client seed: ${proof.client} · Round: ${proof.nonce}<br>Result = SHA-256("seed:client:round"), first 13 hex digits mapped onto the paytable.`;
  $('result').classList.remove('hidden');
}

function backToLobby() {
  world.mark(null);
  for (const id of ['result', 'hud', 'board', 'actions', 'dock', 'sheet', 'found']) $(id).classList.add('hidden');
  $('feed').innerHTML = '';
  $('lobby').classList.remove('hidden');
  if (R) R.assets.forEach((a) => a.chip && a.chip.remove());
  timers = [];
  R = null;
  sheet = null;
  state = 'lobby';
  drawCity();
  save();
  world.setCity(store.city);
  world.reset();
  relabel();
  seedMarket();
  world.setValue(0, START);
  newCommit();
  renderLobby();
}

// ---------- ambient market (simulated rival firms) ----------
let botT = 0;
let wireT = 0;
function ambient(dt) {
  botT -= dt;
  if (botT <= 0) {
    botT = 0.35 + Math.random() * 0.8;
    const i = 1 + ((Math.random() * 5) | 0);
    const s = (Math.random() * SECTORS.length) | 0;
    if (Math.random() < 0.62) {
      const spot = world.addHolding(i, s);
      if (Math.random() < 0.4) world.arc(world.firmPos(i), spot, FIRMS[i].color);
    } else world.removeHolding(i);
    // rivals drift, loosely pulled toward a market level that rises through the round
    const level = R ? 0.5 + (R.t / R.T) * 1.4 : 0.8;
    rivals[i] = clamp(rivals[i] * Math.exp(0.09 * (Math.random() * 2 - 1) + 0.06 * Math.log(level / rivals[i])), 0.15, 14);
    world.setValue(i, rivals[i]);
  }
  wireT -= dt;
  if (wireT <= 0) {
    wireT = 3.4;
    const el = $('wireText');
    el.style.opacity = 0;
    setTimeout(() => {
      el.textContent = fill(pick(WIRE));
      el.style.opacity = 1;
    }, 250);
  }
}

// ---------- HUD ----------
const spark = $('spark').getContext('2d');
function drawSpark() {
  const h = R.history;
  const W = 200;
  const H = 44;
  const top = Math.max(R.stake * 1.15, ...h) * 1.05;
  const y = (v) => H - 2 - (v / top) * (H - 4);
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
  spark.strokeStyle = up ? '#12b886' : '#4f6bff';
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

let hudT = 0;
function renderHud(dt) {
  const nw = netWorth();
  shown += (nw - shown) * Math.min(1, dt * 6);
  $('val').textContent = fmt(shown);
  $('val').className = 'hud-value' + (shown >= R.stake ? ' up' : '');
  $('mult').textContent = (shown / R.stake).toFixed(2) + '×';
  $('cash').textContent = fmt(R.cash);
  $('income').textContent = '+' + fmt(R.income) + '/s';
  $('buzz').style.width = (R.buzzLevel * 100).toFixed(0) + '%';
  $('buzzWrap').classList.toggle('hot', R.buzzLevel > 0.7);
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.4;
  R.history.push(nw);
  if (R.history.length > 400) R.history.splice(0, 2);
  drawSpark();
  const rows = FIRMS.map((f, i) => ({ f, i, val: (i ? rivals[i] * R.stake : nw) })).sort((a, b) => b.val - a.val);
  $('board').innerHTML = rows
    .map((r, n) => `<div class="row${r.i ? '' : ' me'}${r.val <= 0 ? ' out' : ''}"><span class="n">${n + 1}</span><span class="dot" style="background:${hex(r.f.color)}"></span><span class="nm">${r.f.name}${r.i && isSub(r.i) ? " · yours" : ""}</span><span class="v">${fmt0(Math.round(r.val * 100) / 100)}</span></div>`)
    .join('');
  $('rank').textContent = nw <= 0 ? 'Bankrupt' : `#${rows.findIndex((r) => r.i === 0) + 1} of ${FIRMS.length}`;
  if (!R.over) {
    refreshSheet();
    const b = $('defBtn');
    if (b && R.threat) b.disabled = R.threat.cost > R.cash;
    SECTORS.forEach((_, i) => {
      const [, c] = heatWord(R.heat[i]);
      sectorLabels[i].lastChild.className = 'heat ' + c;
      sectorLabels[i].lastChild.textContent = c === 'pos' ? '▲' : c === 'neg' ? '▼' : '';
    });
  }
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

  if (R && state === 'round') {
    if (!R.over && !R.paused) tick(dt);
    const bar = $('tbar');
    if (R.deadline) {
      const left = R.deadline - clock;
      if (bar) bar.style.transform = `scaleX(${Math.max(0, left / EXIT_SECS)})`;
      if (left <= 0) takeExit();
    } else if (bar && R.threat) bar.style.transform = `scaleX(${clamp((R.threat.until - R.t) / 6, 0, 1)})`;
  }

  ambient(dt);
  world.update(dt);
  if (R) renderHud(dt);

  const scale = R ? R.stake : store.stake;
  FIRMS.forEach((f, i) => {
    const val = i ? rivals[i] * scale : R ? shown : START * scale;
    firmLabels[i].textContent = `${i ? f.name : '★ You'} · ${fmt0(Math.round(val * (val < 100 ? 100 : 1)) / (val < 100 ? 100 : 1))}`;
    place(firmLabels[i], world.firmTop(i, v3));
  });
  SECTORS.forEach((_, i) => place(sectorLabels[i], world.padLabel(i, v3)));
  if (R)
    for (const a of R.assets)
      if (a.chip) {
        a.chip.textContent = `${fmt(a.value)}${a.trend > 0.002 ? ' ▲' : a.trend < -0.006 ? ' ▼' : ''}`;
        a.chip.classList.toggle('down', a.trend < -0.006);
        a.chip.classList.toggle('alert', !!(R.threat && R.threat.asset === a && !R.threat.defended));
        place(a.chip, world.buildingTop(a.b, v3));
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
  '<tr><th>Outcome</th><th>Pays</th><th>Chance</th></tr>' +
  TIERS.map((t) => `<tr><td>${t.name}</td><td>${t.m}×</td><td>${(t.p * 100).toFixed(t.p < 0.01 ? 2 : 1)}%</td></tr>`).join('');
$('rtp').textContent = `Long-run return to player: ${(RTP * 100).toFixed(1)}%.`;
$('hqBtn').onclick = () => world.focusHQ();
$('mapBtn').onclick = () => world.overview();
document.querySelectorAll('#dock [data-go]').forEach((b) => (b.onclick = () => openSheet(b.dataset.go === 'hq' ? { type: 'hq', tab: 'overview' } : { type: b.dataset.go })));

relabel();
seedMarket();
world.setValue(0, START);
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
    MOVES,
    setCity(id) {
      store.city = id;
      world.setCity(id);
      relabel();
      seedMarket();
      renderLobby();
    },
  };
