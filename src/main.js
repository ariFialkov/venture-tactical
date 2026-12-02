import * as THREE from 'three';
import { createScene, FIRMS, SECTORS } from './scene.js';
import { CITIES } from './cities.js';
import { TIERS, RTP, drawOutcome, randomSeed, sha256Hex } from './fair.js';

const $ = (id) => document.getElementById(id);
const fmt = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = (x) => '$' + x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

const QUARTERS = 6;
const DECIDE_SECS = 8;
const EXIT_SECS = 7;
const STAKES = [10, 25, 50, 100, 250];
const CLIENTS = ['Acme Robotics', 'Bluebird Health', 'Sunrise Foods', 'Polar Logistics', 'Maple Bank', 'Zephyr Air', 'Lumen Media', 'Coral Hotels'];
const BUYERS = ['Monolith Holdings', 'Apex Global', 'Meridian Partners', 'Titan & Rowe'];

// ---------- content ----------
const OPTIONS = {
  safe: [
    ['🤝', 'Sign a retainer with {client}'],
    ['🏦', 'Build up cash reserves'],
    ['📑', 'Renew long-term contracts'],
    ['🛡️', 'Insure the {sector} portfolio'],
  ],
  balanced: [
    ['🏢', 'Open an office in the {sector} district'],
    ['🌱', 'Seed a {sector} startup'],
    ['📣', 'Launch a marketing blitz'],
    ['🧑‍💼', 'Hire a growth team'],
    ['🔗', 'Partner with {rival}'],
  ],
  bold: [
    ['⚔️', "Hostile bid for {rival}'s {sector} arm"],
    ['🎯', "Poach {rival}'s executives"],
    ['🚀', 'All-in moonshot on {sector}'],
    ['💳', 'Leverage up 5× on {sector}'],
  ],
};
const SWING = { safe: [0.03, 0.06], balanced: [0.06, 0.13], bold: [0.13, 0.26] };
const GOOD = [
  '{client} doubles its contract with you',
  '{sector} boom lifts your portfolio',
  "{rival} botches a launch — its clients defect to you",
  'Your {sector} bet goes viral',
  'Regulators wave your merger through',
  '{client} signs an exclusive deal',
  'Analysts upgrade your stock',
];
const BAD = [
  '{client} withdraws from its contract',
  '{rival} launches a hostile takeover bid',
  '{rival} poaches your lead engineers',
  '{sector} bubble deflates',
  'Surprise audit freezes your accounts',
  '{rival} undercuts your pricing',
  'Supply crunch hits your {sector} holdings',
];
const FATAL = [
  '{rival} completes its hostile takeover — the board ousts you',
  'Creditors call in every loan at once',
  'Fraud scandal at {client} wipes out your books',
  '{sector} crash triggers a run on your shares',
];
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
const rivals = FIRMS.map((_, i) => (i ? 0.8 + Math.random() * 0.7 : 1)); // index 0 unused
let state = 'lobby';
let round = null;
let v = 1; // player's true valuation multiple
let shown = 1; // eased value for display
let clock = 0;
let timers = [];
const after = (s, fn) => timers.push({ t: clock + s, fn });
const pick = (arr, r = Math.random) => arr[(r() * arr.length) | 0];
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(2 * Math.PI * r());

function fill(tpl, ctx = {}) {
  const rival = ctx.rival ?? 1 + ((Math.random() * 5) | 0);
  let rival2 = 1 + ((Math.random() * 5) | 0);
  if (rival2 === rival) rival2 = (rival % 5) + 1;
  const sector = ctx.sector ?? (Math.random() * SECTORS.length) | 0;
  return {
    rival,
    sector,
    text: tpl
      .replace('{rival2}', FIRMS[rival2].name)
      .replace('{rival}', FIRMS[rival].name)
      .replace('{sector}', SECTORS[sector].name)
      .replace('{client}', pick(CLIENTS))
      .replace('{dir}', Math.random() < 0.5 ? 'up' : 'down')
      .replace('{n}', (0.4 + Math.random() * 3).toFixed(1)),
  };
}

