// One icon set for the whole game: 24px grid, 2px rounded strokes, drawn in the
// current text colour. Every symbol in the UI comes from here.
const P = {
  // industries
  agri: '<path d="M12 21V10"/><path d="M12 13c0-4 2.500-6.500 7-7 .300 4.500-2.500 7-7 7z"/><path d="M12 17c0-3-2-5-6-5.500-.300 3.500 2 5.500 6 5.500z"/>',
  finance: '<path d="M3 9.500 12 4l9 5.500z"/><path d="M5.500 10v7M10 10v7M14 10v7M18.500 10v7"/><path d="M3 20h18"/>',
  ent: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.200v5.600l4.800-2.800z"/>',
  health: '<path d="M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z"/>',
  edu: '<path d="M2.500 9.500 12 5l9.500 4.500L12 14z"/><path d="M6.500 11.800V16c1.500 1.500 3.300 2.200 5.500 2.200s4-.700 5.500-2.200v-4.200"/><path d="M21.500 9.500V14"/>',
  energy: '<path d="M13 3 5 13.500h6L10 21l8.500-11h-6z"/>',
  transport: '<rect x="5" y="3.500" width="14" height="13" rx="3"/><path d="M5 10.500h14"/><path d="M8 20l1.500-3.500M16 20l-1.500-3.500"/><path d="M8.800 13.500h.010M15.200 13.500h.010" stroke-width="2.600"/>',
  realestate: '<path d="M4 11 12 4l8 7"/><path d="M6 9.500V20h12V9.500"/><path d="M10 20v-5h4v5"/>',
  retail: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
  factory: '<path d="M3 20V11l5.500 3v-3l5.500 3V5.500h4.500L20 20z"/><path d="M7.500 17h.010M11.500 17h.010M15.500 17h.010" stroke-width="2.600"/>',
  construction: '<path d="M6 21V4h3l10 3.500H6"/><path d="M16 7.500V12"/><rect x="14.500" y="12" width="3" height="3" rx=".500"/><path d="M3.500 21h7"/>',
  hospitality: '<path d="M4 17a8 8 0 0 1 16 0z"/><path d="M12 9V6.500M10 6.500h4M3 20h18"/>',
  tech: '<rect x="6.500" y="6.500" width="11" height="11" rx="2"/><rect x="10" y="10" width="4" height="4" rx=".500"/><path d="M9.500 3.500v3M14.500 3.500v3M9.500 17.500v3M14.500 17.500v3M3.500 9.500h3M3.500 14.500h3M17.500 9.500h3M17.500 14.500h3"/>',
  // navigation and objects
  portfolio: '<rect x="3" y="7.500" width="18" height="12" rx="2.500"/><path d="M9 7.500V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.500"/><path d="M3 13h18"/>',
  expand: '<path d="M4 20V8l7-3.500V20"/><path d="M11 11h5.500v9"/><path d="M2.500 20h16"/><path d="M19.500 3v5M17 5.500h5"/>',
  rivals: '<path d="M5 4l9.500 9.500M19 4l-9.500 9.500"/><path d="M5 7V4h3M19 7V4h-3"/><path d="M13 16.500l3-3M8 13.500l3 3M15.500 15.500 19 19M8.500 15.500 5 19"/>',
  hq: '<path d="M12 3.500l2.600 5.300 5.900.900-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.900z"/>',
  building: '<path d="M5 20.500v-15A1.500 1.500 0 0 1 6.500 4h7A1.500 1.500 0 0 1 15 5.500v15"/><path d="M15 10h3.500a1.500 1.500 0 0 1 1.500 1.500v9"/><path d="M3 20.500h18M8.500 8h3M8.500 11.500h3M8.500 15h3"/>',
  cash: '<circle cx="12" cy="12" r="8.500"/><path d="M14.600 9.400c-.500-.800-1.400-1.300-2.600-1.300-1.500 0-2.600.800-2.600 1.900s1 1.600 2.600 1.900 2.600.800 2.600 1.900-1.100 1.900-2.600 1.900c-1.200 0-2.100-.500-2.600-1.300M12 6.500v1.600M12 15.900v1.600"/>',
  web: '<circle cx="6" cy="6" r="2.300"/><circle cx="18" cy="8" r="2.300"/><circle cx="9" cy="18" r="2.300"/><path d="M8.200 6.500l7.500 1.100M6.600 8.200l1.800 7.600M16.500 9.800l-5.800 6.600"/>',
  team: '<circle cx="9" cy="8.500" r="3"/><path d="M3.500 19c.500-3 2.700-4.500 5.500-4.500s5 1.500 5.500 4.500"/><circle cx="17" cy="9.500" r="2.300"/><path d="M16.800 14.600c2.100.300 3.400 1.700 3.800 3.900"/>',
  raise: '<path d="M3.500 17l5.500-5.500 4 4L20.500 8"/><path d="M15 8h5.500v5.500"/>',
  down: '<path d="M3.500 7l5.500 5.500 4-4 7.500 7.500"/><path d="M15 16h5.500v-5.500"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.500"/><path d="M8.500 8.500h.010M15.500 15.500h.010M12 12h.010M15.500 8.500h.010M8.500 15.500h.010" stroke-width="2.600"/>',
  partner: '<path d="M10.500 13.500a4 4 0 0 0 5.700 0l2.800-2.800a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M13.500 10.500a4 4 0 0 0-5.700 0L5 13.300A4 4 0 0 0 10.700 19l1-1"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h11l-2.500 4 2.500 4H6"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  unlock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 7.600-1.700"/>',
  check: '<circle cx="12" cy="12" r="8.500"/><path d="M8 12.300l2.700 2.700L16 9.500"/>',
  news: '<path d="M5 5h11v14H7a2 2 0 0 1-2-2z"/><path d="M16 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 12.500h5M8 16h3"/>',
  warn: '<path d="M12 4l9 15.500H3z"/><path d="M12 10v4.500"/><path d="M12 17h.010" stroke-width="2.600"/>',
  shield: '<path d="M12 3.500l7 2.500v5.500c0 4.300-2.800 7.600-7 9-4.200-1.400-7-4.700-7-9V6z"/><path d="M9 12l2.200 2.200L15 10.500"/>',
  crown: '<path d="M4 18 3 8l5 4 4-6.500 4 6.500 5-4-1 10z"/>',
  pin: '<path d="M12 21c4.500-4.300 6.500-7.500 6.500-10.500a6.500 6.500 0 0 0-13 0c0 3 2 6.200 6.500 10.500z"/><circle cx="12" cy="10.500" r="2.300"/>',
  map: '<path d="M3.500 6.500 9 4l6 2.500L20.500 4v13.500L15 20l-6-2.500L3.500 20z"/><path d="M9 4v13.500M15 6.500V20"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2.500V6M12 18v3.500M2.500 12H6M18 12h3.500"/><path d="M12 12h.010" stroke-width="2.800"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.600 9.600a2.500 2.500 0 1 1 3.600 2.200c-.800.500-1.200 1-1.200 2"/><path d="M12 16.800h.010" stroke-width="2.600"/>',
  x: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  back: '<path d="M14.500 5.500 8 12l6.500 6.500"/>',
  up: '<path d="M12 19.500V5M5.500 11.500 12 5l6.500 6.500"/>',
  fire: '<path d="M12 21c-3.600 0-6-2.400-6-5.800 0-2.300 1.300-3.900 2.600-5.400.300 1.300 1 2.200 2 2.700C10.200 9 11 5.500 14 3.500c0 3 4 5.500 4 10.500 0 4-2.500 7-6 7z"/>',
  ice: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/><path d="M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
  rocket: '<path d="M12 3c3 2.500 4.500 6 4.500 9.500V17h-9v-4.500C7.500 9 9 5.500 12 3z"/><circle cx="12" cy="10" r="1.800"/><path d="M7.500 14 5 17.500h2.500M16.500 14l2.500 3.500h-2.500M10.500 20.500h3"/>',
  gem: '<path d="M7 4h10l4 5.500-9 11-9-11z"/><path d="M3 9.500h18M9.500 4 8 9.500l4 11 4-11L14.500 4"/>',
  burst: '<path d="M12 3l1.800 5 4.700-2.500-2 4.900 5 1.600-5 1.600 2 4.900-4.700-2.500L12 21l-1.800-5-4.700 2.500 2-4.900-5-1.600 5-1.600-2-4.900L10.200 8z"/>',
};

const fix = (s) => s.replace(/(\d)\.(\d)00\b/g, '$1.$2').replace(/\.010\b/g, '.01');

/** Inline SVG for an icon. */
export function ic(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${fix(P[name] || P.hq)}</svg>`;
}
/** The same icon placed inside another SVG drawing. */
export function icAt(name, x, y, size) {
  return `<svg class="ic" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 24 24">${fix(P[name] || P.hq)}</svg>`;
}
/** Turn {i:name} tokens in a string into icons. */
export const rich = (s) => String(s).replace(/\{i:(\w+)\}/g, (_, n) => ic(n));
/** Fill every <i data-ic="name"> placeholder in the page. */
export function hydrate(root = document) {
  root.querySelectorAll('[data-ic]').forEach((e) => (e.innerHTML = ic(e.dataset.ic)));
}
export const ICON_NAMES = Object.keys(P);
