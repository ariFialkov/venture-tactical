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
const world = createScene($('c'), store.city);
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
  el.onclick = () => R && openSheet(i ? { type: 'rival', i } : { type: 'asset', id: 'hq' });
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
const yieldOf = (a) => 0.02 * (1 + 0.12 * R.talent) * (1 + 0.1 * (a.lv - 1));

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
    ...plan(tier.m, rnd, stake),
    jsum: 0,
    offset: 0,
    boosts: [],
    cash: stake * 0.1,
    assets: [{ id: 'hq', kind: 'hq', name: 'HQ', sector: -1, value: stake * 0.2, lv: 1, trend: 0, prev: stake * 0.2 }],
    talent: 0,
    cool: {},
    allies: {},
    threat: null,
    income: 0,
    demand: 1,
    buzzLevel: 0,
    heat: SECTORS.map(() => 1),
    heatPhase: SECTORS.map(() => Math.random() * 6.28),
    history: [],
    nextId: 1,
    over: false,
  };
  shown = netWorth();
  rivals.forEach((_, i) => i && (rivals[i] = 0.35 + Math.random() * 0.5));
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  for (const id of ['hud', 'board', 'dock']) $(id).classList.remove('hidden');
  $('feed').innerHTML = '';
  $('breakLabel').textContent = `Break-even ${fmt0(stake)}`;
  world.focusHQ();
  toast(`Your ${fmt0(stake)} stake bought an HQ in ${CITIES[store.city].name}. Now build it into something worth more.`, 'you');
  after(2.5, () => toast('Tap a district, a rival or your HQ to make a move', 'you'));
}

// ---------- money movement ----------
function spend(cost, sunk = true) {
  R.cash -= cost;
  if (sunk) R.offset -= cost; // money that left the company (fees, campaigns)
}
/** Value that builds up on an asset over a few seconds (the visible pay-off of a move). */
function boost(amount, secs, asset) {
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
  return a.kind === 'hq' ? world.firmPos(0) : world.buildingTop(a.b, new THREE.Vector3());
}
const assetName = (a) => (a.kind === 'hq' ? 'HQ' : `${a.name} office`);

function addOffice(b, value) {
  const sector = world.buildingSector(b);
  const a = { id: 'o' + R.nextId++, kind: 'office', b, sector, name: world.sectorName(sector), value, lv: 1, trend: 0, prev: value };
  a.chip = document.createElement('button');
  a.chip.className = 'lbl office';
  a.chip.onclick = () => openSheet({ type: 'asset', id: a.id });
  labelsEl.appendChild(a.chip);
  R.assets.push(a);
  return a;
}
function removeOffice(a, toFirm = -1) {
  R.assets.splice(R.assets.indexOf(a), 1);
  a.chip.remove();
  world.grow(a.b, 0);
  world.assign(a.b, toFirm);
}

// ---------- player moves ----------
const cooling = (key) => Math.max(0, (R.cool[key] || 0) - R.t);
function roll(chance) {
  return Math.random() < chance;
}

