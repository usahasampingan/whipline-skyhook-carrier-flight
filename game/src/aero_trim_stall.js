// aero_trim_stall.js — pitch trim, wing-leveller, 3-notch flaps, gear drag
// and overspeed, AOA stall envelope. Trim/flap/gear choices move the stall
// speed and the drag polar every second. step/check: stallSpeedKt(),
// stepAeroTrimStall(), checkAeroEnvelope().
export const FLAP_NOTCHES = [
  { deg: 0,  liftKt: 0,   dragKt: 0 },
  { deg: 10, liftKt: -9,  dragKt: 6 },
  { deg: 20, liftKt: -16, dragKt: 14 },
  { deg: 35, liftKt: -22, dragKt: 26 },
];
export const AERO = {
  trimRangeDeg: 6, trimRateDegSec: 2.4, gearDragKt: 18, gearOverspeedKt: 210,
  stallAoaDeg: 16, buffetAoaDeg: 13, levellerRate: 1.8, iceStallKt: 18,
};

export function newAero() {
  return { trimDeg: 0, flapIdx: 0, gearDown: false, aoaDeg: 4, stalled: false,
    buffet: 0, leveller: false, gearDamage: 0 };
}

// Stall speed is causal: flaps lower it, cargo mass and ice raise it,
// bank load factor raises it with sqrt(G).
export function stallSpeedKt(baseStallKt, aero, cargoKg, ice, gLoad) {
  const flap = FLAP_NOTCHES[aero.flapIdx].liftKt;
  const cargo = Math.sqrt(1 + cargoKg / 2600) - 1;
  return Math.round((baseStallKt + flap) * (1 + cargo) * Math.sqrt(Math.max(1, gLoad))
    + ice * AERO.iceStallKt);
}

export function stepAeroTrimStall(aero, plane, input, dt) {
  if (input.trimUp) aero.trimDeg = Math.min(AERO.trimRangeDeg, aero.trimDeg + AERO.trimRateDegSec * dt);
  if (input.trimDown) aero.trimDeg = Math.max(-AERO.trimRangeDeg, aero.trimDeg - AERO.trimRateDegSec * dt);
  if (aero.leveller && !input.roll) plane.roll += (0 - plane.roll) * Math.min(1, AERO.levellerRate * dt);
  // AOA follows pitch demand minus trim relief; slow flight drives it up.
  const speedFactor = Math.max(0, (170 - plane.speedKt) / 90);
  aero.aoaDeg = 3 + Math.abs(plane.pitch) * 14 + speedFactor * 9 - aero.trimDeg * 0.55
    - aero.flapIdx * 1.6 + (aero.gearDown ? 0.8 : 0);
  aero.buffet = aero.aoaDeg > AERO.buffetAoaDeg ? Math.min(1, (aero.aoaDeg - AERO.buffetAoaDeg) / 4) : 0;
  aero.stalled = aero.aoaDeg >= AERO.stallAoaDeg || plane.speedKt < plane.stallKt;
  if (aero.stalled) { plane.pitch -= 0.55 * dt; plane.speedKt = Math.max(62, plane.speedKt - 34 * dt); }
  // Drag polar: flaps + gear bleed speed; gear overspeed bends the doors.
  const drag = FLAP_NOTCHES[aero.flapIdx].dragKt + (aero.gearDown ? AERO.gearDragKt : 0);
  plane.speedKt = Math.max(62, plane.speedKt - drag * 0.14 * dt * 10 * 0.1);
  if (aero.gearDown && plane.speedKt > AERO.gearOverspeedKt)
    aero.gearDamage = Math.min(1, aero.gearDamage + dt * 0.05);
  // Trimmed flight holds altitude hands-off; out-of-trim sinks or balloons.
  plane.vsiFpm += (aero.trimDeg * 95 - plane.vsiFpm) * Math.min(1, dt * 0.8) * (input.pitch ? 0.25 : 1);
  return aero;
}

export function cycleFlaps(aero, dir = 1) {
  aero.flapIdx = Math.max(0, Math.min(FLAP_NOTCHES.length - 1, aero.flapIdx + dir));
  return FLAP_NOTCHES[aero.flapIdx].deg;
}

export function checkAeroEnvelope() {
  const clean = newAero();
  const flapped = { ...newAero(), flapIdx: 3 };
  const sClean = stallSpeedKt(82, clean, 0, 0, 1);
  const sFlap = stallSpeedKt(82, flapped, 0, 0, 1);
  const sCargo = stallSpeedKt(82, clean, 1800, 0, 1);
  const sIce = stallSpeedKt(82, clean, 0, 1, 1);
  const sBank = stallSpeedKt(82, clean, 0, 0, 3.8);
  const plane = { pitch: 0.5, roll: 0.4, speedKt: 96, stallKt: sClean, vsiFpm: 0 };
  const aero = newAero();
  for (let i = 0; i < 120; i++) stepAeroTrimStall(aero, plane, { trimUp: true }, 1 / 60);
  return { sClean, sFlap, sCargo, sIce, sBank, trimAfter2s: +aero.trimDeg.toFixed(1),
    ok: sFlap < sClean && sCargo > sClean && sIce > sClean && sBank > sClean * 1.7 && aero.trimDeg > 4 };
}
