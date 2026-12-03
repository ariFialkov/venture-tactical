import * as THREE from 'three';
import { createScene, FIRMS, SECTORS } from './scene.js';
import { CITIES } from './cities.js';
import { ic, icAt, rich, hydrate } from './icons.js';
import { RTP, P_OFFER, buildScript, mulberry32, drawOutcome, randomSeed, sha256Hex } from './fair.js';

const $ = (id) => document.getElementById(id);
const fmt = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = (x) => '$' + x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const pick = (arr, r = Math.random) => arr[(r() * arr.length) | 0];
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(2 * Math.PI * r());

const STAKES = [10, 25, 50, 100, 250];
const START = 0.3; // your HQ + seed cash are worth 30% of the stake on day one
const MAX_OFFICES = 8;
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
  const sector = ctx.sector ?? (Math.random() * IND.length) | 0;
  return tpl
    .replace('{rival2}', FIRMS[rival2].name)
    .replace('{rival}', FIRMS[rival].name)
    .replace('{sector}', IND[sector].name)
    .replace('{place}', world.sectorName(IND[sector].zone))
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
  el.onclick = () => R && openSheet(i ? { type: 'rival', i } : { type: 'hq' });
  labelsEl.appendChild(el);
  return el;
});
const sectorLabels = SECTORS.map((s, i) => {
  const el = document.createElement('button');
  el.className = 'lbl sector';
  el.onclick = () => R && openSheet({ type: 'expand', z: i });
  labelsEl.appendChild(el);
  return el;
});
function relabel() {
  SECTORS.forEach((s, i) => (sectorLabels[i].innerHTML = `${ZI[i]} <b>${world.sectorName(i)}</b> <span>· ${ZONES[i]}</span><i class="heat"></i>`));
}
function seedMarket() {
  for (let k = 0; k < 45; k++) {
    const z = (Math.random() * SECTORS.length) | 0;
    if (world.freeIn(z).length > 10) world.addHolding(1 + (k % 5), z); // always leave room for the player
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
  el.innerHTML = `<span class="t">${rich(text)}</span>${d}`;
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
// Industries and the industry web
// =====================================================================
// kind of signature move: cash (money now), gamble (chance of a big win),
// network (lifts every venture), self (lifts this venture), hedge (blocks a threat)
const IND = [
  { name: 'Agriculture', icon: '{i:agri}', zone: 3, noun: 'food depot', subs: ['Crops', 'Cattle', 'Poultry'], blurb: 'Safe and simple. Steady from day one, with room to grow into processing and retail.', use: ['Sell the harvest', 'Turns produce into cash right now', 'cash'] },
  { name: 'Finance', icon: '{i:finance}', zone: 4, noun: 'branch', subs: ['Banking', 'Insurance', 'Venture capital', 'Private equity'], blurb: 'Hard to master. Hedges protect you and every deal with another firm goes further.', use: ['Hedge the book', 'Automatically blocks the next threat', 'hedge'] },
  { name: 'Entertainment', icon: '{i:ent}', zone: 0, noun: 'studio', subs: ['Sports', 'TV & movies', 'Music', 'Gaming'], blurb: 'Hit-driven. Viral stunts are risky but pay big when they land.', use: ['Viral stunt', '55% chance of a hit worth 3× the cost', 'gamble', 0.55, 3] },
  { name: 'Healthcare', icon: '{i:health}', zone: 2, noun: 'clinic', subs: ['Pharmaceuticals', 'Medical equipment', 'Care facilities'], blurb: 'Slow approvals, large rewards. Fast-tracking a product can make the round.', use: ['Fast-track approval', '50% chance of approval worth 3.4× the cost', 'gamble', 0.5, 3.4] },
  { name: 'Education', icon: '{i:edu}', zone: 2, noun: 'campus', subs: ['Schools', 'Universities', 'Learning tools'], blurb: 'Modest margins, but licensing your curriculum lifts everything you own.', use: ['License curriculum', 'Lifts every venture you own', 'network'] },
  { name: 'Energy', icon: '{i:energy}', zone: 1, noun: 'power plant', subs: ['Oil & gas', 'Nuclear', 'Wind', 'Solar', 'Hydro'], blurb: 'Everything runs on it. Supply contracts lift your whole group.', use: ['Supply contract', 'Lifts every venture you own', 'network'] },
  { name: 'Transportation', icon: '{i:transport}', zone: 1, noun: 'depot', subs: ['Aviation', 'Railways', 'Roads', 'Maritime'], blurb: 'The connector. New routes lift every venture you own.', use: ['Add a route', 'Lifts every venture you own', 'network'] },
  { name: 'Real Estate', icon: '{i:realestate}', zone: 4, noun: 'property', subs: ['Residential', 'Commercial', 'Industrial'], blurb: 'Needs capital and patience, but lets you buy ANY building in the city.', use: ['Lease out', 'Turns rent into cash right now', 'cash'] },
  { name: 'Retail', icon: '{i:retail}', zone: 3, noun: 'store', subs: ['Softlines', 'Hardlines', 'Grocery & convenience'], blurb: 'Lives on product and marketing. Flash sales turn stock into cash.', use: ['Flash sale', 'Turns stock into cash right now', 'cash'] },
  { name: 'Manufacturing', icon: '{i:factory}', zone: 1, noun: 'factory', subs: ['Consumer goods', 'Machinery', 'Food processing'], blurb: 'A quick, consistent buck with an average ceiling, and the best-connected node in the web.', use: ['Automate the lines', 'A sure, solid lift to this factory', 'self'] },
  { name: 'Construction', icon: '{i:construction}', zone: 1, noun: 'yard', subs: ['Residential', 'Commercial', 'Infrastructure'], blurb: 'Lumpy income. Government contracts are a coin-flip worth taking.', use: ['Bid on a government contract', '45% chance of a contract worth 3.6× the cost', 'gamble', 0.45, 3.6] },
  { name: 'Hospitality', icon: '{i:hospitality}', zone: 3, noun: 'hotel', subs: ['Hotels', 'Travel', 'Food & drink'], blurb: 'All about location: a goldmine in a tourist city, cut-throat elsewhere.', use: ['Seasonal promotion', 'Fills the rooms: cash right now', 'cash'] },
  { name: 'Technology', icon: '{i:tech}', zone: 0, noun: 'lab', subs: ['Software', 'Hardware', 'AI'], blurb: 'Cannot be your first industry. The hardest to unlock and the fastest to grow.', use: ['Launch an invention', '60% chance of a breakthrough worth 4× the cost', 'gamble', 0.6, 4] },
];
const TECH = 12;
const REAL = 7;
const ZI = ['tech', 'factory', 'health', 'retail', 'finance'].map((n) => ic(n));
const ZONES = ['Tech & Media', 'Industry & Energy', 'Health & Education', 'Retail & Leisure', 'Finance & Property'];
// The industry web: [a, b, difficulty]. 1 = easy (green), 2 = medium (amber), 3 = hard (red).
const EDGES = [
  [0, 9, 1], [0, 8, 2], [0, 11, 2], [9, 8, 1], [9, 10, 2], [9, 5, 2], [9, 6, 1], [8, 11, 1], [8, 2, 2], [11, 2, 1], [11, 7, 2], [7, 10, 1],
  [7, 1, 2], [10, 5, 2], [10, 6, 2], [5, 6, 1], [1, 3, 2], [3, 4, 1], [4, 2, 2], [5, 12, 3], [1, 12, 3], [4, 12, 3], [9, 12, 3],
];
const WEB_XY = [[38, 34], [236, 158], [128, 214], [286, 216], [206, 222], [200, 30], [284, 58], [150, 142], [46, 112], [118, 64], [206, 90], [48, 192], [284, 128]];
const NEED = [0, 2, 3, 5]; // venture levels needed in the neighbouring industry
const FEE = [0, 0.6, 1, 1.6];
const DIFF = ['', 'Easy', 'Medium', 'Hard'];
const neighbours = (i) => EDGES.filter((e) => e[0] === i || e[1] === i).map((e) => (e[0] === i ? e[1] : e[0]));
// What each city is good and bad at.
const CITY_FX = {
  london: { boom: [1, 4], slow: [0] },
  paris: { boom: [11, 2], slow: [5] },
  newyork: { boom: [1, 2], slow: [0] },
  tokyo: { boom: [12, 6, 9], slow: [5] },
  hongkong: { boom: [1, 6, 7], slow: [0] },
  sanfrancisco: { boom: [12, 3], slow: [9] },
  dubai: { boom: [7, 11, 5], slow: [0] },
  sydney: { boom: [11, 0, 4], slow: [9] },
};
const cityFx = (i) => {
  const fx = CITY_FX[store.city] || { boom: [], slow: [] };
  return fx.boom.includes(i) ? 1.25 : fx.slow.includes(i) ? 0.85 : 1;
};
// News: [headline, industries it lifts, industries it hurts]
const NEWS = [
  ['Interest rates cut', [7, 10, 1], []],
  ['Interest rates hiked', [], [7, 10]],
  ['Tourism season spike', [11, 6, 2], []],
  ['Commodity price shock', [5, 0], [9, 6]],
  ['AI breakthrough announced', [12, 4], [2]],
  ['Port congestion crisis', [], [6, 8, 9]],
  ['Green energy subsidy', [5, 10], []],
  ['Vaccine approval', [3], []],
  ['Drug recall and lawsuits', [], [3]],
  ['Blockbuster release', [2, 8], []],
  ['Consumer confidence surges', [8, 11, 2], []],
  ['Consumer confidence collapses', [], [8, 11]],
  ['Housing market bubble', [7, 10, 1], []],
  ['Government infrastructure bill', [10, 6, 9], []],
  ['Drought and water shortage', [], [0, 11]],
  ['Bumper harvest', [0, 8], []],
  ['New dietary craze', [0, 8, 3], []],
  ['Banking wobble', [], [1, 7]],
  ['IPO frenzy', [1, 12], []],
  ['Cyberattack and data leak', [], [12, 1]],
  ['High-speed rail launch', [6, 10], []],
  ['Tax reform passes', [1, 9, 8], []],
  ['University research patent', [4, 3, 12], []],
  ['Entertainment industry strike', [], [2]],
  ['Supply chain restructuring', [9, 6], []],
  ['Heat wave', [5], [0, 10]],
  ['Remote work surge', [12, 4], [7, 6]],
  ['Festival season', [2, 11], []],
];
const ALLOC = [
  ['Property', 'A bigger HQ and first premises', { hq: 0.2, v: 0.08, cash: 0.02 }],
  ['People', 'Start with an engineering team (+12% income)', { hq: 0.17, v: 0.07, cash: 0.06, eng: 1 }],
  ['Cash', 'Keep a reserve for early moves', { hq: 0.13, v: 0.06, cash: 0.11 }],
];
const GOALS = [
  ['Break even', () => netWorth() >= R.stake],
  ['Operate in 3 industries', () => IND.filter((_, i) => present(i)).length >= 3],
  ['Hold a monopoly', () => IND.some((_, i) => monopoly(i))],
  ['Acquire a rival firm', () => R.assets.some((a) => a.kind === 'sub')],
  ['Own 5 ventures', () => R.assets.filter((a) => a.kind === 'venture').length >= 5],
  ['Reach #1 in the city', () => rivals.every((r, i) => !i || r * R.stake < netWorth())],
  ['Build a level 3 venture', () => R.assets.some((a) => a.kind === 'venture' && a.lv >= 3)],
  ['Unlock 2 new industries', () => R.unlocked.size >= 3],
];

// =====================================================================
// Round simulation
// =====================================================================
// drawOutcome() fixes the round's script before it starts: a ladder of exit offers
// that rises to a hidden peak, then what happens if the peak offer is refused.
// The simulation walks net worth from one scripted level to the next (startSeg);
// player moves shift value between cash and assets and push net worth above or
// below that path for a while (R.offset). The only thing that changes the payout
// is which offer the player takes.

const netWorth = () => R.cash + R.assets.reduce((s, a) => s + a.value, 0);
const unit = () => Math.max(0.03 * R.stake, 0.07 * netWorth()); // price scale for moves
const hqAsset = () => R.assets[0];
const ventures = (i) => R.assets.filter((a) => a.kind === 'venture' && a.ind === i);
const present = (i) => R.assets.some((a) => a.ind === i);
const levels = (i) => R.assets.reduce((s, a) => s + (a.ind !== i ? 0 : a.kind === 'sub' ? 3 : a.lv), 0);
const rivalsIn = (i) => R.rivalInd.filter((x, k) => k && x === i && !isSub(k)).length;
/** Your share of an industry in this city: your ventures against independents and rivals. */
const share = (i) => {
  const mine = ventures(i).length + (R.assets.some((a) => a.kind === 'sub' && a.ind === i) ? 3 : 0);
  return mine / (mine + 2 + 3 * rivalsIn(i));
};
const monopoly = (i) => share(i) > 0.5;
const links = (i) => neighbours(i).filter(present).length;
/** Industry multiplier of an asset: home industry, synergy with neighbours in the web, monopoly, city. */
function syn(a) {
  if (a.kind === 'hq') return 1;
  return (1 + (a.ind === R.core ? 0.25 : 0) + 0.15 * Math.min(3, links(a.ind)) + (monopoly(a.ind) ? 0.5 : 0)) * cityFx(a.ind);
}
const synTags = (i) =>
  [i === R.core ? 'Home +25%' : '', links(i) ? `Synergy +${15 * Math.min(3, links(i))}%` : '', monopoly(i) ? 'Monopoly +50%' : '', cityFx(i) > 1 ? 'City +25%' : cityFx(i) < 1 ? 'City −15%' : ''].filter(Boolean).join(' · ');
const yieldOf = (a) => 0.02 * (1 + 0.12 * R.dept.eng) * (1 + 0.1 * (a.lv - 1)) * syn(a) * (R.offshore > R.t ? 1.2 : 1);
const payoff = () => 1 + 0.15 * R.dept.sales; // Sales team makes every move pay more
const legalMul = () => Math.pow(0.75, R.dept.legal);
const isSub = (i) => R.assets.some((a) => a.kind === 'sub' && a.firm === i);
const isAlly = (i) => R.allies[i] > R.t;
const calm = (i) => isAlly(i) || R.sued[i] > R.t || isSub(i); // this rival will not attack right now
/** Best way to unlock industry j from one you already have. */
function route(j) {
  let best = null;
  for (const [a, b, d] of EDGES) {
    const from = a === j ? b : b === j ? a : -1;
    if (from < 0 || !R.unlocked.has(from)) continue;
    const r = { from, d, need: NEED[d], have: levels(from) };
    if (!best || r.need - r.have < best.need - best.have) best = r;
  }
  return best;
}

/** Plan the path from the current level to the next scripted level over `dur` seconds. */
function startSeg(kind, to, dur) {
  const rnd = R.rnd;
  const from = R.level;
  const up = to > from;
  const total = Math.log(to / from);
  const t0 = R.t;
  const T = t0 + dur;
  const Tg = T - 3; // the last seconds settle onto the level
  let drift = up ? Math.max(0.15, 0.65 * total + 0.1) : 0.4 * total;
  const events = [];
  for (let t = t0 + 5 + rnd() * 4; t < Tg - 4; t += 7 + rnd() * 5) events.push({ t, j: up ? (rnd() < 0.6 ? 1 : -1) * (0.05 + 0.14 * rnd()) : -(0.05 + 0.15 * rnd()) });
  if (events.length) {
    // shift the shocks so that drift + shocks add up to the planned total
    const shift = (total - drift - events.reduce((s, e) => s + e.j, 0)) / events.length;
    for (const e of events) e.j = clamp(e.j + shift, -0.6, 0.5);
    for (const e of events) if (Math.abs(e.j) < 0.03) e.j = 0; // too small to be news
  }
  drift = total - events.reduce((s, e) => s + e.j, 0);
  const phase = rnd() * 6.28;
  const pow = up ? 0.8 : 1.4; // falls start slowly, then gather pace
  Object.assign(R, {
    seg: { kind, t0, dur },
    base0: R.stake * from,
    jsum: 0,
    events,
    T,
    Tg,
    level: to,
    curve: (t) => {
      const u = clamp((t - t0) / (Tg - t0), 0, 1);
      return drift * Math.pow(u, pow) + 0.03 * Math.sin(u * 15 + phase) * Math.sin(Math.PI * u);
    },
  });
}

/** The current stretch of the script has played out: an offer arrives, or the end does. */
function segEnd() {
  const sc = R.script;
  if (R.seg.kind === 'bust') return bust();
  if (R.seg.kind === 'flop') {
    toast(fill(pick(FATAL, R.rnd)), 'neg');
    world.shake(0.5);
    return startSeg('bust', Math.max(0.01, R.level * 0.04), 7 + R.rnd() * 7);
  }
  showOffer(R.seg.kind === 'up' ? sc.ups[R.ui] : sc.downs[R.di]);
}

function showOffer(v) {
  const up = R.seg.kind === 'up';
  R.hold = true;
  R.threat = null;
  R.boosts.length = 0;
  R.offset = 0;
  closeSheet();
  $('dock').classList.add('hidden');
  // the offer is for the company exactly as it stands
  const pay = Math.round(R.stake * v * 100) / 100;
  const k = pay / netWorth();
  R.cash *= k;
  R.assets.forEach((a) => (a.value *= k));
  R.offer = { v, pay, n: ++R.offers };
  const who = pick(BUYERS, R.rnd);
  const el = $('actions');
  el.innerHTML = `<div class="card offer ${up ? '' : 'rescue'}"><div class="who">${up ? `Exit offer #${R.offer.n} · ${who} wants to buy your company` : `Rescue offer · ${who} will still take it off your hands`}</div><div class="amt">${fmt(pay)}</div><div class="off-row"><b class="${v >= 1 ? 'pos' : 'neg'}">${v.toFixed(2)}× your ${fmt0(R.stake)} stake</b></div><div class="off-btns"><button class="cta gold" id="exitBtn">Take ${fmt(pay)}</button><button class="cta hold" id="holdBtn">${up ? 'Hold out for more' : 'Refuse'}</button></div><div class="off-risk">${up ? 'Hold out and the next offer could be bigger — or this could be the peak, and your value starts to fall.' : 'Your value is falling. Refuse and it keeps falling — another offer is unlikely.'}</div></div>`;
  $('exitBtn').onclick = takeOffer;
  $('holdBtn').onclick = declineOffer;
  el.classList.remove('hidden');
  world.focusHQ();
  if (up) world.burst(world.firmPos(0), [0xffd54a, 0x12b886], 24, { up: 9 });
}

function takeOffer() {
  if (!R || !R.offer || R.over) return;
  R.over = true;
  R.paid = R.offer.pay;
  R.took = R.offer;
  $('actions').classList.add('hidden');
  world.setValue(0, R.offer.v);
  if (R.offer.v > 1) world.confetti();
  after(R.offer.v > 1 ? 1.8 : 0.7, finish);
}

function declineOffer() {
  if (!R || !R.offer || R.over) return;
  const sc = R.script;
  const rnd = R.rnd;
  R.lastOffer = R.offer;
  R.offer = null;
  R.hold = false;
  $('actions').classList.add('hidden');
  $('dock').classList.remove('hidden');
  $('breakLabel').textContent = `Break-even ${fmt0(R.stake)} · last offer ${fmt(R.lastOffer.pay)}`;
  if (R.seg.kind === 'up' && R.ui + 1 < sc.ups.length) {
    R.ui++;
    toast('You held out — the company keeps growing', 'you');
    return startSeg('up', sc.ups[R.ui], 14 + rnd() * 12);
  }
  if (R.seg.kind === 'up') {
    // that was the peak
    R.turned = true;
    after(2.5 + rnd() * 2, () => R && !R.over && toast('{i:down} The buyer walked away and the market has turned — your value is falling', 'neg'));
  } else R.di++;
  if (R.di < sc.downs.length) startSeg('down', sc.downs[R.di], 9 + rnd() * 13);
  else startSeg('bust', Math.max(0.01, R.level * 0.04), 8 + rnd() * 10);
}

/** Nothing left to sell. */
function bust() {
  R.over = true;
  R.threat = null;
  R.paid = 0;
  closeSheet();
  $('dock').classList.add('hidden');
  $('actions').classList.add('hidden');
  world.focusHQ();
  const rival = 1 + ((Math.random() * 5) | 0);
  world.arc(world.firmPos(rival), world.firmPos(0), 0xff5263, () => {
    if (!R) return;
    world.collapse(0);
    toast(`Creditors move in — ${FIRMS[rival].name} picks up what is left`, 'neg', -netWorth());
    [...R.assets].forEach((a, k) => a.b && setTimeout(() => R && R.assets.includes(a) && removeAsset(a, rival), 200 + k * 180));
    R.cash = 0;
    R.assets.forEach((a) => (a.value = 0));
    world.setValue(0, 0);
  });
  after(4.5, finish);
}

async function startRound() {
  if (state !== 'lobby' || !pending || store.balance < store.stake) return;
  state = 'round';
  const stake = store.stake;
  store.balance -= stake;
  store.nonce++;
  save();
  const proof = { seed: pending.seed, commit: pending.commit, client: store.clientSeed, nonce: store.nonce };
  const { script, rnd } = await drawOutcome(proof.seed, proof.client, proof.nonce);
  world.reset();
  const inds = IND.map((_, i) => i).sort(() => Math.random() - 0.5);
  R = {
    stake,
    script,
    rnd,
    proof,
    t: 0,
    paused: true,
    level: START,
    ui: 0,
    di: 0,
    offers: 0,
    events: [],
    jsum: 0,
    offset: 0,
    boosts: [],
    core: -1,
    sub: '',
    unlocked: new Set(),
    phantom: 0,
    monos: new Set(),
    rivalInd: [-1, ...inds.slice(0, 5)],
    goals: [...GOALS].sort(() => Math.random() - 0.5).slice(0, 3).map(([text, test]) => ({ text, test, done: false })),
    cash: stake * 0.05,
    assets: [{ id: 'hq', kind: 'hq', name: 'HQ', ind: -1, value: stake * 0.18, lv: 1, trend: 0, prev: stake * 0.18 }],
    dept: { eng: 0, sales: 0, legal: 0 },
    cool: {},
    allies: {},
    sued: {},
    weak: {},
    hedge: false,
    hype: false,
    offshore: 0,
    threat: null,
    income: 0,
    demand: 1,
    buzzLevel: 0,
    fx: IND.map(() => (Math.random() - 0.5) * 0.5),
    heat: IND.map(() => 1),
    newsT: 6,
    history: [],
    log: [],
    nextId: 1,
    over: false,
  };
  shown = netWorth();
  rivals.forEach((_, i) => i && (rivals[i] = 0.35 + Math.random() * 0.5));
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  $('feed').innerHTML = '';
  world.overview();
  foundStep1();
  $('found').classList.remove('hidden');
}

// ---------- founding: industry, first venture, fund allocation ----------
function foundStep1() {
  $('foundTitle').textContent = 'Choose your industry';
  $('foundSub').textContent = `Welcome to ${CITIES[store.city].name}. Every venture you start will be in this industry until you unlock its neighbours in the industry web.`;
  const el = $('foundBody');
  el.className = 'found-grid';
  el.innerHTML = '';
  IND.forEach((ind, i) => {
    const b = document.createElement('button');
    b.className = 'found';
    b.disabled = i === TECH;
    const n = rivalsIn(i);
    const tag = i === TECH ? '<i class="neg">Unlock in play</i>' : cityFx(i) > 1 ? '<i class="pos">{i:fire} Booming here</i>' : cityFx(i) < 1 ? '<i class="neg">{i:ice} Slow here</i>' : n ? `<i>{i:rivals} ${n} rival${n > 1 ? 's' : ''}</i>` : '<i>Open field</i>';
    b.innerHTML = rich(`<span class="f-i">${ind.icon}</span><b>${ind.name}</b>${tag}`);
    b.onclick = () => foundStep2(i);
    el.appendChild(b);
  });
}
function foundStep2(i) {
  const ind = IND[i];
  let sub = ind.subs[0];
  let alloc = 0;
  $('foundTitle').innerHTML = rich(`${ind.icon} ${ind.name}`);
  $('foundSub').textContent = ind.blurb;
  const el = $('foundBody');
  el.className = '';
  const draw = () => {
    const n = rivalsIn(i);
    el.innerHTML = rich(
      `<div class="f-facts"><span>{i:pin} ${world.sectorName(ind.zone)}</span><span>${cityFx(i) > 1 ? '{i:fire} Booming in this city' : cityFx(i) < 1 ? '{i:ice} Slow in this city' : 'Average in this city'}</span><span>${n ? `{i:rivals} ${R.rivalInd.map((x, k) => (k && x === i ? FIRMS[k].name : '')).filter(Boolean).join(', ')}` : '{i:rivals} No rival firm here'}</span></div>` +
      `<div class="f-facts"><span>{i:web} Leads to: ${neighbours(i).map((j) => IND[j].icon + ' ' + IND[j].name).join(', ')}</span></div>` +
      `<div class="sh-sec">Your first venture</div><div class="chips">${ind.subs.map((s) => `<button class="chip-b ${s === sub ? 'on' : ''}" data-sub="${s}">${s}</button>`).join('')}</div>` +
      `<div class="sh-sec">Where the ${fmt0(R.stake)} goes</div><div class="chips col">${ALLOC.map((a, k) => `<button class="chip-b ${k === alloc ? 'on' : ''}" data-al="${k}"><b>${a[0]}</b> ${a[1]}</button>`).join('')}</div>` +
      `<button class="cta" id="foundGo">Found the company</button><button class="link" id="foundBack">Pick another industry</button>`
    );
    el.querySelectorAll('[data-sub]').forEach((b) => (b.onclick = () => ((sub = b.dataset.sub), draw())));
    el.querySelectorAll('[data-al]').forEach((b) => (b.onclick = () => ((alloc = +b.dataset.al), draw())));
    $('foundGo').onclick = () => found(i, sub, ALLOC[alloc][2]);
    $('foundBack').onclick = foundStep1;
  };
  draw();
}

function found(ind, sub, al) {
  if (!R || R.core >= 0) return;
  R.core = ind;
  R.sub = sub;
  R.unlocked.add(ind);
  R.cash = R.stake * al.cash;
  hqAsset().value = hqAsset().prev = R.stake * al.hq;
  if (al.eng) for (const d in R.dept) R.dept[d] = 1;
  $('found').classList.add('hidden');
  const free = world.freeIn(IND[ind].zone);
  const b = free.sort((x, y) => y.h - x.h)[(Math.random() * Math.min(6, free.length)) | 0];
  if (b) {
    world.assign(b, 0);
    addAsset({ kind: 'venture', b, ind, name: world.info(b).place, value: R.stake * al.v });
  } else R.cash += R.stake * al.v;
  shown = netWorth();
  R.paused = false;
  if (R.script.flop) startSeg('flop', R.script.flop, 20 + R.rnd() * 10);
  else startSeg('up', R.script.ups[0], 22 + R.rnd() * 14);
  for (const id of ['hud', 'board', 'dock']) $(id).classList.remove('hidden');
  $('breakLabel').textContent = `Break-even ${fmt0(R.stake)}`;
  $('coTag').innerHTML = rich(`${IND[ind].icon} ${sub}`);
  world.focusHQ();
  toast(`You founded a ${sub} company: an HQ and a ${IND[ind].noun} in ${world.sectorName(IND[ind].zone)}`, 'you');
  after(3, () => toast('Grow the company until a buyer makes an exit offer — then take it or hold out for more', 'you'));
  after(9, () => toast('Tip: tap Expand to start ventures — new industries unlock as your ventures level up', 'you'));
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
const assetName = (a) => (a.kind === 'hq' ? 'HQ' : a.kind === 'sub' ? a.name : `${a.name} ${IND[a.ind].noun}`);
const floors = (b) => Math.max(2, Math.round(world.info(b).h * 4));
/** Asking price of a building: bigger and better-located costs more. */
const priceOf = (b) => unit() * (0.5 + 0.2 * Math.min(world.info(b).h, 7)) * (world.info(b).sector < 0 ? 0.7 : 1);
/** Industries you could run from this building. Real Estate works anywhere. */
const usesFor = (b) => [...R.unlocked].filter((i) => i === REAL || IND[i].zone === world.info(b).sector);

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
function unlock(j, why) {
  R.unlocked.add(j);
  world.burst(world.firmPos(0), [0x4f6bff, 0xffd54a], 26, { up: 9 });
  toast(`{i:unlock} ${IND[j].name} unlocked (${why}) — find it under Expand`, 'pos');
}
/** Milestones and monopolies are checked a couple of times a second. */
function checkGoals() {
  for (const g of R.goals)
    if (!g.done && g.test()) {
      g.done = true;
      boost(unit() * 1.5, 8, hqAsset());
      world.burst(world.firmPos(0), [0xffd54a, 0x12b886], 30, { up: 10 });
      toast(`{i:flag} Milestone reached: ${g.text}`, 'pos');
      if (R.goals.every((x) => x.done)) {
        R.phantom++;
        toast('All milestones done — a bonus industry is yours', 'pos');
      }
    }
  // industries unlock on their own once you are strong enough next door
  IND.forEach((ind, j) => {
    const r = !R.unlocked.has(j) && route(j);
    if (r && r.have >= r.need) unlock(j, `your ${IND[r.from].name} business opened the door`);
  });
  if (R.phantom > 0) {
    R.phantom--;
    const locked = IND.map((_, j) => j).filter((j) => !R.unlocked.has(j));
    if (locked.length) unlock(locked.includes(TECH) ? TECH : pick(locked), 'a phantom branch');
  }
  IND.forEach((ind, i) => {
    if (monopoly(i) && !R.monos.has(i)) {
      R.monos.add(i);
      R.phantom++;
      toast(`{i:crown} You hold a monopoly in ${ind.name}: +50% there, and a bonus industry`, 'pos');
    }
  });
}

// ---------- player moves ----------
const cooling = (key) => Math.max(0, (R.cool[key] || 0) - R.t);
const roll = (chance) => Math.random() < chance;
const fx = (pos, color = 0xffd54a, n = 14) => world.burst(pos, color, n);
/** A covert move went wrong. */
function caught(what, cost) {
  const fine = cost * 1.5;
  R.offset -= fine;
  bump(hqAsset(), -fine);
  R.cool.covert = R.t + 30;
  world.shake(0.3);
  toast(`{i:warn} Caught: ${what}. Regulators fine you and are watching`, 'neg', -fine);
}

const MOVES = {
  /** Start a venture in a specific free building. */
  buy(b, ind) {
    const cost = priceOf(b);
    if (world.info(b).owner >= 0 || cost > R.cash || !R.unlocked.has(ind)) return;
    spend(cost, false);
    world.assign(b, 0);
    const a = addAsset({ kind: 'venture', b, ind, name: world.info(b).place, value: cost });
    boost(cost * 0.3 * syn(a), 6, a);
    const pos = assetPos(a);
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => fx(pos));
    toast(`Opened a ${IND[ind].noun} in ${a.name}`, 'you');
    openSheet({ type: 'asset', id: a.id });
  },
  /** Start a venture in a building picked for you in the industry's district. */
  open(ind) {
    const free = world.freeIn(IND[ind].zone).filter((b) => priceOf(b) <= R.cash);
    if (free.length) MOVES.buy(pick(free), ind);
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
  /** Each industry has its own signature move. */
  use(a) {
    R.cool['use' + a.id] = R.t + 20;
    const pos = assetPos(a);
    if (a.kind === 'sub') {
      const got = a.value * 0.15;
      a.value -= got;
      R.cash += got;
      return toast(`${a.name} paid you a dividend`, 'pos', got);
    }
    const cost = unit() * 0.4;
    const [label, , kind, chance, mult] = IND[a.ind].use;
    spend(cost);
    if (kind === 'cash') {
      R.cash += cost * 1.4;
      R.offset += cost * 1.4;
      fx(pos, 0x12b886, 18);
      toast(`${label} at your ${assetName(a)}`, 'pos', cost * 0.4);
    } else if (kind === 'network') {
      const all = R.assets.filter((x) => x.kind !== 'hq');
      all.forEach((x) => {
        boost((cost * 1.7) / all.length, 8, x);
        if (x !== a) world.arc(pos, assetPos(x), 0xffb300);
      });
      toast(`${label}: every venture you own gets a lift`, 'you', -cost);
    } else if (kind === 'self') {
      boost(cost * 1.8, 8, a);
      fx(pos, 0x4f6bff, 20);
      toast(`${label} at your ${assetName(a)}`, 'you', -cost);
    } else if (kind === 'gamble') {
      if (roll(chance)) {
        boost(cost * mult, 6, a);
        fx(pos, 0x12b886, 30);
        toast(`${label} paid off at your ${assetName(a)}!`, 'pos');
      } else toast(`${label} flopped at your ${assetName(a)}`, 'neg', -cost);
    } else {
      R.hedge = true;
      toast('Hedge in place: the next threat is covered', 'you', -cost);
    }
  },
  /** One step up for the whole team: more income, bigger pay-offs, cheaper defence. */
  hire() {
    const cost = unit() * (1 + 0.3 * R.dept.eng);
    spend(cost);
    for (const d in R.dept) R.dept[d]++;
    boost(cost * 1.5, 10, hqAsset());
    fx(world.firmPos(0), 0x4f6bff, 16);
    toast(`Team grown to level ${R.dept.eng} — more income, bigger pay-offs, cheaper defence`, 'you', -cost);
  },
  raise() {
    const nw = netWorth();
    const got = nw * 0.3;
    const assets = nw - R.cash;
    if (assets <= 0) return;
    // new investors: cash comes in, existing holdings are diluted
    R.assets.forEach((a) => (a.value *= 1 - Math.min(0.9, (got * 0.85) / assets)));
    R.cash += got;
    R.offset += got * 0.15;
    R.cool.raise = R.t + 30;
    world.burst(world.firmPos(0), [0x12b886, 0xffd54a], 30, { up: 10 });
    toast('Funding round closed — cash in, holdings diluted', 'you', got);
  },
  /** The one covert move: a big edge, or a fine. */
  risky() {
    const cost = unit() * 0.6;
    spend(cost);
    R.cool.risky = R.t + 20;
    if (roll(0.6)) {
      boost(cost * 2.6, 6, hqAsset());
      toast('Your insider tip pays off', 'pos');
    } else caught('insider trading', cost);
  },
  /** Go after a rival: poach people, sue, undercut. One roll. */
  raid(i) {
    const cost = unit() * 0.6;
    spend(cost);
    R.cool['raid' + i] = R.t + 14;
    world.arc(world.firmPos(0), world.firmPos(i), 0xff5263, () => {
      if (!R || R.over) return;
      if (roll(0.65)) {
        boost(cost * 2, 8, hqAsset());
        rivals[i] *= 0.88;
        R.sued[i] = R.t + 25;
        R.weak[i] = R.t + 30;
        world.arc(world.firmPos(i), world.firmPos(0), 0x12b886);
        toast(`Raid on ${FIRMS[i].name} worked: you took people and clients, and they are weakened`, 'pos');
      } else toast(`${FIRMS[i].name} saw your raid coming`, 'neg', -cost);
    });
  },
  /** Hostile bid for one rival-owned building (a tapped one, or any of theirs). */
  bid(i, target, ind) {
    const b = target || world.rivalBuilding(i);
    if (!b) return;
    const info = world.info(b);
    if (ind == null) ind = usesFor(b)[0];
    if (ind == null) return;
    const cost = target ? priceOf(b) * 1.3 : unit() * 1.2;
    R.cool['bid' + i] = R.t + 14;
    spend(cost); // held in escrow until the bid resolves
    const pos = world.buildingTop(b, new THREE.Vector3());
    const odds = 0.5 + (R.weak[i] > R.t ? 0.2 : 0);
    world.arc(world.firmPos(0), pos, FIRMS[0].color, () => {
      if (!R || R.over) return;
      if (roll(odds) && world.info(b).owner === i) {
        world.assign(b, 0);
        const a = addAsset({ kind: 'venture', b, ind, name: info.place, value: cost });
        R.offset += cost * 1.5;
        bump(a, cost * 0.5);
        rivals[i] *= 0.9;
        fx(pos, 0xffd54a, 20);
        toast(`Hostile bid won — ${FIRMS[i].name}'s ${info.place} building is now your ${IND[ind].noun}`, 'pos');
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
    const odds = hostile ? 0.35 + (R.weak[i] > R.t ? 0.2 : 0) : 0.8;
    world.arc(world.firmPos(0), world.firmPos(i), hostile ? 0xff5263 : 0x12b886, () => {
      if (!R || R.over) return;
      if (roll(odds)) {
        const a = addAsset({ kind: 'sub', firm: i, ind: R.rivalInd[i], name: FIRMS[i].name, value: cost });
        R.offset += cost * (hostile ? 1.9 : 1.45);
        bump(a, cost * (hostile ? 0.9 : 0.45));
        delete R.allies[i];
        R.unlocked.add(a.ind);
        world.burst(world.firmPos(i), [0xffd54a, 0x4f6bff], 40, { up: 11 });
        toast(`${hostile ? 'Hostile takeover' : 'Merger'} complete — ${FIRMS[i].name} is your subsidiary and ${IND[a.ind].name} is unlocked`, 'pos');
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
const zoneHeat = (z) => {
  const list = IND.map((ind, i) => (ind.zone === z ? R.heat[i] : -1)).filter((h) => h >= 0);
  return list.reduce((s, h) => s + h, 0) / list.length;
};

function openSheet(s) {
  if (!R || R.over || R.paused || R.hold) return;
  sheet = s;
  let mark = null;
  if (s.type === 'expand' && s.z != null) world.focusOn(world.padPos(s.z));
  else if (s.type === 'rival') world.focusOn(world.firmPos(s.i));
  else if (s.type === 'building') world.focusOn((mark = s.b));
  else if (s.type === 'asset') {
    const a = R.assets.find((x) => x.id === s.id);
    if (a) world.focusOn(assetPos(a));
    if (a && a.b) mark = a.b;
  } else if (s.type === 'hq') world.focusHQ();
  world.mark(mark);
  dockOn({ portfolio: 'portfolio', asset: 'portfolio', expand: 'expand', building: 'expand', rivals: 'rivals', rival: 'rivals', hq: 'hq', web: 'hq' }[s.type]);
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
  if (!R || R.over || R.paused || R.hold) return;
  if (!hit) return closeSheet();
  if (hit.firm != null) return openSheet(hit.firm ? { type: 'rival', i: hit.firm } : { type: 'hq' });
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
    B.vals[k] = { off, text: off && !((o.mini || /chipt/.test(o.cls || '')) && off === 'Not enough cash') ? off : o.cost ? fmt(o.cost) : o.free || '', hint: o.hint || '' };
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
    B.raw(`<div class="sh-head">${back ? '<button class="icon-btn" data-back>{i:back}</button>' : ''}<div class="sh-hm"><div class="sh-title">${title}</div><div class="sh-sub">`);
    B.dyn(sub);
    B.back = back;
    return B.raw('</div></div><button class="icon-btn" data-x>{i:x}</button></div>');
  };
  B.stats = (list) => {
    B.raw('<div class="sh-stats">');
    for (const [k, v, c] of list) B.raw(`<div><span>${k}</span>`).dyn(v, 'b ' + (c || '')).raw('</div>');
    return B.raw('</div>');
  };
  B.grid = (inner) => {
    B.raw('<div class="grid2">');
    inner();
    return B.raw('</div>');
  };
  B.grid3 = (inner) => {
    B.raw('<div class="grid2 g3">');
    inner();
    return B.raw('</div>');
  };
  B.sec = (t) => B.raw(`<div class="sh-sec">${t}</div>`);
  B.note = (t) => B.raw(`<div class="sh-note">${t}</div>`);
  return B;
}

const dot = (i) => `<span class="dot" style="background:${hex(FIRMS[i].color)}"></span>`;
const trendTxt = (a) => fmt(a.value) + (a.trend > 0.002 ? ' ▲' : a.trend < -0.006 ? ' ▼' : '');
const trendCls = (a) => 'r-v ' + (a.trend > 0.002 ? 'pos' : a.trend < -0.006 ? 'neg' : '');
const pct = (x) => Math.round(x * 100) + '%';
const full = () => (R.assets.length > MAX_OFFICES ? 'Portfolio is full' : '');
function useBtn(a) {
  const cd = cooling('use' + a.id);
  const sub = a.kind === 'sub';
  const u = sub ? ['Take dividend', 'Take 15% of its value as cash'] : IND[a.ind].use;
  return { label: u[0], cost: sub ? 0 : unit() * 0.4, free: 'Free', hint: u[1], fn: () => MOVES.use(a), off: cd ? `${Math.ceil(cd)}s` : u[2] === 'hedge' && R.hedge ? 'Active' : '' };
}
const upBtn = (a) => ({ label: '{i:up} Upgrade', cost: Math.max(0.03 * R.stake, a.value * 0.5), hint: 'More value and income, +1 level toward the next industry', fn: () => MOVES.upgrade(a), off: a.lv >= 5 ? 'Max' : '' });
const sellBtn = (a) => ({ label: a.kind === 'sub' ? 'Spin off' : 'Sell', free: fmt(a.value * 0.92), cls: 'ghost', hint: 'Cash it out (8% fee)', fn: () => MOVES.sell(a) });
/** What stands between you and an industry. */
function lockText(j) {
  const r = route(j);
  if (!r) return 'Not connected to your industries yet';
  return `${DIFF[r.d]} branch from ${IND[r.from].name}: needs ${r.need} venture levels there (you have ${r.have})`;
}
const covertOff = () => (cooling('covert') ? `Watched ${Math.ceil(cooling('covert'))}s` : '');

/** The industry web: which industries connect, how hard each branch is, and where you stand. */
function webSvg() {
  const col = ['', '#12b886', '#f5a623', '#ff5263'];
  let out = '<svg class="web" viewBox="0 0 322 250">';
  for (const [a, b, d] of EDGES) {
    const live = present(a) && present(b);
    out += `<line x1="${WEB_XY[a][0]}" y1="${WEB_XY[a][1]}" x2="${WEB_XY[b][0]}" y2="${WEB_XY[b][1]}" stroke="${col[d]}" class="${live ? 'on' : ''}"/>`;
  }
  IND.forEach((ind, i) => {
    const [x, y] = WEB_XY[i];
    const cls = (i === R.core ? 'core ' : '') + (R.unlocked.has(i) ? 'have' : route(i) ? 'open' : 'lock');
    out += `<g class="${cls}"><circle cx="${x}" cy="${y}" r="15"/>${icAt(ind.icon.slice(3, -1), x, y, 17)}<text x="${x}" y="${y + 26}">${ind.name}</text></g>`;
  });
  return out + '</svg><div class="web-key"><i style="background:#12b886"></i>Easy<i style="background:#f5a623"></i>Medium<i style="background:#ff5263"></i>Hard<span>Thick line = synergy active</span></div>';
}

const PAGES = {
  // ---------------- Portfolio: everything you own, one line each ----------------
  portfolio(B) {
    B.head('{i:portfolio} Portfolio', `Net worth ${fmt(netWorth())} · earning ${fmt(R.income)}/s`);
    const row = (a, label, btn) =>
      B.go({ type: 'asset', id: a.id }, () => {
        B.raw(`<div class="r-m"><div class="r-t">${label}</div></div>`).dyn(trendTxt(a), trendCls(a));
        B.mini(btn);
      });
    row(hqAsset(), `{i:hq} HQ · ${R.sub}`, { label: 'Open', fn: () => openSheet({ type: 'hq' }) });
    R.assets.forEach((a) => {
      if (a.kind === 'venture') row(a, `${IND[a.ind].icon} ${a.name}${a.lv > 1 ? ' · Lv ' + a.lv : ''}`, { ...upBtn(a), label: '{i:up}' });
      if (a.kind === 'sub') row(a, `${dot(a.firm)} ${a.name}`, { ...useBtn(a), label: 'Dividend' });
    });
    if (R.assets.length < 3) B.note('Tap <b>Expand</b> below to start another venture, or tap any building on the map.');
  },

  // ---------------- Expand: start a venture in one tap ----------------
  expand(B) {
    B.head('{i:expand} Expand', 'One tap starts a venture · % is its bonus');
    B.grid3(() => {
      [...R.unlocked].forEach((i) => {
        const ind = IND[i];
        const free = world.freeIn(ind.zone);
        const cheapest = free.reduce((m, b) => Math.min(m, priceOf(b)), Infinity);
        const bonus = Math.round((syn({ kind: 'venture', ind: i }) - 1) * 100);
        B.act({ label: `${ind.icon} ${ind.name}`, cost: cheapest, cls: 'tile chipt', hint: `${bonus >= 0 ? '+' : ''}${bonus}%`, fn: () => MOVES.open(i), off: full() ? 'Full' : !free.length ? 'No space' : '' });
      });
    });
    // what unlocks next, and how close it is
    const next = IND.map((_, j) => j)
      .filter((j) => !R.unlocked.has(j) && route(j))
      .map((j) => ({ j, r: route(j) }))
      .sort((a, b) => a.r.need - a.r.have - (b.r.need - b.r.have))
      .slice(0, 2);
    if (next.length) B.note('{i:unlock} Next: ' + next.map(({ j, r }) => `<b>${IND[j].name}</b> at ${r.need} ${IND[r.from].name} levels (you have ${r.have})`).join(' · ') + '. Each venture and each upgrade is a level.');
  },

  // ---------------- A building tapped on the map ----------------
  building(B, s) {
    const info = world.info(s.b);
    const z = info.sector;
    const where = z < 0 ? `${info.place} · ${floors(s.b)} floors` : `${info.place} · ${ZONES[z]} · ${floors(s.b)} floors`;
    const uses = usesFor(s.b).slice(0, 3);
    if (info.owner > 0) {
      const i = info.owner;
      B.head(`${dot(i)} ${FIRMS[i].name}'s building`, where);
      if (uses.length) B.act({ label: `Hostile bid → your ${IND[uses[0]].noun}`, cost: priceOf(s.b) * 1.3, cls: 'red', hint: `${R.weak[i] > R.t ? 70 : 50}% chance to take it from them`, fn: () => MOVES.bid(i, s.b, uses[0]), off: isSub(i) ? 'Already yours' : isAlly(i) ? 'They are your partner' : full() });
      else B.note('None of your industries can use this building.');
      return;
    }
    B.head('{i:building} Building for sale', where);
    uses.forEach((u) => B.act({ label: `${IND[u].icon} Open a ${IND[u].noun} here`, cost: priceOf(s.b), hint: synTags(u) || 'No bonuses yet', fn: () => MOVES.buy(s.b, u), off: full() }));
    if (!uses.length) B.note(z < 0 ? 'Only a <b>Real Estate</b> company can buy out here.' : `This district is for ${IND.filter((x) => x.zone === z).map((x) => x.name).join(', ')} — you have not unlocked those yet.`);
  },

  // ---------------- One of your assets ----------------
  asset(B, s) {
    const a = R.assets.find((x) => x.id === s.id);
    if (!a) return false;
    if (a.kind === 'hq') return PAGES.hq(B);
    const title = a.kind === 'sub' ? `${dot(a.firm)} ${a.name}` : `${IND[a.ind].icon} ${assetName(a)}`;
    B.head(title, a.kind === 'sub' ? `Subsidiary · ${IND[a.ind].name}` : `${IND[a.ind].name} · Level ${a.lv} · ${synTags(a.ind) || 'no bonuses yet'}`, { type: 'portfolio' });
    B.stats([['Value', fmt(a.value)], ['Earning', fmt(a.value * yieldOf(a) * R.demand) + '/s'], ['Market', ...heatWord(R.heat[a.ind])]]);
    B.act(useBtn(a));
    B.grid(() => {
      if (a.b) B.act({ ...upBtn(a), cls: 'tile', hint: 'More value and income' });
      B.act({ ...sellBtn(a), cls: 'tile ghost', hint: '8% fee' });
    });
  },

  // ---------------- Rivals ----------------
  rivals(B) {
    B.head('{i:rivals} Rival firms', 'Tap a firm for more');
    for (let i = 1; i < FIRMS.length; i++) {
      const sub = R.assets.find((a) => a.kind === 'sub' && a.firm === i);
      const ri = R.rivalInd[i];
      B.go({ type: 'rival', i }, () => {
        B.raw(`<div class="r-m"><div class="r-t">${dot(i)} ${FIRMS[i].name}</div><div class="r-s">${IND[ri].icon} ${IND[ri].name} · `).dyn(sub ? 'yours' : isAlly(i) ? `partner ${Math.ceil(R.allies[i] - R.t)}s` : fmt(rivals[i] * R.stake)).raw('</div></div>');
        B.mini(sub ? { ...useBtn(sub), label: 'Dividend' } : dealBtn(i, true));
      });
    }
  },
  rival(B, s) {
    const i = s.i;
    const ri = R.rivalInd[i];
    const ally = isAlly(i);
    const sub = R.assets.find((a) => a.kind === 'sub' && a.firm === i);
    const weak = R.weak[i] > R.t;
    B.head(`${dot(i)} ${FIRMS[i].name}`, `${IND[ri].icon} ${IND[ri].name} firm · ${sub ? 'your subsidiary' : ally ? `partner for ${Math.ceil(R.allies[i] - R.t)}s` : weak ? 'weakened' : 'rival'} · worth ${fmt(rivals[i] * R.stake)}`, { type: 'rivals' });
    if (sub) {
      B.act(useBtn(sub)).act(sellBtn(sub));
      return;
    }
    const cd = (k) => (cooling(k + i) ? `Ready in ${Math.ceil(cooling(k + i))}s` : '');
    B.act(dealBtn(i));
    B.act({ label: '{i:rivals} Raid them', cost: unit() * 0.6, cls: 'red', hint: '65% chance · take their people and clients, and weaken them', fn: () => MOVES.raid(i), off: ally ? 'They are your partner' : cd('raid') });
    B.act({ label: '{i:flag} Hostile takeover', cost: unit() * 2.2, cls: 'red', hint: `${weak ? 55 : 35}% chance · they become your subsidiary${weak ? '' : ' · raid first for better odds'}`, fn: () => MOVES.acquire(i, true), off: ally ? 'Partners merge instead' : cd('acq') });
  },

  // ---------------- HQ ----------------
  hq(B) {
    B.head('{i:hq} Headquarters', `${IND[R.core].icon} ${R.sub} · ${IND[R.core].name} company`);
    B.stats([['Net worth', fmt(netWorth())], ['Cash', fmt(R.cash)], ['Income', fmt(R.income) + '/s', 'pos']]);
    B.raw('<div class="goals">' + R.goals.map((g) => `<div class="${g.done ? 'done' : ''}">${g.done ? '{i:check}' : '{i:flag}'} ${g.text}</div>`).join('') + '</div>');
    B.grid(() => {
      B.act({ label: `{i:team} Grow team`, cost: unit() * (1 + 0.3 * R.dept.eng), cls: 'tile', hint: `Level ${R.dept.eng} · more income`, fn: MOVES.hire, off: R.dept.eng >= 4 ? 'Max' : '' });
      B.act({ label: '{i:raise} Raise funding', free: '+' + fmt(netWorth() * 0.3), cls: 'tile', hint: 'Cash now, diluted holdings', fn: MOVES.raise, off: cooling('raise') ? `${Math.ceil(cooling('raise'))}s` : '' });
      B.act({ label: '{i:dice} Insider tip', cost: unit() * 0.6, cls: 'tile dark', hint: '60% pays 2.6× · 40% fined', fn: MOVES.risky, off: cooling('covert') ? `Watched ${Math.ceil(cooling('covert'))}s` : cooling('risky') ? `${Math.ceil(cooling('risky'))}s` : '' });
      B.act({ label: '{i:web} Industry web', free: '›', cls: 'tile soft', hint: `${R.unlocked.size} of ${IND.length} unlocked`, fn: () => openSheet({ type: 'web' }) });
    });
  },
  web(B) {
    B.head('{i:web} Industry web', 'Industries unlock automatically as you grow', { type: 'hq' });
    B.raw(webSvg());
    B.note('Reach the venture levels a branch needs (easy 2, medium 3, hard 5) and the next industry opens. Each neighbouring industry you run adds <b>+15%</b>; over half an industry is a <b>monopoly: +50%</b>.');
  },
};

/** The one friendly button for a rival: partner first, then merge. */
function dealBtn(i, mini) {
  if (isAlly(i)) return { label: mini ? 'Merge' : '{i:partner} Merge with them', cost: unit() * 3, hint: `80% chance · they become your subsidiary and unlock ${IND[R.rivalInd[i]].name}`, fn: () => MOVES.acquire(i, false), off: cooling('acq' + i) ? `${Math.ceil(cooling('acq' + i))}s` : '' };
  return { label: mini ? 'Partner' : '{i:partner} Partner with them', cost: unit() * 0.5, hint: 'They stop attacking you for 45s · then you can merge', fn: () => MOVES.partner(i) };
}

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
  el.innerHTML = rich(m.html);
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
    if (n.dataset.v !== v.text) {
      n.dataset.v = v.text;
      n.innerHTML = rich(v.text);
    }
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
  if (kind === 'rival' && calm(rival)) {
    th.defended = true;
    th.ally = true;
    toast(`${FIRMS[rival].name} was eyeing your ${assetName(asset)} but is in no position to strike`, 'pos');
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
  const el = $('alert');
  const th = R && R.threat;
  if (!th || th.ally) return el.classList.add('hidden');
  el.innerHTML = rich(th.defended
    ? `<div class="card threat ok"><div class="th-t">{i:shield} Defence in place for your ${assetName(th.asset)}</div><div class="timer"><i id="tbar"></i></div></div>`
    : `<div class="card threat"><div class="th-t">{i:warn} ${th.text}</div><button class="cta sm" id="defBtn" ${th.cost > R.cash ? 'disabled' : ''}>${th.button} · ${fmt(th.cost)}</button><div class="timer"><i id="tbar"></i></div></div>`);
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
    // good news: a headline that lifts an industry you are in, or your HQ
    const mine = (n) => n[1].filter(present);
    const news = NEWS.filter((n) => mine(n).length);
    if (news.length && Math.random() < 0.75) {
      const n = pick(news);
      const ind = pick(mine(n));
      const hit = R.assets.filter((a) => a.ind === ind);
      hit.forEach((a) => bump(a, delta / hit.length));
      R.fx[ind] += 0.5;
      world.burst(assetPos(hit[0]), 0xffd54a, clamp(delta / R.stake, 0.1, 1) * 40, { up: 8 });
      toast(`{i:news} ${n[0]} — your ${IND[ind].name} ventures surge`, 'pos', delta);
    } else {
      bump(hqAsset(), delta);
      world.burst(world.firmPos(0), 0xffd54a, clamp(delta / R.stake, 0.1, 1) * 40, { up: 8 });
      toast(fill(pick(GOOD.filter((g) => g[1] === 'hq'))[0]), 'pos', delta);
    }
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

  // industry heat follows the news; hot industries take a bigger share of growth
  R.newsT -= dt;
  if (R.newsT <= 0) {
    R.newsT = 9 + Math.random() * 6;
    const n = pick(NEWS);
    n[1].forEach((i) => (R.fx[i] += 0.5));
    n[2].forEach((i) => (R.fx[i] -= 0.45));
    const up = n[1].filter(present);
    const down = n[2].filter(present);
    wireSay(`${n[0]}${n[1].length ? ' ▲ ' + n[1].map((i) => IND[i].name).join(', ') : ''}${n[2].length ? ' ▼ ' + n[2].map((i) => IND[i].name).join(', ') : ''}`);
    if (up.length || down.length) toast(`{i:news} ${n[0]}: ${up.length ? IND[up[0]].name + ' heats up' : IND[down[0]].name + ' cools off'}`, up.length ? 'you' : 'neg');
  }
  IND.forEach((_, i) => {
    R.fx[i] *= Math.exp(-dt / 22);
    R.heat[i] = clamp(1 + R.fx[i] + 0.12 * Math.sin(R.t / 4 + i * 1.9), 0.3, 2.2);
  });

  R.base = R.base0 * Math.exp(R.curve(R.t) + R.jsum);
  const growth = Math.max(0, R.base - R.base0 * Math.exp(R.curve(t0) + R.jsum)) / dt;
  R.offset *= Math.exp(-dt / (R.t >= R.Tg ? 1 : 14));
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
  if (rest < 0) {
    // a falling market hits the cash pile in proportion, not just the buildings
    const fromCash = (rest * R.cash) / Math.max(netWorth(), 1e-6);
    R.cash += fromCash;
    rest -= fromCash;
  }
  const w = R.assets.map((a) => a.value * (a.ind < 0 ? 1 : rest >= 0 ? R.heat[a.ind] * syn(a) : (2.5 - R.heat[a.ind]) / syn(a)));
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

  // buyer interest builds as the next offer approaches
  const u = clamp((R.t - R.seg.t0) / R.seg.dur, 0, 1);
  const buzz = { up: u, flop: 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.15)), down: 0.6 * u, bust: 0 }[R.seg.kind];
  R.buzzLevel += (buzz - R.buzzLevel) * Math.min(1, dt * 2);

  world.setValue(0, netWorth() / R.stake);
  if (R.t >= R.T) segEnd();
}

// ---------- endings ----------
function finish() {
  const { stake, proof, script, paid } = R;
  const m = paid / stake;
  store.balance = Math.round((store.balance + paid) * 100) / 100;
  save();
  state = 'result';
  const peak = script.ups[script.ups.length - 1];
  const peakPay = peak ? Math.round(stake * peak * 100) / 100 : 0;
  $('balance').textContent = fmt0(store.balance);
  $('resEmoji').innerHTML = ic(paid === 0 ? 'burst' : m < 1 ? 'down' : m >= 10 ? 'gem' : m >= 3 ? 'rocket' : 'check');
  $('resEmoji').className = 'res-emoji ' + (m < 1 ? 'loss' : 'win');
  $('resTitle').textContent = paid === 0 ? (script.flop ? 'No buyer ever came' : 'You held on too long') : m < 1 ? 'Sold at a loss' : m < 2 ? 'A solid exit' : m < 5 ? 'A great exit' : m < 10 ? 'A blockbuster exit' : 'Unicorn exit';
  $('resMult').textContent = m.toFixed(2) + '×';
  $('resMult').classList.toggle('loss', m < 1);
  const best = script.flop ? 'This company was never going to attract a buyer.' : R.took && !R.turned && R.took.n === script.ups.length ? `You sold at the very top: offer #${script.ups.length} was the peak.` : `The peak this round was offer #${script.ups.length}: ${fmt(peakPay)}.${R.took && !R.turned ? ` You took offer #${R.took.n}.` : ''}`;
  $('resLine').innerHTML = `${fmt0(stake)} stake → <b>${fmt(paid)}</b> paid out<br><span class="res-best">${best}</span>`;
  $('resProof').innerHTML = `Commit (shown before the round): ${proof.commit}<br>Seed: ${proof.seed}<br>Client seed: ${proof.client} · Round: ${proof.nonce}<br>SHA-256("seed:client:round") seeds the offer ladder (see buildScript in fair.js).<br>Offers on the way up: ${script.ups.map((v) => v + '×').join(', ') || 'none'}<br>Rescue offers after the peak: ${script.downs.map((v) => v + '×').join(', ') || 'none'}`;
  $('result').classList.remove('hidden');
}

function backToLobby() {
  world.mark(null);
  for (const id of ['result', 'hud', 'board', 'actions', 'alert', 'dock', 'sheet', 'found']) $(id).classList.add('hidden');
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

function wireSay(text) {
  const el = $('wireText');
  el.style.opacity = 0;
  wireT = 4.2;
  setTimeout(() => {
    el.textContent = text;
    el.style.opacity = 1;
  }, 250);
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
    if (Math.random() < 0.62 && world.freeIn(s).length > 10) {
      const spot = world.addHolding(i, s);
      if (Math.random() < 0.4) world.arc(world.firmPos(i), spot, FIRMS[i].color);
    } else world.removeHolding(i);
    // rivals drift, loosely pulled toward a market level that rises through the round
    const prog = R && R.T > 0 ? Math.min(1, Math.max(0, R.t / R.T)) : 0.2;
    const level = 0.5 + (Number.isFinite(prog) ? prog : 0.2) * 1.4;
    if (!Number.isFinite(rivals[i])) rivals[i] = level;
    rivals[i] = clamp(rivals[i] * Math.exp(0.09 * (Math.random() * 2 - 1) + 0.06 * Math.log(level / rivals[i])), 0.15, 14);
    world.setValue(i, rivals[i]);
  }
  wireT -= dt;
  if (wireT <= 0) {
    wireT = 3.4;
    wireSay(fill(pick(WIRE)));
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
  $('hud').classList.toggle('falling', !!R.turned || R.seg?.kind === 'bust');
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
    if (!R.threat) $('alert').classList.add('hidden');
    if (!R.paused && !R.hold) checkGoals();
    SECTORS.forEach((_, i) => {
      const [, c] = heatWord(zoneHeat(i));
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
    if (!R.over && !R.paused && !R.hold) tick(dt);
    const bar = $('tbar');
    if (bar && R.threat) bar.style.transform = `scaleX(${clamp((R.threat.until - R.t) / 6, 0, 1)})`;
  }

  ambient(dt);
  world.update(dt);
  if (R) renderHud(dt);

  const scale = R ? R.stake : store.stake;
  FIRMS.forEach((f, i) => {
    const val = i ? rivals[i] * scale : R ? shown : START * scale;
    firmLabels[i].textContent = `${i ? f.name : 'You'} · ${fmt0(Math.round(val * (val < 100 ? 100 : 1)) / (val < 100 ? 100 : 1))}`;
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
{
  // how high do peaks go? estimated from a large sample of scripts
  const r = mulberry32(20260101);
  const N = 200000;
  const marks = [1, 2, 5, 10, 25, 50];
  const hit = marks.map(() => 0);
  for (let k = 0; k < N; k++) {
    const sc = buildScript(r);
    const peak = sc.ups[sc.ups.length - 1] || 0;
    marks.forEach((m, n) => peak >= m && hit[n]++);
  }
  $('paytable').innerHTML =
    '<tr><th>Peak offer reaches</th><th>Chance</th></tr>' +
    `<tr><td>No offer at all</td><td>${((1 - P_OFFER) * 100).toFixed(0)}%</td></tr>` +
    marks.map((m, n) => `<tr><td>${m}× your stake or more</td><td>${((hit[n] / N) * 100).toFixed(hit[n] / N < 0.01 ? 2 : 1)}%</td></tr>`).join('');
}
$('rtp').textContent = `Long-run return to player: ${(RTP * 100).toFixed(0)}% whichever offer you take on the way up. Refusing rescue offers lowers it.`;
$('hqBtn').onclick = () => world.focusHQ();
$('mapBtn').onclick = () => world.overview();
document.querySelectorAll('#dock [data-go]').forEach((b) => (b.onclick = () => openSheet({ type: b.dataset.go })));

hydrate();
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