// ---------- labels ----------
const labelsEl = $('labels');
const firmLabels = FIRMS.map((f, i) => {
  const el = document.createElement('div');
  el.className = 'lbl firm' + (i ? '' : ' me');
  el.style.background = hex(f.color);
  labelsEl.appendChild(el);
  return el;
});
const sectorLabels = SECTORS.map((s) => {
  const el = document.createElement('div');
  el.className = 'lbl sector';
  labelsEl.appendChild(el);
  return el;
});
function relabel() {
  SECTORS.forEach((s, i) => (sectorLabels[i].innerHTML = `${s.icon} <b>${world.sectorName(i)}</b> <span>· ${s.name}</span>`));
}
function seedMarket() {
  for (let k = 0; k < 45; k++) world.addHolding(1 + (k % 5), (Math.random() * SECTORS.length) | 0);
  FIRMS.forEach((_, i) => world.setValue(i, i ? rivals[i] : 1));
}
const v3 = new THREE.Vector3();
const scr = { x: 0, y: 0, visible: true };
function place(el, pos) {
  world.project(pos, scr);
  el.style.transform = `translate(${scr.x.toFixed(1)}px,${scr.y.toFixed(1)}px) translate(-50%,-50%)`;
  el.style.display = scr.visible ? '' : 'none';
}

// ---------- UI helpers ----------
function toast(text, cls, delta) {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  const d = delta == null ? '' : `<span class="d ${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : '−'}${Math.abs(delta * 100).toFixed(0)}%</span>`;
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

function renderBoard() {
  const rows = FIRMS.map((f, i) => ({ f, i, val: i ? rivals[i] : shown })).sort((a, b) => b.val - a.val);
  const scale = round ? round.stake : store.stake;
  $('board').innerHTML = rows
    .map((r, n) => `<div class="row${r.i ? '' : ' me'}${r.val <= 0 ? ' out' : ''}"><span class="n">${n + 1}</span><span class="dot" style="background:${hex(r.f.color)}"></span><span class="nm">${r.f.name}</span><span class="v">${fmt0(Math.round(r.val * scale))}</span></div>`)
    .join('');
  const me = rows.findIndex((r) => r.i === 0) + 1;
  $('rank').textContent = v <= 0 ? 'Bankrupt' : `Rank #${me} of ${FIRMS.length}`;
}

function renderPips() {
  $('pips').innerHTML = Array.from({ length: QUARTERS }, (_, i) => `<i class="${i + 1 < round.q ? 'done' : i + 1 === round.q ? 'now' : ''}"></i>`).join('');
}

// ---------- round director ----------
// The payout is fixed by drawOutcome() before the first quarter. Everything
// below only decides how the valuation travels to that fixed end point.
function planCheckpoints(M, rnd) {
  const cp = [1];
  if (M > 0) {
    const W = [0];
    for (let q = 1; q <= QUARTERS; q++) W[q] = W[q - 1] + gauss(rnd);
    for (let q = 1; q <= QUARTERS; q++) {
      const f = q / QUARTERS;
      cp[q] = Math.max(0.3, Math.exp(Math.log(M) * Math.pow(f, 1.4) + 0.22 * (W[q] - f * W[QUARTERS])));
    }
    cp[QUARTERS] = M;
    return { cp, bustQ: 0 };
  }
  let L = 0;
  for (let q = 1; q <= QUARTERS; q++) {
    L += 0.02 + 0.28 * gauss(rnd);
    cp[q] = Math.min(4, Math.max(0.35, Math.exp(L)));
  }
  return { cp, bustQ: 2 + ((rnd() * (QUARTERS - 1)) | 0) };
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
  round = { stake, tier, rnd, proof, q: 0, ...planCheckpoints(tier.m, rnd) };
  v = shown = 1;
  world.reset();
  $('balance').textContent = fmt0(store.balance);
  $('lobby').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('board').classList.remove('hidden');
  $('feed').innerHTML = '';
  toast(`You founded a startup with ${fmt0(stake)} of seed capital`, 'you');
  world.focusHQ();
  after(1.2, () => beginQuarter(1));
}

function beginQuarter(q) {
  round.q = q;
  renderPips();
  const r = round.rnd;
  round.options = ['safe', 'balanced', 'bold'].map((risk) => {
    const [icon, tpl] = pick(OPTIONS[risk], r);
    return { risk, icon, ...fill(tpl) };
  });
  round.deadline = clock + DECIDE_SECS;
  const el = $('actions');
  el.innerHTML = `<div class="act-head"><span>Q${q} · Make your move</span><div class="timer"><i id="tbar"></i></div></div><div class="opts"></div>`;
  round.options.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'opt';
    b.innerHTML = `<span class="ic">${o.icon}</span><span class="ti"></span><span class="tag ${o.risk}">${o.risk}</span>`;
    b.children[1].textContent = o.text;
    b.onclick = () => choose(i);
    el.lastChild.appendChild(b);
  });
  el.classList.remove('hidden');
}

