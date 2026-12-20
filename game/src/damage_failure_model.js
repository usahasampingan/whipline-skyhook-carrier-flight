// damage_failure_model.js — hull, cable fatigue and subsystem failures.
// Over-G, hard touchdowns, lightning and wake hits damage specific systems:
// winch cap drops, roll drifts, power caps — never a decorative bar.
// step/check: applyOverG(), applyTouchdown(), stepDamageEffects(),
// checkDamageModel().
export const DAMAGE = {
  overGThreshold: 4.6, cableFatiguePerGSec: 0.9, hullPerGSec: 0.55,
  hardTouchdownFpm: 720, lightningHull: 7, wakeHull: 4, repairDeckPctSec: 2.2,
};
export const SUBSYSTEMS = ['winch', 'aileron', 'engine', 'avionics', 'hook'];

export function newDamage(hullMax = 100) {
  return { hullMax, hull: hullMax, cablePct: 100,
    sub: { winch: 100, aileron: 100, engine: 100, avionics: 100, hook: 100 },
    warnings: [] };
}

function warn(dmg, text) { if (!dmg.warnings.includes(text)) dmg.warnings.push(text); }

export function applyOverG(dmg, gLoad, dt) {
  if (gLoad <= DAMAGE.overGThreshold) return dmg;
  const over = gLoad - DAMAGE.overGThreshold;
  dmg.cablePct = Math.max(0, dmg.cablePct - over * DAMAGE.cableFatiguePerGSec * dt * 10);
  dmg.hull = Math.max(0, dmg.hull - over * DAMAGE.hullPerGSec * dt * 10);
  dmg.sub.winch = Math.max(0, dmg.sub.winch - over * 1.4 * dt * 10);
  if (dmg.cablePct < 85) warn(dmg, 'WINCH FATIGUE');
  if (dmg.cablePct < 55) warn(dmg, 'CABLE CRITICAL');
  return dmg;
}

export function applyTouchdown(dmg, sinkFpm, wireKt, wireCapKt) {
  const hard = Math.max(0, sinkFpm - DAMAGE.hardTouchdownFpm);
  dmg.hull = Math.max(0, dmg.hull - hard / 42);
  if (hard > 0) { dmg.sub.hook = Math.max(0, dmg.sub.hook - hard / 18); warn(dmg, 'HARD TRAP'); }
  if (wireKt > wireCapKt) { dmg.sub.hook = Math.max(0, dmg.sub.hook - (wireKt - wireCapKt) / 2.4); warn(dmg, 'WIRE OVERLOAD'); }
  return dmg;
}

export function applyLightning(dmg) {
  dmg.hull = Math.max(0, dmg.hull - DAMAGE.lightningHull);
  dmg.sub.avionics = Math.max(0, dmg.sub.avionics - 16);
  warn(dmg, 'AVIONICS GLITCH');
  return dmg;
}

export function applyWakeHit(dmg) {
  dmg.hull = Math.max(0, dmg.hull - DAMAGE.wakeHull);
  dmg.sub.aileron = Math.max(0, dmg.sub.aileron - 11);
  warn(dmg, 'AILERON DRIFT');
  return dmg;
}

// Live caps the flight model must obey, derived from subsystem health.
export function stepDamageEffects(dmg, plane) {
  const winchCapG = plane.baseWinchG * (0.45 + 0.55 * dmg.sub.winch / 100) * (dmg.cablePct / 100 * 0.5 + 0.5);
  const powerCap = 0.55 + 0.45 * dmg.sub.engine / 100;
  const rollDrift = (100 - dmg.sub.aileron) / 100 * 0.22;
  const adfRangeNm = plane.baseAdfNm * (0.3 + 0.7 * dmg.sub.avionics / 100);
  return { winchCapG: +winchCapG.toFixed(2), powerCap: +powerCap.toFixed(2),
    rollDrift: +rollDrift.toFixed(3), adfRangeNm: +adfRangeNm.toFixed(1),
    hullPct: Math.round(dmg.hull / dmg.hullMax * 100), cablePct: Math.round(dmg.cablePct) };
}

export function stepDeckRepair(dmg, dt) {
  dmg.hull = Math.min(dmg.hullMax, dmg.hull + DAMAGE.repairDeckPctSec * dt);
  dmg.cablePct = Math.min(100, dmg.cablePct + DAMAGE.repairDeckPctSec * 1.4 * dt);
  for (const k of SUBSYSTEMS) dmg.sub[k] = Math.min(100, dmg.sub[k] + DAMAGE.repairDeckPctSec * dt);
  if (dmg.cablePct > 90) dmg.warnings = dmg.warnings.filter(w => w !== 'WINCH FATIGUE');
  return dmg;
}

export function checkDamageModel() {
  const dmg = newDamage(100);
  const plane = { baseWinchG: 5.65, baseAdfNm: 14 };
  const before = stepDamageEffects(dmg, plane);
  for (let i = 0; i < 120; i++) applyOverG(dmg, 5.8, 1 / 60);
  applyTouchdown(dmg, 980, 150, 118); applyLightning(dmg); applyWakeHit(dmg);
  const after = stepDamageEffects(dmg, plane);
  return { before, after, warnings: [...dmg.warnings],
    ok: after.winchCapG < before.winchCapG && after.rollDrift > 0
      && after.adfRangeNm < before.adfRangeNm && after.hullPct < 100 && after.cablePct < 100 };
}