const MOVES = {
  openOffice(sector) {
    const cost = unit();
    const b = world.claim(0, sector);
    if (!b) return;
    spend(cost, false);
    const a = addOffice(b, cost);
    boost(cost * 0.3, 6, a);
    const pos = assetPos(a);
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => world.burst(pos, 0xffd54a, 12));
    toast(`Opened an office in ${a.name}`, 'you');
    openSheet({ type: 'asset', id: a.id });
  },
  blitz(sector) {
    const cost = unit() * 0.5;
    const mine = R.assets.filter((a) => a.sector === sector);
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
    world.burst(assetPos(a), 0xffd54a, 14);
    toast(`${assetName(a)} upgraded to level ${a.lv}`, 'you');
  },
  sell(a) {
    const got = a.value * 0.92;
    R.cash += got;
    R.offset -= a.value * 0.08;
    toast(`Sold your ${assetName(a)}`, 'you', got);
    removeOffice(a);
    closeSheet();
  },
  hire() {
    const cost = unit() * 0.8;
    spend(cost);
    R.talent++;
    boost(cost * 1.45, 10, hqAsset());
    world.burst(world.firmPos(0), 0x4f6bff, 16);
    toast(`Hired a star team — income +12%`, 'you', -cost);
  },
  raise() {
    const nw = netWorth();
    const got = nw * 0.35;
    const assets = nw - R.cash;
    // new investors: cash comes in, existing holdings are diluted
    R.assets.forEach((a) => (a.value *= 1 - (got * 0.85) / assets));
    R.cash += got;
    R.offset += got * 0.15;
    R.cool.raise = R.t + 35;
    world.burst(world.firmPos(0), [0x12b886, 0xffd54a], 30, { up: 10 });
    toast('Funding round closed — cash in, holdings diluted', 'you', got);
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
  bid(i) {
    const cost = unit() * 1.2;
    const b = world.rivalBuilding(i);
    if (!b) return;
    R.cool['bid' + i] = R.t + 14;
    spend(cost); // held in escrow until the bid resolves
    const pos = world.buildingTop(b, new THREE.Vector3());
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => {
      if (!R || R.over) return;
      if (roll(0.5) && world.buildingSector(b) >= 0) {
        world.assign(b, 0);
        const a = addOffice(b, cost);
        R.offset += cost * 1.5;
        bump(a, cost * 0.5);
        rivals[i] *= 0.88;
        world.burst(pos, 0xffd54a, 20);
        toast(`Hostile bid won — ${FIRMS[i].name}'s ${a.name} office is yours`, 'pos');
      } else {
        R.cash += cost * 0.6;
        R.offset += cost * 0.6;
        world.burst(pos, 0xff5263, 12);
        toast(`${FIRMS[i].name} fought off your bid`, 'neg', -cost * 0.4);
      }
    });
  },
  partner(i) {
    const cost = unit() * 0.5;
    spend(cost);
    R.allies[i] = R.t + 45;
    boost(cost * 1.3, 8, hqAsset());
    world.arc(world.firmPos(0), world.firmPos(i), 0x12b886);
    toast(`Partnership with ${FIRMS[i].name} — they won't move against you for a while`, 'you', -cost);
  },
  defend() {
    const th = R.threat;
    if (!th || th.defended) return;
    spend(th.cost);
    th.defended = true;
    world.burst(assetPos(th.asset), 0x4f6bff, 16, { up: 7 });
    renderThreat();
  },
};

// ---------- sheets: what you can do with the thing you tapped ----------
let sheet = null;
function openSheet(s) {
  if (!R || R.over) return;
  sheet = s;
  if (s.type === 'sector') world.focusOn(world.padPos(s.i));
  else if (s.type === 'rival') world.focusOn(world.firmPos(s.i));
  else if (s.type === 'asset') {
    const a = R.assets.find((x) => x.id === s.id);
    if (a) world.focusOn(assetPos(a));
  }
  renderSheet(true);
}
function closeSheet() {
  sheet = null;
  $('sheet').classList.add('hidden');
}
const heatWord = (h) => (h > 1.25 ? ['▲ Hot', 'pos'] : h < 0.8 ? ['▼ Cooling', 'neg'] : ['● Steady', '']);

