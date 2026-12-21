// harbour_dispatch_season_12.js — Lantern Harbour dispatch season: 12 shifts
// over the carrier roads. A weather front walks biome to biome each shift,
// bending the active sortie's wind and paying a hazard bonus; reputation
// earned from contract grades unlocks later shifts; the 8 rival pilots and
// the player trade league points every shift. step/check surface:
// newDispatchSeason(), dispatchForSortie(), stepDispatchShift(),
// simulateDispatchTo(), checkDispatchSeason().
import { BIOMES } from './sorties_biomes_24.js';
import { WEATHER_CELLS } from './weather_cells_8.js';
import { RIVAL_PILOTS } from './rival_pilots_ai_8.js';
import { MODES } from './contracts_modes_16x5.js';

export const HARBOUR_NAME = 'Lantern Harbour';
export const SHIFT_COUNT = 12;              // one dawn-to-night dispatch season
export const FRONT_WIND_KT = 14;            // extra wind when the front sits on your biome
export const FRONT_BONUS_PCT = 60;          // hazard pay bonus under the front, percent
export const REP_TIERS = [                   // reputation unlocks shifts + contracts
  { rep: 0,  name: 'Deckhand',       unlocks: 'shifts 1-4' },
  { rep: 25, name: 'Lantern Runner', unlocks: 'shifts 5-8, gold contracts' },
  { rep: 55, name: 'Harbour Ace',    unlocks: 'shifts 9-11, storm contracts' },
  { rep: 85, name: 'First Lantern',  unlocks: 'shift 12, the Night Roads final' },
];
// name, biome focus, mode, weather cell, reputation required, base reward cr
const SH = (name, biome, mode, weather, repReq, rewardCr) =>
  ({ name, biome, mode, weather, repReq, rewardCr });
export const DISPATCH_SHIFTS = [
  SH('First Lanterns',     'harbour',  'circuit',  0, 0,  500),
  SH('Ferry Rush',         'harbour',  'corridor', 6, 0,  560),
  SH('Canyon Post Run',    'canyon',   'circuit',  0, 5,  620),
  SH('Rig Relief',         'rig',      'rescue',   1, 10, 700),
  SH('Ember Line',         'wildfire', 'drop',     6, 25, 780),
  SH('Glacier Mail',       'glacier',  'corridor', 2, 32, 840),
  SH('Caldera Crossing',   'caldera',  'circuit',  7, 40, 900),
  SH('Storm Relief Watch',     'dockyard', 'rescue',   5, 48, 960),
  SH('Squall Watch',       'carrier',  'deck',     4, 55, 1050),
  SH('Icefall Beacon',     'glacier',  'rescue',   3, 63, 1120),
  SH('Storm Snatch',       'dockyard', 'deck',     5, 72, 1200),
  SH('Night Roads Final',  'carrier',  'deck',     4, 85, 1500),
];

// The front walks the 8 biomes in ring order, one biome per shift, so the
// hazard (and its pay) lands on a different sortie family every shift.
export function frontBiomeIdx(shiftIdx) {
  return ((shiftIdx % SHIFT_COUNT) * 3 + 5) % BIOMES.length;
}
export function biomeIdx(biomeId) {
  const i = BIOMES.findIndex(b => b.id === biomeId);
  return i < 0 ? 0 : i;
}
// Ring distance 0 = front overhead, 1 = neighbouring biome, 4 = opposite.
export function frontDistance(shiftIdx, biomeId) {
  const d = Math.abs(frontBiomeIdx(shiftIdx) - biomeIdx(biomeId));
  return Math.min(d, BIOMES.length - d);
}

// What the season does to one sortie: extra wind fed into the weather cell,
// turbulence/visibility pressure, and the hazard reward multiplier.
export function dispatchForSortie(shiftIdx, biomeId) {
  const shift = DISPATCH_SHIFTS[shiftIdx % SHIFT_COUNT];
  const dist = frontDistance(shiftIdx, biomeId);
  const pressure = Math.max(0, 1 - dist / 3); // 1 overhead, 0.67 next door, 0 far
  const windDeltaKt = Math.round(FRONT_WIND_KT * pressure);
  const rewardMult = +(1 + (FRONT_BONUS_PCT / 100) * pressure).toFixed(2);
  return { shiftIdx, shift, frontBiome: BIOMES[frontBiomeIdx(shiftIdx)],
    frontDistance: dist, pressure, windDeltaKt, rewardMult,
    turbulenceDelta: +(0.34 * pressure).toFixed(2),
    visibilityDeltaNm: -Math.round(7 * pressure),
    label: dist === 0 ? `FRONT OVERHEAD +${windDeltaKt} KT · PAY x${rewardMult}`
      : dist === 1 ? `FRONT NEARBY +${windDeltaKt} KT · PAY x${rewardMult}`
      : `FRONT OVER ${BIOMES[frontBiomeIdx(shiftIdx)].name.toUpperCase()}` };
}

export function repTier(rep) {
  let tier = REP_TIERS[0];
  for (const t of REP_TIERS) if (rep >= t.rep) tier = t;
  return tier;
}
export function unlockedShifts(rep) {
  return DISPATCH_SHIFTS.filter(s => rep >= s.repReq).length;
}

export function newDispatchSeason(seed = 7) {
  return { seed, shiftIdx: 0, reputation: 0, credits: 0, completed: 0,
    league: [{ name: 'YOU', hue: 46, points: 0, delta: 0, player: true },
      ...RIVAL_PILOTS.map(r => ({ name: r.name, hue: r.hue, points: 0, delta: 0, player: false }))],
    history: [] };
}
export function leagueTable(season) {
  return [...season.league].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}
