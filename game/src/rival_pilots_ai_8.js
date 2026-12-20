// rival_pilots_ai_8.js — 8 rival AI pilots with distinct whip policies.
// Each rival latches pylons, banks to its own G appetite, releases on its own
// tangent timing and can be wake-stalled. step/check: spawnRivals(),
// stepRivalPilot(), checkRivalField().
export const RIVAL_PILOTS = [
  { name:'VEX',    callsign:'Vex-1',   aggression:0.92, gAppetite:5.6, releaseErr:0.05, hue:348, motto:'Full send, every pylon' },
  { name:'MIRA',   callsign:'Mira-2',  aggression:0.64, gAppetite:4.2, releaseErr:0.02, hue:196, motto:'Clean lines, cold math' },
  { name:'DUKE',   callsign:'Duke-3',  aggression:0.78, gAppetite:4.9, releaseErr:0.08, hue:38,  motto:'Heavy metal, heavy whip' },
  { name:'SABLE',  callsign:'Sable-4', aggression:0.85, gAppetite:5.2, releaseErr:0.03, hue:272, motto:'Night hunter, ILS surgeon' },
  { name:'PIP',    callsign:'Pip-5',   aggression:0.55, gAppetite:3.8, releaseErr:0.11, hue:120, motto:'Chaos gremlin, lucky streaks' },
  { name:'ORLO',   callsign:'Orlo-6',  aggression:0.7,  gAppetite:4.6, releaseErr:0.04, hue:24,  motto:'Cargo king, pendulum whisperer' },
  { name:'JUNIPER',callsign:'Jun-7',   aggression:0.6,  gAppetite:4.0, releaseErr:0.015,hue:160, motto:'Fuel miser, bingo never' },
  { name:'KRAIT',  callsign:'Krait-8', aggression:0.97, gAppetite:6.1, releaseErr:0.07, hue:0,   motto:'Wake-stall predator' },
];
export const RIVAL_COUNT = RIVAL_PILOTS.length; // 8

export function spawnRivals(rng, pylons) {
  return RIVAL_PILOTS.map((p, i) => ({
    ...p, idx: i, x: (rng() - 0.5) * 1400, y: 380 + rng() * 300, z: 600 + i * 700 + rng() * 400,
    heading: 0, speedKt: 190 + p.aggression * 70, roll: 0, state: 'cruise',
    target: pylons.length ? i % pylons.length : -1, orbit: 0, stallT: 0, score: 0,
  }));
}

// Policy step: cruise to assigned pylon, orbit-whip at gAppetite, release
// tangentially toward the next pylon; wake-stall freezes thrust for 2.4 s.
export function stepRivalPilot(r, pylons, dt, t) {
  if (r.stallT > 0) { r.stallT -= dt; r.speedKt = Math.max(96, r.speedKt - 55 * dt); r.roll = Math.sin(t * 9 + r.idx) * 0.5; }
  const p = pylons[r.target];
  if (p && r.state === 'cruise') {
    const want = Math.atan2(p.x - r.x, p.z - r.z);
    let d = want - r.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    r.heading += Math.max(-0.7, Math.min(0.7, d)) * dt * (0.8 + r.aggression);
    r.roll = Math.max(-0.9, Math.min(0.9, d * 1.4));
    if (Math.hypot(p.x - r.x, p.z - r.z) < 420) { r.state = 'whip'; r.orbit = Math.atan2(r.x - p.x, r.z - p.z); }
  } else if (p && r.state === 'whip') {
    const radius = 420, omega = (r.speedKt * 0.514) / radius;
    r.orbit += omega * dt; r.roll = Math.min(1.25, r.gAppetite / 4.6);
    r.x = p.x + Math.sin(r.orbit) * radius; r.z = p.z + Math.cos(r.orbit) * radius;
    r.heading = r.orbit + Math.PI / 2;
    r.speedKt = Math.min(430, r.speedKt + r.aggression * 46 * dt);
    if (Math.sin(r.orbit) > 0.92 - r.releaseErr) { r.state = 'cruise'; r.score += Math.round(r.speedKt / 10);
      r.target = (r.target + 1) % Math.max(1, pylons.length); }
  }
  if (r.state !== 'whip') {
    r.x += Math.sin(r.heading) * r.speedKt * 0.514 * dt;
    r.z += Math.cos(r.heading) * r.speedKt * 0.514 * dt;
  }
  r.y += Math.sin(t * 0.7 + r.idx * 1.7) * 6 * dt;
  return r;
}

export function checkRivalField(rng) {
  const pylons = Array.from({ length: 6 }, (_, i) => ({ x: (i - 3) * 800, y: 420, z: 1600 + i * 1100 }));
  const rivals = spawnRivals(rng, pylons);
  let nan = 0, whips = 0;
  for (let step = 0; step < 3600; step++) for (const r of rivals) {
    const before = r.state; stepRivalPilot(r, pylons, 1 / 60, step / 60);
    if (before !== 'whip' && r.state === 'whip') whips++;
    if (![r.x, r.y, r.z, r.speedKt].every(Number.isFinite)) nan++;
  }
  return { rivals: rivals.length, nan, whips, topScore: Math.max(...rivals.map(r => r.score)) };
}
