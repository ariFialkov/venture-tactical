// City definitions. Coordinates: x = east, z = south (north is -z), board spans ±BOARD.
// Each city is a stylised but recognisable layout: real river shape, real
// neighbourhood positions, real landmarks, and the industries those areas are known for.
//
// SECTOR indices (see SECTORS in scene.js): 0 Tech, 1 Energy, 2 Biotech, 3 Retail, 4 Finance.

export const BOARD = 34;

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const ellipse = (cx, cz, a, b, rot, n = 18) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const x = Math.cos(t) * a;
    const z = Math.sin(t) * b;
    return [cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)];
  });


// Palm Jumeirah: trunk, fronds and breakwater crescent
function palm(cx, z0) {
  const out = [rect(cx - 0.8, z0 - 8, cx + 0.8, z0 + 0.6)];
  for (let k = 0; k < 6; k++) {
    const z = z0 - 1.9 - k * 0.95;
    const len = 4.7 - k * 0.5;
    for (const s of [-1, 1]) out.push([[cx + s * 0.5, z + 0.25], [cx + s * 0.5, z - 0.25], [cx + s * len, z - 1.7], [cx + s * len, z - 1.2]]);
  }
  const arc = [];
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1.08 + (0.84 * i) / n);
    arc.push([cx + Math.cos(a) * 6.9, z0 - 4.6 + Math.sin(a) * 6.3]);
  }
  for (let i = n; i >= 0; i--) {
    const a = Math.PI * (1.08 + (0.84 * i) / n);
    arc.push([cx + Math.cos(a) * 6.2, z0 - 4.6 + Math.sin(a) * 5.6]);
  }
  out.push(arc);
  return out;
}

const GLASS = ['#bcd9ee', '#a9c8e6', '#cfe6f2', '#9fb8d8', '#8fb3dd'];