function sheetModel() {
  const s = sheet;
  const cash = R.cash;
  const act = (label, cost, fn, opt = {}) => ({ label, cost, fn, ...opt, off: opt.off || (cost > cash ? 'Not enough cash' : '') });
  if (s.type === 'list') {
    if (s.what === 'assets')
      return {
        title: '🏢 Your portfolio',
        sub: `${R.assets.length - 1} office${R.assets.length === 2 ? '' : 's'} · earning ${fmt(R.income)}/s`,
        items: R.assets.map((a) => ({ label: `${a.kind === 'hq' ? '★' : SECTORS[a.sector].icon} ${assetName(a)}${a.lv > 1 ? ' · Lv ' + a.lv : ''}`, right: fmt(a.value), trend: a.trend, go: { type: 'asset', id: a.id } })),
      };
    if (s.what === 'sectors')
      return {
        title: '🏙️ Districts',
        sub: 'Open offices where the market is hot',
        items: SECTORS.map((sec, i) => ({ label: `${sec.icon} ${world.sectorName(i)} · ${sec.name}`, right: heatWord(R.heat[i])[0], cls: heatWord(R.heat[i])[1], go: { type: 'sector', i } })),
      };
    return {
      title: '⚔️ Rivals',
      sub: 'Poach, partner or take their buildings',
      items: FIRMS.slice(1).map((f, k) => ({ label: f.name + (R.allies[k + 1] > R.t ? ' · 🤝 partner' : ''), right: fmt(rivals[k + 1] * R.stake), dot: hex(f.color), go: { type: 'rival', i: k + 1 } })),
    };
  }
  if (s.type === 'sector') {
    const mine = R.assets.filter((a) => a.sector === s.i);
    const [hw, hc] = heatWord(R.heat[s.i]);
    const cd = cooling('blitz' + s.i);
    return {
      title: `${SECTORS[s.i].icon} ${world.sectorName(s.i)}`,
      sub: `${SECTORS[s.i].name} district`,
      stats: [['Market', hw, hc], ['Your offices', mine.length], ['Held here', fmt(mine.reduce((t, a) => t + a.value, 0))]],
      actions: [
        act('Open an office', unit(), () => MOVES.openOffice(s.i), { hint: 'Buys a building that earns income and grows with this district', off: R.assets.length > MAX_OFFICES ? 'Portfolio is full' : '' }),
        act('Marketing blitz', unit() * 0.5, () => MOVES.blitz(s.i), { hint: 'Boosts the value of your offices here', off: !mine.length ? 'Needs an office here' : cd ? `Ready in ${Math.ceil(cd)}s` : '' }),
      ],
    };
  }
  if (s.type === 'rival') {
    const f = FIRMS[s.i];
    const ally = R.allies[s.i] > R.t;
    return {
      title: f.name,
      dot: hex(f.color),
      sub: ally ? `🤝 Partner for ${Math.ceil(R.allies[s.i] - R.t)}s more` : 'Rival firm',
      stats: [['Worth', fmt(rivals[s.i] * R.stake)], ['vs you', rivals[s.i] * R.stake > netWorth() ? 'Ahead' : 'Behind', rivals[s.i] * R.stake > netWorth() ? 'neg' : 'pos']],
      actions: [
        act('Poach their talent', unit() * 0.6, () => MOVES.poach(s.i), { hint: '70% chance · grows your HQ', off: ally ? 'They are your partner' : cooling('poach' + s.i) ? `Ready in ${Math.ceil(cooling('poach' + s.i))}s` : '' }),
        act('Hostile bid for an office', unit() * 1.2, () => MOVES.bid(s.i), { hint: '50% chance · win a building worth 1.5× the bid', off: ally ? 'They are your partner' : R.assets.length > MAX_OFFICES ? 'Portfolio is full' : cooling('bid' + s.i) ? `Ready in ${Math.ceil(cooling('bid' + s.i))}s` : '' }),
        act('Form a partnership', unit() * 0.5, () => MOVES.partner(s.i), { hint: 'They stop attacking you for 45s', off: ally ? 'Already partners' : '' }),
      ],
    };
  }
  const a = R.assets.find((x) => x.id === s.id);
  if (!a) return null;
  const stats = [['Value', fmt(a.value)], ['Earning', fmt(a.value * yieldOf(a) * R.demand) + '/s'], ['Trend', (a.trend >= 0 ? '▲ ' : '▼ ') + Math.abs(a.trend * 100).toFixed(1) + '%/s', a.trend >= 0 ? 'pos' : 'neg']];
  if (a.kind === 'hq') {
    const cd = cooling('raise');
    return {
      title: '★ Your HQ',
      sub: `Talent level ${R.talent} · income +${R.talent * 12}%`,
      stats,
      actions: [
        act('Hire a star team', unit() * 0.8, MOVES.hire, { hint: '+12% income from everything you own' }),
        act('Raise a funding round', 0, MOVES.raise, { hint: `Get ${fmt(netWorth() * 0.35)} cash now · dilutes your holdings`, off: cd ? `Ready in ${Math.ceil(cd)}s` : '', free: true }),
      ],
    };
  }
  return {
    title: `${SECTORS[a.sector].icon} ${assetName(a)}`,
    sub: `Level ${a.lv} · ${SECTORS[a.sector].name} is ${heatWord(R.heat[a.sector])[0].slice(2).toLowerCase()}`,
    stats,
    actions: [
      act('Upgrade', Math.max(0.03 * R.stake, a.value * 0.5), () => MOVES.upgrade(a), { hint: 'Adds floors: more value, +10% income', off: a.lv >= 5 ? 'Max level' : '' }),
      act('Sell', 0, () => MOVES.sell(a), { hint: `Cash out ${fmt(a.value * 0.92)} (8% fee)`, free: true }),
    ],
  };
}

let sheetM = null; // model behind the sheet that is on screen
const rightOf = (it) => `${it.right}${it.trend == null ? '' : it.trend >= 0 ? ' ▲' : ' ▼'}`;
const rightCls = (it) => it.cls || (it.trend == null ? '' : it.trend >= 0 ? 'pos' : 'neg');
const costOf = (a) => a.off || (a.free ? 'Free' : fmt(a.cost));

