import * as THREE from 'three';

export const FIRMS = [
  { name: 'You', color: 0x4f6bff },
  { name: 'Nimbus Labs', color: 0xff7a59 },
  { name: 'Kestrel Capital', color: 0x1fc7a6 },
  { name: 'Orbit Freight', color: 0xffb627 },
  { name: 'Halcyon Group', color: 0xb06bff },
  { name: 'Brightside Co', color: 0xff5fa2 },
];

export const SECTORS = [
  { name: 'Tech', icon: '💻', color: 0xd6e4ff },
  { name: 'Energy', icon: '⚡', color: 0xfff0c2 },
  { name: 'Biotech', icon: '🧬', color: 0xd3f6e3 },
  { name: 'Retail', icon: '🛍️', color: 0xffdcea },
  { name: 'Finance', icon: '🏦', color: 0xe9dcff },
];

const PAD_R = 6.4;
const RIVAL_R = 11.2;
const GRAV = 18;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdff3ff, 55, 110);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xbfe3d0, 1.5));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.1);
  sun.position.set(14, 26, 10);
  sun.castShadow = true;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 70 });
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 4;
  scene.add(sun);

  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const boxUp = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // origin at the base
  const sphere = new THREE.SphereGeometry(1, 16, 12);

  // ---------- island ----------
  const island = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 15, 1, 64), mat(0xe6f6ea));
  island.position.y = -0.5;
  island.receiveShadow = true;
  scene.add(island);
  const under = new THREE.Mesh(new THREE.ConeGeometry(15, 9, 48), mat(0xbfd9e6));
  under.rotation.x = Math.PI;
  under.position.y = -5.5;
  scene.add(under);

  const roadMat = mat(0xffffff);
  for (const r of [3.7, 8.9]) {
    const road = new THREE.Mesh(new THREE.RingGeometry(r - 0.38, r + 0.38, 72), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    scene.add(road);
  }
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.12, 40), mat(0xf7fbff));
  plaza.position.y = 0.06;
  plaza.receiveShadow = true;
  scene.add(plaza);

  // trees
  const treeTop = new THREE.ConeGeometry(0.42, 1, 7).translate(0, 0.95, 0);
  const treeMat = mat(0x6fd3a0, { flatShading: true });
  const trunkMat = mat(0xc49a6c);
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 12.6 + Math.random() * 2.2;
    const t = new THREE.Group();
    const top = new THREE.Mesh(treeTop, treeMat);
    const trunk = new THREE.Mesh(boxUp, trunkMat);
    trunk.scale.set(0.14, 0.5, 0.14);
    top.castShadow = true;
    t.add(top, trunk);
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    t.scale.setScalar(0.7 + Math.random() * 0.7);
    scene.add(t);
  }

  // clouds (kept outside the play area so they never hide it)
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Mesh(sphere, cloudMat);
      s.position.set(k * 1.1 - 1.6, Math.random() * 0.4, Math.random() * 0.8);
      s.scale.setScalar(0.8 + Math.random() * 0.7);
      g.add(s);
    }
    const c = { g, a: Math.random() * Math.PI * 2, r: 19 + Math.random() * 9, y: -3 + Math.random() * 6, sp: 0.01 + Math.random() * 0.02 };
    clouds.push(c);
    scene.add(g);
  }

  // cars
  const cars = [];
  const carColors = [0xff7a59, 0x4f6bff, 0xffb627, 0x1fc7a6, 0xff5fa2, 0x7c8aa5];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(boxUp, mat(carColors[i % carColors.length]));
    m.scale.set(0.5, 0.22, 0.26);
    m.castShadow = true;
    const outer = i % 3 !== 0;
    cars.push({ m, r: (outer ? 8.9 : 3.7) + (i % 2 ? 0.17 : -0.17), a: Math.random() * 6.28, sp: (i % 2 ? 1 : -1) * (outer ? 0.12 : 0.28) * (0.8 + Math.random() * 0.5) });
    scene.add(m);
  }

  // ---------- sector pads ----------
  const pads = SECTORS.map((s, i) => {
    const a = (i / SECTORS.length) * Math.PI * 2 - Math.PI / 2;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * PAD_R, 0, Math.sin(a) * PAD_R);
    g.rotation.y = -a;
    const base = new THREE.Mesh(boxUp, mat(s.color));
    base.scale.set(3.7, 0.14, 3.7);
    base.receiveShadow = true;
    g.add(base);
    scene.add(g);
    return { g, slots: new Array(9).fill(null), pos: g.position.clone().setY(0.8) };
  });

  // ---------- firm towers ----------
  const winCanvas = document.createElement('canvas');
  winCanvas.width = winCanvas.height = 64;
  const wc = winCanvas.getContext('2d');
  wc.fillStyle = '#fff';
  wc.fillRect(0, 0, 64, 64);
  wc.fillStyle = 'rgba(20,30,90,0.28)';
  for (let x = 0; x < 3; x++) wc.fillRect(7 + x * 19, 18, 12, 30);

  const firms = FIRMS.map((f, i) => {
    const a = ((i - 1) / 5) * Math.PI * 2 - Math.PI / 2 + Math.PI / 5;
    const pos = i === 0 ? new THREE.Vector3() : new THREE.Vector3(Math.cos(a) * RIVAL_R, 0, Math.sin(a) * RIVAL_R);
    const w = i === 0 ? 2.1 : 1.55;
    const g = new THREE.Group();
    g.position.copy(pos);
    const tex = new THREE.CanvasTexture(winCanvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const plinth = new THREE.Mesh(boxUp, mat(0xffffff));
    plinth.scale.set(w + 0.7, 0.3, w + 0.7);
    const body = new THREE.Mesh(boxUp, mat(f.color, { map: tex }));
    body.position.y = 0.3;
    const cap = new THREE.Mesh(boxUp, mat(i === 0 ? 0xffd54a : 0xffffff));
    cap.scale.set(w * 0.72, 0.35, w * 0.72);
    const mast = new THREE.Mesh(boxUp, mat(0x93a1bd));
    mast.scale.set(0.08, 0.9, 0.08);
    for (const m of [plinth, body, cap]) m.castShadow = m.receiveShadow = true;
    g.add(plinth, body, cap, mast);
    scene.add(g);
    return { g, body, cap, mast, tex, w, pos, h: 2.5, target: 2.5, collapsed: false, chunks: [] };
  });

  const heightFor = (v) => 0.9 + 1.55 * Math.log2(1 + 2 * Math.max(0, v));

  // ---------- transient effects ----------
  const particles = [];
  const arcs = [];
  const matCache = new Map();
  const pMat = (c) => {
    if (!matCache.has(c)) matCache.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.25 }));
    return matCache.get(c);
  };
  let shake = 0;

  function burst(pos, color, n = 14, { speed = 5, up = 6, size = 0.16, life = 1.1, grav = GRAV } = {}) {
    for (let i = 0; i < n && particles.length < 260; i++) {
      const m = new THREE.Mesh(box, pMat(Array.isArray(color) ? color[i % color.length] : color));
      m.position.copy(pos);
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * 6.28;
      const s = speed * (0.3 + Math.random() * 0.7);
      particles.push({ m, v: new THREE.Vector3(Math.cos(a) * s, up * (0.4 + Math.random() * 0.8), Math.sin(a) * s), life, max: life, grav, spin: Math.random() * 8 });
      scene.add(m);
    }
  }

  function arc(from, to, color, onDone, dur = 0.9) {
    const m = new THREE.Mesh(sphere, pMat(color));
    m.scale.setScalar(0.24);
    scene.add(m);
    arcs.push({ m, a: from.clone(), b: to.clone(), t: 0, dur, peak: 3 + from.distanceTo(to) * 0.28, color, onDone });
  }

  function addHolding(firm, sector) {
    const pad = pads[sector];
    let slot = pad.slots.findIndex((s) => !s);
    if (slot < 0) {
      // full: push out somebody else's building
      const others = pad.slots.map((s, i) => (s.firm !== firm && s.to === 1 ? i : -1)).filter((i) => i >= 0);
      if (!others.length) return pad.pos;
      slot = others[(Math.random() * others.length) | 0];
      pad.g.remove(pad.slots[slot].m);
    }
    const m = new THREE.Mesh(boxUp, mat(FIRMS[firm].color));
    const h = 0.45 + Math.random() * 0.9;
    m.position.set(((slot % 3) - 1) * 1.15, 0.14, (((slot / 3) | 0) - 1) * 1.15);
    m.castShadow = m.receiveShadow = true;
    m.scale.set(0.8, 0.001, 0.8);
    pad.g.add(m);
    pad.slots[slot] = { m, firm, h, s: 0, to: 1 };
    return pad.pos;
  }

  function removeHolding(firm) {
    const found = [];
    pads.forEach((p) => p.slots.forEach((s) => s && s.firm === firm && s.to === 1 && found.push([p, s])));
    if (!found.length) return null;
    const [p, s] = found[(Math.random() * found.length) | 0];
    s.to = 0;
    return p.pos;
  }

  function collapse(i) {
    const f = firms[i];
    if (f.collapsed) return;
    f.collapsed = true;
    f.body.visible = f.cap.visible = f.mast.visible = false;
    const n = 18;
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(box, mat(k % 5 === 0 ? 0xffd54a : FIRMS[i].color));
      const s = f.w * (0.3 + Math.random() * 0.3);
      m.scale.set(s, s * (0.6 + Math.random() * 0.6), s);
      m.position.set(f.pos.x + (Math.random() - 0.5) * f.w, 0.5 + (k / n) * f.h, f.pos.z + (Math.random() - 0.5) * f.w);
      m.castShadow = true;
      scene.add(m);
      f.chunks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 6), w: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3) });
    }
    burst(f.pos.clone().setY(1), 0xb9c3d6, 40, { speed: 7, up: 5, size: 0.3, life: 1.6, grav: 6 });
    shake = 1;
  }

  function reset() {
    firms.forEach((f) => {
      f.chunks.forEach((c) => scene.remove(c.m));
      f.chunks = [];
      f.collapsed = false;
      f.body.visible = f.cap.visible = f.mast.visible = true;
    });
    pads.forEach((p) => p.slots.forEach((s) => s && s.firm === 0 && (s.to = 0)));
  }

  // ---------- camera ----------
  let az = 0.7;
  let zoom = 1;
  let autoHold = 0;
  let W = 1;
  let H = 1;
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, az };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    az = drag.az - (e.clientX - drag.x) * 0.006;
    autoHold = 3;
  });
  const end = () => (drag = null);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    zoom = Math.min(1.5, Math.max(0.7, zoom + e.deltaY * 0.001));
  }, { passive: true });

  const tmp = new THREE.Vector3();
  function project(v, out) {
    tmp.copy(v).project(camera);
    out.x = (tmp.x * 0.5 + 0.5) * W;
    out.y = (-tmp.y * 0.5 + 0.5) * H;
    out.visible = tmp.z < 1;
    return out;
  }

  let time = 0;
  function update(dt) {
    time += dt;
    autoHold -= dt;
    if (autoHold <= 0 && !drag) az += dt * 0.035;

    // towers
    for (const f of firms) {
      f.h += (f.target - f.h) * Math.min(1, dt * 3.5);
      f.body.scale.set(f.w, f.h, f.w);
      f.tex.repeat.set(1, Math.max(1, Math.round(f.h * 1.3)));
      f.cap.position.y = 0.3 + f.h;
      f.mast.position.y = 0.65 + f.h;
      for (const c of f.chunks) {
        c.v.y -= GRAV * dt;
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += c.w.x * dt;
        c.m.rotation.z += c.w.z * dt;
        const floor = c.m.scale.y * 0.5;
        if (c.m.position.y < floor) {
          c.m.position.y = floor;
          c.v.y *= -0.3;
          c.v.x *= 0.6;
          c.v.z *= 0.6;
          c.w.multiplyScalar(0.5);
        }
      }
    }

    // holdings pop in / out
    for (const p of pads)
      p.slots.forEach((s, i) => {
        if (!s) return;
        s.s += (s.to - s.s) * Math.min(1, dt * 7);
        s.m.scale.set(0.8, Math.max(0.001, s.h * s.s), 0.8);
        if (s.to === 0 && s.s < 0.03) {
          p.g.remove(s.m);
          p.slots[i] = null;
        }
      });

    for (const c of cars) {
      c.a += c.sp * dt;
      c.m.position.set(Math.cos(c.a) * c.r, 0.04, Math.sin(c.a) * c.r);
      c.m.rotation.y = -c.a + Math.PI / 2;
    }
    for (const c of clouds) {
      c.a += c.sp * dt;
      c.g.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.v.y -= p.grav * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += p.spin * dt;
      p.m.rotation.y += p.spin * dt;
      if (p.m.position.y < 0.05 && p.v.y < 0) {
        p.m.position.y = 0.05;
        p.v.set(p.v.x * 0.5, -p.v.y * 0.35, p.v.z * 0.5);
      }
      const k = Math.min(1, p.life / (p.max * 0.3));
      if (k < 1) p.m.scale.multiplyScalar(0.9);
      if (p.life <= 0) {
        scene.remove(p.m);
        particles.splice(i, 1);
      }
    }

    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      a.t += dt / a.dur;
      const t = Math.min(1, a.t);
      a.m.position.lerpVectors(a.a, a.b, t);
      a.m.position.y += Math.sin(t * Math.PI) * a.peak;
      if (Math.random() < 0.6) burst(a.m.position, a.color, 1, { speed: 0.6, up: 0.5, size: 0.1, life: 0.45, grav: 2 });
      if (t >= 1) {
        scene.remove(a.m);
        arcs.splice(i, 1);
        a.onDone && a.onDone();
      }
    }

    // camera: pull back further on portrait screens
    const portrait = Math.max(1, 1.02 / camera.aspect);
    const R = 39 * zoom * Math.pow(portrait, 0.72);
    scene.fog.near = R * 1.5;
    scene.fog.far = R * 3.2;
    const el = 0.56;
    const focusY = Math.min(6, firms[0].collapsed ? 1.5 : firms[0].h * 0.45);
    shake *= Math.pow(0.02, dt);
    const sx = (Math.random() - 0.5) * shake * 0.8;
    const sy = (Math.random() - 0.5) * shake * 0.8;
    camera.position.set(Math.cos(az) * Math.cos(el) * R + sx, Math.sin(el) * R + focusY + sy, Math.sin(az) * Math.cos(el) * R);
    camera.lookAt(sx, focusY + sy, 0);
    renderer.render(scene, camera);
  }

  return {
    update,
    project,
    burst,
    arc,
    addHolding,
    removeHolding,
    collapse,
    reset,
    setValue: (i, v) => (firms[i].target = heightFor(v)),
    firmTop: (i, out) => out.copy(firms[i].pos).setY(firms[i].collapsed ? 1.2 : firms[i].h + 1.9),
    firmPos: (i) => firms[i].pos.clone().setY(firms[i].collapsed ? 1 : firms[i].h * 0.7 + 0.3),
    padPos: (i) => pads[i].pos.clone(),
    padLabel: (i, out) => out.copy(pads[i].pos).setY(0.2).multiplyScalar(1.38),
    shake: (s) => (shake = Math.max(shake, s)),
    confetti() {
      const top = firms[0].pos.clone().setY(firms[0].h + 3);
      burst(top, [0xff7a59, 0xffd54a, 0x4f6bff, 0x1fc7a6, 0xff5fa2], 110, { speed: 9, up: 11, size: 0.22, life: 3, grav: 7 });
    },
  };
}
