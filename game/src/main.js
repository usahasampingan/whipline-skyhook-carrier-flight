// main.js — Saltwind Lantern Run v3, storm-season skyhook courier. Game
// state, fixed-step simulation wiring every subsystem (tether, aero, fuel,
// damage, ATC, cargo, deck/ILS, weather, rivals, the 12-shift harbour
// dispatch season, the 12-lantern chain whose lit legs shelter the courier
// corridor while the front snuffs them), 5 modes, menu/briefing/debrief,
// deterministic seed and scripted screenshot scenes (?shot=cover|carrier|
// rescue|briefing). Rendering: world_terrain_weather_3d + cockpit HUD.
import { AIRCRAFT, fleetStats } from './aircraft_fleet_8.js';
import { SORTIES, BIOMES, sortieField } from './sorties_biomes_24.js';
import { WEATHER_CELLS, weatherAt, stepWeatherCell } from './weather_cells_8.js';
import { spawnRivals, stepRivalPilot } from './rival_pilots_ai_8.js';
import { MODES, contractProgress } from './contracts_modes_16x5.js';
import { newDispatchSeason, simulateDispatchTo, dispatchForSortie,
  stepDispatchShift, unlockedShifts, DISPATCH_SHIFTS } from './harbour_dispatch_season_12.js';
import { newTether, tryLatch, stepTetherWhip, releaseSurge, stepSurgeDecay, wakeRingStall } from './flight_physics_tether.js';
import { newAero, stallSpeedKt, stepAeroTrimStall, cycleFlaps } from './aero_trim_stall.js';
import { newFuel, stepFuelBurn, fuelPct, stepRefuel } from './fuel_reserve_burn.js';
import { newDamage, applyOverG, applyTouchdown, applyLightning, applyWakeHit, stepDamageEffects, stepDeckRepair } from './damage_failure_model.js';
import { spawnTraffic, stepTrafficCorridors, adfBearing, atcTicker } from './atc_traffic_corridors.js';
import { newCargo, stepCargoPendulum, releaseCargo } from './cargo_pendulum_mass.js';
import { newChecklist, stepChecklist, checklistLabel, ilsDeviation, gradeTrap } from './approach_landing_physics.js';
import { newLanternChain, stepLanternChain, lanternCredits, LANTERN }
  from './lantern_chain_navigation.js';