export const CITIES = {
  london: {
    name: 'London',
    flag: '🇬🇧',
    seed: 1801,
    angle: 0.17,
    pitch: [2.7, 2.7],
    road: 0.5,
    water: '#8fd0f5',
    ground: '#f0efe9',
    palette: {
      brick: ['#d9b8a3', '#c9a08a', '#e6d2c0', '#b98f7c', '#efe6da', '#cdb09a'],
      stone: ['#f4efe5', '#e6dfd1', '#dcd5c6', '#efe8da'],
      glass: GLASS,
      roof: ['#b4bccb', '#d99b86', '#c9cfdb', '#c98570', '#a9b3c4'],
    },
    base: { h: [0.45, 1.1], k: 1.6, mix: { brick: 0.75, stone: 0.25 }, roof: 'hip', lots: [2, 2], tint: '#e9e6dd' },
    river: { w: 2.7, pts: [[-36, 10.5], [-25, 9], [-17.5, 5], [-13.2, -1], [-10, -4.2], [-4, -4.8], [2, -3.6], [7, -3], [12, -1.2], [16, -3.8], [18.6, 0.5], [19.4, 6.5], [22.3, 9.4], [25.3, 6.5], [25.6, 0.5], [28.5, -3], [36, -2]] },
    bridges: [[-15.6, 2.4], [-11.3, -3], [-6.5, -4.6], [-1, -4.3], [2.6, -3.5], [-21, 7]],
    parks: [rect(-31, -9.5, -20.5, -4), rect(-18, -23, -11.5, -17), rect(-18.6, -3.6, -15.8, -1.8), rect(24.5, 11, 31, 16)],
    districts: [
      { name: 'The City', sector: 4, c: [3, -9], r: 6, h: [1.4, 6.6], k: 1.1, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#e3dcf5' },
      { name: 'Shoreditch', sector: 0, c: [8, -16.5], r: 5, h: [0.8, 2.6], k: 1.3, mix: { brick: 0.55, glass: 0.45 }, roof: 'flat', lots: [2, 2], tint: '#d9e5fb' },
      { name: "King's Cross", sector: 2, c: [-6.5, -19], r: 4.6, h: [0.8, 2.4], k: 1.2, mix: { glass: 0.5, brick: 0.3, stone: 0.2 }, roof: 'flat', lots: [2, 1], tint: '#d6f2e2' },
      { name: 'West End', sector: 3, c: [-13.5, -10], r: 5.2, h: [0.9, 1.7], k: 1, mix: { stone: 0.8, brick: 0.2 }, roof: 'mansard', lots: [2, 2], tint: '#fbdfe8' },
      { name: 'Battersea', sector: 1, c: [-20, 13], r: 5, h: [0.7, 2.6], k: 1.4, mix: { brick: 0.5, glass: 0.5 }, roof: 'flat', lots: [2, 1], tint: '#fbefc8' },
      { name: 'Canary Wharf', c: [22.3, 3.4], r: 3.4, h: [2.2, 7.5], k: 1.1, mix: { glass: 1 }, roof: 'flat', lots: [1, 1], tint: '#dfe9f5' },
      { name: 'Westminster', c: [-17, -1], r: 4, h: [0.8, 1.4], k: 1, mix: { stone: 1 }, roof: 'mansard', lots: [2, 2], tint: '#efeadc' },
      { name: 'South Bank', c: [-3, 0], r: 5, h: [0.8, 3], k: 2, mix: { glass: 0.4, brick: 0.4, stone: 0.2 }, roof: 'flat', lots: [2, 2], tint: '#e9e6dd' },
    ],
    landmarks: [
      { type: 'bigben', at: [-15.5, -0.6], r: 2.3, rot: 0.42 },
      { type: 'eye', at: [-10.6, 0.3], r: 2.2, rot: 1.0 },
      { type: 'stpauls', at: [-3.2, -8.2], r: 2.3, rot: 0.17 },
      { type: 'gherkin', at: [4.6, -9.8], r: 1.3 },
      { type: 'shard', at: [2.6, -0.9], r: 1.5 },
      { type: 'towerbridge', at: [7, -3], bridge: true, r: 0 },
      { type: 'battersea', at: [-19.6, 10.6], r: 2.6, rot: -0.45 },
      { type: 'bttower', at: [-10.5, -14], r: 0.9 },
    ],
    hqs: [[0.4, -11.6], [22.2, 5.6], [-21, -1.4], [-3.5, -20.5], [-5.5, 3.2], [11.5, -14.5]],
  },

  paris: {
    name: 'Paris',
    flag: '🇫🇷',
    seed: 1889,
    angle: 0.4636,
    pitch: [2.9, 2.9],
    road: 0.55,
    water: '#93d6ee',
    ground: '#f3efe6',
    palette: {
      brick: ['#eadfc9', '#e2d5bd', '#efe4d0'],
      stone: ['#f8f1e1', '#f1e8d4', '#f5ecdb', '#ebe1cc'],
      glass: GLASS,
      roof: ['#b3c2d8', '#a6b7d0', '#c0cde0', '#9fb1cc'],
    },
    base: { h: [1.15, 1.6], k: 1, mix: { stone: 0.9, brick: 0.1 }, roof: 'mansard', lots: [2, 2], tint: '#ece6d8', solid: true },
    river: { w: 3, pts: [[36, 13], [23, 7.5], [11, 2.4], [4.5, 0], [-4, -3], [-11, -4.6], [-16.5, -2.4], [-20.5, 3], [-24.5, 10], [-30, 16.5], [-36, 21]] },
    islands: [ellipse(5.2, 0.25, 3.3, 0.85, 0.34), ellipse(10, 2.05, 1.9, 0.7, 0.36)],
    bridges: [[20, 6.2], [13.5, 3.4], [1, -1.3], [-2.5, -2.5], [-7.5, -3.9], [-11.5, -4.6], [-18.3, 0], [-22.5, 6.5]],
    avenues: [
      { w: 1.5, pts: [[-20, -11], [-11, -6.5]] }, // Champs-Élysées
      { w: 1.3, pts: [[-20, -11], [-31, -16.5]] }, // towards La Défense
      { w: 1.0, pts: [[-20, -11], [-20.5, -3]] },
      { w: 1.0, pts: [[-20, -11], [-13, -17]] },
      { w: 1.0, pts: [[-20, -11], [-26, -5]] },
      { w: 1.0, pts: [[-20, -11], [-23, -19]] },
      { w: 1.1, pts: [[-5, -11.5], [-3.5, -6.5]] }, // Avenue de l'Opéra
      { w: 1.1, pts: [[-12, -12], [-5, -11.5], [4, -10.5], [12, -8], [15, -1]] }, // Grands Boulevards
      { w: 1.1, pts: [[-12, 1], [-3, 4.5], [4, 4.6], [10, 5.5]] }, // Bd Saint-Germain
    ],
    parks: [rect(-10.2, -6.7, -5.2, -4.7), [[-17.6, 5.2], [-16.3, 4], [-12.4, 8.2], [-13.7, 9.4]], rect(-1.8, 6.5, 2, 9.6), [[-34, -9], [-27, -7], [-25.5, 1], [-34, 5]], rect(-13, -1.4, -11, 1.6), rect(24, -8, 31, -2)],
    hills: [{ at: [-3, -23.2], r: 3.4, h: 1.5 }],
    districts: [
      { name: 'La Défense', sector: 1, c: [-29, -15.2], r: 4.6, h: [2, 7.5], k: 1.1, mix: { glass: 1 }, roof: 'flat', lots: [1, 1], tint: '#fbefc8' },
      { name: 'Champs-Élysées', sector: 3, c: [-15, -9.4], r: 4.2, h: [1.3, 1.8], k: 1, mix: { stone: 1 }, roof: 'mansard', lots: [2, 2], tint: '#fbdfe8', solid: true },
      { name: 'Bourse', sector: 4, c: [-4.5, -12], r: 4.2, h: [1.3, 1.9], k: 1, mix: { stone: 1 }, roof: 'mansard', lots: [2, 2], tint: '#e3dcf5', solid: true },
      { name: 'Sentier', sector: 0, c: [4.5, -10], r: 4, h: [1.2, 1.8], k: 1, mix: { stone: 0.8, glass: 0.2 }, roof: 'mansard', lots: [2, 2], tint: '#d9e5fb', solid: true },
      { name: 'Quartier Latin', sector: 2, c: [4.5, 8], r: 4.6, h: [1.2, 1.7], k: 1, mix: { stone: 0.85, glass: 0.15 }, roof: 'mansard', lots: [2, 2], tint: '#d6f2e2', solid: true },
      { name: 'Bercy', c: [21, 11.5], r: 4.5, h: [1, 3], k: 1.6, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 1], tint: '#e6eaf0' },
      { name: 'Montmartre', c: [-3, -22], r: 5.5, h: [0.6, 1.0], k: 1, mix: { stone: 0.7, brick: 0.3 }, roof: 'hip', lots: [2, 2], tint: '#efe8d6' },
    ],
    landmarks: [
      { type: 'eiffel', at: [-18.3, 3.2], r: 2.3, rot: 0.75 },
      { type: 'arc', at: [-20, -11], r: 2.2, rot: 0.4636 },
      { type: 'notredame', at: [5.6, 0.35], r: 1.2, rot: 0.34 },
      { type: 'louvre', at: [-2.6, -5.4], r: 2.9, rot: 0.34 },
      { type: 'sacrecoeur', at: [-3, -23.2], r: 2, y: 1.35 },
      { type: 'grandearche', at: [-31.2, -16.6], r: 1.6, rot: 0.4636 },
      { type: 'montparnasse', at: [-6, 12], r: 1.2, rot: 0.4636 },
      { type: 'dome', at: [4.6, 7.4], r: 1.5, color: '#f3ecdc', rot: 0.4636 },
      { type: 'dome', at: [-12, 3.6], r: 1.7, color: '#f3ecdc', gold: true, rot: 0.4636 },
    ],
    hqs: [[1.2, -5.8], [-27, -12.6], [-1.5, 13.5], [18.5, 8.6], [-8, -17.5], [12, -5.5]],
  },

  newyork: {
    name: 'New York',
    flag: '🇺🇸',
    seed: 1626,
    angle: 0,
    pitch: [3.3, 1.72],
    road: 0.46,
    water: '#86c5ee',
    ground: '#eeeeec',
    palette: {
      brick: ['#d59c80', '#c98a72', '#e0b497', '#bd7d68', '#e8cfb8', '#d6ad93'],
      stone: ['#e8e2d6', '#d6cfc2', '#cfc8bd', '#bdb6ac', '#f0ebe1'],
      glass: ['#9fc3e6', '#86b0dc', '#b7d3ea', '#7d9cc9', '#6c8cbd', '#c5dcee'],
      roof: ['#8b8f9c', '#777c8a'],
    },
    base: { h: [0.5, 1.5], k: 1.8, mix: { brick: 0.7, stone: 0.3 }, roof: 'flat', lots: [3, 1], tint: '#e6e4df' },
    land: [
      // Manhattan
      [[-6.6, -35], [6.2, -35], [6.6, -12], [7.6, 0], [7.9, 6], [7, 11], [4.6, 19.5], [1.2, 28], [-0.6, 30.2], [-2.6, 29.6], [-4.2, 25], [-5.6, 14], [-6.6, 0]],
      // New Jersey
      [[-35, -35], [-13.5, -35], [-13, -18], [-13.8, -4], [-12.6, 8], [-13.2, 20], [-15, 27], [-19, 35], [-35, 35]],
      // Brooklyn & Queens
      [[11, -35], [35, -35], [35, 35], [4.5, 35], [5.2, 30], [7.4, 24], [10.4, 19], [12.2, 11], [11.4, 2], [11.6, -10], [10.6, -20]],
      // Roosevelt Island, Governors Island, Liberty Island
      [[8.6, -21], [9.3, -21], [9.4, -8], [8.7, -8]],
      ellipse(1.6, 33.2, 2, 1.2, 0.3, 12),
      ellipse(-9.6, 29.6, 0.9, 0.9, 0, 10),
    ],
    boats: [[[-10, -35], [-9.6, 0], [-9, 22], [-5, 33]], [[9, -35], [9.9, -6], [9.6, 8], [7.6, 18], [3.5, 31]]],
    spans: [
      { a: [3.6, 21.3], b: [9.9, 20.2], type: 'suspension', color: '#b9a58f' }, // Brooklyn Bridge
      { a: [5.4, 17.6], b: [10.9, 16.4], type: 'suspension', color: '#8fa9c9' }, // Manhattan Bridge
      { a: [7.3, 9.4], b: [12.1, 8.6], type: 'suspension', color: '#9aa3b2' }, // Williamsburg
      { a: [6.6, -11.6], b: [11.5, -12.6], type: 'plain' }, // Queensboro
    ],
    avenues: [{ w: 0.9, pts: [[-4.6, -34], [-1.6, -10], [0.2, 4], [0.4, 12]] }], // Broadway
    parks: [rect(-3.4, -35, 1.5, -12.6), rect(-0.6, 3.2, 0.9, 4.8), rect(-1.6, 27.4, 0.4, 29.6), rect(17, 20, 25, 28)],
    districts: [
      { name: 'Midtown', c: [0.2, -6], r: 7.6, h: [2.6, 8.6], k: 0.9, mix: { glass: 0.55, stone: 0.45 }, roof: 'flat', lots: [2, 1], tint: '#e4e6ee' },
      { name: 'Wall Street', sector: 4, c: [-1.2, 23.6], r: 5.4, h: [2.2, 7.8], k: 0.9, mix: { glass: 0.5, stone: 0.5 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5' },
      { name: 'Silicon Alley', sector: 0, c: [-0.6, 4.4], r: 4.2, h: [1.5, 3.8], k: 1, mix: { stone: 0.5, glass: 0.3, brick: 0.2 }, roof: 'flat', lots: [3, 1], tint: '#d9e5fb' },
      { name: 'SoHo', sector: 3, c: [-1.6, 13.2], r: 3.8, h: [0.9, 1.7], k: 1, mix: { brick: 0.6, stone: 0.4 }, roof: 'flat', lots: [3, 1], tint: '#fbdfe8' },
      { name: 'Kips Bay', sector: 2, c: [5, -0.4], r: 3, h: [1.2, 3.6], k: 1.2, mix: { glass: 0.6, brick: 0.4 }, roof: 'flat', lots: [2, 1], tint: '#d6f2e2' },
      { name: 'Long Island City', sector: 1, c: [15.5, -13], r: 4.8, h: [0.8, 4.4], k: 1.7, mix: { glass: 0.5, brick: 0.5 }, roof: 'flat', lots: [2, 1], tint: '#fbefc8' },
      { name: 'Upper East Side', c: [4.2, -22], r: 7, h: [1.6, 3.2], k: 1, mix: { stone: 0.6, brick: 0.4 }, roof: 'flat', lots: [3, 1], tint: '#e9e6df' },
      { name: 'Upper West Side', c: [-5, -22], r: 7, h: [1.6, 3.2], k: 1, mix: { stone: 0.5, brick: 0.5 }, roof: 'flat', lots: [3, 1], tint: '#e9e6df' },
      { name: 'Greenwich Village', c: [-3.4, 9], r: 4, h: [1, 2.2], k: 1, mix: { brick: 0.7, stone: 0.3 }, roof: 'flat', lots: [3, 1], tint: '#e9e6df' },
      { name: 'Lower East Side', c: [4.6, 12], r: 4.4, h: [1, 2.4], k: 1, mix: { brick: 0.8, stone: 0.2 }, roof: 'flat', lots: [3, 1], tint: '#e9e6df' },
      { name: 'Downtown Brooklyn', c: [13.5, 23], r: 4, h: [0.8, 3.6], k: 1.6, mix: { glass: 0.5, brick: 0.5 }, roof: 'flat', lots: [2, 1], tint: '#e6e4df' },
      { name: 'Jersey City', c: [-16, 17], r: 4, h: [0.8, 4.6], k: 1.6, mix: { glass: 0.7, brick: 0.3 }, roof: 'flat', lots: [2, 1], tint: '#e6e4df' },
    ],
    landmarks: [
      { type: 'empire', at: [0.3, -1.7], r: 1.4 },
      { type: 'chrysler', at: [3.4, -5.2], r: 1.1 },
      { type: 'wtc', at: [-3.2, 22.6], r: 1.5 },
      { type: 'liberty', at: [-9.6, 29.6], r: 1 },
      { type: 'supertall', at: [-0.5, -11.5], r: 1.2 },
      { type: 'stacks', at: [12.6, -17.5], r: 1.6 },
    ],
    hqs: [[1.8, -8.6], [-0.2, 20.6], [-5, -2.6], [15.2, 20.6], [17.8, -15.5], [-17.6, 14.5]],
  },

  tokyo: {
    name: 'Tokyo',
    flag: '🇯🇵',
    seed: 1603,
    angle: 0.1,
    pitch: [2.5, 2.5],
    road: 0.45,
    water: '#8ccbe8',
    ground: '#f1f0ee',
    palette: {
      brick: ['#e9e4dc', '#d9d3c9', '#f3efe8', '#cfc6ba', '#e3d5c4'],
      stone: ['#f5f4f1', '#e7e6e2', '#dcdcd8', '#eceae4'],
      glass: ['#b5d2ea', '#9fc0e2', '#c9dfef', '#8fb0d8', '#a8c8d8'],
      roof: ['#aab4c4', '#c3cad6', '#8fb5ac', '#b7c4d6', '#9aa6b8'],
    },
    base: { h: [0.4, 1.3], k: 1.5, mix: { brick: 0.55, stone: 0.45 }, roof: 'hip', lots: [2, 2], tint: '#e8e6e1' },
    land: [
      [[-35, -35], [35, -35], [35, 5], [30, 7.5], [24, 11], [18, 13.5], [12.5, 17.5], [8.5, 23], [5, 29], [3, 35], [-35, 35]],
      ellipse(17, 26.5, 4.2, 2.6, -0.3, 14), // Odaiba
      rect(22, 16.5, 30, 21), // Toyosu
    ],
    river: { w: 1.9, pts: [[14, -37], [15, -25], [13, -15], [15.5, -6.5], [14.2, 1], [13.2, 8], [14.5, 17]] },
    bridges: [[14.6, -21], [13.4, -12], [15.2, -4], [13.8, 4]],
    spans: [{ a: [9.4, 21.4], b: [14.2, 24.6], type: 'suspension', color: '#f4f7fb' }], // Rainbow Bridge
    boats: [[[35, 12], [26, 14], [20, 20], [12, 27], [8, 35]]],
    parks: [ellipse(0, 0, 4.7, 4.1, 0.1), rect(-22, -4, -17.5, 1), rect(-9.5, -9, -6.5, -6), rect(-21, 3.5, -17, 7), rect(16.2, -18.5, 17.6, -15)],
    districts: [
      { name: 'Marunouchi', sector: 4, c: [6, -1.5], r: 3.6, h: [2.2, 6.6], k: 0.9, mix: { glass: 0.7, stone: 0.3 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5' },
      { name: 'Shibuya', sector: 0, c: [-17.5, 11.5], r: 4.4, h: [1.2, 5], k: 1.3, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#d9e5fb' },
      { name: 'Nihonbashi', sector: 2, c: [9.5, -6.5], r: 3.2, h: [1.4, 4.6], k: 1.1, mix: { glass: 0.5, stone: 0.5 }, roof: 'flat', lots: [2, 2], tint: '#d6f2e2' },
      { name: 'Ginza', sector: 3, c: [7.5, 5], r: 3.4, h: [1.4, 2.8], k: 1, mix: { stone: 0.5, glass: 0.5 }, roof: 'flat', lots: [2, 2], tint: '#fbdfe8' },
      { name: 'Toranomon', sector: 1, c: [-1.5, 8], r: 3.3, h: [1.6, 6], k: 1.1, mix: { glass: 0.75, stone: 0.25 }, roof: 'flat', lots: [2, 1], tint: '#fbefc8' },
      { name: 'Shinjuku', c: [-18.5, -8], r: 4.6, h: [2, 7.6], k: 1, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [1, 1], tint: '#e4e6ee' },
      { name: 'Ikebukuro', c: [-9, -21], r: 3.5, h: [1.2, 4.6], k: 1.4, mix: { glass: 0.5, stone: 0.5 }, roof: 'flat', lots: [2, 2], tint: '#e8e6e1' },
      { name: 'Shinagawa', c: [3, 19], r: 3.4, h: [1.4, 5], k: 1.2, mix: { glass: 0.7, stone: 0.3 }, roof: 'flat', lots: [2, 1], tint: '#e8e6e1' },
      { name: 'Odaiba', c: [17, 26.5], r: 3.5, h: [0.8, 3], k: 1.3, mix: { glass: 0.7, stone: 0.3 }, roof: 'flat', lots: [1, 1], tint: '#e8e6e1' },
    ],
    landmarks: [
      { type: 'eiffel', at: [-3.8, 12.2], r: 2.2, color: '#f0553a', rot: 0.9 }, // Tokyo Tower
      { type: 'tower', at: [18.5, -13], r: 1.3, h: 12.5, w: 0.9, taper: 0.3, seg: 12, color: '#eef3f8', matte: true, spire: 3, pods: [[9.2, 0.55, 0.7, '#cfe0f0'], [10.6, 0.42, 0.5, '#cfe0f0']] }, // Skytree
      { type: 'pagoda', at: [16.9, -19.6], r: 1.4, tiers: 5 }, // Senso-ji
      { type: 'pagoda', at: [0.6, -0.4], r: 1.6, tiers: 3, w: 1.8, color: '#fbfaf5', roof: '#6f8f86' }, // Imperial Palace keep
      { type: 'tower', at: [-20.8, -9.4], r: 1.3, h: 8.8, w: 1.5, taper: 0.8, color: '#c9cfd8', matte: true, pods: [[8.8, 0.3, 1.2, '#b6bdc8']] }, // Metropolitan Government
      { type: 'tower', at: [-1.6, 5.6], r: 1.1, h: 9.2, w: 1.3, taper: 0.7, seg: 12, color: '#a9c8e6' }, // Toranomon / Azabudai
    ],
    hqs: [[5.2, -4.8], [-16.2, -5.2], [-15, 14.4], [-7.5, 3.2], [9.5, -16.5], [15.5, 28.4]],
  },

  hongkong: {
    name: 'Hong Kong',
    flag: '🇭🇰',
    seed: 1842,
    angle: 0.06,
    pitch: [2.4, 2.4],
    road: 0.45,
    water: '#7cc6dc',
    ground: '#efeee8',
    palette: {
      brick: ['#f1d9c9', '#e6e0cf', '#d8e6e2', '#f3e2b8', '#e8cfd6', '#cfdcec'],
      stone: ['#f2efe7', '#e3e0d6', '#d9d6cc', '#ece4d6'],
      glass: ['#9fc6de', '#86b4d6', '#b6d6e6', '#7aa6c9', '#a3d0cf'],
      roof: ['#8b8f9c', '#9aa5b5'],
    },
    base: { h: [1.3, 3.6], k: 1.2, mix: { brick: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#e6e4dc' },
    land: [
      // Kowloon
      [[-35, -35], [35, -35], [35, -8.5], [27, -6.5], [20.5, -3.4], [14, -5.2], [8.5, -2.6], [3.4, -1.4], [-1.6, -2.8], [-5.6, -7.6], [-10, -11.6], [-16, -12.8], [-22, -10.2], [-28, -12], [-35, -11.6]],
      // Hong Kong Island
      [[-35, 13], [-30, 8], [-22, 5.6], [-14, 5], [-6, 4.4], [2, 5.1], [10, 4.2], [18, 5.6], [26, 5], [35, 7], [35, 35], [-35, 35]],
      ellipse(-27, -2.5, 2.2, 1.3, 0.3, 10), // Stonecutters
    ],
    boats: [[[-35, 0.5], [-16, -2.5], [0, 1.6], [15, -0.2], [35, 0]], [[1.5, -0.8], [-2, 1.5], [-5.5, 3.8]]],
    parks: [rect(-1.4, -8.6, 0.6, -5.4), rect(11.5, 9, 14.5, 11.4), rect(-6.5, 9.6, -3.5, 11.6)],
    hills: [
      { at: [-18, 25], r: 8.5, h: 6, color: '#a9dfb4' }, // Victoria Peak
      { at: [-2, 25.6], r: 8, h: 5, color: '#b4e4bd' },
      { at: [13.5, 25.2], r: 8.4, h: 5.6, color: '#a9dfb4' },
      { at: [27.5, 26.5], r: 6.4, h: 4.4, color: '#b4e4bd' },
      { at: [-7, -29], r: 4.6, h: 3.6, color: '#b4e4bd' }, // Lion Rock
    ],
    districts: [
      { name: 'Central', sector: 4, c: [-6.5, 7.6], r: 4.6, h: [3, 8.6], k: 0.9, mix: { glass: 0.8, stone: 0.2 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5' },
      { name: 'Causeway Bay', sector: 3, c: [12, 7.2], r: 3.8, h: [2, 5], k: 1, mix: { glass: 0.5, brick: 0.5 }, roof: 'flat', lots: [2, 2], tint: '#fbdfe8' },
      { name: 'Kwun Tong', sector: 0, c: [22.5, -11], r: 4.4, h: [1.8, 5.4], k: 1.1, mix: { glass: 0.65, stone: 0.35 }, roof: 'flat', lots: [2, 1], tint: '#d9e5fb' },
      { name: 'Science Park', sector: 2, c: [22, -27], r: 4.2, h: [1, 3], k: 1.1, mix: { glass: 0.8, stone: 0.2 }, roof: 'flat', lots: [1, 1], tint: '#d6f2e2', gap: 0.2 },
      { name: 'Kwai Chung', sector: 1, c: [-24, -19], r: 4.6, h: [0.8, 2.6], k: 1.2, mix: { stone: 0.5, glass: 0.3, brick: 0.2 }, roof: 'flat', lots: [1, 1], tint: '#fbefc8', gap: 0.15 },
      { name: 'Tsim Sha Tsui', c: [2.6, -5.4], r: 4, h: [2, 5.6], k: 1.1, mix: { glass: 0.5, stone: 0.5 }, roof: 'flat', lots: [2, 2], tint: '#e6e4dc' },
      { name: 'Mong Kok', c: [-1.5, -15], r: 5, h: [2, 4.4], k: 0.9, mix: { brick: 0.7, stone: 0.3 }, roof: 'flat', lots: [2, 2], tint: '#e6e4dc', gap: 0.01 },
      { name: 'Wan Chai', c: [3, 7], r: 3.4, h: [2.4, 6.4], k: 1, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#e6e4dc' },
    ],
    landmarks: [
      { type: 'tower', at: [-5.4, 5.9], r: 1.2, h: 10.2, w: 1.5, taper: 0.62, color: '#a9c6dc', pods: [[10.2, 0.28, 0.9, '#dfe6ee']] }, // IFC
      { type: 'tower', at: [-6.6, -10.6], r: 1.3, h: 11.8, w: 1.6, taper: 0.7, color: '#8fb0cf' }, // ICC
      { type: 'tower', at: [-2.6, 8.8], r: 1.1, h: 8.6, w: 1.4, taper: 0.25, color: '#7f9fc0', spire: 2 }, // Bank of China
      { type: 'tower', at: [5.6, 8.2], r: 1, h: 8.4, w: 1.1, taper: 0.9, seg: 12, color: '#c6d6e2', spire: 1.6 }, // Central Plaza
      { type: 'block', at: [2.2, 4.6], r: 1.4, w: 2.2, h: 0.5, d: 1.2, color: '#f4f7fb' }, // Convention Centre
    ],
    hqs: [[-9.6, 8.6], [4.6, -3.6], [15.4, 8.2], [-4, -18.6], [18, -13.4], [-18, -16.5]],
  },

  sanfrancisco: {
    name: 'San Francisco',
    flag: '🇺🇸',
    seed: 1849,
    angle: 0,
    pitch: [2.9, 2.1],
    road: 0.46,
    water: '#80bfe6',
    ground: '#f1efe8',
    palette: {
      brick: ['#f6d6c8', '#d7e8f2', '#f3e7b9', '#d9efd8', '#f0d3e0', '#fff3e4', '#e3dcf2', '#f9e0c2'],
      stone: ['#f4efe5', '#e6dfd1', '#ece6da'],
      glass: GLASS,
      roof: ['#b9c1cf', '#d9a590', '#a9b4c6', '#d8c9b5', '#c9d3df'],
    },
    base: { h: [0.45, 0.95], k: 1.2, mix: { brick: 0.85, stone: 0.15 }, roof: 'hip', lots: [3, 2], tint: '#e9e6dd' },
    land: [
      [[-30, 35], [-30, -16], [-28.5, -22], [-23, -24.6], [-18, -26.4], [-12, -24.4], [-4, -25], [2, -26.6], [8, -25.6], [13, -22], [16, -16], [17, -10], [18, -2], [20, 6], [19, 14], [22, 22], [21, 35]],
      [[-35, -35], [-5, -35], [-9, -33.2], [-16, -32.4], [-22, -33], [-35, -30.5]], // Marin Headlands
      ellipse(4.5, -31.6, 1.5, 0.9, 0.2, 10), // Alcatraz
      ellipse(30.5, -16.5, 3.2, 2.2, 0.5, 12), // Treasure Island
      [[26, 35], [28, 22], [35, 18], [35, 35]], // East Bay
    ],
    spans: [
      { a: [-18.2, -26], b: [-18.6, -32.8], type: 'suspension', color: '#e2583e', h: 3.6 }, // Golden Gate
      { a: [17.2, -11.2], b: [28.2, -15.4], type: 'suspension', color: '#c9d1dc' }, // Bay Bridge
    ],
    boats: [[[-26, -29.4], [-8, -29], [10, -30], [22, -22], [24.5, -5], [25, 18]]],
    avenues: [{ w: 1.1, pts: [[16.2, -13.6], [-4, 3.2]] }], // Market Street
    parks: [rect(-30, -5, -11, -1.6), [[-26, -23.4], [-18, -25.8], [-12.5, -24], [-12.5, -18.5], [-26, -18.5]], rect(-1, 4.5, 1.4, 7.5), rect(-27, 20, -18, 30)],
    hills: [
      { at: [-8.5, 8], r: 4.2, h: 2.8 }, // Twin Peaks
      { at: [9, -23.4], r: 1.9, h: 1.2 }, // Telegraph Hill
      { at: [-27, -32.6], r: 2.3, h: 1.7, color: '#c9dfae' },
      { at: [-15, -33.8], r: 1.4, h: 1.1, color: '#c9dfae' },
    ],
    districts: [
      { name: 'Financial District', sector: 4, c: [12.4, -17.2], r: 4.2, h: [2.4, 7.6], k: 0.9, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5' },
      { name: 'SoMa', sector: 0, c: [12.4, -8.6], r: 4.2, h: [1.2, 5.2], k: 1.2, mix: { glass: 0.6, brick: 0.25, stone: 0.15 }, roof: 'flat', lots: [2, 1], tint: '#d9e5fb' },
      { name: 'Mission Bay', sector: 2, c: [16.2, 2.6], r: 3.6, h: [1.2, 3], k: 1, mix: { glass: 0.85, stone: 0.15 }, roof: 'flat', lots: [1, 1], tint: '#d6f2e2' },
      { name: 'Union Square', sector: 3, c: [7, -14.4], r: 3, h: [1.4, 3.2], k: 1, mix: { stone: 0.7, glass: 0.3 }, roof: 'flat', lots: [2, 2], tint: '#fbdfe8' },
      { name: 'Dogpatch', sector: 1, c: [16.6, 11], r: 3.6, h: [0.8, 2.2], k: 1.1, mix: { brick: 0.5, glass: 0.3, stone: 0.2 }, roof: 'flat', lots: [2, 1], tint: '#fbefc8' },
      { name: 'Nob Hill', c: [4, -19], r: 4, h: [0.9, 2.4], k: 1.1, mix: { stone: 0.6, brick: 0.4 }, roof: 'flat', lots: [3, 2], tint: '#e9e6dd' },
    ],
    landmarks: [
      { type: 'tower', at: [10.2, -19.6], r: 1.3, h: 8.6, w: 1.7, taper: 0.02, color: '#f1eee6', matte: true, spire: 1 }, // Transamerica Pyramid
      { type: 'tower', at: [13.8, -12.6], r: 1.2, h: 10.4, w: 1.5, taper: 0.72, seg: 14, color: '#a9c8e6' }, // Salesforce Tower
      { type: 'tower', at: [9, -23.4], r: 0, y: 1.05, h: 2, w: 0.5, seg: 12, color: '#f6f1e6', matte: true }, // Coit Tower
      { type: 'tower', at: [-8.5, 8], r: 0, y: 2.6, h: 5.4, w: 0.5, taper: 0.5, seg: 3, color: '#e0535f', matte: true, pods: [[2.6, 0.32, 0.12, '#ffffff'], [4.2, 0.26, 0.12, '#ffffff']], spire: 1 }, // Sutro Tower
      { type: 'block', at: [4.5, -31.6], r: 0, w: 1.5, h: 0.5, d: 0.6, color: '#efe6d2', light: true }, // Alcatraz
      { type: 'tower', at: [16.6, -13.2], r: 0.8, h: 2.6, w: 0.45, color: '#f1eee6', matte: true, spire: 0.5 }, // Ferry Building
    ],
    hqs: [[13.2, -15.2], [8.6, -5.4], [14.6, 6], [-6, -21], [-20, 6.5], [3.5, 11.5]],
  },

  dubai: {
    name: 'Dubai',
    flag: '🇦🇪',
    seed: 1971,
    angle: -0.08,
    pitch: [2.8, 2.8],
    road: 0.55,
    water: '#74d6d6',
    ground: '#f4e9cf',
    palette: {
      brick: ['#f6efe0', '#efe5d0', '#f9f4e8', '#e8dcc4'],
      stone: ['#fbf8f0', '#f1eadb', '#e9e0cc'],
      glass: ['#a9d6e6', '#8fc6dc', '#c3e3ee', '#7fb6d6', '#b9c9e6', '#9fd6cf'],
      roof: ['#d9c9a8', '#c9b792', '#e3d6ba'],
    },
    base: { h: [0.35, 0.8], k: 1.2, mix: { brick: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#eee0c2', gap: 0.3 },
    land: [[[-35, -10], [-20, -11], [-5, -12], [10, -13.2], [22, -15.4], [35, -18.5], [35, 35], [-35, 35]], ...palm(-20, -11.3), ellipse(-8.6, -14.2, 1.1, 1.1, 0, 10), ellipse(-30.6, -13.2, 1.9, 1.4, 0, 10)],
    rivers: [
      { w: 2, pts: [[24.6, -18], [22.2, -12], [24.2, -6], [21.2, -1], [23, 5], [20, 9.5]] }, // Dubai Creek
      { w: 1.3, pts: [[-32, -11], [-29.4, -7.2], [-25, -6], [-21.4, -7.4], [-19.2, -11.6]] }, // Marina
      { w: 1.1, pts: [[-4.5, -12.6], [-2.5, -7.5], [1.5, -5.4], [6, -1.2], [12, 1.5], [20, 9.5]] }, // Dubai Canal / Business Bay
    ],
    bridges: [[22.4, -11], [22.6, -3], [22, 6], [-28, -6.6], [-22.4, -6.8], [-3.6, -10], [3.6, -3.2], [9, 0.4]],
    boats: [[[-35, -22], [-22, -23.5], [-8, -17.5], [8, -16.5], [22, -18.5], [35, -22]]],
    avenues: [{ w: 1.4, pts: [[-35, -3.4], [-15, -4], [0, -6.4], [12, -9.6], [20.5, -9.4]] }], // Sheikh Zayed Road
    parks: [rect(12, -6.4, 17.6, -2.4), rect(-10, 9, -3, 14)],
    hills: [
      { at: [-25, 26], r: 7, h: 1.7, color: '#f0dcae' },
      { at: [8, 28.5], r: 5.2, h: 1.4, color: '#f3e2b8' },
      { at: [26.5, 25], r: 7.2, h: 1.9, color: '#f0dcae' },
    ],
    districts: [
      { name: 'DIFC', sector: 4, c: [9.4, -7.2], r: 3.4, h: [2.6, 7.4], k: 0.9, mix: { glass: 0.9, stone: 0.1 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5', gap: 0.05 },
      { name: 'Internet City', sector: 0, c: [-13.5, -6.6], r: 3.8, h: [1.2, 4.6], k: 1.1, mix: { glass: 0.85, stone: 0.15 }, roof: 'flat', lots: [1, 1], tint: '#d9e5fb', gap: 0.12 },
      { name: 'Healthcare City', sector: 2, c: [17.6, 3.6], r: 3.6, h: [1, 3], k: 1, mix: { glass: 0.6, stone: 0.4 }, roof: 'flat', lots: [1, 1], tint: '#d6f2e2', gap: 0.12 },
      { name: 'Downtown', sector: 3, c: [3.4, -1], r: 4.2, h: [2, 7], k: 1.1, mix: { glass: 0.8, stone: 0.2 }, roof: 'flat', lots: [2, 1], tint: '#fbdfe8', gap: 0.05 },
      { name: 'Jebel Ali', sector: 1, c: [-27, 6], r: 4.6, h: [0.6, 1.8], k: 1, mix: { stone: 0.6, glass: 0.4 }, roof: 'flat', lots: [1, 1], tint: '#fbefc8', gap: 0.2 },
      { name: 'Dubai Marina', c: [-26.4, -7.6], r: 4.8, h: [2.6, 8.4], k: 0.9, mix: { glass: 0.85, stone: 0.15 }, roof: 'flat', lots: [2, 2], tint: '#e6eef2', gap: 0.06 },
      { name: 'Trade Centre', c: [-2.6, -7.6], r: 3.4, h: [2, 6.6], k: 1, mix: { glass: 0.85, stone: 0.15 }, roof: 'flat', lots: [1, 1], tint: '#e6eef2', gap: 0.1 },
      { name: 'Deira', c: [28, -10], r: 5.4, h: [0.8, 2], k: 1, mix: { brick: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#eadbb9', gap: 0.03 },
      { name: 'Bur Dubai', c: [18, -9], r: 3.4, h: [0.8, 1.8], k: 1, mix: { brick: 0.6, stone: 0.4 }, roof: 'flat', lots: [2, 2], tint: '#eadbb9', gap: 0.03 },
    ],
    landmarks: [
      { type: 'khalifa', at: [4.6, -3], r: 1.8 },
      { type: 'burjarab', at: [-8.6, -14.2], r: 0, rot: 1.2 },
      { type: 'grandearche', at: [14.8, -4.4], r: 1.6, color: '#e3b93c', rot: 0.5 }, // Dubai Frame
      { type: 'eye', at: [-30.6, -13.2], r: 0, rot: 0.2 }, // Ain Dubai
      { type: 'stacks', at: [-30, 9.5], r: 1.8 },
      { type: 'tower', at: [-24, -9.6], r: 1.1, h: 9.6, w: 1.2, taper: 0.85, seg: 8, color: '#9fc6dc', spire: 1.4 }, // Marina supertalls
    ],
    hqs: [[0.6, 1.4], [11.6, -4.6], [-23, -3], [28.4, -6], [15, 7.4], [-11, -2.2]],
  },

  sydney: {
    name: 'Sydney',
    flag: '🇦🇺',
    seed: 1788,
    angle: 0.04,
    pitch: [2.6, 2.6],
    road: 0.5,
    water: '#6fc3ea',
    ground: '#f1efe6',
    palette: {
      brick: ['#f1dfc9', '#e6cdb4', '#f6ead8', '#dcc0a8', '#efe6da'],
      stone: ['#f4efe5', '#e6dfd1', '#ece6da'],
      glass: ['#a9d2ee', '#8fc0e6', '#c3e0f2', '#7fb0dc', '#9fd0d6'],
      roof: ['#d98b6a', '#c9775a', '#e0a184', '#b9bfcc', '#cf8266'],
    },
    base: { h: [0.4, 0.95], k: 1.4, mix: { brick: 0.8, stone: 0.2 }, roof: 'hip', lots: [2, 2], tint: '#e9e6da' },
    land: [
      [[-35, 35], [-35, -2], [-28, -4], [-22, -2], [-18, -5], [-13, -4], [-10.5, -7], [-8.4, -7], [-8.4, 4], [-6.4, 4], [-6.4, -9.5], [-4.5, -12.6], [-2.6, -12.4], [-1.6, -10.8], [-1.6, -8.6], [0.6, -8.6], [0.8, -11.5], [1.5, -14.2], [2.6, -14.2], [3.2, -10.5], [5, -8], [8, -8.5], [9, -12], [10.5, -11.5], [11, -8], [14, -6], [18, -8], [22, -11], [26, -8], [30, -10], [35, -9], [35, 35]],
      [[-35, -35], [35, -35], [35, -19], [28, -18], [22, -21], [16, -18], [10, -20], [4, -18.5], [0, -21], [-2.4, -17.6], [-4.4, -17.6], [-7, -19.4], [-10, -16.5], [-16, -18], [-22, -15], [-28, -17], [-35, -14]],
      ellipse(7.5, -15.2, 0.6, 0.45, 0, 8), // Fort Denison
    ],
    spans: [
      { a: [-3.6, -12.2], b: [-3.4, -18], type: 'arch', color: '#7f8a9c' }, // Harbour Bridge
      { a: [-8.6, -1.5], b: [-6.2, -1.5], type: 'plain' }, // Pyrmont Bridge
    ],
    boats: [[[-35, -9.5], [-20, -10.5], [-9, -12.5], [2, -16.6], [14, -13], [26, -14], [35, -14]], [[-0.5, -9.5], [0, -14], [-1, -17.5]]],
    parks: [[[1.2, -10.6], [3.2, -10.5], [5, -8], [8, -8.5], [8, -4.4], [1.6, -4.4]], rect(1.6, -3.2, 3.6, 2.6), rect(14, 8.5, 22.5, 15.5), rect(-30, -30, -22, -24), rect(18, -30, 26, -25)],
    districts: [
      { name: 'CBD', sector: 4, c: [-2.4, -4.6], r: 4.8, h: [2.2, 8], k: 0.9, mix: { glass: 0.7, stone: 0.3 }, roof: 'flat', lots: [2, 1], tint: '#e3dcf5' },
      { name: 'Pyrmont', sector: 0, c: [-11.4, -1.6], r: 3.4, h: [1, 3.2], k: 1.1, mix: { glass: 0.6, brick: 0.4 }, roof: 'flat', lots: [2, 1], tint: '#d9e5fb' },
      { name: 'Camperdown', sector: 2, c: [-15, 10], r: 4, h: [0.9, 2.6], k: 1.1, mix: { glass: 0.5, brick: 0.3, stone: 0.2 }, roof: 'flat', lots: [2, 1], tint: '#d6f2e2' },
      { name: 'Paddington', sector: 3, c: [11.5, 2.6], r: 3.8, h: [0.8, 1.6], k: 1, mix: { brick: 0.7, stone: 0.3 }, roof: 'mansard', lots: [2, 2], tint: '#fbdfe8' },
      { name: 'North Sydney', sector: 1, c: [-5, -23.4], r: 4, h: [1.6, 5.6], k: 1, mix: { glass: 0.75, stone: 0.25 }, roof: 'flat', lots: [2, 1], tint: '#fbefc8' },
      { name: 'Haymarket', c: [-3, 4], r: 3.6, h: [1.2, 4], k: 1.2, mix: { glass: 0.4, brick: 0.4, stone: 0.2 }, roof: 'flat', lots: [2, 2], tint: '#e9e6da' },
      { name: 'Chatswood', c: [10, -29], r: 3.4, h: [1, 4.4], k: 1.3, mix: { glass: 0.7, stone: 0.3 }, roof: 'flat', lots: [2, 1], tint: '#e9e6da' },
      { name: 'Bondi Junction', c: [26, 4], r: 3, h: [1, 3.6], k: 1.3, mix: { glass: 0.6, brick: 0.4 }, roof: 'flat', lots: [2, 1], tint: '#e9e6da' },
    ],
    landmarks: [
      { type: 'opera', at: [2.05, -12.6], r: 1.5, rot: 1.45 },
      { type: 'tower', at: [-0.6, -3.4], r: 1, h: 7.4, w: 0.34, seg: 10, color: '#d9dde4', matte: true, spire: 2.4, pods: [[7.0, 0.62, 0.9, '#e3b93c']] }, // Sydney Tower
      { type: 'tower', at: [-5.2, -8.4], r: 1.1, h: 8.8, w: 1.3, taper: 0.8, seg: 12, color: '#9fc6e6' }, // Crown, Barangaroo
      { type: 'block', at: [7.5, -15.2], r: 0, w: 0.7, h: 0.3, d: 0.5, color: '#e8d9c4', light: true }, // Fort Denison
    ],
    hqs: [[-4.2, -6], [-7.6, -24.6], [-13, 1.6], [14.6, 0], [-18, 13.4], [12.4, -26]],
  },
};