function renderSheet(fresh) {
  const el = $('sheet');
  if (!sheet || !R || R.over) return el.classList.add('hidden');
  const m = sheetModel();
  if (!m) return closeSheet();
  sheetM = m;
  const dot = m.dot ? `<span class="dot" style="background:${m.dot}"></span>` : '';
  let html = `<div class="sh-head"><div><div class="sh-title">${dot}${m.title}</div><div class="sh-sub">${m.sub || ''}</div></div><button class="icon-btn" data-x>✕</button></div>`;
  if (m.stats) html += `<div class="sh-stats">${m.stats.map(([k, v, c]) => `<div><span>${k}</span><b class="${c || ''}">${v}</b></div>`).join('')}</div>`;
  if (m.items)
    html += `<div class="sh-list">${m.items
      .map((it, k) => `<button class="sh-item" data-go="${k}">${it.dot ? `<span class="dot" style="background:${it.dot}"></span>` : ''}<span class="nm">${it.label}</span><b class="${rightCls(it)}">${rightOf(it)}</b></button>`)
      .join('')}</div>`;
  if (m.actions)
    html += `<div class="sh-acts">${m.actions
      .map((a, k) => `<button class="act" data-act="${k}" ${a.off ? 'disabled' : ''}><span class="a-l">${a.label}</span><span class="a-c">${costOf(a)}</span><span class="a-h">${a.hint || ''}</span></button>`)
      .join('')}</div>`;
  el.innerHTML = html;
  el.classList.remove('hidden');
  if (fresh) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  el.querySelector('[data-x]').onclick = closeSheet;
  el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => openSheet(sheetM.items[+b.dataset.go].go)));
  el.querySelectorAll('[data-act]').forEach(
    (b) =>
      (b.onclick = () => {
        const a = sheetM.actions[+b.dataset.act];
        if (!R || R.over || a.off || (!a.free && a.cost > R.cash)) return;
        a.fn();
        if (sheet) renderSheet();
      })
  );
}

/** Live numbers are patched into the existing buttons so a tap in progress is never lost. */
function refreshSheet() {
  const el = $('sheet');
  if (!sheet || !R || R.over) return;
  const m = sheetModel();
  if (!m) return closeSheet();
  const items = el.querySelectorAll('.sh-item');
  const acts = el.querySelectorAll('.act');
  const stats = el.querySelectorAll('.sh-stats b');
  if (m.title !== sheetM.title || items.length !== (m.items || []).length || acts.length !== (m.actions || []).length || stats.length !== (m.stats || []).length) return renderSheet();
  sheetM = m;
  el.querySelector('.sh-sub').textContent = m.sub || '';
  stats.forEach((b, k) => {
    b.textContent = m.stats[k][1];
    b.className = m.stats[k][2] || '';
  });
  items.forEach((b, k) => {
    b.querySelector('.nm').textContent = m.items[k].label;
    b.lastChild.textContent = rightOf(m.items[k]);
    b.lastChild.className = rightCls(m.items[k]);
  });
  acts.forEach((b, k) => {
    const a = m.actions[k];
    b.disabled = !!a.off;
    b.querySelector('.a-c').textContent = costOf(a);
    b.querySelector('.a-h').textContent = a.hint || '';
  });
}

// ---------- market shocks ----------
function raiseThreat(ev) {
  const offices = R.assets.filter((a) => a.kind === 'office');
  const asset = offices.length && Math.random() < 0.75 ? pick(offices) : hqAsset();
  const [tpl, button, kind] = pick(BAD);
  const rival = 1 + ((Math.random() * 5) | 0);
  const client = pick(CLIENTS);
  const ctx = { rival, client, asset: assetName(asset) };
  const th = { ev, asset, kind, rival, ctx, text: fill(tpl, ctx), button, cost: unit() * 0.4, until: ev.t, defended: false };
  if (kind === 'rival' && R.allies[rival] > R.t) {
    th.defended = true;
    th.ally = true;
    toast(`${FIRMS[rival].name} was eyeing your ${assetName(asset)} — your partnership held`, 'pos');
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
    const sectors = [...new Set(R.assets.filter((a) => a.kind === 'office').map((a) => a.sector))];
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
  const w = R.assets.map((a) => a.value * (a.sector < 0 ? 1 : rest >= 0 ? R.heat[a.sector] : 2.1 - R.heat[a.sector]));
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
    [...R.assets].forEach((a, k) => a.kind === 'office' && setTimeout(() => R && R.assets.includes(a) && removeOffice(a, rival), 200 + k * 180));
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
  for (const id of ['result', 'hud', 'board', 'actions', 'dock', 'sheet']) $(id).classList.add('hidden');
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
    .map((r, n) => `<div class="row${r.i ? '' : ' me'}${r.val <= 0 ? ' out' : ''}"><span class="n">${n + 1}</span><span class="dot" style="background:${hex(r.f.color)}"></span><span class="nm">${r.f.name}</span><span class="v">${fmt0(Math.round(r.val * 100) / 100)}</span></div>`)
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
    if (!R.over) tick(dt);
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
document.querySelectorAll('#dock [data-list]').forEach((b) => (b.onclick = () => openSheet({ type: 'list', what: b.dataset.list })));
$('dockHq').onclick = () => openSheet({ type: 'asset', id: 'hq' });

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
