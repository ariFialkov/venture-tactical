import * as THREE from 'three';

// Low-poly landmark models, built from primitives. Origin is ground level.
const boxUp = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const domeGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const mats = new Map();
const M = (color, opt = {}) => {
  const key = color + JSON.stringify(opt);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opt }));
  return mats.get(key);
};
const GLASS = { roughness: 0.25, metalness: 0.2 };

export function buildLandmark(def) {
  const g = new THREE.Group();
  const put = (geo, color, x, y, z, opt) => {
    const m = new THREE.Mesh(geo, M(color, opt));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  /** box with base at y */
  const b = (color, x, y, z, sx, sy, sz, ry = 0, opt) => {
    const m = put(boxUp, color, x, y, z, opt);
    m.scale.set(sx, sy, sz);
    m.rotation.y = ry;
    return m;
  };
  /** cylinder / frustum / cone with base at y. seg=4 gives square towers. */
  const c = (color, x, y, z, rBottom, h, rTop = rBottom, seg = 20, opt) => {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, seg).translate(0, h / 2, 0);
    if (seg === 4) geo.rotateY(Math.PI / 4);
    return put(geo, color, x, y, z, { flatShading: seg <= 8, ...opt });
  };
  const dome = (color, x, y, z, r, sy = 1, opt) => {
    const m = put(domeGeo, color, x, y, z, opt);
    m.scale.set(r, r * sy, r);
    return m;
  };
  const sq = Math.SQRT1_2; // seg=4 radius → half-side

  switch (def.type) {
    // ---------------- London ----------------
    case 'bigben': {
      const st = '#d9c7a0';
      b(st, 0, 0, 0.9, 1.2, 0.9, 3.6); // Palace of Westminster
      b('#8d94a3', 0, 0.9, 0.9, 1.0, 0.18, 3.4);
      b(st, 0, 0, 2.9, 0.75, 1.9, 0.75); // Victoria Tower
      c('#8d94a3', 0, 1.9, 2.9, 0.5, 0.5, 0, 4);
      b(st, 0, 0, -1.3, 0.72, 3.3, 0.72); // Elizabeth Tower
      b('#e9dfc4', 0, 3.3, -1.3, 0.86, 0.75, 0.86);
      for (const [dx, dz] of [[0.44, 0], [-0.44, 0], [0, 0.44], [0, -0.44]]) {
        const f = put(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 16), '#ffffff', dx, 3.68, -1.3 + dz);
        f.rotation.set(dz ? Math.PI / 2 : 0, 0, dx ? Math.PI / 2 : 0);
      }
      c('#5d6675', 0, 4.05, -1.3, 0.6, 0.5, 0.3, 4);
      c('#5d6675', 0, 4.55, -1.3, 0.3, 0.9, 0, 4);
      break;
    }
    case 'eye': {
      const R = 2.2;
      const wheel = put(new THREE.TorusGeometry(R, 0.07, 6, 40), '#ffffff', 0, R + 0.5, 0);
      wheel.castShadow = true;
      for (let i = 0; i < 8; i++) {
        const s = b('#e8eef7', 0, R + 0.5, 0, 0.03, R * 2, 0.03);
        s.geometry = new THREE.BoxGeometry(1, 1, 1);
        s.rotation.z = (i / 8) * Math.PI;
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const pod = put(new THREE.SphereGeometry(0.13, 8, 6), '#bfe3ff', Math.cos(a) * R, R + 0.5 + Math.sin(a) * R, 0, GLASS);
        pod.scale.z = 1.3;
      }
      for (const s of [-1, 1]) {
        const leg = b('#ffffff', s * 0.9, 0, -0.5, 0.09, R + 0.75, 0.09);
        leg.rotation.set(0.2, 0, s * 0.36);
      }
      break;
    }
    case 'stpauls': {
      const st = '#efe9da';
      b(st, 0, 0, 0, 3.6, 1.0, 1.4);
      b(st, 0, 0, 0, 1.4, 1.0, 2.8);
      b(st, -1.9, 0, 0.45, 0.45, 1.9, 0.45);
      b(st, -1.9, 0, -0.45, 0.45, 1.9, 0.45);
      c(st, 0, 1.0, 0, 0.78, 0.9, 0.78, 20);
      dome('#9fb2bd', 0, 1.9, 0, 0.82, 1.05);
      c(st, 0, 2.72, 0, 0.14, 0.4);
      c('#e9c75a', 0, 3.1, 0, 0.06, 0.3, 0);
      break;
    }
    case 'gherkin': {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push(new THREE.Vector2(0.72 * Math.pow(Math.sin(Math.PI * (0.16 + t * 0.84)), 0.75) * (t < 1 ? 1 : 0.02), t * 5.6));
      }
      put(new THREE.LatheGeometry(pts, 14), '#3f7f86', 0, 0, 0, { ...GLASS, flatShading: true });
      break;
    }
    case 'shard':
      c('#b9dcf2', 0, 0, 0, 1.15, 10.5, 0.05, 4, GLASS);
      c('#d7ecf8', 0.12, 0, 0.1, 1.0, 8.6, 0.12, 4, GLASS).rotation.y = 0.5;
      break;
    case 'towerbridge': {
      // local x runs across the river; def.len = span
      const L = def.len;
      const st = '#d8c9ae';
      b('#8fb7d8', 0, 0.28, 0, L + 1.6, 0.12, 0.7);
      for (const s of [-1, 1]) {
        const x = (s * L) / 5;
        b(st, x, 0, 0, 0.75, 2.5, 0.85);
        c('#6f7a8c', x, 2.5, 0, 0.5, 0.75, 0, 4);
        for (const [dx, dz] of [[0.3, 0.34], [-0.3, 0.34], [0.3, -0.34], [-0.3, -0.34]]) c('#6f7a8c', x + dx, 2.5, dz, 0.1, 0.4, 0, 4);
        const cable = b('#8fb7d8', s * (L / 5 + (L * 0.3) / 2 + 0.2), 1.25, 0, L * 0.34, 0.06, 0.5);
        cable.rotation.z = s * -0.5;
        cable.geometry = new THREE.BoxGeometry(1, 1, 1);
      }
      b('#8fb7d8', 0, 2.0, 0, (L * 2) / 5, 0.14, 0.5);
      break;
    }
    case 'battersea': {
      b('#a8674e', 0, 0, 0, 3.4, 1.5, 2.0);
      b('#b97a5e', 0, 1.5, 0, 2.2, 0.5, 1.5);
      for (const [x, z] of [[1.45, 0.75], [-1.45, 0.75], [1.45, -0.75], [-1.45, -0.75]]) {
        b('#a8674e', x, 0, z, 0.55, 1.9, 0.55);
        c('#f6f1e6', x, 1.9, z, 0.2, 2.1, 0.15, 12);
      }
      break;
    }
    case 'bttower':
      c('#aebdcc', 0, 0, 0, 0.3, 4.4, 0.3, 12, GLASS);
      c('#8796a8', 0, 3.0, 0, 0.45, 1.0, 0.45, 12);
      c('#8796a8', 0, 4.4, 0, 0.06, 1.0, 0.02);
      break;

    // ---------------- Paris ----------------
    case 'eiffel': {
      const iron = def.color || '#8a6b52';
      const legGeo = new THREE.BoxGeometry(0.34, 3.3, 0.34);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const leg = put(legGeo, iron, sx * 1.1, 1.5, sz * 1.1);
        leg.rotation.set(sz * -0.33, 0, sx * 0.33);
      }
      b(iron, 0, 2.85, 0, 1.75, 0.22, 1.75);
      c(iron, 0, 3.07, 0, 0.8 / sq / 2, 2.3, 0.42 / sq / 2, 4);
      b(iron, 0, 5.37, 0, 0.82, 0.18, 0.82);
      c(iron, 0, 5.55, 0, 0.36 / sq / 2, 5.2, 0.08, 4);
      b(iron, 0, 10.75, 0, 0.3, 0.2, 0.3);
      c('#6d5442', 0, 10.95, 0, 0.04, 1.2, 0.01);
      break;
    }
    case 'arc': {
      const st = '#efe6d2';
      b(st, -0.75, 0, 0, 0.6, 1.5, 1.0);
      b(st, 0.75, 0, 0, 0.6, 1.5, 1.0);
      b(st, 0, 1.5, 0, 2.1, 0.75, 1.0);
      b('#e2d7bf', 0, 2.25, 0, 2.2, 0.1, 1.1);
      put(new THREE.CylinderGeometry(2.3, 2.3, 0.05, 32), '#f6f2e8', 0, 0.03, 0).castShadow = false;
      break;
    }
    case 'notredame': {
      const st = '#e6dcc6';
      b(st, 0.2, 0, 0, 2.0, 0.9, 0.62);
      const prism = new THREE.CylinderGeometry(0.42, 0.42, 2.0, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
      put(prism, '#7f8ca3', 0.2, 1.08, 0, { flatShading: true }).scale.set(1, 0.9, 0.86);
      b(st, 0.55, 0, 0, 0.5, 0.9, 1.25); // transept
      b(st, -1.0, 0, 0.26, 0.45, 1.65, 0.45);
      b(st, -1.0, 0, -0.26, 0.45, 1.65, 0.45);
      c('#5d6675', 0.55, 1.1, 0, 0.07, 1.3, 0);
      break;
    }
    case 'louvre': {
      const st = '#efe6d2';
      const roof = '#8e9bb0';
      for (const z of [-0.95, 0.95]) {
        b(st, -1.2, 0, z, 5.2, 0.8, 0.5);
        b(roof, -1.2, 0.8, z, 5.0, 0.2, 0.36);
      }
      b(st, 1.15, 0, 0, 0.5, 0.8, 2.4);
      b(roof, 1.15, 0.8, 0, 0.36, 0.2, 2.2);
      c('#bfe3ff', -0.6, 0, 0, 0.55, 0.62, 0, 4, { ...GLASS, transparent: true, opacity: 0.85 });
      break;
    }
    case 'sacrecoeur': {
      const w = '#fbf8f0';
      b(w, 0, 0, 0, 1.5, 1.0, 2.0);
      c(w, 0, 1.0, 0, 0.42, 0.6);
      dome(w, 0, 1.6, 0, 0.46, 1.9);
      for (const [x, z] of [[0.5, 0.55], [-0.5, 0.55], [0.5, -0.55], [-0.5, -0.55]]) {
        c(w, x, 1.0, z, 0.2, 0.3);
        dome(w, x, 1.3, z, 0.22, 1.7);
      }
      b(w, 0, 0, -1.35, 0.5, 2.3, 0.5);
      dome(w, 0, 2.3, -1.35, 0.27, 1.6);
      break;
    }
    case 'grandearche': {
      const w = def.color || '#f1f3f7';
      b(w, -1.0, 0, 0, 0.35, 2.4, 1.9);
      b(w, 1.0, 0, 0, 0.35, 2.4, 1.9);
      b(w, 0, 2.05, 0, 2.35, 0.35, 1.9);
      b(w, 0, 0, 0, 2.35, 0.12, 1.9);
      break;
    }
    case 'montparnasse':
      b('#4a4f5e', 0, 0, 0, 1.3, 6.6, 0.75, 0, GLASS);
      b('#3d4250', 0, 6.6, 0, 1.1, 0.2, 0.55);
      break;
    case 'dome': {
      const st = def.color || '#efe6d2';
      b(st, 0, 0, 0, 2.2, 0.8, 1.3);
      b(st, 0, 0, 0, 1.3, 0.8, 2.2);
      c(st, 0, 0.8, 0, 0.6, 0.9);
      dome(def.gold ? '#e3b93c' : '#9fb2bd', 0, 1.7, 0, 0.64, 1.25, def.gold ? { metalness: 0.4, roughness: 0.35 } : undefined);
      c(def.gold ? '#e3b93c' : st, 0, 2.45, 0, 0.07, 0.6, 0);
      break;
    }

    // ---------------- New York ----------------
    case 'empire': {
      const st = '#d9d2c2';
      b(st, 0, 0, 0, 1.9, 1.0, 1.5);
      b(st, 0, 1.0, 0, 1.5, 4.6, 1.1);
      b(st, 0, 5.6, 0, 1.15, 1.9, 0.85);
      b(st, 0, 7.5, 0, 0.8, 0.8, 0.6);
      c('#b9c2cf', 0, 8.3, 0, 0.28, 0.8, 0.18, 8);
      c('#8e99a8', 0, 9.1, 0, 0.05, 1.7, 0.01);
      break;
    }
    case 'chrysler': {
      b('#d5d0c6', 0, 0, 0, 1.3, 1.2, 1.3);
      b('#dcd7cc', 0, 1.2, 0, 0.95, 5.0, 0.95);
      const steel = { metalness: 0.6, roughness: 0.3 };
      for (let i = 0; i < 5; i++) c('#dfe6ee', 0, 6.2 + i * 0.36, 0, 0.5 - i * 0.085, 0.5, 0.2 - i * 0.03, 12, steel);
      c('#dfe6ee', 0, 8.0, 0, 0.05, 1.6, 0.01, 8, steel);
      break;
    }
    case 'wtc': {
      b('#9dbfe0', 0, 0, 0, 1.5, 1.2, 1.5, 0, GLASS);
      const t = c('#8fb8e2', 0, 1.2, 0, 0.75 / sq, 9.4, 0.75 / sq, 4, GLASS);
      t.geometry = new THREE.CylinderGeometry(0.75, 0.75 / sq, 9.4, 8, 1).translate(0, 4.7, 0);
      t.geometry.rotateY(Math.PI / 8);
      // 8-gon top / square base gives the tower's chamfered taper
      const pos = t.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++)
        if (pos.getY(i) < 0.1) {
          const a = Math.round((Math.atan2(pos.getZ(i), pos.getX(i)) - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4;
          pos.setX(i, Math.cos(a) * (0.75 / sq));
          pos.setZ(i, Math.sin(a) * (0.75 / sq));
        }
      t.geometry.computeVertexNormals();
      c('#e8eef5', 0, 10.6, 0, 0.3, 0.15);
      c('#e8eef5', 0, 10.75, 0, 0.05, 2.6, 0.01);
      break;
    }
    case 'liberty': {
      const green = '#7fc9b1';
      put(new THREE.CylinderGeometry(0.85, 0.85, 0.18, 10), '#d8cdb9', 0, 0.09, 0, { flatShading: true });
      b('#d8cdb9', 0, 0.18, 0, 0.5, 0.9, 0.5);
      c(green, 0, 1.08, 0, 0.2, 1.1, 0.13, 8);
      put(new THREE.SphereGeometry(0.13, 8, 6), green, 0, 2.28, 0);
      const arm = b(green, 0.17, 2.0, 0, 0.07, 0.75, 0.07);
      arm.rotation.z = -0.25;
      put(new THREE.SphereGeometry(0.09, 8, 6), '#ffd54a', 0.37, 2.78, 0, { emissive: '#ffb300', emissiveIntensity: 0.6 });
      break;
    }
    case 'supertall':
      b('#a9c6e4', 0, 0, 0, 0.5, 9.2, 0.5, 0, GLASS);
      b('#c8d7e6', 1.0, 0, 0.5, 0.55, 7.4, 0.55, 0, GLASS);
      b('#8eabd0', -0.9, 0, -0.4, 0.6, 6.4, 0.5, 0, GLASS);
      break;
    // ---------------- shared / other cities ----------------
    case 'tower': {
      // parametric skyscraper / mast: h, w, taper (top width ratio), seg, color, spire, pods [[y, r, h, color]]
      const { h, w = 1, taper = 1, seg = 4, color = '#9fc3e6', spire = 0 } = def;
      const k = seg === 4 ? 1 / sq / 2 : 0.5;
      c(color, 0, 0, 0, w * k, h, w * taper * k, seg, def.matte ? undefined : GLASS);
      for (const [y, r, ph, pc] of def.pods || []) c(pc || color, 0, y, 0, r, ph, r, 16);
      if (spire) c('#dfe6ee', 0, h, 0, 0.06, spire, 0.01, 8);
      break;
    }
    case 'pagoda': {
      const tiers = def.tiers || 5;
      const wall = def.color || '#d9482f';
      const roof = def.roof || '#4a5568';
      let y = 0;
      for (let i = 0; i < tiers; i++) {
        const w = (def.w || 1.3) * (1 - i * 0.13);
        b(wall, 0, y, 0, w, 0.5, w);
        c(roof, 0, y + 0.5, 0, (w * 1.55) / sq / 2, 0.24, (w * 0.8) / sq / 2, 4);
        y += 0.74;
      }
      c('#e3b93c', 0, y, 0, 0.05, 0.9, 0.01, 6);
      break;
    }
    case 'khalifa': {
      const col = '#c3d6e8';
      let y = 0;
      for (let i = 0; i < 9; i++) {
        const r = 1.15 * (1 - i / 9.6);
        const hh = 1.9 - i * 0.07;
        const m = c(col, 0, y, 0, r, hh, r * 0.9, 6, GLASS);
        m.rotation.y = i * 0.7;
        y += hh - 0.25;
      }
      c('#dfe6ee', 0, y, 0, 0.09, 3.2, 0.01, 8);
      break;
    }
    case 'burjarab': {
      const sail = c('#f7fafc', 0, 0, 0, 0.9, 6.4, 0.5, 20);
      sail.scale.set(1, 1, 0.42);
      b('#7fc4e8', 0.05, 0, 0, 0.5, 5.6, 0.5, 0, GLASS);
      c('#f7fafc', -0.5, 0, 0, 0.07, 7.6, 0.02, 8);
      put(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16), '#f7fafc', 0.75, 5.2, 0);
      break;
    }
    case 'opera': {
      b('#e8d9c4', 0, 0, 0, 2.3, 0.22, 1.7);
      for (const z of [-0.42, 0.42])
        for (let i = 0; i < 3; i++) {
          const shell = put(domeGeo, '#ffffff', -0.75 + i * 0.6, 0.2, z, { roughness: 0.4 });
          const s = 0.42 + i * 0.16;
          shell.scale.set(s * 0.55, s * 2.1, s * 0.8);
          shell.rotation.z = 0.5;
        }
      break;
    }
    case 'block':
      b(def.color || '#e8e2d6', 0, 0, 0, def.w || 1.6, def.h || 0.7, def.d || 0.8);
      if (def.light) {
        c('#ffffff', (def.w || 1.6) * 0.4, def.h || 0.7, 0, 0.1, 1.1, 0.07, 10);
        c('#e0535f', (def.w || 1.6) * 0.4, (def.h || 0.7) + 1.1, 0, 0.13, 0.16, 0.05, 10);
      }
      break;
    case 'stacks':
      b('#a8674e', 0, 0, 0, 2.6, 1.1, 1.3);
      for (const x of [-0.85, 0, 0.85]) {
        c('#e9e3d8', x, 1.1, 0, 0.19, 3.0, 0.14, 12);
        c('#e0535f', x, 3.5, 0, 0.15, 0.3, 0.14, 12);
      }
      break;
  }
  return g;
}
