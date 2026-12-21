// approach_landing_physics.js — carrier deck heave/pitch, ILS glideslope and
// localizer, crosswind crab, arrestor wire grading, interactive checklists.
// step/check: deckMotion(), ilsDeviation(), gradeTrap(), stepChecklist(),
// checkApproachModel().
export const DECK = {
  lengthM: 560, widthM: 150, glideslopeDeg: 3.5, wires: [1, 2, 3, 4],
  idealWire: 3, maxSinkFpm: 900, approachKt: 132,
};
export const CHECKLISTS = {
  takeoff: ['Trim +1.5 set', 'Flaps 10', 'Hook up', 'Fuel bingo briefed', 'ATC squawk 1200'],
  landing: ['Hook down', 'Flaps 35', 'Gear down + locked', 'AOA on speed'],
};
export const CHECKLIST_KEYS = ['1', '2', '3', '4', '5'];

// The deck is a moving target: heave and pitch follow the sea state.
export function deckMotion(t, seaState) {
  return { heaveM: Math.sin(t * 0.55) * seaState * 1.9,
           pitchDeg: Math.sin(t * 0.55 + 0.8) * seaState * 1.15,
           rollDeg: Math.sin(t * 0.42 + 2.1) * seaState * 0.8 };
}

// ILS deviation in dots: localizer from lateral offset, glideslope from
// height against the 3.5-degree ramp to the moving touchdown point.
export function ilsDeviation(plane, deck, t, seaState) {
  const m = deckMotion(t, seaState);
  const dx = plane.x - deck.x, dz = deck.z - plane.z;
  const rangeM = Math.max(1, Math.hypot(dx, dz));
  const idealAlt = 26 + m.heaveM + Math.tan(DECK.glideslopeDeg * Math.PI / 180) * rangeM;
  const locDots = Math.max(-2.5, Math.min(2.5, dx / 160));
  const gsDots = Math.max(-2.5, Math.min(2.5, (plane.y - idealAlt) / 55));
  const crabDeg = Math.round(Math.asin(Math.max(-0.4, Math.min(0.4,
    (plane.crosswindKt || 0) / Math.max(60, plane.speedKt)))) * 180 / Math.PI);
  return { locDots: +locDots.toFixed(2), gsDots: +gsDots.toFixed(2),
    rangeM: Math.round(rangeM), rangeNm: +(rangeM / 1852).toFixed(2),
    deckHeaveM: +m.heaveM.toFixed(1), deckPitchDeg: +m.pitchDeg.toFixed(1), crabDeg };
}

// Arrestor grading: wire caught, sink rate and speed against the wire cap.
export function gradeTrap(plane, deck, t, seaState, wireCapKt) {
  const ils = ilsDeviation(plane, deck, t, seaState);
  const sinkFpm = Math.abs(Math.round(plane.vsiFpm));
  const wire = Math.max(1, Math.min(4, 3 + Math.round(ils.gsDots)));
  let score = 100 - Math.abs(ils.locDots) * 16 - Math.abs(ils.gsDots) * 14
    - Math.max(0, sinkFpm - 620) / 14 - Math.max(0, plane.speedKt - wireCapKt) * 0.9;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const caught = ils.rangeM < 240 && Math.abs(ils.locDots) < 1.6 && sinkFpm < DECK.maxSinkFpm + 500;
  return { caught, wire: caught ? wire : 0, score, sinkFpm,
    grade: !caught ? 'BOLTER' : score >= 90 ? 'OK 3-WIRE' : score >= 70 ? 'FAIR' : 'ROUGH' };
}

export function newChecklist(kind) {
  return { kind, items: CHECKLISTS[kind].map(name => ({ name, done: false })) };
}
export function stepChecklist(list, keyIdx) {
  if (list.items[keyIdx]) list.items[keyIdx].done = !list.items[keyIdx].done;
  const done = list.items.filter(i => i.done).length;
  return { done, total: list.items.length, complete: done === list.items.length,
    label: `${done}/${list.items.length}` };
}
export function checklistLabel(list) {
  const done = list.items.filter(i => i.done).length;
  return `${done}/${list.items.length}`;
}

export function checkApproachModel() {
  const deck = { x: -500, y: 26, z: 6800, heading: 0.12 };
  const onSpeed = { x: -500, y: 26 + Math.tan(3.5 * Math.PI / 180) * 1400, z: 5400,
    speedKt: 132, vsiFpm: -640, crosswindKt: 14 };
  const ils = ilsDeviation(onSpeed, deck, 2.0, 1.4);
  const trapPlane = { ...onSpeed, y: 40, z: 6680, vsiFpm: -680 };
  const trap = gradeTrap(trapPlane, deck, 2.0, 1.4, 118);
  const rough = gradeTrap({ ...trapPlane, x: -260, vsiFpm: -1250, speedKt: 168 }, deck, 2.0, 2.8, 118);
  const list = newChecklist('takeoff');
  for (let i = 0; i < 5; i++) stepChecklist(list, i);
  // Sample at heave peak and trough (period 2*pi/0.55 s) for the full range.
  const heaveRange = Math.abs(deckMotion(2.86, 2.8).heaveM - deckMotion(8.57, 2.8).heaveM);
  return { ils, trap, rough, checklist: checklistLabel(list), heaveRangeM: +heaveRange.toFixed(1),
    ok: Math.abs(ils.gsDots) < 1.2 && trap.caught && trap.score > rough.score
      && checklistLabel(list) === '5/5' && heaveRange > 1 };
}
