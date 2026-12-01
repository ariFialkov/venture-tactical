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
};
