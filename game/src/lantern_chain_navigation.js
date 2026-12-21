// lantern_chain_navigation.js — Saltwind lantern chain: 12 harbour lanterns
// strung along the archipelago courier route. Light them IN ORDER with a low
// pass; a lit lantern opens a sheltered corridor (less turbulence and
// windshear on the leg it guards) and the ADF homes on the next dark one.
// The storm front snuffs lit lanterns — burn time drains faster as front
// wind rises — so relighting costs fuel and par time that could have gone
// to contracts and dispatch pay. step/check: newLanternChain(),
// stepLanternChain(), lanternHoming(), checkLanternChain().
import { fuelFlowKgMin } from './fuel_reserve_burn.js';

export const LANTERN_COUNT = 12;
export const LANTERN = {
  lightRadiusM: 300,      // low-pass trigger radius (horizontal)
  lightCeilingM: 340,     // must be at/below this height to light one
  lightMaxKt: 330,        // faster than this the slipstream blows it out
  corridorRadiusM: 560,   // sheltered corridor around lit lanterns/legs
  corridorTurbCut: 0.55,  // turbulence multiplier at full shelter: 1-0.55
  corridorShearCut: 0.62, // vertical-gust/shear multiplier at full shelter
  burnSec: 210,           // calm-air burn time once lit
  snuffWindKt: 24,        // front wind above this starts eating burn time
  snuffPerKt: 0.16,       // extra burn drain per kt above the threshold
  scorePerLantern: 250,
  creditPerLantern: 40,   // harbour pays per lantern still lit at recovery
};
const NAMES = ['Ember Quay', 'Saltwind Steps', 'Ferry Light', 'Gull Rock',
  'Lantern Shoal', 'Cinder Pier', 'Vesper Buoy', 'Tidegate', 'Amber Anchorage',
  'Stormglass Point', 'Courier Rest', 'Harbour Mouth'];

// Deterministic archipelago route: a lazy S-curve downrange, offset per
// sortie seed so each sortie's chain threads its own water.
export function newLanternChain(seed = 7) {
  const phase = (seed % 9) * 0.35;
  const lanterns = NAMES.map((name, i) => ({
    id: i, name,
    x: Math.round(Math.sin(i * 0.82 + phase) * 980),
    y: 96,                       // lantern head height over the water
    z: 700 + i * 660,
    lit: false, burnT: 0, relights: 0,
  }));
  return { lanterns, litCount: 0, totalLit: 0, snuffed: 0, nextIdx: 0 };
}

export function lanternHoming(chain, plane) {
  const target = chain.lanterns.find(l => !l.lit) || null;
  if (!target) return { target: null, rangeNm: 0, bearingRad: 0, relRad: 0 };
  const dx = target.x - plane.x, dz = target.z - plane.z;
  const bearingRad = Math.atan2(dx, dz); // 0 = north (+z), matches heading
  let relRad = bearingRad - plane.heading;
  while (relRad > Math.PI) relRad -= Math.PI * 2;
  while (relRad < -Math.PI) relRad += Math.PI * 2;
  return { target, rangeNm: +(Math.hypot(dx, dz) / 1852).toFixed(2),
    bearingRad: +bearingRad.toFixed(4), relRad: +relRad.toFixed(4) };
}

// Shelter 0..1: strongest near a lit lantern or the leg between two lit
// neighbours; fades linearly to the corridor edge.
function corridorShelter(chain, plane) {
  let best = 0;
  const segDist = (a, b) => {
    const abx = b.x - a.x, abz = b.z - a.z;
    const t = Math.max(0, Math.min(1,
      ((plane.x - a.x) * abx + (plane.z - a.z) * abz) / (abx * abx + abz * abz || 1)));
    return Math.hypot(plane.x - (a.x + abx * t), plane.z - (a.z + abz * t));
  };
  chain.lanterns.forEach((l, i) => {
    if (!l.lit) return;
    const d = Math.hypot(l.x - plane.x, l.z - plane.z);
    best = Math.max(best, 1 - d / LANTERN.corridorRadiusM);
    const next = chain.lanterns[i + 1];
    if (next && next.lit)
      best = Math.max(best, 1 - segDist(l, next) / LANTERN.corridorRadiusM);
  });
  return Math.max(0, Math.min(1, best));
}

// One physics step. env: { windKt, frontWindKt } — total wind and the
// dispatch front's share of it. Returns measured deltas the flight model
// applies plus any light/snuff event for callouts and scoring.
export function stepLanternChain(chain, plane, env, dt) {
  let event = null;
  // front snuffing: burn drains at 1x in calm air, faster under the front
  const drain = 1 + Math.max(0, (env.frontWindKt || 0) + Math.max(0, env.windKt - 30)
    - LANTERN.snuffWindKt) * LANTERN.snuffPerKt;
  for (const l of chain.lanterns) {
    if (!l.lit) continue;
    l.burnT -= dt * drain;
    if (l.burnT <= 0) {
      l.lit = false; l.burnT = 0; chain.snuffed++;
      if (!event) event = { kind: 'snuffed', lantern: l };
    }
  }
  // lighting: only the next dark lantern in sequence, low and not too fast
  const target = chain.lanterns.find(l => !l.lit) || null;
  if (target && plane.y <= LANTERN.lightCeilingM && plane.speedKt <= LANTERN.lightMaxKt
      && Math.hypot(target.x - plane.x, target.z - plane.z) <= LANTERN.lightRadiusM) {
    target.lit = true; target.burnT = LANTERN.burnSec;
    if (chain.totalLit >= target.id + 1) target.relights++;
    chain.totalLit++;
    event = { kind: 'lit', lantern: target };
  }
  chain.litCount = chain.lanterns.filter(l => l.lit).length;
  chain.nextIdx = target && !target.lit ? target.id
    : (chain.lanterns.find(l => !l.lit)?.id ?? LANTERN_COUNT);
  const shelter = corridorShelter(chain, plane);
  return {
    litCount: chain.litCount, shelter: +shelter.toFixed(3),
    turbulenceMult: +(1 - LANTERN.corridorTurbCut * shelter).toFixed(3),
    shearMult: +(1 - LANTERN.corridorShearCut * shelter).toFixed(3),
    drain: +drain.toFixed(2), event, homing: lanternHoming(chain, plane),
  };
}

