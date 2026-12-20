// weather_cells_8.js — 8 local weather cells + day/dusk/night light phases.
// Each cell measurably bends physics: wind, turbulence, icing, visibility,
// rain drag, lightning risk, deck sea state. step/check: weatherAt(),
// stepWeatherCell(), checkWeatherDeltas().
export const LIGHT_PHASES = [
  { id:'day',   name:'Day',   skyTop:[64,140,220],  skyBot:[196,226,246], sun:1.0,  fog:0.10 },
  { id:'dusk',  name:'Dusk',  skyTop:[86,74,140],   skyBot:[250,150,84],  sun:0.55, fog:0.16 },
  { id:'night', name:'Night', skyTop:[8,16,44],     skyBot:[34,52,96],    sun:0.08, fog:0.22 },
];
// name, windKt, windDirDeg, gustKt, turbulence 0..1, rain 0..1, icingAltFt,
// visibilityNm, lightning 0..1, seaState (deck heave m), thermalKt
export const WEATHER_CELLS = [
  { id:'clear',   name:'Clear Trade Wind', windKt:12, windDirDeg:40,  gustKt:4,  turbulence:0.08, rain:0,    icingAltFt:12000, visibilityNm:24, lightning:0,    seaState:0.6, thermalKt:2 },
  { id:'rain',    name:'Rain Shaft',       windKt:18, windDirDeg:80,  gustKt:9,  turbulence:0.34, rain:0.85, icingAltFt:9000,  visibilityNm:6,  lightning:0.12, seaState:1.4, thermalKt:0 },
  { id:'rotor',   name:'Rotor Wave',       windKt:30, windDirDeg:270, gustKt:16, turbulence:0.82, rain:0.05, icingAltFt:10000, visibilityNm:14, lightning:0,    seaState:1.1, thermalKt:-6 },
  { id:'icing',   name:'Icing Layer',      windKt:16, windDirDeg:120, gustKt:6,  turbulence:0.28, rain:0.3,  icingAltFt:3200,  visibilityNm:8,  lightning:0,    seaState:0.9, thermalKt:-2 },
  { id:'squall',  name:'Night Squall',     windKt:36, windDirDeg:200, gustKt:22, turbulence:0.68, rain:0.95, icingAltFt:8000,  visibilityNm:4,  lightning:0.55, seaState:2.8, thermalKt:-4 },
  { id:'shear',   name:'Windshear Front',  windKt:24, windDirDeg:330, gustKt:19, turbulence:0.58, rain:0.4,  icingAltFt:9500,  visibilityNm:10, lightning:0.2,  seaState:1.8, thermalKt:-8 },
  { id:'thermal', name:'Thermal Streets',  windKt:9,  windDirDeg:60,  gustKt:7,  turbulence:0.3,  rain:0,    icingAltFt:13000, visibilityNm:20, lightning:0,    seaState:0.4, thermalKt:9 },
  { id:'ash',     name:'Caldera Ash Haze', windKt:21, windDirDeg:150, gustKt:11, turbulence:0.44, rain:0.15, icingAltFt:7000,  visibilityNm:5,  lightning:0.3,  seaState:1.2, thermalKt:5 },
];
export const WEATHER_COUNT = WEATHER_CELLS.length; // 8

// Local cell field: a sortie crosses cells as it flies downrange; the active
// cell blends toward its neighbour so wind shifts are felt, not teleported.
export function weatherAt(cellIdx, z, t) {
  const a = WEATHER_CELLS[cellIdx % 8], b = WEATHER_CELLS[(cellIdx + 1) % 8];
  const blend = Math.max(0, Math.min(1, (z % 6000) / 6000));
  const mix = (k) => a[k] + (b[k] - a[k]) * blend;
  const gust = Math.sin(t * 0.9 + cellIdx * 2.1) * a.gustKt * 0.5;
  return { name: blend < 0.5 ? a.name : b.name, windKt: mix('windKt') + gust,
    windDirDeg: mix('windDirDeg'), turbulence: mix('turbulence'), rain: mix('rain'),
    icingAltFt: mix('icingAltFt'), visibilityNm: mix('visibilityNm'),
    lightning: mix('lightning'), seaState: mix('seaState'), thermalKt: mix('thermalKt') };
}

// One physics step of weather forcing on the aircraft: returns deltas the
// flight model applies (headwind kt, vertical gust kt, ice accretion, drag).
export function stepWeatherCell(wx, plane, dt) {
  const rel = (wx.windDirDeg * Math.PI / 180) - plane.heading;
  const headwindKt = wx.windKt * Math.cos(rel);
  const crosswindKt = wx.windKt * Math.sin(rel);
  const vertGustKt = Math.sin(plane.t * 2.3) * wx.turbulence * 14 + wx.thermalKt;
  const icing = plane.altFt > wx.icingAltFt ? Math.min(1, plane.ice + dt * 0.02) : Math.max(0, plane.ice - dt * 0.05);
  const rainDragKt = wx.rain * 6;
  const lightningHit = wx.lightning > 0.4 && Math.sin(plane.t * 0.37) > 0.995;
  return { headwindKt, crosswindKt, vertGustKt, icing, rainDragKt, lightningHit };
}

export function checkWeatherDeltas() {
  const plane = { heading: 0.4, altFt: 5200, ice: 0, t: 3.7 };
  const rows = WEATHER_CELLS.map((c, i) => {
    const d = stepWeatherCell(weatherAt(i, 900, 3.7), plane, 1);
    return { name: c.name, signature: +(d.headwindKt + d.vertGustKt * 2 + d.rainDragKt * 3 + d.icing * 40).toFixed(3) };
  });
  const distinct = new Set(rows.map(r => r.signature)).size;
  return { rows, distinct, total: WEATHER_CELLS.length };
}
