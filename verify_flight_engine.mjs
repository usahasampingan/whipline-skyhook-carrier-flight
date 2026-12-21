// verify_flight_engine.mjs — headless verification of the Saltwind Lantern
// Run v3 flight engine. Deterministic (fixed seed): byte-identical JSON.
// Solver checks: 24/24 sorties reachable with fuel-bingo + landing feasible,
// 8/8 weather deltas, 8 aircraft x 40 upgrades monotonic, 8 rivals + 14 ATC
// tracks NaN-free, 16/16 contracts gold-able, 12-shift dispatch season
// (front wind swing, hazard pay, reputation unlocks, league movement),
// 12-lantern chain (full route inside bingo fuel, corridor shear cut, front
// snuffing, ADF homing geometry, in-order lighting), per-system deltas.
import { AIRCRAFT, UPGRADE_COUNT, checkUpgradeMonotonic, fleetStats } from './game/src/aircraft_fleet_8.js';
import { SORTIES, checkSortieReachable } from './game/src/sorties_biomes_24.js';
import { WEATHER_CELLS, checkWeatherDeltas } from './game/src/weather_cells_8.js';
import { RIVAL_PILOTS, checkRivalField } from './game/src/rival_pilots_ai_8.js';
import { MODES, CONTRACTS, checkContractsCompletable } from './game/src/contracts_modes_16x5.js';
import { checkTetherPhysics } from './game/src/flight_physics_tether.js';
import { checkAeroEnvelope } from './game/src/aero_trim_stall.js';
import { checkFuelModel, fuelFlowKgMin } from './game/src/fuel_reserve_burn.js';
import { checkDamageModel } from './game/src/damage_failure_model.js';
import { checkTrafficField } from './game/src/atc_traffic_corridors.js';
import { checkCargoPendulum } from './game/src/cargo_pendulum_mass.js';
import { checkApproachModel } from './game/src/approach_landing_physics.js';
import { DISPATCH_SHIFTS, checkDispatchSeason } from './game/src/harbour_dispatch_season_12.js';
import { LANTERN_COUNT, checkLanternChain } from './game/src/lantern_chain_navigation.js';

function mulberry32(seed) { let a = seed >>> 0; return () => {
  a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Fuel-bingo feasibility: cruise burn over par time + 18% bingo reserve must
// fit inside the sortie fuel budget for at least one fleet aircraft, and a
// deck sortie must have a wire-capable aircraft at approach speed.
function sortieFeasibility() {
  let fuelOk = 0, landingOk = 0, deckSorties = 0;
  for (const s of SORTIES) {
    const feasible = AIRCRAFT.some((a) => {
      const flow = fuelFlowKgMin(a.burnKgMin, { throttle: 0.66, surgeKt: 0,
        cargoKg: 600, headwindKt: s.windKt * 0.5, gLoad: 1.4 });
      const needKg = flow / 60 * s.parSec * 1.18; // + bingo reserve margin
      return needKg <= s.fuelKg && s.fuelKg <= a.fuelKg * 1.35;
    });
    if (feasible) fuelOk++;
    if (s.deck) { deckSorties++;
      if (AIRCRAFT.some(a => fleetStats(AIRCRAFT.indexOf(a), [1, 1, 1, 1, 1]).wireKt >= 110)) landingOk++;
    }
  }
  return { fuelOk, landingOk, deckSorties, total: SORTIES.length };
}

const reachable = checkSortieReachable((i) => mulberry32(7000 + i * 37));
const feasibility = sortieFeasibility();
const weather = checkWeatherDeltas();
const upgrades = checkUpgradeMonotonic();
const rivals = checkRivalField(mulberry32(4242));
const traffic = checkTrafficField(mulberry32(9911));
const contracts = checkContractsCompletable();
const dispatch = checkDispatchSeason();
const lanterns = checkLanternChain();
const systems = {
  tether: checkTetherPhysics(), aero: checkAeroEnvelope(), fuel: checkFuelModel(),
  damage: checkDamageModel(), cargo: checkCargoPendulum(), approach: checkApproachModel(),
};
const counts = { aircraft: AIRCRAFT.length, upgrades: UPGRADE_COUNT,
  sorties: SORTIES.length, weatherCells: WEATHER_CELLS.length,
  rivals: RIVAL_PILOTS.length, trafficTracks: traffic.tracks,
  modes: MODES.length, contracts: CONTRACTS.length, dispatchShifts: DISPATCH_SHIFTS.length,
  lanterns: LANTERN_COUNT };
const checks = {
  countsExact: counts.aircraft === 8 && counts.upgrades === 40 && counts.sorties === 24
    && counts.weatherCells === 8 && counts.rivals === 8 && counts.trafficTracks === 14
    && counts.modes === 5 && counts.contracts === 16 && counts.dispatchShifts === 12
    && counts.lanterns === 12,
  sortiesReachable: reachable.ok === 24,
  fuelBingoFeasible: feasibility.fuelOk === 24,
  landingFeasible: feasibility.landingOk === feasibility.deckSorties,
  weatherDeltasDistinct: weather.distinct === 8,
  upgradesMonotonic: upgrades.ok && upgrades.checked === 120,
  rivalsClean: rivals.nan === 0 && rivals.whips > 0,
  trafficClean: traffic.nan === 0,
  contractsGoldable: contracts.gold === 16,
  tetherDelta: systems.tether.ok, aeroDelta: systems.aero.ok, fuelDelta: systems.fuel.ok,
  damageDelta: systems.damage.ok, cargoDelta: systems.cargo.ok, approachDelta: systems.approach.ok,
  dispatchFrontSwing: dispatch.frontWindSwingKt >= 9 && dispatch.hazardPayMult > dispatch.clearPayMult,
  dispatchUnlocks: dispatch.unlockedFinal === 12 && dispatch.unlockedAtStart < 12,
  dispatchLeague: dispatch.leagueSize === 9 && dispatch.rankMovement > 0 && dispatch.pointsFinite,
  lanternChainFullRoute: lanterns.litFinal === 12 && lanterns.aboveBingo,
  lanternCorridorShelter: lanterns.corridorTurbMult < 0.6 && lanterns.corridorShearMult < 0.55
    && lanterns.darkTurbMult === 1 && lanterns.meanShelter > 0.4,
  lanternFrontSnuffs: lanterns.frontBurnSec < lanterns.calmBurnSec * 0.55,
  lanternHomingAndOrder: Math.abs(lanterns.homingRelNorth) < 0.01
    && Math.abs(lanterns.homingRelEast + Math.PI / 2) < 0.01 && lanterns.outOfOrderLit === 0,
};
const report = { game: 'Saltwind Lantern Run v3', seed: 7000,
  counts, reachable, feasibility, weather, upgrades, rivals, traffic,
  contracts: { gold: contracts.gold, total: contracts.total }, dispatch, lanterns, systems, checks,
  allOk: Object.values(checks).every(Boolean) };
console.log(JSON.stringify(report, null, 2));
if (!report.allOk) process.exit(1);