import { makeCamera, drawWorld } from './world_terrain_weather_3d.js';
import { drawHud, drawMenu, drawBriefing, drawDebrief } from './cockpit_avionics_hud.js';
import { createInput, pollFlightInput, consumePress } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedBase = Number(params.get('seed') || 7);
function mulberry32(seed) { let a = seed >>> 0; return () => {
  a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const input = createInput(canvas);
const audio = createAudio();
const state = {
  screen: 'menu', t: 0, modeIdx: 0, aircraftIdx: 0, sortieIdx: 1, weatherIdx: 0, lightIdx: 1,
  tiers: [1, 1, 1, 1, 1], upgradeSel: 0, contractIdx: 0, paused: false, frozen: false,
  showChecklist: true, callout: '', warning: '', msg: '', score: 0, heroSize: 300,
  dispatch: newDispatchSeason(seedBase), dispatchInfo: null, dispatchRecord: null,
  lanterns: newLanternChain(seedBase), lanternInfo: null,
  camDist: 108, camHeight: 24, camHeadingOff: -0.3, sortieTime: 0, cargoReloadT: 0,
  stats: { whips: 0, surgeKt: 0, wakeStalls: 0, rescues: 0, slingScore: 0, traps: 0, lanterns: 0,
    drops: 0, dropScore: 0, swingDegMax: 40, gates: 0, nearMiss: 0, checklists: 0,
    wireGrade: 0, fuelLeftPct: 0, trimScore: 0, stormSorties: 0 },
};
Object.defineProperty(state, 'mode', { get: () => MODES[state.modeIdx].id });
Object.defineProperty(state, 'sortie', { get: () => SORTIES[state.sortieIdx] });
Object.defineProperty(state, 'aircraft', { get: () => fleetStats(state.aircraftIdx, state.tiers) });
Object.defineProperty(state, 'biome', { get: () => BIOMES.find(b => b.id === state.sortie.biome) });

function refreshDispatch() {
  state.dispatchInfo = dispatchForSortie(state.dispatch.shiftIdx, state.sortie.biome);
  return state.dispatchInfo;
}
function selectShift(idx) {
  const shift = DISPATCH_SHIFTS[idx % DISPATCH_SHIFTS.length];
  state.dispatch.shiftIdx = idx % DISPATCH_SHIFTS.length;
  const found = SORTIES.findIndex(s => s.biome === shift.biome && s.mode === shift.mode);
  if (found >= 0) state.sortieIdx = found;
  state.modeIdx = Math.max(0, MODES.findIndex(m => m.id === shift.mode));
  state.weatherIdx = shift.weather;
  refreshDispatch();
}

function objectiveText() {
  const m = MODES[state.modeIdx], s = state.stats;
  const done = { whips: s.whips, rescue: s.rescues, drops: s.drops, gates: s.gates, traps: s.traps }[m.objective] || 0;
  const verb = { circuit:'latch · whip · release', rescue:'beacon · sling · trap',
    drop:'swing · drop on flare', corridor:'thread gates, dodge traffic',
    deck:'fly ILS · catch 3-wire' }[m.id];
  return `${m.name}: ${done}/${m.target} — ${verb}`;
}

function startSortie(startFuelPct = 0.82) {
  const rng = mulberry32(seedBase * 1000 + state.sortieIdx * 37 + state.modeIdx);
  const a = state.aircraft;
  state.field = sortieField(state.sortieIdx, rng);
  if (state.mode === 'rescue' && !state.field.beacon) state.field.beacon = { x: 700, y: 40, z: 5200 };
  if ((state.mode === 'deck' || state.mode === 'rescue') && !state.field.deck)
    state.field.deck = { x: -500, y: 26, z: 6800, heading: 0.12 };
  if (state.mode === 'drop' && !state.field.drop) state.field.drop = { x: 300, y: 0, z: 4600, r: 220 };
  if (state.mode === 'circuit' && state.field.pylons.length < 4)
    for (let i = state.field.pylons.length; i < 5; i++)
      state.field.pylons.push({ x: (i - 2) * 800, y: 380 + i * 40, z: 1500 + i * 1200, kind: ['lattice', 'crane', 'balloon'][i % 3], id: i });
  state.plane = { x: 0, y: 430, z: -200, heading: 0.06, pitch: 0.02, roll: 0,
    speedKt: 218, maxKt: a.maxKt, throttle: 0.66, vsiFpm: 0, altFt: 4214, stallKt: a.stallKt,
    gLoad: 1, surgeKt: 0, cargoKg: 0, headwindKt: 0, crosswindKt: 0, turnRate: 0,
    accelKtSec: 0, ice: 0, t: 0, baseWinchG: a.winchG, baseAdfNm: a.adfNm };
  state.tether = newTether(); state.aero = newAero();
  state.lanterns = newLanternChain(seedBase + state.sortieIdx);
  state.lanternInfo = null;
  state.aero.trimDeg = 1.5; state.aero.flapIdx = 1;
  state.fuel = newFuel(a.fuelKg, startFuelPct);
  state.dmg = newDamage(a.hull);
  const cargoType = state.mode === 'drop' ? 1 : state.mode === 'rescue' ? 2 : 0;
  state.cargo = newCargo(cargoType);
  state.plane.cargoKg = state.cargo.massKg;
  state.traffic = spawnTraffic(rng);
  state.rivals = spawnRivals(rng, state.field.pylons);
  state.checklistTakeoff = newChecklist('takeoff');
  state.checklistLanding = newChecklist('landing');
  state.activeChecklist = state.mode === 'deck' ? state.checklistLanding : state.checklistTakeoff;
  state.wx = weatherAt(state.weatherIdx, 0, 0);
  state.adf = null; state.ils = null; state.nearestTraffic = null; state.nearestNm = 9.9;
  state.atcLine = 'ATC: Saltwind cleared skyhook block FL040-FL080, lantern chain dark';
  state.callout = ''; state.warning = ''; state.msg = 'Low pass lights the next lantern · Space near a pylon to latch';
  state.score = 0; state.sortieTime = 0; state.paused = false; state.rescued = false;
  state.objectiveText = objectiveText();
  state.dispatchAdvanced = false; state.dispatchRecord = null;
  refreshDispatch();
  state.screen = 'fly';
}

function finishSortie(ok, title, line) {
  state.resultOk = ok; state.resultTitle = title; state.resultLine = line;
  if (!state.dispatchAdvanced) {
    state.dispatchAdvanced = true;
    const golds = contractProgress(state.stats).filter(c => c.grade === 'gold').length;
    const rec = stepDispatchShift(state.dispatch, { ok, score: state.score, golds });
    state.dispatchRecord = rec;
    const lampCr = lanternCredits(state.lanterns);
    state.resultLine += ` · shift ${rec.shiftIdx + 1} paid ${rec.credits + lampCr} cr`
      + ` (lanterns ${state.lanterns.litCount}/12 = ${lampCr} cr), rep ${rec.reputation}, league #${rec.playerRank}`;
    refreshDispatch();
  }
  state.stats.fuelLeftPct = fuelPct(state.fuel);
  state.stats.swingDegMax = Math.min(state.stats.swingDegMax, Math.round(state.cargo.peakDeg) || 40);
  state.screen = 'debrief';
}

function checkObjective() {
  const m = MODES[state.modeIdx], s = state.stats;
  const done = { whips: s.whips, rescue: s.rescues, drops: s.drops, gates: s.gates, traps: s.traps }[m.objective] || 0;
  state.objectiveText = objectiveText();
  if (done >= m.target && state.screen === 'fly')
    finishSortie(true, 'SORTIE COMPLETE',
      `${state.sortie.name} in ${Math.round(state.sortieTime)}s · score ${state.score} · fuel ${fuelPct(state.fuel)}% left`);
}

function stepSim(dt) {
  const p = state.plane, a = state.aircraft;
  state.t += dt; p.t += dt; state.sortieTime += dt;
  const inp = pollFlightInput(input);
  if (inp.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (inp.throttleDown) p.throttle = Math.max(0.08, p.throttle - dt * 0.55);
  const effects = stepDamageEffects(state.dmg, p);
  p.roll += ((inp.roll * 1.05) - p.roll) * Math.min(1, dt * 4.2);
  p.pitch += ((inp.pitch * 0.42) - p.pitch) * Math.min(1, dt * 3.4);
  if (!state.tether.latched) {
    p.turnRate = Math.sin(p.roll) * 0.62;
    p.heading += p.turnRate * dt * (200 / Math.max(110, p.speedKt));
  }
  // weather forcing
  state.wx = weatherAt(state.weatherIdx, p.z, state.t);
  if (state.dispatchInfo) { // dispatch front: wind, turbulence, visibility
    state.wx.windKt += state.dispatchInfo.windDeltaKt;
    state.wx.turbulence = Math.min(1, state.wx.turbulence + state.dispatchInfo.turbulenceDelta);
    state.wx.visibilityNm = Math.max(2, state.wx.visibilityNm + state.dispatchInfo.visibilityDeltaNm);
  }
  // lantern chain: lit legs shelter the corridor (turbulence + shear cut),
  // the front snuffs lit lanterns, ADF homes on the next dark one
  const lamp = stepLanternChain(state.lanterns, p,
    { windKt: state.wx.windKt,
      frontWindKt: state.dispatchInfo ? state.dispatchInfo.windDeltaKt + 14 : 0 }, dt);
  state.lanternInfo = lamp;
  state.stats.lanterns = Math.max(state.stats.lanterns, lamp.litCount);
  state.wx.turbulence *= lamp.turbulenceMult;
  if (lamp.event && lamp.event.kind === 'lit') {
    state.score += LANTERN.scorePerLantern;
    state.callout = `LANTERN ${lamp.litCount}/12 LIT · ${lamp.event.lantern.name.toUpperCase()}`;
    state.calloutT = 2.4; audio.playCue('ring');
    state.msg = lamp.litCount >= 12 ? 'Chain complete — corridor lit end to end'
      : `Next lantern ${lamp.homing.rangeNm.toFixed(1)} NM — low pass to light it`;
  } else if (lamp.event && lamp.event.kind === 'snuffed') {
    state.msg = `Front snuffed ${lamp.event.lantern.name} — relight it or fly the shear`;
    audio.playCue('warn');
  }
  const wxd = stepWeatherCell(state.wx, p, dt);
  wxd.vertGustKt *= lamp.shearMult; // corridor shelter cuts windshear too
  p.headwindKt = wxd.headwindKt; p.crosswindKt = wxd.crosswindKt; p.ice = wxd.icing;
  if (wxd.lightningHit && Math.random() < 0.3) { applyLightning(state.dmg); audio.playCue('warn'); }
  // speed / altitude
  const prevSpeed = p.speedKt;
  const target = (104 + p.throttle * effects.powerCap * (a.maxKt - 104)) - wxd.headwindKt * 0.4 - wxd.rainDragKt;
  p.speedKt += (target - p.speedKt) * dt * 0.32 - p.pitch * 26 * dt;
  p.accelKtSec = (p.speedKt - prevSpeed) / Math.max(dt, 0.001);
  stepSurgeDecay(state.tether, p, dt);
  p.surgeKt = state.tether.surgeKt;
  p.stallKt = stallSpeedKt(a.stallKt, state.aero, state.cargo.attached ? state.cargo.massKg : 0, p.ice, state.tether.gLoad);
  stepAeroTrimStall(state.aero, p, { ...inp, roll: inp.roll !== 0 }, dt);
  p.vsiFpm = p.pitch * 2700 + state.aero.trimDeg * 80 + wxd.vertGustKt * 34
    + state.wx.thermalKt * 22 - (state.aero.stalled ? 1500 : 0);
  if (!state.tether.latched) {
    p.x += Math.sin(p.heading) * p.speedKt * 0.514 * dt;
    p.z += Math.cos(p.heading) * p.speedKt * 0.514 * dt;
    p.y = Math.max(26, Math.min(1150, p.y + p.vsiFpm / 196.85 * dt));
  } else {
    stepTetherWhip(state.tether, p, dt, effects.winchCapG);
    p.y += Math.sin(state.t * 1.3) * 3 * dt;
  }
  p.altFt = Math.round(p.y * 9.8);
  p.gLoad = state.tether.gLoad;
  if (p.z > 10400) p.z = -700; if (p.z < -1100) p.z = 9800;
  p.x = Math.max(-3400, Math.min(3400, p.x));
  // systems
  stepFuelBurn(state.fuel, a.burnKgMin, p, dt);
  applyOverG(state.dmg, state.tether.gLoad, dt);
  stepCargoPendulum(state.cargo, p, dt);
  if (state.cargoReloadT > 0) { state.cargoReloadT -= dt;
    if (state.cargoReloadT <= 0) { state.cargo = newCargo(state.mode === 'drop' ? 1 : 0);
      p.cargoKg = state.cargo.massKg; state.msg = 'Cargo pod reloaded'; } }
  const traf = stepTrafficCorridors(state.traffic, p, dt);
  state.nearestTraffic = traf.nearest; state.nearestNm = traf.nearestNm;
  if (traf.collision && !state.collisionCooldown) {
    applyWakeHit(state.dmg); state.stats.nearMiss++; state.collisionCooldown = 4;
    state.msg = `Wake strike from ${traf.collision.id} — aileron drift`; audio.playCue('warn');
  }
  if (state.collisionCooldown) state.collisionCooldown -= dt;
  for (const r of state.rivals) stepRivalPilot(r, state.field.pylons, dt, state.t);
  state.adf = adfBearing(p, state.field.beacon, effects.adfRangeNm);
  state.ils = state.field.deck && (state.mode === 'deck' || state.mode === 'rescue')
    ? ilsDeviation(p, state.field.deck, state.t, state.wx.seaState) : null;
  state.atcLine = atcTicker(state.traffic, p, state.t);
  state.warning = state.fuel.bingo ? 'BINGO FUEL — RECOVER NOW'
    : state.dmg.warnings[state.dmg.warnings.length - 1] || '';
  // rings / gates
  for (const ring of state.field.rings) {
    if (!ring.done && Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z) < 150) {
      ring.done = true; state.stats.gates++; state.score += 300;
      state.callout = `GATE ${state.stats.gates} CLEAR`; state.calloutT = 2; audio.playCue('ring');
    }
  }
  // rescue pickup
  if (state.field.beacon && !state.rescued &&
      Math.hypot(state.field.beacon.x - p.x, state.field.beacon.z - p.z) < 300 && p.y < 320) {
    state.rescued = true; state.stats.slingScore = Math.max(state.stats.slingScore,
      Math.round(100 - Math.abs(p.speedKt - 130) * 0.4));
    state.callout = 'SURVIVOR ON THE SLING'; state.calloutT = 2.6; audio.playCue('blip');
    state.msg = 'Fly the ILS and trap aboard the carrier';
  }
  // carrier trap
  if (state.field.deck) {
    const d = state.field.deck;
    if (Math.hypot(d.x - p.x, d.z - p.z) < 230 && p.y < 130) {
      const trap = gradeTrap(p, d, state.t, state.wx.seaState, a.wireKt);
      if (trap.caught) {
        applyTouchdown(state.dmg, trap.sinkFpm, p.speedKt, a.wireKt);
        state.stats.traps++; state.stats.wireGrade = Math.max(state.stats.wireGrade, trap.score);
        if (state.rescued) state.stats.rescues++;
        state.score += trap.score * 12;
        state.callout = `${trap.grade} · ${trap.score}`; state.calloutT = 3;
        audio.playCue('trap');
        stepRefuel(state.fuel, 'deck', 6); stepDeckRepair(state.dmg, 6);
        p.y = 430; p.z = d.z - 2600; p.x = d.x; p.speedKt = 190; p.heading = 0.05;
        state.msg = 'Trapped, refuelled and repaired — go again or Esc';
      }
    }
  }
  if (state.fuel.flameout && p.y <= 40)
    finishSortie(false, 'FLAMEOUT', 'Tanks dry short of the deck — bingo discipline saves sorties.');
  if (state.dmg.hull <= 0)
    finishSortie(false, 'AIRFRAME LOST', 'Hull stress won this one. Whip gentler, trap softer.');
  if (state.calloutT > 0) { state.calloutT -= dt; if (state.calloutT <= 0) state.callout = ''; }
  audio.setEngine(p.throttle, p.speedKt, state.aero.buffet);
  checkObjective();
}

function handleFlyKeys() {
  if (consumePress(input, 'Space')) {
    audio.unlock();
    if (state.tether.latched) {
      const bonus = releaseSurge(state.tether, state.plane);
      state.stats.whips++; state.stats.surgeKt = Math.max(state.stats.surgeKt, Math.round(state.plane.speedKt));
      state.score += Math.round(bonus * 4 * (state.dispatchInfo ? state.dispatchInfo.rewardMult : 1));
      const stalled = wakeRingStall(state.plane, [...state.rivals, ...state.traffic]);
      state.stats.wakeStalls += stalled.length;
      state.callout = `${state.tether.peakG.toFixed(1)}G WHIP • +${bonus} KT`;
      state.calloutT = 2.4; audio.playCue('release');
    } else if (tryLatch(state.tether, state.plane, state.field.pylons)) {
      state.callout = 'SKYHOOK LATCHED'; state.calloutT = 1.6; audio.playCue('latch');
    } else { state.msg = 'No pylon in latch range — close to a tower'; }
  }
  if (consumePress(input, 'KeyX') && state.cargo.attached) {
    const rel = releaseCargo(state.cargo, state.plane, state.wx.windKt);
    state.plane.cargoKg = 0; state.cargoReloadT = 7; audio.playCue('drop');
    if (state.field.drop) {
      const d = Math.hypot(rel.point.x - state.field.drop.x, rel.point.z - state.field.drop.z);
      const score = Math.max(0, Math.round(100 - d / 9));
      state.stats.dropScore = Math.max(state.stats.dropScore, score);
      if (d < state.field.drop.r + 260) { state.stats.drops++; state.score += score * 8;
        state.callout = `DROP ON TARGET · ${score}`; }
      else state.callout = `DROP ${Math.round(d)} M LONG`;
      state.calloutT = 2.4;
    } else { state.callout = 'CARGO AWAY'; state.calloutT = 1.6; }
  }
  if (consumePress(input, 'KeyB')) { cycleFlaps(state.aero, 1); audio.playCue('blip'); }
  if (consumePress(input, 'KeyV')) { cycleFlaps(state.aero, -1); audio.playCue('blip'); }
  if (consumePress(input, 'KeyG')) { state.aero.gearDown = !state.aero.gearDown; audio.playCue('blip'); }
  if (consumePress(input, 'KeyL')) { state.aero.leveller = !state.aero.leveller;
    state.msg = `Wing-leveller ${state.aero.leveller ? 'ON' : 'OFF'}`; }
  if (consumePress(input, 'KeyC')) state.showChecklist = !state.showChecklist;
  if (consumePress(input, 'KeyF')) { // swap checklist page
    state.activeChecklist = state.activeChecklist === state.checklistTakeoff
      ? state.checklistLanding : state.checklistTakeoff; state.showChecklist = true;
  }
  for (let i = 0; i < 5; i++) if (consumePress(input, `Digit${i + 1}`)) {
    const r = stepChecklist(state.activeChecklist, i);
    audio.playCue('blip');
    if (r.complete) { state.stats.checklists++; state.stats.trimScore = Math.max(state.stats.trimScore, 88);
      state.callout = `CHECKLIST ${r.label} COMPLETE`; state.calloutT = 2; }
  }
  if (consumePress(input, 'KeyP')) state.paused = !state.paused;
  if (consumePress(input, 'KeyM')) state.msg = audio.toggleMute() ? 'Muted' : 'Sound on';
  if (consumePress(input, 'Escape')) state.screen = 'menu';
}

function handleMenuKeys() {
  if (consumePress(input, 'ArrowDown') || consumePress(input, 'KeyS'))
    state.modeIdx = (state.modeIdx + 1) % MODES.length;
  if (consumePress(input, 'ArrowUp') || consumePress(input, 'KeyW'))
    state.modeIdx = (state.modeIdx + MODES.length - 1) % MODES.length;
  if (consumePress(input, 'ArrowRight')) state.aircraftIdx = (state.aircraftIdx + 1) % AIRCRAFT.length;
  if (consumePress(input, 'ArrowLeft')) state.aircraftIdx = (state.aircraftIdx + AIRCRAFT.length - 1) % AIRCRAFT.length;
  if (consumePress(input, 'Tab')) { state.sortieIdx = (state.sortieIdx + 1) % SORTIES.length; refreshDispatch(); }
  if (consumePress(input, 'KeyQ')) state.weatherIdx = (state.weatherIdx + 1) % WEATHER_CELLS.length;
  if (consumePress(input, 'KeyE')) state.lightIdx = (state.lightIdx + 1) % 3;
  if (consumePress(input, 'Enter') || consumePress(input, 'KeyH')) state.screen = 'brief';
  if (input.mouse.clicked) {
    const { x, y } = input.mouse.clicked; input.mouse.clicked = null;
    MODES.forEach((m, i) => { if (x > 64 && x < 592 && y > 238 + i * 44 && y < 278 + i * 44) {
      state.modeIdx = i; state.screen = 'brief'; } });
  }
}
function handleBriefKeys() {
  if (consumePress(input, 'Tab')) { state.sortieIdx = (state.sortieIdx + 1) % SORTIES.length; refreshDispatch(); }
  if (consumePress(input, 'KeyQ')) state.weatherIdx = (state.weatherIdx + 1) % WEATHER_CELLS.length;
  if (consumePress(input, 'KeyE')) state.lightIdx = (state.lightIdx + 1) % 3;
  if (consumePress(input, 'ArrowRight')) state.aircraftIdx = (state.aircraftIdx + 1) % AIRCRAFT.length;
  if (consumePress(input, 'ArrowLeft')) state.aircraftIdx = (state.aircraftIdx + AIRCRAFT.length - 1) % AIRCRAFT.length;
  if (consumePress(input, 'KeyN')) // next unlocked shift only; rep gates the roster
    selectShift((state.dispatch.shiftIdx + 1) % unlockedShifts(state.dispatch.reputation));
  if (consumePress(input, 'KeyH')) state.upgradeSel = (state.upgradeSel + 1) % 5;
  if (consumePress(input, 'KeyU')) state.tiers[state.upgradeSel] = Math.min(3, state.tiers[state.upgradeSel] + 1);
  if (consumePress(input, 'Enter')) { audio.unlock(); startSortie(); }
  if (consumePress(input, 'Escape')) state.screen = 'menu';
}

// Stage the lantern chain around the hero for a screenshot: litCount lit
// behind/alongside, the next dark one pulsing ahead on the route.
function stageLanterns(litCount, along0, step, side0, curve) {
  const p = state.plane;
  const fwd = { x: Math.sin(p.heading), z: Math.cos(p.heading) };
  const right = { x: Math.cos(p.heading), z: -Math.sin(p.heading) };
  state.lanterns.lanterns.forEach((l, i) => {
    const along = along0 + i * step, side = side0 + Math.sin(i * 0.8) * curve + i * 30;
    l.x = Math.round(p.x + fwd.x * along + right.x * side);
    l.z = Math.round(p.z + fwd.z * along + right.z * side);
    l.y = 96; l.lit = i < litCount; l.burnT = l.lit ? 150 : 0;
  });
  state.lanterns.litCount = litCount; state.lanterns.totalLit = litCount;
  state.lanternInfo = stepLanternChain(state.lanterns, p,
    { windKt: 20, frontWindKt: 20 }, 0);
}

// ---- scripted screenshot scenes (deterministic, frozen) ----
function setupShot(kind) {
  state.frozen = true;
  if (kind === 'briefing') {
    state.modeIdx = 1; state.sortieIdx = 2; state.aircraftIdx = 1;
    state.weatherIdx = 4; state.lightIdx = 2; state.tiers = [2, 1, 2, 2, 3];
    state.stats = { ...state.stats, whips: 6, surgeKt: 402, traps: 2, checklists: 3 };
    state.dispatch = simulateDispatchTo(seedBase, 7); // shift 8, rep 54, league #4
    startSortie(); state.screen = 'brief'; state.t = 4.2;
    state.lanterns.lanterns.forEach((l, i) => { l.lit = i < 7; l.burnT = l.lit ? 150 : 0; });
    state.lanterns.litCount = 7; state.lanterns.totalLit = 7;
    return;
  }
  if (kind === 'cover') {
    state.modeIdx = 0; state.sortieIdx = 1; state.aircraftIdx = 0;
    state.weatherIdx = 0; state.lightIdx = 1; state.tiers = [2, 2, 1, 1, 1];
    state.dispatch = simulateDispatchTo(seedBase, 4); // front over the harbour
    startSortie(0.44);
    const p = state.plane;
    p.heading = 0.42; p.x = 0; p.y = 470; p.z = 1800; p.roll = 0.66; p.pitch = 0.06;
    p.speedKt = 386; p.throttle = 0.88; p.vsiFpm = 840; p.altFt = 3240; p.surgeKt = 195;
    const fwd = { x: Math.sin(p.heading), z: Math.cos(p.heading) };
    const right = { x: Math.cos(p.heading), z: -Math.sin(p.heading) };
    state.field.pylons[0] = { x: p.x + fwd.x * 430 + right.x * 175, y: 560,
      z: p.z + fwd.z * 430 + right.z * 175, kind: 'crane', id: 0 };
    state.field.pylons[1] = { x: p.x + fwd.x * 2100 - right.x * 700, y: 430,
      z: p.z + fwd.z * 2100 - right.z * 700, kind: 'lattice', id: 1 };
    state.field.deck = { x: p.x + fwd.x * 2050 + right.x * 130, y: 26,
      z: p.z + fwd.z * 2050 + right.z * 130, heading: 0.12 };
    state.field.beacon = { x: p.x + fwd.x * 2100, y: 40, z: p.z + fwd.z * 2100 };
    state.tether.latched = true; state.tether.pylon = state.field.pylons[0];
    state.tether.gLoad = 3.8; state.tether.peakG = 3.8; state.tether.surgeKt = 195;
    p.gLoad = 3.8;
    state.fuel.kg = Math.round(state.fuel.capacityKg * 0.44);
    state.fuel.flowKgMin = 72.3; // endurance clock reads 02:18 at 44%
    state.dmg.hull = Math.round(state.dmg.hullMax * 0.78); state.dmg.cablePct = 84;
    state.aero.trimDeg = 1.5; state.aero.flapIdx = 1; state.aero.aoaDeg = 7;
    state.cargo.swingX = 0.44; state.cargo.swingZ = 0.18;
    state.checklistTakeoff.items.forEach(i => i.done = true);
    state.activeChecklist = state.checklistTakeoff; state.showChecklist = false;
    const trf = state.traffic[3];
    trf.x = p.x + fwd.x * 1150 - right.x * 620; trf.y = 560; trf.z = p.z + fwd.z * 1150 - right.z * 620;
    trf.heading = p.heading + 0.5; trf.label = 'TRF-04 • 0.6 NM';
    state.nearestTraffic = trf; state.nearestNm = 0.6;
    // declutter: only TRF-04, the crane and one lattice tower stay in frame
    state.traffic.forEach((t, i) => { if (i !== 3) { t.z = p.z - 4200; t.label = null; } });
    state.rivals.forEach(r => { r.z = p.z - 4200; });
    state.field.rings.forEach(r => { r.z = p.z - 4200; });
    state.field.pylons.forEach((py, i) => { if (i > 1) py.z = p.z - 4200; });
    state.adf = { relRad: 0.55, rangeNm: 1.2, inRange: true, signal: 0.9 };
    state.callout = '3.8G WHIP • +195 KT';
    stageLanterns(7, -430, 335, -540, 330);
    state.objectiveText = 'Skyhook Circuit: 3/5 — latch · whip · release';
    state.atcLine = 'ATC: TRF-04 0.6 NM, Ferry Lane, 2400 FT — traffic in sight';
    state.msg = '';
    state.heroSize = 340; state.camDist = 122; state.camHeight = 17; state.camHeadingOff = -0.27;
    state.t = 6.4; p.t = 6.4;
    state.wx = { ...weatherAt(0, 0, state.t), rain: 0, lightning: 0 };
    state.hideRivalLabels = true;
    return;
  }
  if (kind === 'carrier') {
    state.modeIdx = 4; state.sortieIdx = 4; state.aircraftIdx = 2;
    state.weatherIdx = 4; state.lightIdx = 2; state.tiers = [1, 1, 2, 3, 2];
    state.dispatch = simulateDispatchTo(seedBase, 5); // front over the carrier
    startSortie(0.31);
    const p = state.plane, d = state.field.deck;
    // Behind-above approach staging: 560 m astern on the 3.5-degree ramp
    // (ILS 0.30 NM, +0.3 dot), camera high and pitched down so the deck
    // reads as a dark trapezoid narrowing to the bow — stern edge spans
    // x540-804/y452-459, bow x656-749/y345, island top (767,241), hero
    // whole at (640,545) below the stern, nose toward the deck.
    p.x = d.x + 14; p.y = 86; p.z = d.z - 640; p.heading = 0.03; p.roll = -0.12;
    p.pitch = 0.03; p.speedKt = 138; p.throttle = 0.58; p.vsiFpm = -640; p.altFt = 764;
    state.aero.gearDown = true; state.aero.flapIdx = 3; state.aero.trimDeg = 2.0; state.aero.aoaDeg = 9;
    state.dmg.hull = Math.round(state.dmg.hullMax * 0.86); state.dmg.cablePct = 91;
    state.fuel.flowKgMin = 41;
    state.checklistLanding.items.forEach(i => i.done = true);
    state.activeChecklist = state.checklistLanding; state.showChecklist = true;
    state.wx = weatherAt(4, p.z, 8.0);
    state.ils = ilsDeviation(p, d, 8.0, state.wx.seaState);
    state.adf = { relRad: 0.08, rangeNm: 0.8, inRange: true, signal: 0.95 };
    state.nearestTraffic = state.traffic[0]; state.nearestNm = 1.4;
    state.callout = 'ILS LOCK • ON GLIDESLOPE';
    state.lanterns.lanterns.forEach((l, i) => {
      l.x = Math.round(d.x - 300 + Math.sin(i * 0.8) * 60);
      l.z = Math.round(d.z - 760 + i * 185); l.y = 96;
      l.lit = i < 11; l.burnT = l.lit ? 150 : 0;
    });
    state.lanterns.litCount = 11; state.lanterns.totalLit = 11;
    state.lanternInfo = stepLanternChain(state.lanterns, p,
      { windKt: 36, frontWindKt: 28 }, 0);
    state.objectiveText = 'Night Carrier Ops: 0/1 — fly ILS · catch 3-wire';
    state.atcLine = 'ATC: deck pitching, front +14 KT, call the ball';
    state.msg = 'ARRESTOR: WIRE 3 ARMED · SINK 640 FPM';
    state.heroSize = 205; state.camDist = 160; state.camHeight = 60; state.camHeadingOff = -0.14;
    state.camPitch = -0.18;
    state.traffic.forEach(t => { t.z = p.z - 4200; t.label = null; });
    state.rivals.forEach(r => { r.z = p.z - 4200; });
    state.field.rings.forEach(r => { r.z = p.z - 4200; });
    state.hideRivalLabels = true;
    state.t = 8.0; p.t = 8.0;
    return;
  }
  if (kind === 'rescue') {
    state.modeIdx = 1; state.sortieIdx = 2; state.aircraftIdx = 1;
    state.weatherIdx = 1; state.lightIdx = 1; state.tiers = [1, 2, 2, 1, 3];
    state.dispatch = simulateDispatchTo(seedBase, 10); // front nearby, pay x1.4
    startSortie(0.38);
    const p = state.plane;
    p.heading = 0.3; p.x = 240; p.y = 390; p.z = 4300; p.roll = 0.5; p.pitch = 0.04;
    p.speedKt = 196; p.throttle = 0.72; p.vsiFpm = 320; p.altFt = 3820; p.surgeKt = 88;
    const fwd = { x: Math.sin(p.heading), z: Math.cos(p.heading) };
    const right = { x: Math.cos(p.heading), z: -Math.sin(p.heading) };
    state.field.beacon = { x: p.x + fwd.x * 470 + right.x * 150, y: 40,
      z: p.z + fwd.z * 470 + right.z * 150 };
    state.field.deck = { x: p.x + fwd.x * 3000 - right.x * 800, y: 26,
      z: p.z + fwd.z * 3000 - right.z * 800, heading: 0.12 };
    const rival = state.rivals[0];
    rival.x = p.x + fwd.x * 520 - right.x * 270; rival.y = 440;
    rival.z = p.z + fwd.z * 520 - right.z * 270; rival.roll = 0.85; rival.stallT = 2.0;
    const trf = state.traffic[5];
    trf.x = p.x + fwd.x * 1300 + right.x * 700; trf.y = 520;
    trf.z = p.z + fwd.z * 1300 + right.z * 700; trf.label = 'TRF-06 • 0.8 NM';
    state.tether.gLoad = 2.6; state.tether.surgeKt = 88; p.gLoad = 2.6;
    state.dmg.hull = Math.round(state.dmg.hullMax * 0.68); state.dmg.cablePct = 71;
    state.dmg.sub.winch = 62; state.dmg.warnings = ['WINCH FATIGUE'];
    state.fuel.flowKgMin = 58;
    state.aero.trimDeg = 1.0; state.aero.flapIdx = 1; state.aero.aoaDeg = 8;
    state.cargo.swingX = -0.38; state.cargo.swingZ = 0.22;
    state.checklistTakeoff.items.forEach(i => i.done = true);
    state.activeChecklist = state.checklistTakeoff; state.showChecklist = false;
    state.adf = { relRad: 0.3, rangeNm: 0.3, inRange: true, signal: 1 };
    state.nearestTraffic = trf; state.nearestNm = 0.8;
    state.traffic.forEach((t, i) => { if (i !== 5) { t.z = p.z - 4200; t.label = null; } });
    state.rivals.forEach((r, i) => { if (i !== 0) r.z = p.z - 4200; });
    state.field.rings.forEach(r => { r.z = p.z - 4200; });
    state.field.pylons.forEach(py => { py.z = p.z - 4200; });
    state.callout = 'BCN 0.3 NM • HULL 68%';
    state.warning = 'WINCH FATIGUE';
    stageLanterns(9, -300, 340, -420, 220);
    state.objectiveText = 'Rescue & Deck: 0/1 — home on beacon flare';
    state.atcLine = 'ATC: rescue beacon strong, VEX wake-stalled in your ring';
    state.msg = 'Survivor raft ahead — slow to 130 KT for the sling';
    state.heroSize = 330; state.camDist = 120; state.camHeight = 18; state.camHeadingOff = -0.32;
    state.t = 5.1; p.t = 5.1;
    state.wx = weatherAt(1, p.z, state.t);
  }
}

const shot = params.get('shot');
if (shot) setupShot(shot); else startSortie(), state.screen = 'menu';
window.__whipline = { state, startSortie, setupShot,
  setMode(i) { state.modeIdx = i; startSortie(); } };

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!state.frozen) {
    if (state.screen === 'menu') { state.t += dt; handleMenuKeys(); }
    else if (state.screen === 'brief') { state.t += dt; handleBriefKeys(); }
    else if (state.screen === 'debrief') {
      if (consumePress(input, 'Enter')) startSortie();
      if (consumePress(input, 'Escape')) state.screen = 'menu';
    } else if (state.screen === 'fly') {
      handleFlyKeys();
      if (!state.paused) { acc += dt; const step = 1 / 60;
        let n = 0; while (acc >= step && n < 4) { stepSim(step); acc -= step; n++; } }
    }
    input.pressed.clear();
  }
  ctx.clearRect(0, 0, 1280, 800);
  if (state.screen === 'menu') drawMenu(ctx, state);
  else if (state.screen === 'brief') drawBriefing(ctx, state);
  else {
    const cam = makeCamera(state.plane, state.camDist, state.camHeight, state.camHeadingOff, state.camPitch);
    drawWorld(ctx, state, cam);
    drawHud(ctx, state);
    if (state.screen === 'debrief') drawDebrief(ctx, state);
  }
  const status = document.getElementById('status');
  if (status) status.textContent = `${MODES[state.modeIdx].name}, ${state.sortie.name}, ` +
    `${Math.round(state.plane?.speedKt || 0)} knots, fuel ${state.fuel ? fuelPct(state.fuel) : 0} percent`;
}
requestAnimationFrame(frame);
