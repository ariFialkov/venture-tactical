import * as THREE from 'three';
import { CITIES, BOARD } from './cities.js';
import { buildLandmark } from './landmarks.js';

export const FIRMS = [
  { name: 'You', color: 0x4f6bff },
  { name: 'Nimbus Labs', color: 0xff6a3d },
  { name: 'Kestrel Capital', color: 0x10c7a0 },
  { name: 'Orbit Freight', color: 0xffb300 },
  { name: 'Halcyon Group', color: 0xa855f7 },
  { name: 'Brightside Co', color: 0xff4f9a },
];

export const SECTORS = [
  { name: 'Tech', icon: '' },
  { name: 'Energy', icon: '' },
  { name: 'Biotech', icon: '' },
  { name: 'Retail', icon: '' },
  { name: 'Finance', icon: '' },
];

const GRAV = 18;
const SQ = Math.SQRT1_2;

function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distToPath(pts, x, z) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

const smooth = (pts, n = 160) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(n).map((p) => [p.x, p.z]);

// Building wall material: windows are drawn procedurally in the shader from each
// instance's real-world size, so every building gets a correct, unstretched grid.
function wallMaterial(style) {
  const cfg = {
    stone: { fx: 2.7, fy: 3.4, x0: 0.28, x1: 0.72, col: '0.26,0.31,0.45', mix: 0.42, rough: 0.9 },
    brick: { fx: 2.3, fy: 3.0, x0: 0.3, x1: 0.7, col: '0.95,0.93,0.86', mix: 0.55, rough: 0.9 },
    glass: { fx: 2.4, fy: 3.6, x0: 0.06, x1: 0.94, col: '0.30,0.47,0.74', mix: 0.5, rough: 0.3 },
  }[style];
  const m = new THREE.MeshStandardMaterial({ roughness: cfg.rough, metalness: style === 'glass' ? 0.15 : 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL;\nvarying vec3 vN0;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #else
          vec3 isc = vec3(1.0);
        #endif
        vL = position * isc;
        vN0 = normal;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL;\nvarying vec3 vN0;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (abs(vN0.y) < 0.5) {
          float u = abs(vN0.x) > 0.5 ? vL.z : vL.x;
          vec2 f = fract(vec2(u * ${cfg.fx.toFixed(2)} + 0.5, vL.y * ${cfg.fy.toFixed(2)}));
          float w = step(${cfg.x0}, f.x) * step(f.x, ${cfg.x1}) * step(0.3, f.y) * step(f.y, 0.78) * step(0.1, vL.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${cfg.col}), w * ${cfg.mix});
        }`
      );
  };
  m.customProgramCacheKey = () => 'wall-' + style;
  return m;
}

export function createScene(canvas, firstCity, onPick = () => {}, onHover = () => {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdff3ff, 80, 200);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe0ea, 1.55));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 110 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const plain = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const boxUp = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  const GEO = {
    stone: boxUp,
    brick: boxUp,
    glass: boxUp,
    tile: boxUp,
    unit: boxUp,
    frustum: new THREE.CylinderGeometry(SQ * 0.7, SQ, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    pyramid: new THREE.ConeGeometry(SQ, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    tree: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
  };
  const white = () => new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const MAT = {
    stone: wallMaterial('stone'),
    brick: wallMaterial('brick'),
    glass: wallMaterial('glass'),
    tile: white(),
    unit: white(),
    frustum: new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }),
    pyramid: new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }),
    tree: new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
  };

  // ------------------------------------------------------------------
  // City generation
  // ------------------------------------------------------------------
  let city = null; // current definition
  let cityGroup = null;
  let meshes = {}; // key -> InstancedMesh
  let buildings = []; // generic buildings
  let sectorPools = []; // sector index -> buildings
  let districtBySector = [];
  let anims = []; // building pop animations
  let pickMap = {};
  let cars = [];
  let carMesh = null;
  let boats = [];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  function ribbon(pts, width, y, color) {
    const pos = [];
    const idx = [];
    pts.forEach(([x, z], i) => {
      const [px, pz] = pts[Math.max(0, i - 1)];
      const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(nx - px, nz - pz) || 1;
      const ox = (-(nz - pz) / l) * width * 0.5;
      const oz = ((nx - px) / l) * width * 0.5;
      pos.push(x + ox, y, z + oz, x - ox, y, z - oz);
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, plain(color, { side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }

  function polyMesh(poly, y, color, depth = 0) {
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = depth ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, plain(color));
    m.position.y = y - depth;
    m.receiveShadow = true;
    return m;
  }

  function setPart(p, sy = 1) {
    dummy.position.set(p.x, p.y * sy, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.w, Math.max(0.001, p.h * sy), p.d);
    dummy.updateMatrix();
    meshes[p.key].setMatrixAt(p.idx, dummy.matrix);
    meshes[p.key].instanceMatrix.needsUpdate = true;
  }

  function buildCity(id) {
    if (cityGroup) {
      scene.remove(cityGroup);
      cityGroup.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        else if (o.isMesh && !Object.values(GEO).includes(o.geometry) && o.geometry !== boxUp) o.geometry.dispose();
      });
    }
    city = CITIES[id];
    const C = city;
    const R = rng(C.seed);
    const pick = (a) => a[(R() * a.length) | 0];
    cityGroup = new THREE.Group();
    scene.add(cityGroup);
    buildings = [];
    anims = [];
    sectorPools = SECTORS.map(() => []);
    districtBySector = SECTORS.map((_, s) => C.districts.find((d) => d.sector === s));
    const B = BOARD;
    const ca = Math.cos(C.angle);
    const sa = Math.sin(C.angle);

    // ---- base, water, land ----
    const slab = new THREE.Mesh(box, plain('#c9d8e8'));
    slab.scale.set(B * 2 + 1.2, 2.6, B * 2 + 1.2);
    slab.position.y = -1.62;
    const water = new THREE.Mesh(box, plain(C.water, { roughness: 0.35 }));
    water.scale.set(B * 2, 0.2, B * 2);
    water.position.y = -0.26;
    water.receiveShadow = true;
    cityGroup.add(slab, water);
    const boardPoly = [[-B, -B], [B, -B], [B, B], [-B, B]];
    for (const poly of C.land || [boardPoly]) cityGroup.add(polyMesh(poly.map(([x, z]) => [Math.max(-B, Math.min(B, x)), Math.max(-B, Math.min(B, z))]), 0, C.ground, 0.22));

    const inLand = (x, z) => !C.land || C.land.some((p) => inPoly(p, x, z));
    const rivers = (C.rivers || (C.river ? [C.river] : [])).map((r) => ({ w: r.w, pts: smooth(r.pts, 240) }));
    for (const r of rivers) {
      const vis = r.pts.filter(([x, z]) => Math.abs(x) <= B && Math.abs(z) <= B && inLand(x, z));
      if (vis.length > 1) cityGroup.add(ribbon(vis, r.w + 0.36, 0.008, '#fbf8f1'), ribbon(vis, r.w, 0.016, C.water));
    }
    for (const isl of C.islands || []) cityGroup.add(polyMesh(isl, 0.05, C.ground, 0.06));
    for (const p of C.parks || []) cityGroup.add(polyMesh(p, 0.024, '#bfe8c4'));
    for (const h of C.hills || []) {
      const m = new THREE.Mesh(sphere, plain(h.color || '#bfe8c4'));
      m.scale.set(h.r, h.h, h.r);
      m.position.set(h.at[0], 0, h.at[1]);
      m.receiveShadow = true;
      cityGroup.add(m);
    }
    const avenues = (C.avenues || []).map((a) => ({ w: a.w, pts: a.pts.length > 2 ? smooth(a.pts, 40) : a.pts }));
    for (const a of avenues) cityGroup.add(ribbon(a.pts, a.w * 0.62, 0.02, '#ffffff'));

    // ---- spatial queries ----
    const isWater = (x, z, m = 0) => {
      if (C.land && !(inLand(x - m, z - m) && inLand(x + m, z - m) && inLand(x + m, z + m) && inLand(x - m, z + m))) return true;
      if (rivers.some((r) => distToPath(r.pts, x, z) < r.w / 2 + m + 0.25)) return !(C.islands || []).some((p) => inPoly(p, x, z));
      return false;
    };
    const inPark = (x, z) => (C.parks || []).some((p) => inPoly(p, x, z));
    const reserved = (x, z, m) =>
      C.landmarks.some((l) => l.r && Math.hypot(x - l.at[0], z - l.at[1]) < l.r + m) ||
      C.hqs.some((h) => Math.hypot(x - h[0], z - h[1]) < 1.45 + m) ||
      (C.hills || []).some((h) => Math.hypot(x - h.at[0], z - h.at[1]) < h.r * 0.75) ||
      avenues.some((a) => distToPath(a.pts, x, z) < a.w / 2 + m);

    // ---- instanced parts ----
    const parts = Object.fromEntries(Object.keys(GEO).map((k) => [k, []]));
    const add = (key, x, y, z, w, h, d, color, rot = -C.angle) => {
      const p = { key, idx: parts[key].length, x, y, z, w, h, d, rot, color };
      parts[key].push(p);
      return p;
    };
    const shade = (hexStr, amt) => '#' + col.set(hexStr).offsetHSL(0, 0, amt).getHexString();

    function addBuilding(x, z, w, d, h, style, roof, dist) {
      const color = shade(pick(C.palette[style]), (R() - 0.5) * 0.06);
      const body = [];
      const extra = [];
      let topW = w;
      let topD = d;
      if (h > 3.2 && R() < 0.75) {
        // stepped skyscraper
        const a = h * (0.5 + R() * 0.2);
        const b = a + (h - a) * (0.55 + R() * 0.2);
        body.push(add(style, x, 0, z, w, a, d, color));
        body.push(add(style, x, a, z, w * 0.76, b - a, d * 0.76, color));
        topW = w * 0.52;
        topD = d * 0.52;
        body.push(add(style, x, b, z, topW, h - b, topD, color));
      } else if (h > 1.7 && R() < 0.4) {
        const a = h * (0.55 + R() * 0.25);
        const ox = (R() - 0.5) * w * 0.2;
        body.push(add(style, x, 0, z, w, a, d, color));
        topW = w * 0.68;
        topD = d * 0.74;
        body.push(add(style, x + ox * ca, a, z + ox * sa, topW, h - a, topD, color));
      } else body.push(add(style, x, 0, z, w, h, d, color));

      const roofCol = pick(C.palette.roof);
      if (roof === 'mansard') extra.push(add('frustum', x, h, z, w, 0.26, d, roofCol));
      else if (roof === 'hip') extra.push(add(R() < 0.5 ? 'pyramid' : 'frustum', x, h, z, w, 0.3 + R() * 0.15, d, roofCol));
      else if (h > 4.5 && R() < 0.45) {
        extra.push(add(R() < 0.5 ? 'pyramid' : 'frustum', x, h, z, topW * 0.8, 0.5 + R() * 0.7, topD * 0.8, style === 'glass' ? color : roofCol));
        if (R() < 0.6) extra.push(add('unit', x, h + 0.4, z, 0.05, 1 + R() * 1.2, 0.05, '#9aa5b8'));
      } else if (R() < 0.55) {
        const ox = (R() - 0.5) * topW * 0.4;
        extra.push(add('unit', x + ox * ca, h, z + ox * sa, topW * (0.25 + R() * 0.25), 0.1 + R() * 0.14, topD * (0.25 + R() * 0.3), R() < 0.5 ? '#cfd6e2' : '#aeb7c6'));
      }
      const b = { x, z, h, body, extra, colors: body.map((p) => p.color), owner: -1, dist };
      buildings.push(b);
      if (dist && dist.sector != null) sectorPools[dist.sector].push(b);
    }

    // ---- walk the street grid ----
    const [px, pz] = C.pitch;
    const N = Math.ceil((B * 1.45) / Math.min(px, pz));
    for (let i = -N; i < N; i++)
      for (let j = -N; j < N; j++) {
        const gx = (i + 0.5) * px;
        const gz = (j + 0.5) * pz;
        const cx = gx * ca - gz * sa;
        const cz = gx * sa + gz * ca;
        if (Math.abs(cx) > B + 2 || Math.abs(cz) > B + 2) continue;
        // which neighbourhood is this block in?
        let dist = null;
        let f = 0;
        for (const d of C.districts) {
          const q = 1 - (Math.hypot(cx - d.c[0], cz - d.c[1]) / d.r) ** 2;
          if (q > f) {
            f = q;
            dist = d;
          }
        }
        const st = dist && f > 0.12 ? dist : C.base;
        const bw = px - C.road;
        const bd = pz - C.road;
        let [nx, nz] = st.lots;
        const whole = !st.solid && R() < 0.14; // one building takes the block
        if (whole) nx = nz = 1;
        const lw = bw / nx;
        const ld = bd / nz;
        for (let a = 0; a < nx; a++)
          for (let b = 0; b < nz; b++) {
            const ox = -bw / 2 + lw * (a + 0.5);
            const oz = -bd / 2 + ld * (b + 0.5);
            const x = cx + ox * ca - oz * sa;
            const z = cz + ox * sa + oz * ca;
            const m = Math.max(lw, ld) * 0.5;
            if (Math.abs(x) > B - m - 0.3 || Math.abs(z) > B - m - 0.3) continue;
            if (isWater(x, z, m * 0.8) || reserved(x, z, m * 0.7)) continue;
            if (inPark(x, z)) continue;
            add('tile', x, 0, z, lw + 0.001, 0.07, ld + 0.001, st.tint);
            if (R() < (st.gap ?? (st.solid ? 0.015 : 0.05))) {
              // pocket park / plaza
              if (R() < 0.6) add('tree', x, 0.07, z, 0.5, 0.8, 0.5, '#7fd3a2', R() * 3);
              continue;
            }
            const hMax = dist ? C.base.h[1] + (st.h[1] - C.base.h[1]) * Math.min(1, f * 1.5) : st.h[1];
            let h = st.h[0] + (Math.max(hMax, st.h[0]) - st.h[0]) * Math.pow(R(), st.k);
            if (whole) h *= 1.2;
            let r = R();
            let style = 'stone';
            for (const k in st.mix) {
              style = k;
              if ((r -= st.mix[k]) < 0) break;
            }
            const fit = st.solid ? 1 : 0.84 + R() * 0.12;
            addBuilding(x, z, lw * fit, ld * fit, h, style, st.roof === 'hip' && h > 1.6 ? 'flat' : st.roof, dist && f > 0.12 ? dist : null);
          }
      }

    // ---- trees: parks, hills, avenues ----
    const greens = ['#7fd3a2', '#6cc793', '#93dcae', '#5fbf8a'];
    for (const p of C.parks || []) {
      const xs = p.map((q) => q[0]);
      const zs = p.map((q) => q[1]);
      const x0 = Math.max(-B, Math.min(...xs));
      const x1 = Math.min(B, Math.max(...xs));
      const z0 = Math.max(-B, Math.min(...zs));
      const z1 = Math.min(B, Math.max(...zs));
      const n = Math.min(260, (x1 - x0) * (z1 - z0) * 1.5);
      for (let k = 0; k < n; k++) {
        const x = x0 + R() * (x1 - x0);
        const z = z0 + R() * (z1 - z0);
        if (!inPoly(p, x, z) || isWater(x, z, 0.3) || reserved(x, z, 0.2)) continue;
        const s = 0.35 + R() * 0.35;
        add('tree', x, 0.02, z, s, s * 1.7, s, pick(greens), R() * 3);
      }
    }
    for (const h of C.hills || [])
      for (let k = 0; k < 40; k++) {
        const a = R() * 6.28;
        const r = h.r * (0.55 + R() * 0.4);
        add('tree', h.at[0] + Math.cos(a) * r, h.h * Math.sqrt(Math.max(0, 1 - (r / h.r) ** 2)) - 0.05, h.at[1] + Math.sin(a) * r, 0.4, 0.75, 0.4, pick(greens), R() * 3);
      }
    for (const a of avenues)
      for (let i = 0; i < a.pts.length - 1; i++) {
        const [ax, az] = a.pts[i];
        const [bx, bz] = a.pts[i + 1];
        const l = Math.hypot(bx - ax, bz - az);
        for (let t = 0.6; t < l; t += 0.75)
          for (const s of [-1, 1]) {
            const x = ax + ((bx - ax) * t) / l + ((-(bz - az) / l) * s * a.w) / 2.6;
            const z = az + ((bz - az) * t) / l + (((bx - ax) / l) * s * a.w) / 2.6;
            if (!isWater(x, z, 0.2) && !C.landmarks.some((q) => q.r && Math.hypot(x - q.at[0], z - q.at[1]) < q.r)) add('tree', x, 0.02, z, 0.26, 0.5, 0.26, '#7fd3a2', 0);
          }
      }

    // ---- upload instances ----
    meshes = {};
    for (const key in parts) {
      const list = parts[key];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(GEO[key], MAT[key], list.length);
      im.castShadow = key !== 'tile';
      im.receiveShadow = true;
      meshes[key] = im;
      for (const p of list) {
        setPart(p);
        im.setColorAt(p.idx, col.set(p.color));
      }
      cityGroup.add(im);
    }
    // instance -> building lookup, for tapping buildings
    pickMap = {};
    for (const b of buildings) for (const p of [...b.body, ...b.extra]) (pickMap[p.key] ||= [])[p.idx] = b;

    // ---- bridges ----
    const spans = [...(C.spans || [])];
    const riverSpan = (x, z) => {
      let k = 0;
      let rv = rivers[0];
      let best = Infinity;
      for (const r of rivers)
        r.pts.forEach(([rx, rz], i) => {
          const d = Math.hypot(rx - x, rz - z);
          if (d < best) {
            best = d;
            k = i;
            rv = r;
          }
        });
      const river = rv.pts;
      const [ax, az] = river[Math.max(0, k - 2)];
      const [bx, bz] = river[Math.min(river.length - 1, k + 2)];
      const l = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / l;
      const nz = (bx - ax) / l;
      const half = rv.w / 2 + 0.55;
      return { a: [river[k][0] - nx * half, river[k][1] - nz * half], b: [river[k][0] + nx * half, river[k][1] + nz * half], type: 'plain' };
    };
    for (const [x, z] of C.bridges || []) spans.push(riverSpan(x, z));
    for (const s of spans) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      const g = new THREE.Group();
      g.position.set((s.a[0] + s.b[0]) / 2, 0, (s.a[1] + s.b[1]) / 2);
      g.rotation.y = -Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
      const deck = new THREE.Mesh(boxUp, plain(s.type === 'plain' ? '#f7f3ea' : s.color));
      deck.scale.set(len, 0.1, 0.5);
      deck.position.y = s.type === 'plain' ? 0.08 : 0.35;
      deck.castShadow = true;
      g.add(deck);
      if (s.type === 'arch') {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(len * 0.42, 0.09, 6, 24, Math.PI), plain(s.color));
        arch.scale.y = 0.55;
        arch.position.y = 0.3;
        arch.castShadow = true;
        g.add(arch);
        for (const sgn of [-1, 1]) {
          const py = new THREE.Mesh(boxUp, plain('#e6dccb'));
          py.scale.set(0.4, 1.3, 0.7);
          py.position.set(sgn * len * 0.47, -0.2, 0);
          py.castShadow = true;
          g.add(py);
        }
      } else if (s.type === 'plain')
        for (let t = -len / 2 + 0.8; t < len / 2 - 0.5; t += 0.9) {
          const pier = new THREE.Mesh(boxUp, plain('#e6dfd0'));
          pier.scale.set(0.16, 0.3, 0.56);
          pier.position.set(t, -0.2, 0);
          g.add(pier);
        }
      else
        for (const sgn of [-1, 1]) {
          const tw = new THREE.Mesh(boxUp, plain(s.color));
          const th = s.h || 2.1;
          tw.scale.set(0.32, th, 0.62);
          tw.position.set(sgn * len * 0.24, -0.2, 0);
          tw.castShadow = true;
          g.add(tw);
          for (const [x0, x1] of [[sgn * len * 0.24, sgn * len * 0.5], [sgn * len * 0.24, 0]]) {
            const cable = new THREE.Mesh(box, plain(s.color));
            const drop = (s.h || 2.1) - 0.6;
            const cl = Math.hypot(x1 - x0, drop);
            cable.scale.set(cl, 0.04, 0.04);
            cable.position.set((x0 + x1) / 2, 0.4 + drop / 2, 0);
            cable.rotation.z = Math.atan2(-drop, x1 - x0);
            g.add(cable);
          }
        }
      cityGroup.add(g);
    }

    // ---- landmarks ----
    for (const l of C.landmarks) {
      let def = l;
      let rot = l.rot || 0;
      if (l.bridge) {
        const s = riverSpan(l.at[0], l.at[1]);
        def = { ...l, len: Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) };
        rot = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
      }
      const g = buildLandmark(def);
      g.position.set(l.at[0], l.y || 0.02, l.at[1]);
      g.rotation.y = -rot;
      cityGroup.add(g);
    }

    // ---- traffic ----
    cars = [];
    const drivable = (x, z) => Math.abs(x) < B - 0.5 && Math.abs(z) < B - 0.5 && !isWater(x, z, 0.3) && !inPark(x, z) && !reserved(x, z, 0.1);
    for (let tries = 0; tries < 900 && cars.length < 70; tries++) {
      const alongX = R() < 0.5;
      const line = Math.round((R() * 2 - 1) * (B / (alongX ? pz : px))) * (alongX ? pz : px);
      const start = (R() * 2 - 1) * B;
      const at = (t) => {
        const gx = alongX ? t : line;
        const gz = alongX ? line : t;
        return [gx * ca - gz * sa, gx * sa + gz * ca];
      };
      if (!drivable(...at(start))) continue;
      let lo = start;
      let hi = start;
      while (hi - start < 16 && drivable(...at(hi + 0.6))) hi += 0.6;
      while (start - lo < 16 && drivable(...at(lo - 0.6))) lo -= 0.6;
      if (hi - lo < 7) continue;
      const lane = (R() < 0.5 ? 1 : -1) * 0.09;
      cars.push({ a: at(lo), b: at(hi), len: hi - lo, t: R(), dir: lane > 0 ? 1 : -1, sp: 1.2 + R() * 1.4, lane, rot: -C.angle + (alongX ? 0 : -Math.PI / 2) });
    }
    carMesh = new THREE.InstancedMesh(boxUp, white(), Math.max(1, cars.length));
    const carCols = ['#ff6a3d', '#4f6bff', '#ffb300', '#10c7a0', '#ffffff', '#2b3350', '#ff4f9a', '#e23b4a'];
    cars.forEach((_, i) => carMesh.setColorAt(i, col.set(carCols[i % carCols.length])));
    carMesh.castShadow = true;
    cityGroup.add(carMesh);

    boats = [];
    const lanes = C.boats ? C.boats.map((p) => smooth(p, 120)) : rivers.slice(0, 1).map((r) => r.pts);
    lanes.forEach((path, li) => {
      for (let k = 0; k < (C.boats ? 3 : 5); k++) {
        const g = new THREE.Group();
        const hull = new THREE.Mesh(boxUp, plain(k % 2 ? '#ffffff' : '#ff6a3d'));
        hull.scale.set(0.9, 0.14, 0.3);
        const cabin = new THREE.Mesh(boxUp, plain('#f4f7fb'));
        cabin.scale.set(0.4, 0.16, 0.22);
        cabin.position.y = 0.14;
        g.add(hull, cabin);
        cityGroup.add(g);
        boats.push({ g, path, t: R(), sp: (0.012 + R() * 0.012) * (k % 2 ? 1 : -1), off: (k % 2 ? 1 : -1) * 0.45, y: C.boats ? -0.15 : 0.02 });
      }
    });

    // ---- HQ towers ----
    firms.forEach((f, i) => {
      f.pos.set(C.hqs[i][0], 0, C.hqs[i][1]);
      f.g.position.copy(f.pos);
      f.g.rotation.y = -C.angle;
    });
    target.copy(firms[0].pos);
  }

  // ------------------------------------------------------------------
  // Firm HQ towers (grow and shrink with valuation)
  // ------------------------------------------------------------------
  const winCanvas = document.createElement('canvas');
  winCanvas.width = winCanvas.height = 64;
  const wc = winCanvas.getContext('2d');
  wc.fillStyle = '#fff';
  wc.fillRect(0, 0, 64, 64);
  wc.fillStyle = 'rgba(20,30,90,0.3)';
  for (let x = 0; x < 3; x++) wc.fillRect(7 + x * 19, 18, 12, 30);

  const firms = FIRMS.map((f, i) => {
    const w = i === 0 ? 1.55 : 1.25;
    const g = new THREE.Group();
    const tex = new THREE.CanvasTexture(winCanvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 28), plain(f.color, { emissive: f.color, emissiveIntensity: 0.25 }));
    pad.position.y = 0.05;
    const plinth = new THREE.Mesh(boxUp, plain(0xffffff));
    plinth.scale.set(w + 0.45, 0.3, w + 0.45);
    const body = new THREE.Mesh(boxUp, plain(f.color, { map: tex, emissive: f.color, emissiveIntensity: 0.12 }));
    body.position.y = 0.3;
    const cap = new THREE.Mesh(boxUp, plain(i === 0 ? 0xffd54a : 0xffffff));
    cap.scale.set(w * 0.72, 0.35, w * 0.72);
    const mast = new THREE.Mesh(boxUp, plain(0x93a1bd));
    mast.scale.set(0.07, 0.9, 0.07);
    for (const m of [plinth, body, cap]) m.castShadow = m.receiveShadow = true;
    pad.receiveShadow = true;
    g.add(pad, plinth, body, cap, mast);
    scene.add(g);
    return { g, body, cap, mast, tex, w, pos: new THREE.Vector3(), h: 4.5, target: 4.5, collapsed: false, chunks: [] };
  });
  const heightFor = (v) => 1.5 + 1.9 * Math.log2(1 + 2 * Math.max(0, v));

  // ------------------------------------------------------------------
  // Holdings: firms take over real buildings in a neighbourhood
  // ------------------------------------------------------------------
  function paint(b, firm) {
    b.owner = firm;
    b.body.forEach((p, k) => {
      meshes[p.key].setColorAt(p.idx, col.set(firm < 0 ? b.colors[k] : FIRMS[firm].color));
      meshes[p.key].instanceColor.needsUpdate = true;
    });
    anims.push({ b, t: 0 });
  }
  const top = (b) => new THREE.Vector3(b.x, b.h * (b.grow || 1) + 0.3, b.z);

  function addHolding(firm, sector) {
    const pool = sectorPools[sector];
    if (!pool || !pool.length) return padPos(sector);
    let free = pool.filter((b) => b.owner < 0);
    if (free.length < pool.length * 0.45) free = pool.filter((b) => b.owner !== firm && b.owner !== 0); // crowded: take over a rival's
    if (!free.length) return padPos(sector);
    const b = free[(Math.random() * free.length) | 0];
    paint(b, firm);
    return top(b);
  }

  function removeHolding(firm) {
    const mine = buildings.filter((b) => b.owner === firm);
    if (!mine.length) return null;
    const b = mine[(Math.random() * mine.length) | 0];
    paint(b, -1);
    return top(b);
  }

  /** A random building in the sector, as an arc target. */
  function sectorSpot(sector) {
    const pool = sectorPools[sector];
    return pool && pool.length ? top(pool[(Math.random() * pool.length) | 0]) : padPos(sector);
  }

  function padPos(sector) {
    const d = districtBySector[sector];
    return new THREE.Vector3(d.c[0], 1.5, d.c[1]);
  }

  // ------------------------------------------------------------------
  // Transient effects
  // ------------------------------------------------------------------
  const particles = [];
  const arcs = [];
  const matCache = new Map();
  const pMat = (c) => {
    if (!matCache.has(c)) matCache.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.3 }));
    return matCache.get(c);
  };
  let shake = 0;

  function burst(pos, color, n = 14, { speed = 5, up = 6, size = 0.16, life = 1.1, grav = GRAV } = {}) {
    for (let i = 0; i < n && particles.length < 280; i++) {
      const m = new THREE.Mesh(box, pMat(Array.isArray(color) ? color[i % color.length] : color));
      m.position.copy(pos);
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * 6.28;
      const s = speed * (0.3 + Math.random() * 0.7);
      particles.push({ m, v: new THREE.Vector3(Math.cos(a) * s, up * (0.4 + Math.random() * 0.8), Math.sin(a) * s), life, max: life, grav, spin: Math.random() * 8 });
      scene.add(m);
    }
  }

  function arc(from, to, color, onDone, dur) {
    const m = new THREE.Mesh(sphere, pMat(color));
    m.scale.setScalar(0.26);
    scene.add(m);
    const d = from.distanceTo(to);
    arcs.push({ m, a: from.clone(), b: to.clone(), t: 0, dur: dur || 0.7 + d * 0.02, peak: 3 + d * 0.3, color, onDone });
  }

  function collapse(i) {
    const f = firms[i];
    if (f.collapsed) return;
    f.collapsed = true;
    f.body.visible = f.cap.visible = f.mast.visible = false;
    const n = 20;
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(box, plain(k % 5 === 0 ? 0xffd54a : FIRMS[i].color));
      const s = f.w * (0.3 + Math.random() * 0.3);
      m.scale.set(s, s * (0.6 + Math.random() * 0.6), s);
      m.position.set(f.pos.x + (Math.random() - 0.5) * f.w, 0.5 + (k / n) * f.h, f.pos.z + (Math.random() - 0.5) * f.w);
      m.castShadow = true;
      scene.add(m);
      f.chunks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5), w: new THREE.Vector3(Math.random() * 6 - 3, 0, Math.random() * 6 - 3) });
    }
    burst(f.pos.clone().setY(1), 0xb9c3d6, 40, { speed: 6, up: 5, size: 0.3, life: 1.6, grav: 6 });
    shake = 1;
  }

  function reset() {
    firms.forEach((f) => {
      f.chunks.forEach((c) => scene.remove(c.m));
      f.chunks = [];
      f.collapsed = false;
      f.body.visible = f.cap.visible = f.mast.visible = true;
    });
    buildings.forEach((b) => {
      if (b.owner !== 0 && !b.grow) return;
      b.grow = 0;
      paint(b, b.owner === 0 ? -1 : b.owner);
    });
  }

  // ------------------------------------------------------------------
  // Camera: drag = pan, right-drag / shift-drag / two-finger twist = rotate,
  // wheel / pinch = zoom
  // ------------------------------------------------------------------
  const target = new THREE.Vector3();
  const focus = { on: false, to: new THREE.Vector3() };
  let az = Math.PI / 2 + 0.35;
  let el = 0.78;
  let zoom = 0.82;
  let idle = 99;
  let W = 1;
  let H = 1;
  let dist = 50;
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const ptrs = new Map();
  let gesture = null;
  const pan = (dx, dy) => {
    const s = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / H;
    const rx = Math.sin(az);
    const rz = -Math.cos(az);
    target.x += -rx * dx * s + -Math.cos(az) * (dy * s) / Math.sin(el);
    target.z += -rz * dx * s + -Math.sin(az) * (dy * s) / Math.sin(el);
    target.x = Math.max(-BOARD, Math.min(BOARD, target.x));
    target.z = Math.max(-BOARD, Math.min(BOARD, target.z));
  };
  const twoFinger = () => {
    const [a, b] = [...ptrs.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, rot: e.button === 2 || e.shiftKey });
    tap = ptrs.size === 1 && e.button !== 2 ? { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 } : null;
    gesture = ptrs.size === 2 ? twoFinger() : null;
    focus.on = false;
    idle = 0;
  });
  let hoverT = 0;
  canvas.addEventListener('pointerleave', () => onHover(null));
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) {
      // a mouse resting over the map: report what is under it (not too often)
      if (e.pointerType === 'mouse' && performance.now() - hoverT > 90) {
        hoverT = performance.now();
        pickAt(e.clientX, e.clientY, onHover);
      }
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    idle = 0;
    if (tap) tap.moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1) {
      if (p.rot) {
        az += dx * 0.006;
        el = Math.max(0.3, Math.min(1.35, el + dy * 0.005));
      } else pan(dx, dy);
    } else if (ptrs.size === 2 && gesture) {
      const g = twoFinger();
      zoom = Math.max(0.2, Math.min(2.3, (zoom * gesture.d) / Math.max(20, g.d)));
      let da = g.a - gesture.a;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      az += da;
      pan(g.x - gesture.x, g.y - gesture.y);
      gesture = g;
    }
  });
  // a short press without dragging selects whatever is under the finger
  let tap = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pickAt(x, y, done = onPick) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const targets = [...firms.filter((f) => !f.collapsed).map((f) => f.body), ...['stone', 'brick', 'glass', 'frustum', 'pyramid'].map((k) => meshes[k]).filter(Boolean)];
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return done(null);
    const fi = firms.findIndex((f) => f.body === hit.object);
    if (fi >= 0) return done({ firm: fi });
    const key = Object.keys(meshes).find((k) => meshes[k] === hit.object);
    const b = (pickMap[key] || [])[hit.instanceId];
    done(b ? { b } : null);
  }
  const up = (e) => {
    ptrs.delete(e.pointerId);
    gesture = null;
    if (tap && e.type === 'pointerup' && tap.moved < 9 && performance.now() - tap.t < 450) pickAt(e.clientX, e.clientY);
    tap = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      zoom = Math.max(0.2, Math.min(2.3, zoom * Math.exp(e.deltaY * 0.0012)));
      idle = 0;
    },
    { passive: true }
  );

  const tmp = new THREE.Vector3();
  function project(v, out) {
    tmp.copy(v).project(camera);
    out.x = (tmp.x * 0.5 + 0.5) * W;
    out.y = (-tmp.y * 0.5 + 0.5) * H;
    out.visible = tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
    return out;
  }

  // Slow device? Drop resolution first, then shadows.
  let slowT = 0;
  let quality = 2;
  function adapt(dt) {
    slowT = dt > 0.04 ? slowT + dt : Math.max(0, slowT - dt * 2);
    if (slowT < 2.5 || quality === 0) return;
    slowT = 0;
    quality--;
    if (quality === 1) renderer.setPixelRatio(1);
    else renderer.shadowMap.enabled = sun.castShadow = false;
    resize();
  }

  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.7, 4).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb300, emissiveIntensity: 0.7 }));
  marker.visible = false;
  scene.add(marker);
  let marked = null; // building or vector
  let markT = 0;

  function update(dt) {
    adapt(dt);
    markT += dt;
    if (marked) {
      if (marked.isVector3) marker.position.copy(marked);
      else marker.position.set(marked.x, marked.h * (marked.grow || 1) + 0.9, marked.z);
      marker.position.y += 0.25 + Math.abs(Math.sin(markT * 4)) * 0.35;
      marker.rotation.y = markT * 2;
    }
    idle += dt;
    if (idle > 7) az += dt * 0.018; // gentle drift when nobody is steering
    if (focus.on) {
      target.lerp(focus.to, Math.min(1, dt * 3.5));
      if (target.distanceTo(focus.to) < 0.05) focus.on = false;
    }

    for (const f of firms) {
      f.h += (f.target - f.h) * Math.min(1, dt * 3.5);
      f.body.scale.set(f.w, f.h, f.w);
      f.tex.repeat.set(1, Math.max(1, Math.round(f.h * 1.5)));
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

    // buildings changing hands give a little bounce
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t = Math.min(1, a.t + dt * 2.2);
      const s = 1 + 0.45 * Math.sin(a.t * Math.PI) * (1 - a.t * 0.5);
      const g = s * (a.b.grow || 1);
      a.b.body.forEach((p) => setPart(p, g));
      a.b.extra.forEach((p) => setPart(p, g));
      if (a.t >= 1) anims.splice(i, 1);
    }

    cars.forEach((c, i) => {
      c.t += (c.sp * dt * c.dir) / c.len;
      if (c.t > 1 || c.t < 0) {
        c.dir *= -1;
        c.lane *= -1;
        c.t = Math.max(0, Math.min(1, c.t));
      }
      const nx = -(c.b[1] - c.a[1]) / c.len;
      const nz = (c.b[0] - c.a[0]) / c.len;
      dummy.position.set(c.a[0] + (c.b[0] - c.a[0]) * c.t + nx * c.lane, 0.02, c.a[1] + (c.b[1] - c.a[1]) * c.t + nz * c.lane);
      dummy.rotation.set(0, c.rot, 0);
      dummy.scale.set(0.3, 0.12, 0.15);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    });
    if (carMesh) carMesh.instanceMatrix.needsUpdate = true;

    for (const b of boats) {
      b.t = (b.t + b.sp * dt + 1) % 1;
      const n = b.path.length - 1;
      const k = Math.min(n - 1, Math.floor(b.t * n));
      const [ax, az2] = b.path[k];
      const [bx, bz] = b.path[k + 1];
      const f = b.t * n - k;
      const l = Math.hypot(bx - ax, bz - az2) || 1;
      b.g.position.set(ax + (bx - ax) * f + (-(bz - az2) / l) * b.off, b.y, az2 + (bz - az2) * f + ((bx - ax) / l) * b.off);
      b.g.rotation.y = -Math.atan2(bz - az2, bx - ax);
      b.g.visible = Math.abs(b.g.position.x) < BOARD && Math.abs(b.g.position.z) < BOARD;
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
      if (p.life < p.max * 0.3) p.m.scale.multiplyScalar(0.9);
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
      if (Math.random() < 0.7) burst(a.m.position, a.color, 1, { speed: 0.6, up: 0.5, size: 0.12, life: 0.5, grav: 2 });
      if (t >= 1) {
        scene.remove(a.m);
        arcs.splice(i, 1);
        a.onDone && a.onDone();
      }
    }

    // camera
    const portrait = Math.max(1, 1.0 / camera.aspect);
    dist = 62 * zoom * Math.pow(portrait, 0.55);
    scene.fog.near = dist * 1.7;
    scene.fog.far = dist * 4 + 60;
    shake *= Math.pow(0.02, dt);
    const sx = (Math.random() - 0.5) * shake * 0.8;
    const sy = (Math.random() - 0.5) * shake * 0.8;
    const ty = 1.2;
    camera.position.set(target.x + Math.cos(az) * Math.cos(el) * dist + sx, ty + Math.sin(el) * dist + sy, target.z + Math.sin(az) * Math.cos(el) * dist);
    camera.lookAt(target.x + sx, ty + sy, target.z);
    sun.position.set(target.x * 0.5 + 22, 40, target.z * 0.5 + 14);
    sun.target.position.set(target.x * 0.5, 0, target.z * 0.5);
    renderer.render(scene, camera);
  }

  buildCity(firstCity);

  return {
    update,
    project,
    burst,
    arc,
    addHolding,
    removeHolding,
    sectorSpot,
    /** Hand a free building in the sector to a firm; returns the building handle. */
    mark(m) {
      marked = m;
      marker.visible = !!m;
    },
    all: () => buildings,
    freeIn: (sector) => (sectorPools[sector] || []).filter((b) => b.owner < 0),
    info: (b) => ({ owner: b.owner, sector: b.dist && b.dist.sector != null ? b.dist.sector : -1, h: b.h, place: b.dist ? b.dist.name : 'Suburbs' }),
    claim(firm, sector) {
      const pool = sectorPools[sector] || [];
      let free = pool.filter((b) => b.owner < 0);
      if (!free.length) free = pool.filter((b) => b.owner > 0);
      if (!free.length) return null;
      // prefer mid-sized buildings so offices are easy to spot
      free.sort((a, b) => b.h - a.h);
      const b = free[(Math.random() * Math.min(free.length, Math.ceil(free.length * 0.4))) | 0];
      paint(b, firm);
      return b;
    },
    rivalBuilding: (firm) => {
      const list = buildings.filter((b) => b.owner === firm);
      return list.length ? list[(Math.random() * list.length) | 0] : null;
    },
    assign: paint,
    grow(b, f) {
      b.grow = f;
      anims.push({ b, t: 0 });
    },
    buildingTop: (b, out) => out.set(b.x, b.h * (b.grow || 1) + 0.9, b.z),
    buildingSector: (b) => (b.dist && b.dist.sector != null ? b.dist.sector : -1),
    focusOn(v) {
      focus.to.set(v.x, 0, v.z);
      focus.on = true;
    },
    collapse,
    reset,
    setCity: buildCity,
    sectorName: (i) => districtBySector[i].name,
    setValue: (i, v) => (firms[i].target = heightFor(v)),
    firmTop: (i, out) => out.copy(firms[i].pos).setY(firms[i].collapsed ? 1.2 : firms[i].h + 1.7),
    firmPos: (i) => firms[i].pos.clone().setY(firms[i].collapsed ? 1 : firms[i].h * 0.7 + 0.3),
    padPos,
    padLabel: (i, out) => out.set(districtBySector[i].c[0], districtBySector[i].h[1] * 0.5 + 1.2, districtBySector[i].c[1]),
    shake: (s) => (shake = Math.max(shake, s)),
    focusHQ() {
      focus.to.copy(firms[0].pos);
      focus.on = true;
    },
    overview() {
      focus.to.set(0, 0, 0);
      focus.on = true;
      zoom = 1.75;
    },
    confetti() {
      const p = firms[0].pos.clone().setY(firms[0].h + 3);
      burst(p, [0xff6a3d, 0xffd54a, 0x4f6bff, 0x10c7a0, 0xff4f9a], 110, { speed: 9, up: 11, size: 0.22, life: 3, grav: 7 });
    },
  };
}
