// sorties_biomes_24.js — 24 named sorties across 8 biomes, each a distinct
// mission geometry (latch chain, beacon, deck, drop zone), not generic legs.
// step/check surface: sortieField(), sortieGraph(), checkSortieReachable().
export const BIOMES = [
  { id:'canyon',  name:'Canyon',   sky:[252,164,92],  ground:[146,84,52],  sea:false },
  { id:'harbour', name:'Harbour',  sky:[120,190,232], ground:[38,96,128],  sea:true },
  { id:'rig',     name:'Oil Rig',  sky:[96,150,196],  ground:[30,84,116],  sea:true },
  { id:'wildfire',name:'Wildfire', sky:[238,150,86],  ground:[104,72,44],  sea:false },
  { id:'carrier', name:'Carrier',  sky:[70,96,150],   ground:[24,58,96],   sea:true },
  { id:'caldera', name:'Caldera',  sky:[196,120,110], ground:[84,58,60],   sea:false },
  { id:'glacier', name:'Glacier',  sky:[176,216,238], ground:[214,232,240],sea:false },
  { id:'dockyard',name:'Dockyard', sky:[110,140,170], ground:[52,84,104],  sea:true },
];
// name, biome, mode, pylons, rings, beacon, deck, drop, windKt, parSec, fuelKg budget
const S = (name, biome, mode, pylons, rings, beacon, deck, drop, windKt, parSec, fuelKg) =>
  ({ name, biome, mode, pylons, rings, beacon, deck, drop, windKt, parSec, fuelKg });
export const SORTIES = [
  S('Canyon Relay',        'canyon',  'circuit', 6, 5, false, false, false, 12, 150, 420),
  S('Harbour Crane Snatch','harbour', 'circuit', 5, 4, false, false, true,  16, 140, 400),
  S('Oil-Rig Rescue',      'rig',     'rescue',  3, 2, true,  true,  false, 22, 210, 560),
  S('Wildfire Water-Drop', 'wildfire','drop',    2, 3, false, false, true,  18, 180, 520),
  S('Carrier Night Recovery','carrier','deck',  0, 2, true,  true,  false, 14, 160, 380),
  S('Caldera Ash Ascent',  'caldera', 'circuit', 7, 6, false, false, false, 26, 190, 540),
  S('Glacier Shear Run',   'glacier', 'corridor',4, 7, false, false, false, 30, 170, 480),
  S('Dockyard Storm Lift', 'dockyard','rescue',  4, 3, true,  false, true,  28, 200, 580),
  S('Slot Canyon Slalom',  'canyon',  'corridor',5, 8, false, false, false, 10, 145, 390),
  S('Ferry Lane Crossing', 'harbour', 'corridor',2, 6, false, false, false, 15, 135, 360),
  S('Rig Fire Evac',       'rig',     'rescue',  2, 2, true,  true,  false, 24, 195, 540),
  S('Ember Ridge Drop',    'wildfire','drop',    3, 4, false, false, true,  20, 175, 500),
  S('Dawn Trap Practice',  'carrier', 'deck',    0, 3, false, true,  false, 11, 150, 350),
  S('Sulphur Vent Whip',   'caldera', 'circuit', 6, 5, false, false, false, 24, 185, 520),
  S('Icefall Beacon Hunt', 'glacier', 'rescue',  3, 3, true,  false, false, 27, 205, 560),
  S('Container Maze Lift', 'dockyard','circuit', 6, 4, false, false, true,  17, 165, 470),
  S('Mesa Gate Sprint',    'canyon',  'circuit', 8, 6, false, false, false, 13, 155, 440),
  S('Lighthouse Slingshot','harbour', 'circuit', 5, 5, true,  false, false, 19, 160, 450),
  S('Platform Supply Run', 'rig',     'drop',    3, 3, false, true,  true,  21, 190, 530),
  S('Smoke Column Thread', 'wildfire','corridor',2, 7, false, false, true,  23, 180, 510),
  S('Squall Deck Recovery','carrier', 'deck',    0, 2, true,  true,  false, 29, 175, 460),
  S('Crater Rim Relay',    'caldera', 'corridor',5, 7, false, false, false, 25, 195, 550),
  S('Crevasse Cargo Ferry','glacier', 'rescue',  4, 3, true,  false, true,  26, 215, 590),
  S('Storm Surge Snatch',  'dockyard','deck',    4, 3, true,  true,  true,  31, 220, 620),
];
export const SORTIE_COUNT = SORTIES.length; // 24

// Deterministic field layout for a sortie: pylon lattice towers, rings,
// beacon, carrier deck and drop zone placed from a fixed seed.
export function sortieField(sortieIdx, rng) {
  const s = SORTIES[sortieIdx % SORTIES.length];
  const pylons = [], rings = [];
  for (let i = 0; i < s.pylons; i++)
    pylons.push({ x: (i - s.pylons / 2) * 900 + (rng() - 0.5) * 500, y: 260 + rng() * 320,
      z: 1400 + i * 1100 + rng() * 600, kind: ['lattice', 'crane', 'balloon'][i % 3], id: i });
  for (let i = 0; i < s.rings; i++)
    rings.push({ x: (rng() - 0.5) * 1600, y: 300 + rng() * 420, z: 1200 + i * 1300, r: 90, id: i });
  return { sortie: s, pylons, rings,
    beacon: s.beacon ? { x: 700, y: 40, z: 5200 } : null,
    deck: s.deck ? { x: -500, y: 26, z: 6800, heading: 0.12 } : null,
    drop: s.drop ? { x: 300, y: 0, z: 4600, r: 220 } : null };
}

// Latch graph: start -> each pylon -> objective -> deck/home. An edge exists
// when the hop fits inside one whip radius + cruise leg at sortie wind.
export function sortieGraph(sortieIdx, rng) {
  const f = sortieField(sortieIdx, rng);
  const nodes = [{ x: 0, y: 420, z: 0, kind: 'start' },
    ...f.pylons.map(p => ({ ...p, kind: 'pylon' })),
    ...f.rings.map(r => ({ ...r, kind: 'ring' })), // corridor gates bridge long legs
    ...(f.beacon ? [{ ...f.beacon, kind: 'beacon' }] : []),
    ...(f.drop ? [{ ...f.drop, kind: 'drop' }] : []),
    ...(f.deck ? [{ ...f.deck, kind: 'deck' }] : [{ x: 0, y: 420, z: 7600, kind: 'home' }])];
  // A leg is one whip radius plus a cruise hop the fuel budget can pay for:
  // reach grows with the sortie fuel allowance and tailwind.
  const reach = 2400 + f.sortie.fuelKg * 6.2 + f.sortie.windKt * 18;
  const edges = nodes.map(() => []);
  nodes.forEach((a, i) => nodes.forEach((b, j) => {
    if (i !== j && Math.hypot(b.x - a.x, b.z - a.z) <= reach) edges[i].push(j);
  }));
  return { nodes, edges, field: f };
}

export function checkSortieReachable(rngFactory) {
  let ok = 0;
  for (let i = 0; i < SORTIES.length; i++) {
    const { nodes, edges } = sortieGraph(i, rngFactory(i));
    const seen = new Set([0]), queue = [0];
    while (queue.length) { const n = queue.pop();
      for (const m of edges[n]) if (!seen.has(m)) { seen.add(m); queue.push(m); } }
    if (seen.size === nodes.length) ok++;
  }
  return { ok, total: SORTIES.length };
}