function choose(i) {
  if (!round || !round.options) return;
  const o = round.options[i];
  round.options = null;
  round.deadline = 0;
  $('actions').classList.add('hidden');
  const r = round.rnd;
  const [lo, hi] = SWING[o.risk];
  const rising = round.cp[round.q] > v;
  const sign = r() < (rising ? 0.72 : 0.42) ? 1 : -1;
  const d = sign * (lo + r() * (hi - lo));
  const spot = world.addHolding(0, o.sector);
  world.arc(world.firmPos(0), spot, FIRMS[0].color, () => world.burst(spot, sign > 0 ? 0xffd54a : 0xb9c3d6, 12));
  move(v * (1 + d));
  toast(o.text + (sign > 0 ? ' — pays off early' : ' — rocky start'), 'you', d);
  after(2.0, eventA);
  after(4.8, eventB);
}

function move(nv) {
  const el = $('val');
  el.classList.remove('up', 'down');
  if (nv !== v) el.classList.add(nv > v ? 'up' : 'down');
  v = nv;
  world.setValue(0, v);
}

function marketEvent(target) {
  const d = target / v - 1;
  if (Math.abs(d) < 0.015) return move(target);
  const good = d > 0;
  const e = fill(pick(good ? GOOD : BAD, round.rnd));
  if (good) {
    world.arc(world.sectorSpot(e.sector), world.firmPos(0), 0x12b886, () => {
      world.burst(world.firmPos(0), 0xffd54a, 8 + Math.min(30, d * 40), { up: 8 });
      world.addHolding(0, e.sector);
    });
    rivals[e.rival] *= 1 - Math.min(0.2, d * 0.3);
  } else {
    world.arc(world.firmPos(e.rival), world.firmPos(0), 0xff5263, () => {
      world.burst(world.firmPos(0), 0xff5263, 14, { up: 5 });
      world.shake(Math.min(0.8, -d * 2));
      world.removeHolding(0);
    });
    rivals[e.rival] *= 1 + Math.min(0.3, -d * 0.5);
  }
  after(0.9, () => {
    if (!round) return;
    toast(e.text, good ? 'pos' : 'neg', d);
    move(target);
  });
}

function eventA() {
  const g = Math.log(round.cp[round.q] / v);
  const r = round.rnd;
  marketEvent(Math.max(0.2, v * Math.exp(g * (0.3 + 0.4 * r()) + 0.07 * gauss(r))));
}

function eventB() {
  const q = round.q;
  if (q === round.bustQ) return crash();
  marketEvent(round.cp[q]);
  after(3.0, () => (q < QUARTERS ? beginQuarter(q + 1) : exitWindow()));
}

function crash() {
  const e = fill(pick(FATAL, round.rnd));
  world.arc(world.firmPos(e.rival), world.firmPos(0), 0xff5263, () => {
    world.collapse(0);
    move(0);
    rivals[e.rival] *= 1.35;
    toast(e.text, 'neg', -1);
    for (let k = 0; k < 6; k++) world.removeHolding(0);
  });
  world.focusHQ();
  after(4.6, () => finish(0));
}

