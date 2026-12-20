// contracts_modes_16x5.js — 5 playable modes, 16 contracts (bronze/silver/gold).
// Modes: Skyhook Circuit, Rescue & Deck Recovery, Wildfire Water-Drop,
// ATC Corridor Run, Night Carrier Ops. step/check: contractProgress(),
// gradeContract(), checkContractsCompletable().
export const MODES = [
  { id:'circuit', name:'Skyhook Circuit',        brief:'Latch pylons, whip for G, release into Mach surge rings.', objective:'whips',   target:5 },
  { id:'rescue',  name:'Rescue & Deck Recovery', brief:'Home on the ADF beacon, sling the survivor, trap aboard.', objective:'rescue',  target:1 },
  { id:'drop',    name:'Wildfire Water-Drop',    brief:'Swing the water tank over the fire line, drop on the flare.', objective:'drops', target:3 },
  { id:'corridor',name:'ATC Corridor Run',       brief:'Thread the corridor gates, stay clear of live traffic.',   objective:'gates',   target:7 },
  { id:'deck',    name:'Night Carrier Ops',      brief:'Fly the ILS in rain, checklist green, catch the 3-wire.',  objective:'traps',   target:1 },
];
export const MODE_COUNT = MODES.length; // 5
// name, mode, metric, bronze, silver, gold, rewardCr
const C = (name, mode, metric, bronze, silver, gold, rewardCr) =>
  ({ name, mode, metric, bronze, silver, gold, rewardCr });
export const CONTRACTS = [
  C('First Latch',        'circuit', 'whips',       1, 3, 5, 400),
  C('Mach Surge Club',    'circuit', 'surgeKt',   320, 380, 440, 900),
  C('Wake-Stall Artist',  'circuit', 'wakeStalls',  1, 2, 4, 1100),
  C('Beacon Homer',       'rescue',  'rescues',     1, 1, 1, 800),
  C('Gentle Sling',       'rescue',  'slingScore', 60, 80, 95, 950),
  C('Deck Hand',          'rescue',  'traps',       1, 2, 3, 1000),
  C('Firebreak',          'drop',    'drops',       1, 2, 3, 750),
  C('Bullseye Bucket',    'drop',    'dropScore',  55, 78, 92, 1050),
  C('Pendulum Tamer',     'drop',    'swingDegMax',38, 26, 16, 900), // lower is better
  C('Corridor Ghost',     'corridor','gates',       4, 6, 7, 700),
  C('No-Conflict Run',    'corridor','nearMiss',    3, 1, 0, 950), // lower is better
  C('Checklist Saint',    'deck',    'checklists',  1, 2, 3, 600),
  C('Three-Wire',         'deck',    'wireGrade',  60, 80, 95, 1200),
  C('Bingo Discipline',   'deck',    'fuelLeftPct', 8, 16, 28, 850),
  C('Trim Master',        'circuit', 'trimScore',  50, 75, 92, 800),
  C('Storm Survivor',     'rescue',  'stormSorties',1, 2, 3, 1300),
];
export const CONTRACT_COUNT = CONTRACTS.length; // 16
const LOWER_BETTER = new Set(['swingDegMax', 'nearMiss']);

export function gradeContract(contract, value) {
  const lower = LOWER_BETTER.has(contract.metric);
  const hit = (th) => lower ? value <= th : value >= th;
  if (hit(contract.gold)) return 'gold';
  if (hit(contract.silver)) return 'silver';
  if (hit(contract.bronze)) return 'bronze';
  return 'open';
}

export function contractProgress(stats) {
  return CONTRACTS.map(c => ({ name: c.name, mode: c.mode, metric: c.metric,
    value: stats[c.metric] ?? 0, grade: gradeContract(c, stats[c.metric] ?? 0),
    next: gradeContract(c, stats[c.metric] ?? 0) === 'gold' ? null : c.gold }));
}

// A perfect pilot profile must be able to gold every contract: proves the
// thresholds sit inside what the physics can actually produce.
export const PERFECT_PILOT = { whips: 9, surgeKt: 462, wakeStalls: 5, rescues: 1, slingScore: 97,
  traps: 3, drops: 4, dropScore: 95, swingDegMax: 12, gates: 7, nearMiss: 0, checklists: 3,
  wireGrade: 96, fuelLeftPct: 34, trimScore: 95, stormSorties: 3 };
export function checkContractsCompletable() {
  const grades = contractProgress(PERFECT_PILOT);
  return { gold: grades.filter(g => g.grade === 'gold').length, total: CONTRACTS.length, grades };
}
