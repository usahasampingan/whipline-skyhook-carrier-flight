// flight_physics_tether.js — skyhook latch, centripetal G, tangent release,
// Mach surge and wake-ring stall. The whip trades G-load for speed, fuel
// burn and hull stress. step/check: stepTetherWhip(), releaseSurge(),
// wakeRingStall(), checkTetherPhysics().
export const TETHER = {
  latchRangeM: 520, cableLenM: 420, minOrbitKt: 120, surgePerG: 38,
  surgeDecayKtSec: 26, wakeRadiusM: 260, wakeStallSec: 2.4, cableSnapG: 7.4,
};
export const KT_TO_MS = 0.514444;

export function newTether() {
  return { latched: false, pylon: null, orbitRad: 0, radiusM: TETHER.cableLenM,
    gLoad: 1, surgeKt: 0, whipSec: 0, peakG: 1, releases: 0 };
}

export function tryLatch(tether, plane, pylons) {
  let best = null, bestD = TETHER.latchRangeM;
  for (const p of pylons) {
    const d = Math.hypot(p.x - plane.x, p.z - plane.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return false;
  tether.latched = true; tether.pylon = best; tether.whipSec = 0; tether.peakG = 1;
  tether.radiusM = Math.max(240, Math.min(TETHER.cableLenM, bestD));
  tether.orbitRad = Math.atan2(plane.x - best.x, plane.z - best.z);
  return true;
}

// While latched the aircraft flies a tightening orbit: bank converts speed
// into centripetal G; holding the whip winds surge energy into the cable.
export function stepTetherWhip(tether, plane, dt, winchGCap) {
  if (!tether.latched) { tether.gLoad += (1 - tether.gLoad) * Math.min(1, dt * 3); return tether; }
  const vMs = plane.speedKt * KT_TO_MS;
  const tighten = 14 * dt; // winch reels in: smaller radius, more G
  tether.radiusM = Math.max(190, tether.radiusM - tighten);
  const omega = vMs / tether.radiusM;
  tether.orbitRad += omega * dt;
  const centripetalG = (vMs * vMs) / (tether.radiusM * 9.81);
  tether.gLoad = Math.min(winchGCap, 1 + centripetalG * 0.42);
  tether.peakG = Math.max(tether.peakG, tether.gLoad);
  tether.whipSec += dt;
  plane.x = tether.pylon.x + Math.sin(tether.orbitRad) * tether.radiusM;
  plane.z = tether.pylon.z + Math.cos(tether.orbitRad) * tether.radiusM;
  plane.heading = tether.orbitRad + Math.PI / 2;
  plane.roll = Math.min(1.3, 0.35 + tether.gLoad * 0.19);
  plane.speedKt = Math.min(plane.maxKt + 90, plane.speedKt + tether.gLoad * 9 * dt);
  return tether;
}

// Tangent release: stored whip energy becomes a Mach surge bonus in kt.
export function releaseSurge(tether, plane) {
  if (!tether.latched) return 0;
  const bonus = Math.round(Math.max(0, tether.peakG - 1) * TETHER.surgePerG
    + Math.min(60, tether.whipSec * 14));
  tether.surgeKt = bonus; tether.latched = false; tether.releases++;
  plane.speedKt = Math.min(plane.maxKt + 130, plane.speedKt + bonus * 0.55);
  return bonus;
}

export function stepSurgeDecay(tether, plane, dt) {
  if (tether.surgeKt > 0) {
    const shed = Math.min(tether.surgeKt, TETHER.surgeDecayKtSec * dt);
    tether.surgeKt -= shed; plane.speedKt = Math.max(90, plane.speedKt - shed * 0.4);
  }
  return tether.surgeKt;
}

// A surge release throws a wake ring: rivals/traffic inside it stall.
export function wakeRingStall(plane, others) {
  const stalled = [];
  for (const o of others) {
    const d = Math.hypot(o.x - plane.x, o.z - plane.z);
    if (d < TETHER.wakeRadiusM && o.stallT !== undefined) { o.stallT = TETHER.wakeStallSec; stalled.push(o); }
  }
  return stalled;
}

export function checkTetherPhysics() {
  const plane = { x: 400, y: 420, z: 1600, heading: 0, roll: 0, speedKt: 240, maxKt: 348 };
  const pylons = [{ x: 0, y: 420, z: 1600, kind: 'lattice', id: 0 }];
  const t = newTether();
  const latched = tryLatch(t, plane, pylons);
  for (let i = 0; i < 240; i++) stepTetherWhip(t, plane, 1 / 60, 5.65);
  const peakG = +t.peakG.toFixed(2), speedBefore = Math.round(plane.speedKt);
  const bonus = releaseSurge(t, plane);
  const rival = { x: plane.x + 120, z: plane.z + 60, stallT: 0 };
  const stalled = wakeRingStall(plane, [rival]).length;
  return { latched, peakG, speedBefore, surgeBonusKt: bonus,
    speedAfter: Math.round(plane.speedKt), wakeStalled: stalled,
    ok: latched && peakG > 2.5 && bonus > 60 && stalled === 1 };
}
