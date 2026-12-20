// fuel_reserve_burn.js — fuel flow, bingo reserve and refuel decisions.
// Throttle, surge, headwind and cargo mass all drain the tanks; the whip is
// cheap speed, afterburner is not. step/check: fuelFlowKgMin(),
// stepFuelBurn(), bingoMinutes(), checkFuelModel().
export const FUEL = {
  bingoPct: 18, reserveMin: 4, afterburnerMult: 1.9, surgeMult: 1.35,
  cargoPer1000Kg: 0.16, headwindPer10Kt: 0.05, deckRefuelKgSec: 26, tankerKgSec: 14,
};

export function newFuel(capacityKg, startPct = 1) {
  return { capacityKg, kg: Math.round(capacityKg * startPct), flowKgMin: 0,
    bingo: false, flameout: false, burnedKg: 0 };
}

export function fuelFlowKgMin(baseBurnKgMin, plane) {
  const throttleCurve = 0.35 + Math.pow(plane.throttle, 1.7) * 1.5;
  const burner = plane.throttle > 0.92 ? FUEL.afterburnerMult : 1;
  const surge = plane.surgeKt > 20 ? FUEL.surgeMult : 1;
  const cargo = 1 + (plane.cargoKg / 1000) * FUEL.cargoPer1000Kg;
  const wind = 1 + Math.max(0, plane.headwindKt) / 10 * FUEL.headwindPer10Kt;
  const gLoad = 1 + Math.max(0, plane.gLoad - 1) * 0.06;
  return +(baseBurnKgMin * throttleCurve * burner * surge * cargo * wind * gLoad).toFixed(2);
}

export function stepFuelBurn(fuel, baseBurnKgMin, plane, dt) {
  fuel.flowKgMin = fuelFlowKgMin(baseBurnKgMin, plane);
  const used = fuel.flowKgMin / 60 * dt;
  fuel.kg = Math.max(0, fuel.kg - used); fuel.burnedKg += used;
  fuel.bingo = fuel.kg / fuel.capacityKg * 100 <= FUEL.bingoPct;
  fuel.flameout = fuel.kg <= 0;
  if (fuel.flameout) plane.throttle = 0;
  return fuel;
}

export function fuelPct(fuel) { return Math.round(fuel.kg / fuel.capacityKg * 100); }

export function bingoMinutes(fuel) {
  if (fuel.flowKgMin <= 0) return 99;
  const usable = Math.max(0, fuel.kg - fuel.capacityKg * FUEL.bingoPct / 100);
  return usable / fuel.flowKgMin;
}

export function enduranceClock(fuel) {
  const totalSec = Math.max(0, Math.floor(bingoMinutes(fuel) * 60));
  return `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;
}

// Refuel only happens parked on deck or latched to the tanker track.
export function stepRefuel(fuel, source, dt) {
  const rate = source === 'deck' ? FUEL.deckRefuelKgSec : source === 'tanker' ? FUEL.tankerKgSec : 0;
  fuel.kg = Math.min(fuel.capacityKg, fuel.kg + rate * dt);
  fuel.bingo = fuelPct(fuel) <= FUEL.bingoPct;
  return fuel.kg;
}

export function checkFuelModel() {
  const cruise = { throttle: 0.62, surgeKt: 0, cargoKg: 0, headwindKt: 0, gLoad: 1 };
  const burner = { throttle: 1, surgeKt: 120, cargoKg: 1500, headwindKt: 30, gLoad: 3.8 };
  const fCruise = fuelFlowKgMin(21, cruise), fBurner = fuelFlowKgMin(21, burner);
  const fuel = newFuel(640, 0.44);
  for (let i = 0; i < 3600; i++) stepFuelBurn(fuel, 21, cruise, 1 / 60);
  const afterMin = Math.round(fuel.kg);
  const clock = enduranceClock(fuel);
  stepRefuel(fuel, 'deck', 10);
  return { fCruise, fBurner, startKg: 282, after60sKg: afterMin, clock,
    afterRefuelKg: Math.round(fuel.kg),
    ok: fBurner > fCruise * 3 && afterMin < 282 && fuel.kg > afterMin };
}