function exitWindow() {
  const { tier, stake } = round;
  round.q = QUARTERS + 1;
  renderPips();
  move(tier.m); // already there; guarantees the exact figure
  const ipo = /IPO/.test(tier.name);
  const who = ipo ? 'The exchange has approved your listing' : `${pick(BUYERS, round.rnd)} tables an offer`;
  round.deadline = clock + EXIT_SECS;
  round.exit = true;
  const el = $('actions');
  el.innerHTML = `<div class="card offer"><div class="who">${who} · ${tier.name}</div><div class="amt">${fmt(stake * tier.m)}</div><button class="cta gold" id="exitBtn">${ipo ? 'Ring the bell' : 'Sign the deal'} — exit at ${tier.m}×</button><div class="timer"><i id="tbar"></i></div></div>`;
  $('exitBtn').onclick = takeExit;
  el.classList.remove('hidden');
}

function takeExit() {
  if (!round || !round.exit) return;
  round.exit = false;
  round.deadline = 0;
  $('actions').classList.add('hidden');
  if (round.tier.m > 1) world.confetti();
  after(round.tier.m > 1 ? 1.6 : 0.5, () => finish(round.tier.m));
}

function finish(m) {
  const { stake, tier, proof } = round;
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
  $('result').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('board').classList.add('hidden');
  $('actions').classList.add('hidden');
  $('feed').innerHTML = '';
  $('lobby').classList.remove('hidden');
  timers = [];
  round = null;
  state = 'lobby';
  drawCity();
  save();
  world.setCity(store.city);
  world.reset();
  relabel();
  seedMarket();
  v = shown = 1;
  $('val').classList.remove('up', 'down');
  world.setValue(0, 1);
  newCommit();
  renderLobby();
}

// ---------- ambient market (simulated rival firms) ----------
let botT = 0;
let wireT = 0;
let boardT = 0;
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
    // rivals drift, loosely pulled toward a slowly rising market level
    const level = 1.2 + (round ? Math.min(round.q, QUARTERS) * 0.25 : 0);
    rivals[i] = Math.min(14, Math.max(0.3, rivals[i] * Math.exp(0.09 * (Math.random() * 2 - 1) + 0.04 * Math.log(level / rivals[i]))));
    world.setValue(i, rivals[i]);
  }
  wireT -= dt;
  if (wireT <= 0) {
    wireT = 3.4;
    const el = $('wireText');
    el.style.opacity = 0;
    setTimeout(() => {
      el.textContent = fill(pick(WIRE)).text;
      el.style.opacity = 1;
    }, 250);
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
      if (round) t.fn();
    }

  if (round && round.deadline) {
    const total = round.exit ? EXIT_SECS : DECIDE_SECS;
    const left = round.deadline - clock;
    const bar = $('tbar');
    if (bar) bar.style.transform = `scaleX(${Math.max(0, left / total)})`;
    if (left <= 0) round.exit ? takeExit() : choose((Math.random() * 3) | 0);
  }

  ambient(dt);
  shown += (v - shown) * Math.min(1, dt * 5);
  if (Math.abs(v - shown) < 0.0005) shown = v;
  world.update(dt);

  if (round) {
    $('val').textContent = fmt(shown * round.stake);
    $('mult').textContent = shown.toFixed(2) + '×';
  }
  boardT -= dt;
  if (boardT <= 0 && round) {
    boardT = 0.4;
    renderBoard();
  }
  const scale = round ? round.stake : store.stake;
  FIRMS.forEach((f, i) => {
    const val = i ? rivals[i] : shown;
    firmLabels[i].textContent = `${i ? f.name : '★ You'} · ${fmt0(Math.round(val * scale))}`;
    place(firmLabels[i], world.firmTop(i, v3));
  });
  SECTORS.forEach((_, i) => place(sectorLabels[i], world.padLabel(i, v3)));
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
relabel();
seedMarket();
renderLobby();
newCommit();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// test hook (dev only): lets automated checks force a tier without touching the draw code
if (import.meta.env.DEV) window.__vt = { store, setCity(id) { store.city = id; world.setCity(id); relabel(); seedMarket(); renderLobby(); }, get round() { return round; }, get state() { return state; } };
