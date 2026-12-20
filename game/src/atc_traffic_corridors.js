// atc_traffic_corridors.js — 14 live ATC traffic tracks in air corridors,
// collision cylinders with wake, ATC ticker and ADF rescue-beacon homing.
// step/check: spawnTraffic(), stepTrafficCorridors(), adfBearing(),
// checkTrafficField().
export const TRAFFIC_COUNT = 14;
export const CORRIDORS = [
  { name:'Ferry Lane', altFt: 2400, heading: 0.2 }, { name:'Harbour Stack', altFt: 3600, heading: -0.4 },
  { name:'Rig Shuttle', altFt: 1800, heading: 0.9 }, { name:'Carrier Pattern', altFt: 1200, heading: 0.12 },
  { name:'Glacier Transit', altFt: 5200, heading: -0.9 },
];
export const ATC = { collisionM: 130, wakeM: 300, nearMissM: 420, nmPerM: 1 / 1852 };

export function spawnTraffic(rng) {
  return Array.from({ length: TRAFFIC_COUNT }, (_, i) => {
    const c = CORRIDORS[i % CORRIDORS.length];
    return { id: `TRF-${String(i + 1).padStart(2, '0')}`, corridor: c.name,
      x: (rng() - 0.5) * 5200, y: 300 + rng() * 700, z: 500 + rng() * 8200,
      heading: c.heading + (rng() - 0.5) * 0.5, speedKt: 140 + rng() * 130,
      altFt: c.altFt + Math.round((rng() - 0.5) * 600), stallT: 0, hue: (i * 47) % 360 };
  });
}

export function stepTrafficCorridors(tracks, plane, dt) {
  let nearest = null, nearestM = Infinity, nearMiss = 0, collision = null;
  for (const t of tracks) {
    if (t.stallT > 0) { t.stallT -= dt; t.speedKt = Math.max(92, t.speedKt - 40 * dt); }
    t.x += Math.sin(t.heading) * t.speedKt * 0.514 * dt;
    t.z += Math.cos(t.heading) * t.speedKt * 0.514 * dt;
    if (t.z > 9800) { t.z = -600; t.x = (t.x * 0.37) % 2400; }
    if (t.z < -900) t.z = 9200;
    const d = Math.hypot(t.x - plane.x, (t.y - plane.y) * 1.6, t.z - plane.z);
    if (d < nearestM) { nearestM = d; nearest = t; }
    if (d < ATC.nearMissM && d >= ATC.collisionM) nearMiss++;
    if (d < ATC.collisionM) collision = t;
  }
  return { nearest, nearestNm: +(nearestM * ATC.nmPerM).toFixed(1), nearMiss, collision };
}

// ADF needle: relative bearing to the rescue beacon + range in NM.
export function adfBearing(plane, beacon, adfRangeNm) {
  if (!beacon) return null;
  const dx = beacon.x - plane.x, dz = beacon.z - plane.z;
  const rangeNm = Math.hypot(dx, dz) * ATC.nmPerM;
  let rel = Math.atan2(dx, dz) - plane.heading;
  while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
  return { relRad: rel, rangeNm: +rangeNm.toFixed(1), inRange: rangeNm <= adfRangeNm,
    signal: Math.max(0, Math.min(1, 1 - rangeNm / Math.max(1, adfRangeNm))) };
}

export function atcTicker(tracks, plane, t) {
  const { nearest, nearestNm } = stepTrafficCorridors(tracks, plane, 0);
  const lines = [
    `ATC: ${nearest.id} ${nearestNm} NM, ${nearest.corridor}, ${nearest.altFt} FT`,
    `ATC: WHIPLINE cleared skyhook block FL040-FL080`,
    `ATC: wind check, deck pitching, report bingo`,
    `ATC: ${tracks.length} tracks in corridor, squawk 1200`,
  ];
  return lines[Math.floor(t / 6) % lines.length];
}

export function checkTrafficField(rng) {
  const tracks = spawnTraffic(rng);
  const plane = { x: 0, y: 480, z: 2000, heading: 0 };
  let nan = 0, sawNear = 0;
  for (let i = 0; i < 3600; i++) {
    const r = stepTrafficCorridors(tracks, plane, 1 / 60);
    if (r.nearMiss) sawNear++;
    for (const t of tracks) if (![t.x, t.z, t.speedKt].every(Number.isFinite)) nan++;
  }
  const adf = adfBearing(plane, { x: 700, y: 40, z: 5200 }, 14);
  return { tracks: tracks.length, nan, nearMissSteps: sawNear, adf,
    ok: tracks.length === 14 && nan === 0 && adf.rangeNm > 0 };
}