export function lanternCredits(chain) {
  return chain.litCount * LANTERN.creditPerLantern;
}

// Headless proof: fly the whole chain low at courier speed and measure the
// fuel against bingo, the corridor shear cut, front snuffing vs calm burn,
// ADF homing geometry and in-order enforcement.
export function checkLanternChain() {
  // 1) full 12/12 run inside bingo fuel
  const chain = newLanternChain(7);
  const plane = { x: chain.lanterns[0].x, y: 220, z: chain.lanterns[0].z - 900,
    heading: 0, speedKt: 235, throttle: 0.62, surgeKt: 0, cargoKg: 600,
    headwindKt: 14, gLoad: 1.2 };
  let fuelKg = 560, seconds = 0, shelterSum = 0, shelterSteps = 0;
  const dt = 1 / 20;
  while (chain.litCount < LANTERN_COUNT && seconds < 600) {
    const home = lanternHoming(chain, plane);
    if (home.target) {
      plane.heading = home.bearingRad;
      plane.x += Math.sin(plane.heading) * plane.speedKt * 0.514 * dt;
      plane.z += Math.cos(plane.heading) * plane.speedKt * 0.514 * dt;
    }
    const r = stepLanternChain(chain, plane, { windKt: 18, frontWindKt: 6 }, dt);
    if (r.litCount >= 2) { shelterSum += r.shelter; shelterSteps++; }
    fuelKg -= fuelFlowKgMin(24, plane) / 60 * dt;
    seconds += dt;
  }
  const bingoKg = 560 * 0.18;
  // 2) corridor delta: same spot, chain lit vs dark
  const probe = { x: chain.lanterns[5].x, y: 220, z: chain.lanterns[5].z,
    heading: 0, speedKt: 235 };
  const litStep = stepLanternChain(chain, probe, { windKt: 18, frontWindKt: 6 }, 0);
  const dark = newLanternChain(7);
  const darkStep = stepLanternChain(dark, probe, { windKt: 18, frontWindKt: 6 }, 0);
  // 3) front snuffing: seconds for a lit lantern to die, calm vs front
  const snuffTime = (frontWindKt, windKt) => {
    const c = newLanternChain(7);
    c.lanterns[0].lit = true; c.lanterns[0].burnT = LANTERN.burnSec;
    let t = 0;
    while (c.lanterns[0].lit && t < 900) {
      stepLanternChain(c, { x: 9000, y: 900, z: -9000, heading: 0, speedKt: 200 },
        { windKt, frontWindKt }, 1);
      t += 1;
    }
    return t;
  };
  const calmBurnSec = snuffTime(0, 12), frontBurnSec = snuffTime(38, 44);
  // 4) homing geometry: due south of lantern 1, heading north -> rel ~0;
  //    heading east -> target bears 90 deg to port (rel ~ -PI/2)
  const geo = newLanternChain(7);
  const south = { x: geo.lanterns[0].x, y: 220, z: geo.lanterns[0].z - 1852, heading: 0, speedKt: 200 };
  const homeNorth = lanternHoming(geo, south);
  const homeEast = lanternHoming(geo, { ...south, heading: Math.PI / 2 });
  // 5) order enforcement: buzzing lantern 5 first lights nothing
  const order = newLanternChain(7);
  const buzz = { x: order.lanterns[5].x, y: 200, z: order.lanterns[5].z, heading: 0, speedKt: 200 };
  const orderStep = stepLanternChain(order, buzz, { windKt: 12, frontWindKt: 0 }, dt);
  return {
    lanterns: LANTERN_COUNT, litFinal: chain.litCount,
    routeSec: Math.round(seconds), fuelLeftKg: Math.round(fuelKg),
    bingoKg: Math.round(bingoKg), aboveBingo: fuelKg > bingoKg,
    meanShelter: +(shelterSum / Math.max(1, shelterSteps)).toFixed(3),
    corridorTurbMult: litStep.turbulenceMult, corridorShearMult: litStep.shearMult,
    darkTurbMult: darkStep.turbulenceMult,
    calmBurnSec, frontBurnSec,
    homingRangeNm: homeNorth.rangeNm, homingRelNorth: homeNorth.relRad,
    homingRelEast: homeEast.relRad,
    outOfOrderLit: orderStep.litCount,
    creditsFullChain: LANTERN_COUNT * LANTERN.creditPerLantern,
    ok: chain.litCount === 12 && fuelKg > bingoKg
      && litStep.turbulenceMult < 0.6 && litStep.shearMult < 0.55
      && darkStep.turbulenceMult === 1
      && frontBurnSec < calmBurnSec * 0.55
      && Math.abs(homeNorth.rangeNm - 1) < 0.02 && Math.abs(homeNorth.relRad) < 0.01
      && Math.abs(homeEast.relRad + Math.PI / 2) < 0.01
      && orderStep.litCount === 0,
  };
}
