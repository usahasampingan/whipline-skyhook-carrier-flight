// cargo_pendulum_mass.js — slung cargo pod / water tank as a damped pendulum.
// Bank swings the load out, mass raises stall speed and shifts CG, and the
// swing vector moves the release/drop point. step/check: stepCargoPendulum(),
// dropPoint(), checkCargoPendulum().
export const CARGO = {
  cableM: 26, gravity: 9.81, damping: 0.16, maxSwingDeg: 46,
  types: [
    { id:'pod',   name:'Cargo Pod',   massKg: 850 },
    { id:'tank',  name:'Water Tank',  massKg: 1600 },
    { id:'sling', name:'Rescue Sling',massKg: 240 },
    { id:'crate', name:'Supply Crate',massKg: 620 },
  ],
};

export function newCargo(typeIdx = 0) {
  const t = CARGO.types[typeIdx % CARGO.types.length];
  return { type: t.id, name: t.name, massKg: t.massKg, attached: true,
    swingX: 0, swingZ: 0, velX: 0, velZ: 0, peakDeg: 0 };
}

// Pendulum driven by bank (lateral) and pitch/throttle changes (longitudinal).
export function stepCargoPendulum(cargo, plane, dt) {
  if (!cargo.attached) return cargo;
  const omega2 = CARGO.gravity / CARGO.cableM;
  const driveX = Math.sin(plane.roll) * 2.6 + plane.turnRate * 1.8;
  const driveZ = -plane.pitch * 2.2 - plane.accelKtSec * 0.012;
  cargo.velX += (-omega2 * cargo.swingX - CARGO.damping * cargo.velX + driveX) * dt;
  cargo.velZ += (-omega2 * cargo.swingZ - CARGO.damping * cargo.velZ + driveZ) * dt;
  cargo.swingX += cargo.velX * dt; cargo.swingZ += cargo.velZ * dt;
  const max = CARGO.maxSwingDeg * Math.PI / 180;
  const combined = Math.hypot(cargo.swingX, cargo.swingZ);
  if (combined > max) { cargo.swingX *= max / combined; cargo.swingZ *= max / combined; }
  cargo.peakDeg = Math.max(cargo.peakDeg,
    Math.hypot(cargo.swingX, cargo.swingZ) * 180 / Math.PI);
  return cargo;
}

export function cargoOffset(cargo) {
  return { x: Math.sin(cargo.swingX) * CARGO.cableM * 4,
           y: -Math.cos(Math.hypot(cargo.swingX, cargo.swingZ)) * CARGO.cableM * 3.4,
           z: Math.sin(cargo.swingZ) * CARGO.cableM * 4,
           swingDeg: +(Math.hypot(cargo.swingX, cargo.swingZ) * 180 / Math.PI).toFixed(1) };
}

// Where a released load lands: swing velocity + forward throw + wind drift.
export function dropPoint(cargo, plane, windKt = 0) {
  const fallSec = Math.sqrt(2 * Math.max(10, plane.y) / CARGO.gravity) * 2.2;
  const throwM = plane.speedKt * 0.514 * fallSec * 0.42;
  return { x: plane.x + Math.sin(plane.heading) * throwM + cargo.velX * 90 + windKt * 2.4,
           z: plane.z + Math.cos(plane.heading) * throwM + cargo.velZ * 90,
           fallSec: +fallSec.toFixed(1) };
}

export function releaseCargo(cargo, plane, windKt) {
  if (!cargo.attached) return null;
  cargo.attached = false;
  const point = dropPoint(cargo, plane, windKt);
  const mass = cargo.massKg; cargo.massKg = 0;
  return { point, massKg: mass, swingDeg: cargoOffset(cargo).swingDeg };
}

export function checkCargoPendulum() {
  const cargo = newCargo(1); // water tank 1600 kg
  const plane = { x: 0, y: 520, z: 2000, heading: 0, roll: 0.85, pitch: 0.1,
    turnRate: 0.5, accelKtSec: 6, speedKt: 210 };
  for (let i = 0; i < 300; i++) stepCargoPendulum(cargo, plane, 1 / 60);
  const swung = cargoOffset(cargo);
  const rel = releaseCargo(cargo, plane, 18);
  return { massKg: 1600, swingDeg: swung.swingDeg, peakDeg: +cargo.peakDeg.toFixed(1),
    drop: { x: Math.round(rel.point.x), z: Math.round(rel.point.z) },
    ok: swung.swingDeg > 8 && rel.point.z > plane.z && cargo.massKg === 0 };
}
