// aircraft_fleet_8.js — 8 airframes x 5 upgrade systems = 40 upgrade tracks,
// each with 4 tiers (Stock / Field Kit / Depot Refit / Works Special).
// Systems: Engine / Tether Winch / Trim+Flaps / Carrier Hook / Avionics.
// step/check surface: fleetStats(), upgradeDelta(), checkUpgradeMonotonic().
export const UPGRADE_SYSTEMS = [
  { id: 'engine',  name: 'Engine',       stat: 'thrustKt',  perTier: 14,  unit: 'kt' },
  { id: 'winch',   name: 'Tether Winch', stat: 'winchG',    perTier: 0.45, unit: 'G' },
  { id: 'trim',    name: 'Trim & Flaps', stat: 'stallKt',   perTier: -4,  unit: 'kt stall' },
  { id: 'hook',    name: 'Carrier Hook', stat: 'wireKt',    perTier: 9,   unit: 'kt wire' },
  { id: 'avionics',name: 'Avionics',     stat: 'adfNm',     perTier: 2.5, unit: 'NM ADF' },
];
export const UPGRADE_TIERS = ['Stock', 'Field Kit', 'Depot Refit', 'Works Special'];
// name, role, cruiseKt, maxKt, stallKt, winchG cap, fuelKg, burnKgMin, hull, wireKt, adfNm, cargoKg, livery
export const AIRCRAFT = [
  { id:'kestrel', name:'K-9 Kestrel',      role:'Skyhook racer',      cruiseKt:212, maxKt:348, stallKt:82,  winchG:5.2, fuelKg:640,  burnKgMin:21, hull:100, wireKt:118, adfNm:14, cargoKg:420,  hue:38,  wing:1.0 },
  { id:'albatross',name:'A-44 Albatross',  role:'Amphibious rescue',  cruiseKt:168, maxKt:262, stallKt:64,  winchG:4.1, fuelKg:980,  burnKgMin:26, hull:132, wireKt:104, adfNm:22, cargoKg:1500, hue:196, wing:1.28 },
  { id:'viper',   name:'V-7 Viper',        role:'Carrier-hook strike',cruiseKt:286, maxKt:452, stallKt:108, winchG:6.4, fuelKg:720,  burnKgMin:38, hull:92,  wireKt:142, adfNm:16, cargoKg:300,  hue:348, wing:0.82 },
  { id:'mule',    name:'M-3 Mule',         role:'Cargo lifter',       cruiseKt:154, maxKt:228, stallKt:58,  winchG:3.8, fuelKg:1100, burnKgMin:29, hull:148, wireKt:96,  adfNm:12, cargoKg:2400, hue:96,  wing:1.34 },
  { id:'falcon',  name:'F-12 Falconet',    role:'Interceptor',        cruiseKt:264, maxKt:428, stallKt:98,  winchG:5.9, fuelKg:660,  burnKgMin:35, hull:96,  wireKt:134, adfNm:18, cargoKg:340,  hue:222, wing:0.9 },
  { id:'otter',   name:'O-6 Otter',        role:'Water-drop tanker',  cruiseKt:176, maxKt:254, stallKt:66,  winchG:4.4, fuelKg:900,  burnKgMin:27, hull:124, wireKt:102, adfNm:15, cargoKg:1800, hue:174, wing:1.22 },
  { id:'dart',    name:'D-1 Dart',         role:'Prototype whip',     cruiseKt:238, maxKt:486, stallKt:116, winchG:7.1, fuelKg:520,  burnKgMin:44, hull:78,  wireKt:128, adfNm:11, cargoKg:180,  hue:272, wing:0.74 },
  { id:'heron',   name:'H-8 Heron',        role:'Night ops patrol',   cruiseKt:198, maxKt:306, stallKt:76,  winchG:4.9, fuelKg:840,  burnKgMin:24, hull:112, wireKt:112, adfNm:26, cargoKg:760,  hue:262, wing:1.12 },
];
export const FLEET_SIZE = AIRCRAFT.length;           // 8
export const UPGRADE_COUNT = AIRCRAFT.length * UPGRADE_SYSTEMS.length; // 40 tracks x 4 tiers

export function fleetStats(aircraftIdx, tiers = [0, 0, 0, 0, 0]) {
  const a = AIRCRAFT[aircraftIdx % AIRCRAFT.length];
  const s = { ...a, tiers: [...tiers] };
  UPGRADE_SYSTEMS.forEach((sys, i) => {
    const t = Math.max(0, Math.min(3, tiers[i] | 0));
    if (sys.id === 'engine') { s.maxKt += sys.perTier * t; s.cruiseKt += 8 * t; }
    if (sys.id === 'winch') s.winchG = +(s.winchG + sys.perTier * t).toFixed(2);
    if (sys.id === 'trim') s.stallKt += sys.perTier * t;
    if (sys.id === 'hook') s.wireKt += sys.perTier * t;
    if (sys.id === 'avionics') s.adfNm += sys.perTier * t;
  });
  s.weightKg = 2400 + s.fuelKg + s.cargoKg * 0.4;
  s.cgPct = +(24 + s.cargoKg / 220 - tiers[2] * 0.6).toFixed(1);
  return s;
}

// Signed improvement of one tier step; positive always means "better".
export function upgradeDelta(aircraftIdx, systemIdx, fromTier) {
  const base = [0, 0, 0, 0, 0]; base[systemIdx] = fromTier;
  const next = [...base]; next[systemIdx] = fromTier + 1;
  const sys = UPGRADE_SYSTEMS[systemIdx];
  const d = fleetStats(aircraftIdx, next)[sys.stat === 'thrustKt' ? 'maxKt' : sys.stat]
          - fleetStats(aircraftIdx, base)[sys.stat === 'thrustKt' ? 'maxKt' : sys.stat];
  return sys.id === 'trim' ? -d : d; // lower stall speed is the improvement
}

export function checkUpgradeMonotonic() {
  let checked = 0;
  for (let a = 0; a < AIRCRAFT.length; a++)
    for (let s = 0; s < UPGRADE_SYSTEMS.length; s++)
      for (let t = 0; t < 3; t++) { checked++; if (!(upgradeDelta(a, s, t) > 0)) return { ok: false, checked }; }
  return { ok: true, checked }; // 8 x 5 x 3 tier steps, all strictly improving
}