export function playerRank(season) {
  return leagueTable(season).findIndex(r => r.player) + 1;
}

// Deterministic rival shift score from their whip policy: aggression and G
// appetite pay, release error and front pressure tax the sloppy pilots.
function rivalShiftPoints(rival, shiftIdx, pressure) {
  const wave = Math.sin((shiftIdx + 1) * 2.39 + rival.aggression * 17.0) * 14;
  const skill = rival.aggression * 62 + rival.gAppetite * 9 - rival.releaseErr * 260;
  const frontTax = pressure * (18 - rival.aggression * 14);
  return Math.max(18, Math.round(skill + wave - frontTax));
}

// Advance one shift. performance: { score, golds, ok } from the flown sortie.
// Reputation and credits scale with the front hazard; league points move for
// everyone, so the table genuinely reshuffles shift to shift.
export function stepDispatchShift(season, performance = {}) {
  const shift = DISPATCH_SHIFTS[season.shiftIdx % SHIFT_COUNT];
  const info = dispatchForSortie(season.shiftIdx, shift.biome);
  const ok = performance.ok !== false;
  const golds = performance.golds || 0;
  const playerPoints = ok
    ? Math.max(24, Math.round(46 + (performance.score || 0) / 55 + golds * 9 + info.pressure * 22))
    : 16;
  const repGain = ok ? Math.round(6 + golds * 3 + info.pressure * 6) : 2;
  const credits = ok ? Math.round(shift.rewardCr * info.rewardMult) : Math.round(shift.rewardCr * 0.2);
  for (const row of season.league) {
    const pts = row.player ? playerPoints
      : rivalShiftPoints(RIVAL_PILOTS.find(r => r.name === row.name), season.shiftIdx, info.pressure);
    row.points += pts; row.delta = pts;
  }
  season.reputation = Math.min(120, season.reputation + repGain);
  season.credits += credits; season.completed++;
  const record = { shiftIdx: season.shiftIdx, shift: shift.name,
    frontBiome: info.frontBiome.name, windDeltaKt: info.windDeltaKt,
    rewardMult: info.rewardMult, playerPoints, repGain, credits,
    reputation: season.reputation, playerRank: playerRank(season),
    leader: leagueTable(season)[0].name };
  season.history.push(record);
  season.shiftIdx = Math.min(SHIFT_COUNT - 1, season.shiftIdx + 1);
  return record;
}

// Replay the season deterministically to a given shift (briefing / shots):
// a competent pilot profile, so reputation, unlocks and league are mid-story.
export function simulateDispatchTo(seed, targetShift) {
  const season = newDispatchSeason(seed);
  for (let i = 0; i < targetShift; i++)
    stepDispatchShift(season, { ok: i !== 3, score: 850 + i * 260, golds: i % 2 });
  season.shiftIdx = Math.min(SHIFT_COUNT - 1, targetShift);
  return season;
}

// Measured-delta check: front wind must swing, league must reshuffle,
// reputation must unlock more shifts, hazard pay must beat clear-sky pay.
export function checkDispatchSeason() {
  const season = newDispatchSeason(7);
  const leaders = [], ranks = [];
  let windMin = 99, windMax = -99, rankMovement = 0, prevRank = playerRank(season);
  for (let i = 0; i < SHIFT_COUNT; i++) {
    const info = dispatchForSortie(i, DISPATCH_SHIFTS[i].biome);
    windMin = Math.min(windMin, info.windDeltaKt);
    windMax = Math.max(windMax, info.windDeltaKt);
    const rec = stepDispatchShift(season, { ok: i !== 4, score: 1400 + i * 460, golds: i % 3 });
    leaders.push(rec.leader); ranks.push(rec.playerRank);
    rankMovement += Math.abs(rec.playerRank - prevRank); prevRank = rec.playerRank;
  }
  const overhead = DISPATCH_SHIFTS.map((s, i) => dispatchForSortie(i, BIOMES[frontBiomeIdx(i)].id));
  const table = leagueTable(season);
  const result = { shifts: SHIFT_COUNT, completed: season.completed,
    frontWindSwingKt: windMax - windMin, frontWindMaxKt: windMax,
    hazardPayMult: Math.max(...overhead.map(o => o.rewardMult)),
    clearPayMult: dispatchForSortie(0, BIOMES[(frontBiomeIdx(0) + 4) % 8].id).rewardMult,
    reputation: season.reputation, repTier: repTier(season.reputation).name,
    unlockedAtStart: unlockedShifts(0), unlockedFinal: unlockedShifts(season.reputation),
    leagueSize: table.length, leader: table[0].name,
    distinctLeaders: new Set(leaders).size, playerRankFinal: playerRank(season),
    rankMovement, credits: season.credits,
    modesValid: DISPATCH_SHIFTS.every(s => MODES.some(m => m.id === s.mode)),
    weatherValid: DISPATCH_SHIFTS.every(s => s.weather < WEATHER_CELLS.length),
    pointsFinite: table.every(r => Number.isFinite(r.points) && r.points > 0) };
  result.ok = result.completed === 12 && result.frontWindSwingKt >= 9
    && result.hazardPayMult > result.clearPayMult && result.unlockedFinal === 12
    && result.unlockedAtStart < 12 && result.leagueSize === 9
    && result.rankMovement > 0 && result.modesValid && result.weatherValid
    && result.pointsFinite && result.playerRankFinal >= 1 && result.playerRankFinal <= 9;
  return result;
}
