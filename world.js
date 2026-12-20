// Flatmates v3: the world's layout, catalogue, tasks and economy rules. Pure data and logic, no drawing.

export const VW = 384, VH = 216;          // internal screen resolution
export const WW = 1760, WH = 620;         // world size in pixels
export const GROUND = 560;                // feet line of the street and ground floor
export const CURB = 570;                  // where the road (and its reflections) starts
export const STOREY = 128;
export const CEIL = 118;                  // interior height under each slab
export const ROOF = 3;                    // floor index of the roof
export const feetY = f => GROUND - STOREY * f;
export const BX0 = 360, BX1 = 1144;       // the building
export const STAIR_X0 = 722, STAIR_X1 = 782, STAIR_CX = 752;
export const WALK = 72;                   // px per second
export const CLIMB = 1.5;                 // seconds per storey

export const APTS = [
  { id: '1A', floor: 1, x0: 366, x1: 722, side: 'A', paper: 'damask', wall: '#8a5a42', floorCol: '#5a3424' },
  { id: '1B', floor: 1, x0: 782, x1: 1138, side: 'B', paper: 'stripe', wall: '#4e6a5e', floorCol: '#4a2c20' },
  { id: '2A', floor: 2, x0: 366, x1: 722, side: 'A', paper: 'diamond', wall: '#7a6a44', floorCol: '#523020' },
  { id: '2B', floor: 2, x0: 782, x1: 1138, side: 'B', paper: 'damask', wall: '#6a4256', floorCol: '#48281e' },
];
export const aptById = id => APTS.find(a => a.id === id);
// Furniture every rented flat comes with, placed by offset from the outer wall.
export function baseFurniture(apt) {
  const out = apt.side === 'A';
  const at = (off, w) => (out ? apt.x0 + off : apt.x1 - off - w);
  return [
    { k: 'bed', x: at(10, 100), base: true, w: 100 },
    { k: 'kitchen', x: at(222, 98), base: true, w: 98 },
  ];
}
export const aptDoorX = apt => (apt.side === 'A' ? apt.x1 - 18 : apt.x0 + 18);

// Shop catalogue. w = width in px; layer floor or wall; use = what it does for the person using it.
export const ITEMS = {
  plant: { name: 'Snake plant', price: 20, w: 20, layer: 'floor', blurb: 'A tall green friend' },
  lamp: { name: 'Floor lamp', price: 45, w: 18, layer: 'floor', blurb: 'Warm light for the corner' },
  rug: { name: 'Woven rug', price: 35, w: 76, layer: 'rug', blurb: 'Covers the scuffed boards' },
  poster: { name: 'Film poster', price: 25, w: 24, layer: 'wall', blurb: 'An old festival print' },
  strings: { name: 'String lights', price: 60, w: 96, layer: 'wall', blurb: 'Fairy lights along the wall' },
  record: { name: 'Record player', price: 90, w: 32, layer: 'floor', use: { need: 'fun', rate: 9, label: 'Play records' }, blurb: 'Jazz on vinyl' },
  sofa: { name: 'Velvet sofa', price: 120, w: 70, layer: 'floor', use: { need: 'energy', rate: 4, also: 'fun', label: 'Lounge' }, blurb: 'Sink in after a shift' },
  books: { name: 'Bookcase', price: 80, w: 34, layer: 'floor', use: { need: 'fun', rate: 6, label: 'Read' }, blurb: 'Paperbacks and dust' },
  aquarium: { name: 'Fish tank', price: 150, w: 44, layer: 'floor', blurb: 'Glows teal at night' },
  neon: { name: 'Neon sign', price: 140, w: 40, layer: 'wall', blurb: 'A pink crescent moon' },
  arcade: { name: 'Arcade cabinet', price: 220, w: 30, layer: 'floor', use: { need: 'fun', rate: 14, label: 'Play arcade' }, blurb: 'One more round' },
  cosybed: { name: 'Cosy bed upgrade', price: 160, w: 0, layer: 'upgrade', blurb: 'Sleep restores twice as fast' },
};
export const SHOP_ORDER = ['plant', 'poster', 'rug', 'lamp', 'strings', 'books', 'record', 'sofa', 'neon', 'aquarium', 'cosybed', 'arcade'];

export const RENT = 25;             // credits per game day
export const APT_PRICE = 1200;      // buy your flat
export const START_CREDITS = 80;

// Community projects: everyone's contributions add up.
export const PROJECTS = [
  { id: 'mural', name: 'Street mural', goal: 300, blurb: 'Paint the blank wall by the bus stop' },
  { id: 'garden', name: 'Roof garden', goal: 450, blurb: 'Planters and lights on the roof' },
  { id: 'park', name: 'Pocket park', goal: 800, blurb: 'Turn the empty lot into a park' },
];

// Places on the map people can use. floor, x (centre), w (reach), and what happens.
export const SPOTS = {
  shopCounter: { floor: 0, x: 480, w: 60, label: 'Shop counter' },
  parcels: { floor: 0, x: 390, w: 36, label: 'Parcel shelf' },
  noodleCounter: { floor: 0, x: 960, w: 220, label: 'Noodle bar' },
  stools: [880, 940, 1000, 1060],
  lamp: { floor: 0, x: 236, w: 24, label: 'Street lamp' },
  board: { floor: 0, x: 1488, w: 40, label: 'Community board' },
  bench: { floor: 0, x: 120, w: 60, label: 'Bus stop bench' },
  roof: { floor: 3, x: 560, w: 300, label: 'Roof planters' },
  lot: { floor: 0, x: 1316, w: 260, label: 'Empty lot' },
  mural: { floor: 0, x: 300, w: 96, label: 'Blank wall' },
};

export const NEEDS = ['energy', 'hunger', 'fun'];
export const DECAY = { energy: 0.9, hunger: 1.2, fun: 1.0 }; // points per game hour... scaled in game
export const PAY = { shift: 30, parcel: 22, lamp: 14, sweep: 6, water: 10 };

// One shared clock: a game day lasts 24 real minutes, the same for everyone.
export const gameMinutes = (ms = Date.now()) => (ms / 1000) % 1440;
export const gameDay = (ms = Date.now()) => Math.floor(ms / 1000 / 1440);
export const clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
// Shared weather: rain comes and goes in two-hour blocks, picked from the day and hour.
export function raining(ms = Date.now()) {
  const block = Math.floor(ms / 1000 / 120);
  const h = Math.sin(block * 12.9898) * 43758.5453;
  return h - Math.floor(h) < 0.55;
}
export function darkness(m) { // 0 = day, 1 = deep night
  const h = m / 60;
  if (h >= 7.5 && h < 17) return 0.2;
  if (h >= 17 && h < 20) return 0.2 + (h - 17) / 3 * 0.8;
  if (h >= 5.5 && h < 7.5) return 1 - (h - 5.5) / 2 * 0.8;
  return 1;
}

// Which floor a world y falls on (for clicks).
export function floorAt(x, y) {
  if (x >= BX0 && x <= BX1) {
    for (let f = ROOF; f >= 0; f--) if (y <= feetY(f) + 4 && y > feetY(f) - STOREY + 4) return f;
    if (y <= feetY(ROOF)) return ROOF;
  }
  return 0;
}
export function canStand(floor, x) {
  if (floor === 0) return x >= 8 && x <= WW - 8;
  return x >= BX0 + 6 && x <= BX1 - 6;
}

// Assign flats: residents keep theirs; newcomers take the emptiest flat.
export function pickFlat(residents, myId) {
  const count = Object.fromEntries(APTS.map(a => [a.id, 0]));
  for (const r of residents) if (r.id !== myId && r.apt && count[r.apt] !== undefined) count[r.apt]++;
  return APTS.slice().sort((a, b) => count[a.id] - count[b.id])[0].id;
}

export function projectTotals(residents) {
  const t = Object.fromEntries(PROJECTS.map(p => [p.id, 0]));
  for (const r of residents) for (const p of PROJECTS) t[p.id] += Math.max(0, Math.min(5000, Number(r.contrib && r.contrib[p.id]) || 0));
  return t;
}

// Clean up a resident record read from shared storage (it's untrusted).
export function cleanResident(id, d) {
  d = d && typeof d === 'object' ? d : {};
  const num = (v, a, b, def) => (Number.isFinite(Number(v)) ? Math.max(a, Math.min(b, Number(v))) : def);
  const items = Array.isArray(d.items) ? d.items.slice(0, 40).filter(i => i && ITEMS[i.k]).map(i => ({ k: i.k, x: num(i.x, 0, WW, 0), placed: !!i.placed })) : [];
  const look = d.look && typeof d.look === 'object' ? d.look : {};
  return {
    id, apt: aptById(d.apt) ? d.apt : null,
    credits: num(d.credits, -9999, 999999, START_CREDITS), owned: !!d.owned,
    items, upgrades: Array.isArray(d.upgrades) ? d.upgrades.filter(u => u === 'cosybed') : [],
    contrib: Object.fromEntries(PROJECTS.map(p => [p.id, num(d.contrib && d.contrib[p.id], 0, 5000, 0)])),
    look: { skin: num(look.skin, 0, 5, 1) | 0, hair: num(look.hair, 0, 6, 0) | 0, style: num(look.style, 0, 3, 0) | 0, coat: num(look.coat, 0, 7, 0) | 0, cut: num(look.cut, 0, 3, 0) | 0 },
    needs: Object.fromEntries(NEEDS.map(n => [n, num(d.needs && d.needs[n], 0, 100, 80)])),
    rentDay: num(d.rentDay, 0, 1e9, 0), tasks: num(d.tasks, 0, 1e6, 0),
  };
}
