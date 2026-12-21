// world_terrain_weather_3d.js — deterministic Canvas2D 3D-projection renderer:
// sky/light phases, ridge terrain, sea grid, the Saltwind harbour town with
// lighthouse beam, anchored ship, islands and the storm-front wall, the
// 12-lantern chain guiding the courier route, lattice/crane/balloon pylons,
// carrier deck, rings, traffic, rivals, cargo pod, rain and wake rings.
// Sharp silhouettes by design so the cover reads at thumbnail size.
// step/check surface: makeCamera(), project3d(), drawWorld(), drawAircraft().
import { LIGHT_PHASES } from './weather_cells_8.js';
import { cargoOffset } from './cargo_pendulum_mass.js';

export const VIEW = { w: 1280, h: 800, focal: 800 };
const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function makeCamera(plane, dist = 105, height = 26, headingOff = 0, pitch = -0.045) {
  const h = plane.heading + headingOff;
  return { x: plane.x - Math.sin(h) * dist, y: plane.y + height,
    z: plane.z - Math.cos(h) * dist, heading: h, pitch };
}

export function project3d(cam, p) {
  const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const fwd = dx * sh * cp + dy * sp + dz * ch * cp;
  if (fwd < 8) return null;
  const right = dx * ch - dz * sh;
  const up = -dx * sh * sp + dy * cp - dz * ch * sp;
  return { x: VIEW.w / 2 + right / fwd * VIEW.focal,
           y: VIEW.h / 2 - up / fwd * VIEW.focal, scale: VIEW.focal / fwd, depth: fwd };
}

function poly(ctx, pts, fill, stroke, width = 2) {
  pts = pts.filter(Boolean); // points behind the camera project to null
  if (pts.length < 3) return;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function line(ctx, a, b, style, width = 2) {
  if (!a || !b) return;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
}

// Hero aircraft: readable profile silhouette — fuselage, canopy, swept wing,
// tail fin, intake, livery stripe, roundel, surge flame, arrestor hook.
export function drawAircraft(ctx, x, y, size, roll, hue, opts = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(roll);
  const s = size / 2, body = `hsl(${hue} 72% 56%)`, dark = `hsl(${hue} 60% 30%)`;
  const light = `hsl(${hue} 85% 78%)`, ink = 'rgba(10,18,34,0.92)';
  if (opts.flame) { // Mach surge exhaust
    const fl = s * (0.85 + 0.2 * Math.sin(opts.t * 31));
    poly(ctx, [{x:-s*0.92,y:-s*0.1},{x:-s*0.92-fl,y:0},{x:-s*0.92,y:s*0.12}],
      'rgba(255,166,48,0.9)', 'rgba(255,220,120,0.95)', 2);
    poly(ctx, [{x:-s*0.92,y:-s*0.05},{x:-s*0.92-fl*0.55,y:0},{x:-s*0.92,y:s*0.06}],
      'rgba(255,240,190,0.95)', null);
  }
  // far wing + tailplane (behind fuselage)
  poly(ctx, [{x:-s*0.05,y:-s*0.08},{x:-s*0.62,y:-s*0.52},{x:-s*0.86,y:-s*0.5},{x:-s*0.42,y:-s*0.02}], dark, ink, 2.5);
  poly(ctx, [{x:-s*0.78,y:-s*0.04},{x:-s*1.02,y:-s*0.34},{x:-s*1.08,y:-s*0.1},{x:-s*0.9,y:s*0.04}], dark, ink, 2.5);
  // fuselage
  ctx.beginPath();
  ctx.moveTo(s * 1.08, s * 0.02);
  ctx.quadraticCurveTo(s * 0.72, -s * 0.24, s * 0.28, -s * 0.26);
  ctx.lineTo(-s * 0.72, -s * 0.2);
  ctx.quadraticCurveTo(-s * 1.0, -s * 0.14, -s * 1.0, s * 0.02);
  ctx.quadraticCurveTo(-s * 0.6, s * 0.24, s * 0.1, s * 0.26);
  ctx.quadraticCurveTo(s * 0.78, s * 0.22, s * 1.08, s * 0.02);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, s * 0.035); ctx.stroke();
  // belly shading + livery stripe
  poly(ctx, [{x:-s*0.95,y:s*0.08},{x:s*0.95,y:s*0.06},{x:s*0.7,y:s*0.2},{x:-s*0.5,y:s*0.22}], dark, null);
  poly(ctx, [{x:-s*0.9,y:-s*0.02},{x:s*0.9,y:-s*0.04},{x:s*0.82,y:s*0.05},{x:-s*0.85,y:s*0.07}], light, null);
  // canopy
  ctx.beginPath(); ctx.ellipse(s * 0.42, -s * 0.24, s * 0.3, s * 0.15, -0.08, Math.PI, 0);
  ctx.closePath(); ctx.fillStyle = 'rgba(160,225,255,0.95)'; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(s * 0.5, -s * 0.3, s * 0.13, s * 0.06, -0.2, Math.PI, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
  // near swept wing
  poly(ctx, [{x:s*0.18,y:s*0.12},{x:-s*0.34,y:s*0.62},{x:-s*0.62,y:s*0.6},{x:-s*0.3,y:s*0.1}], body, ink, 3);
  poly(ctx, [{x:-s*0.3,y:s*0.5},{x:-s*0.62,y:s*0.6},{x:-s*0.52,y:s*0.42}], light, null);
  // tail fin
  poly(ctx, [{x:-s*0.62,y:-s*0.18},{x:-s*0.86,y:-s*0.62},{x:-s*1.0,y:-s*0.6},{x:-s*0.94,y:-s*0.12}], body, ink, 3);
  poly(ctx, [{x:-s*0.84,y:-s*0.58},{x:-s*1.0,y:-s*0.6},{x:-s*0.97,y:-s*0.4}], light, null);
  // intake, nozzle, roundel, nose tip
  poly(ctx, [{x:s*0.05,y:s*0.14},{x:-s*0.28,y:s*0.14},{x:-s*0.34,y:s*0.28},{x:-s*0.02,y:s*0.28}], ink, null);
  ctx.fillStyle = ink; ctx.fillRect(-s * 1.04, -s * 0.09, s * 0.1, s * 0.2);
  ctx.beginPath(); ctx.arc(-s * 0.45, -s * 0.02, s * 0.11, 0, 7);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(-s * 0.45, -s * 0.02, s * 0.055, 0, 7);
  ctx.fillStyle = `hsl(${hue} 80% 45%)`; ctx.fill();
  poly(ctx, [{x:s*1.08,y:s*0.02},{x:s*0.88,y:-s*0.07},{x:s*0.88,y:s*0.1}], ink, null);
  if (opts.hook) line(ctx, {x:-s*0.8,y:s*0.16}, {x:-s*1.18,y:s*0.44}, '#ffd34d', 4);
  if (opts.gear) { line(ctx, {x:s*0.3,y:s*0.24}, {x:s*0.3,y:s*0.44}, ink, 4);
    line(ctx, {x:-s*0.2,y:s*0.24}, {x:-s*0.2,y:s*0.44}, ink, 4);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(s*0.3, s*0.48, s*0.07, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-s*0.2, s*0.48, s*0.07, 0, 7); ctx.fill(); }
  ctx.restore();
}

function drawSky(ctx, state) {
  const phase = LIGHT_PHASES[state.lightIdx];
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, rgb(phase.skyTop)); g.addColorStop(0.62, rgb(phase.skyBot));
  g.addColorStop(1, rgb(state.biome.ground));
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const sunX = 1030 - state.plane.heading * 160, sunY = state.lightIdx === 2 ? 118 : 150;
  if (state.lightIdx === 2) {
    for (let i = 0; i < 130; i++) { const x = hash(i) * 1280, y = hash(i + 500) * 380;
      ctx.fillStyle = `rgba(255,255,255,${0.35 + hash(i + 9) * 0.6})`; ctx.fillRect(x, y, 2, 2); }
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fillStyle = '#eef3ff'; ctx.fill();
    ctx.beginPath(); ctx.arc(sunX - 14, sunY - 8, 30, 0, 7); ctx.fillStyle = rgb(phase.skyTop); ctx.fill();
  } else {
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)'); glow.addColorStop(0.25, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sunX, sunY, 40, 0, 7); ctx.fillStyle = '#fff3c4'; ctx.fill();
  }
  // clouds: deterministic puffs drifting with heading parallax
  for (let i = 0; i < 14; i++) {
    const cx = ((hash(i + 31) * 1700 - state.plane.heading * 240 - state.t * 4) % 1500 + 1500) % 1500 - 110;
    const cy = 56 + hash(i + 77) * 230, s = 34 + hash(i + 3) * 58;
    ctx.fillStyle = state.lightIdx === 2 ? 'rgba(120,140,190,0.18)' : state.lightIdx === 1 ? 'rgba(255,226,214,0.62)' : 'rgba(255,255,255,0.7)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.18, 0.7], [0.8, 0.16, 0.75], [0.2, -0.3, 0.65]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s * 0.4, s * r, s * r * 0.34, 0, 0, 7); ctx.fill();
    }
  }
}

function drawTerrain(ctx, state, cam) {
  // ridge horizon tracks camera pitch (default -0.045 keeps cover/rescue
  // framing); a pitched-down approach camera lifts the shore with the sea grid
  const horizon = 470 + state.plane.pitch * 120 + (cam.pitch + 0.045) * 800;
  // ridge layers
  for (let layer = 0; layer < 3; layer++) {
    const base = horizon - layer * 46, amp = 120 - layer * 30;
    const shade = state.lightIdx === 2 ? 0.32 + layer * 0.1 : 0.55 + layer * 0.16;
    ctx.beginPath(); ctx.moveTo(-20, VIEW.h);
    for (let x = -20; x <= 1300; x += 55) {
      const n = hash(Math.floor((x + state.plane.heading * (300 + layer * 220) + layer * 900) / 55));
      ctx.lineTo(x, base - n * amp - Math.sin(x * 0.006 + layer * 2) * 26);
    }
    ctx.lineTo(1300, VIEW.h); ctx.closePath();
    const g = state.biome.ground;
    ctx.fillStyle = `rgba(${g[0] * shade | 0},${g[1] * shade | 0},${g[2] * shade | 0},${0.55 + layer * 0.2})`;
    ctx.fill();
  }
  // ground / sea perspective grid
  const rows = 16;
  for (let i = 0; i < rows; i++) {
    const z = state.plane.z + 240 + Math.pow(i / rows, 1.7) * 7600;
    const a = project3d(cam, { x: state.plane.x - 5200, y: 0, z });
    const b = project3d(cam, { x: state.plane.x + 5200, y: 0, z });
    line(ctx, a, b, state.biome.sea ? 'rgba(170,225,255,0.28)' : 'rgba(255,230,190,0.20)', 1.5);
  }
  for (let i = -8; i <= 8; i++) {
    const x = Math.round(state.plane.x / 650) * 650 + i * 650;
    const a = project3d(cam, { x, y: 0, z: state.plane.z + 200 });
    const b = project3d(cam, { x, y: 0, z: state.plane.z + 8200 });
    line(ctx, a, b, state.biome.sea ? 'rgba(170,225,255,0.16)' : 'rgba(255,230,190,0.12)', 1.5);
  }
  if (state.biome.sea) { // sun glitter path
    for (let i = 0; i < 46; i++) {
      const gx = 880 + (hash(i + 200) - 0.5) * 420, gy = 560 + hash(i + 300) * 220;
      ctx.fillStyle = `rgba(255,240,190,${0.14 + hash(i) * 0.3})`;
      ctx.fillRect(gx, gy, 14 + hash(i + 8) * 34, 2.5);
    }
  }
}

function drawPylon(ctx, cam, p, state, latched) {
  const base = project3d(cam, { x: p.x, y: 0, z: p.z });
  const top = project3d(cam, { x: p.x, y: p.y, z: p.z });
  if (!base || !top) return null;
  const w = Math.max(7, 34 * top.scale), ink = state.lightIdx === 2 ? '#0b1526' : '#22314a';
  if (p.kind === 'balloon') {
    ctx.beginPath(); ctx.ellipse(top.x, top.y - w * 1.5, w * 2.1, w * 1.45, 0, 0, 7);
    ctx.fillStyle = '#e84f3d'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(top.x - w * 0.7, top.y - w * 1.9, w * 0.8, w * 0.5, -0.4, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
    line(ctx, { x: top.x - w, y: top.y - w * 0.6 }, top, ink, 2.5);
    line(ctx, { x: top.x + w, y: top.y - w * 0.6 }, top, ink, 2.5);
    line(ctx, top, base, 'rgba(20,30,50,0.75)', 2);
  } else {
    // lattice truss tower: two legs, cross braces, crane boom
    const bl = { x: base.x - w * 1.5, y: base.y }, br = { x: base.x + w * 1.5, y: base.y };
    const tl = { x: top.x - w * 0.42, y: top.y }, tr = { x: top.x + w * 0.42, y: top.y };
    poly(ctx, [bl, br, tr, tl], state.lightIdx === 2 ? 'rgba(16,28,48,0.92)' : 'rgba(46,66,96,0.92)', ink, 3);
    ctx.strokeStyle = 'rgba(255,211,77,0.85)'; ctx.lineWidth = Math.max(1.5, w * 0.09);
    for (let i = 0; i < 6; i++) {
      const f0 = i / 6, f1 = (i + 1) / 6;
      const lx0 = bl.x + (tl.x - bl.x) * f0, rx0 = br.x + (tr.x - br.x) * f0;
      const lx1 = bl.x + (tl.x - bl.x) * f1, rx1 = br.x + (tr.x - br.x) * f1;
      const y0 = base.y + (top.y - base.y) * f0, y1 = base.y + (top.y - base.y) * f1;
      line(ctx, { x: lx0, y: y0 }, { x: rx1, y: y1 }, ctx.strokeStyle, ctx.lineWidth);
      line(ctx, { x: rx0, y: y0 }, { x: lx1, y: y1 }, ctx.strokeStyle, ctx.lineWidth);
      line(ctx, { x: lx0, y: y0 }, { x: rx0, y: y0 }, ctx.strokeStyle, ctx.lineWidth);
    }
    if (p.kind === 'crane') { // boom + counter-jib + hanging hook block
      const tip = { x: top.x - w * 4.4, y: top.y - w * 1.15 };
      line(ctx, top, tip, ink, Math.max(3, w * 0.22));
      line(ctx, top, { x: top.x + w * 2.2, y: top.y - w * 0.5 }, ink, Math.max(3, w * 0.2));
      line(ctx, tip, { x: tip.x, y: tip.y + w * 2.6 }, 'rgba(20,30,50,0.8)', 2);
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(tip.x - w * 0.32, tip.y + w * 2.6, w * 0.64, w * 0.5);
      ctx.strokeStyle = ink; ctx.strokeRect(tip.x - w * 0.32, tip.y + w * 2.6, w * 0.64, w * 0.5);
    }
  }
  // latch ring, pulsing
  const pulse = 1 + Math.sin(state.t * 4 + p.id) * 0.12;
  ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(9, 26 * top.scale) * pulse, 0, 7);
  ctx.strokeStyle = latched ? '#7CFC9A' : '#ffd34d'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(top.x, top.y, 4.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  return top;
}

function drawCarrier(ctx, cam, deck, state) {
  if (!deck) return;
  const heave = Math.sin(state.t * 0.55) * state.wx.seaState * 1.9;
  const c = (dx, dz, dy = 26) => project3d(cam, { x: deck.x + dx, y: dy + heave, z: deck.z + dz });
  // full-size flight deck: 186 m beam, 620 m long, island, wires, lights
  const sternL = c(-93, -310), sternR = c(93, -310), bowR = c(72, 310), bowL = c(-72, 310);
  if (!sternL || !bowR) return;
  // Screen-space clamps: deck furniture is sized from each point's own
  // projection scale but capped in pixels, so a close approach (stern scale
  // >3) can never blow lights, wires or the deck number into giant blobs.
  const clamp = (lo, hi, v) => Math.max(lo, Math.min(hi, v));
  // hull sides + short wake foam trailing toward the viewer
  poly(ctx, [c(-115, -480, 2), c(115, -480, 2), sternR, sternL], 'rgba(230,246,255,0.30)', null);
  poly(ctx, [sternL, sternR, c(93, -310, 2), c(-93, -310, 2)], '#101c2e', null);
  poly(ctx, [sternL, sternR, bowR, bowL], state.lightIdx === 2 ? '#2c4262' : '#3a4f6e', '#0b1526', 3);
  // floodlit deck wash so the trapezoid reads at night, not just its lights
  const wash = c(0, -40, 28);
  if (wash) { const wr = clamp(120, 340, 420 * wash.scale);
    const wg = ctx.createRadialGradient(wash.x, wash.y, 8, wash.x, wash.y, wr);
    wg.addColorStop(0, 'rgba(255,240,200,0.20)'); wg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = wg; ctx.fillRect(wash.x - wr, wash.y - wr * 0.6, wr * 2, wr * 1.2); }
  // angled landing strip + centreline dashes + arrestor wires
  poly(ctx, [c(-42, -302, 27), c(12, -302, 27), c(54, 285, 27), c(2, 285, 27)],
    'rgba(13,20,36,0.94)', 'rgba(255,255,255,0.4)', 2);
  for (let i = 0; i < 12; i++) {
    const z0 = -285 + i * 50, x0 = -15 + (z0 + 302) * 0.066;
    const a = c(x0, z0, 28);
    line(ctx, a, c(x0 + 1.6, z0 + 24, 28),
      'rgba(255,255,255,0.9)', a ? clamp(2, 5, 4 * a.scale) : 2);
  }
  for (let i = 0; i < 4; i++) {
    const z = -232 + i * 28, x0 = -41 + (z + 302) * 0.066;
    const a = c(x0, z, 28);
    line(ctx, a, c(x0 + 52, z, 28),
      i === 2 ? '#ffd34d' : 'rgba(255,255,255,0.6)', a ? clamp(2.5, 5, 3.5 * a.scale) : 2.5);
  }
  // deck number on the bow, sized from the bow's own scale
  const numP = c(0, 238, 28);
  if (numP && numP.scale > 0.3) {
    ctx.save(); ctx.translate(numP.x, numP.y); ctx.scale(1, 0.42);
    ctx.font = `900 ${Math.round(clamp(28, 64, 80 * numP.scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('07', 0, 0); ctx.restore();
  }
  // island tower on the starboard side: bridge windows, mast, beacon, flood
  const isl = c(84, 60, 26), islTop = c(84, 60, 168);
  if (isl && islTop) {
    const w = clamp(14, 84, 58 * isl.scale);
    const floodR = clamp(60, 150, 190 * isl.scale + 30);
    const flood = ctx.createRadialGradient(islTop.x, islTop.y + 20, 4, islTop.x, islTop.y + 20, floodR);
    flood.addColorStop(0, 'rgba(255,240,190,0.20)'); flood.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = flood;
    ctx.fillRect(islTop.x - floodR, islTop.y + 20 - floodR, floodR * 2, floodR * 2);
    ctx.fillStyle = state.lightIdx === 2 ? '#2b3f5e' : '#4d6584';
    ctx.fillRect(islTop.x - w / 2, islTop.y, w, isl.y - islTop.y);
    ctx.strokeStyle = '#0b1526'; ctx.lineWidth = 2.5;
    ctx.strokeRect(islTop.x - w / 2, islTop.y, w, isl.y - islTop.y);
    ctx.fillStyle = '#ffe9a3';
    for (let i = 0; i < 5; i++)
      ctx.fillRect(islTop.x - w / 2 + 4, islTop.y + 8 + i * (isl.y - islTop.y) / 5.4, w - 8, clamp(3, 7, 7 * isl.scale));
    line(ctx, islTop, { x: islTop.x, y: islTop.y - w * 0.85 }, '#0b1526', 3.5);
    ctx.beginPath(); ctx.arc(islTop.x, islTop.y - w * 0.9, clamp(3.5, 7, 8 * isl.scale), 0, 7);
    ctx.fillStyle = Math.sin(state.t * 5) > 0 ? '#ff5a4d' : '#7a2018'; ctx.fill();
  }
  // meatball (optical landing aid) beside the strip
  const mb = c(-80, -190, 60);
  if (mb) {
    const bw = clamp(28, 62, 52 * mb.scale + 12), bh = clamp(54, 112, 96 * mb.scale + 12);
    ctx.fillStyle = '#0b1526';
    ctx.fillRect(mb.x - bw / 2, mb.y - bh / 2, bw, bh);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(mb.x, mb.y - bh / 3 + i * bh / 3, clamp(2.5, 6, 6.5 * mb.scale), 0, 7);
      ctx.fillStyle = i === 1 ? '#7cfc9a' : '#ffd34d'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  // deck edge lights: two converging rows with halos, radius capped in px
  for (let i = 0; i <= 13; i++) {
    const z = -304 + i * 47;
    for (const dx of [-91 + i * 1.45, 91 - i * 1.45]) {
      const p = c(dx, z, 28); if (!p) continue;
      const r = clamp(3, 6.5, 6 * p.scale);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.1, 0, 7);
      ctx.fillStyle = 'rgba(255,211,77,0.20)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7);
      ctx.fillStyle = state.lightIdx === 2 ? '#ffd34d' : 'rgba(255,240,190,0.9)'; ctx.fill();
    }
  }
  // approach "rabbit": sequenced strobes astern guiding the eye to the stern
  for (let i = 0; i < 5; i++) {
    const p = c(-15 - i * 4, -340 - i * 62, 30); if (!p) continue;
    const on = Math.floor(state.t * 6 - i) % 5 === 0;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.5, 5.5, 5 * p.scale), 0, 7);
    ctx.fillStyle = on ? '#ffffff' : 'rgba(180,220,255,0.55)'; ctx.fill();
  }
}

// Lantern Harbour itself, anchored to the sortie field: lighthouse with a
// sweeping beam, a container ship at anchor, quay cranes and a lantern-buoy
// channel, all with reflections on the water. Sea biomes only.
function drawHarbour(ctx, cam, state) {
  if (!state.biome.sea) return;
  const f = state.field;
  const anchor = state.biome.id === 'carrier' ? (f.deck || f.beacon)
    : state.biome.id === 'rig' ? (f.beacon || f.deck)
    : (f.pylons[0] || f.deck || f.beacon); // harbour / dockyard: the crane quay
  if (!anchor) return;
  const P = (dx, dy, dz) => project3d(cam, { x: anchor.x + dx, y: dy, z: anchor.z + dz });
  const reflect = (p, len, color) => {
    if (!p) return;
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++)
      ctx.fillRect(p.x - 3 + Math.sin(i * 2.7 + state.t * 2) * 5, p.y + 6 + i * len / 5,
        6 - i * 0.8, len / 6);
  };
  // storm-front wall: a dark cloud bank with a rain shaft walking in over
  // the roads whenever the dispatch front sits on this biome
  if (state.dispatchInfo && state.dispatchInfo.windDeltaKt >= 9) {
    const fw = P(-1850, 0, 3100);
    if (fw && fw.depth < 8000) {
      const w = 1500 * fw.scale, topY = fw.y - 620 * fw.scale;
      const shaft = ctx.createLinearGradient(0, topY, 0, fw.y);
      shaft.addColorStop(0, 'rgba(38,52,84,0.55)'); shaft.addColorStop(1, 'rgba(120,160,200,0.10)');
      poly(ctx, [{x:fw.x-w*0.5,y:topY+40*fw.scale},{x:fw.x+w*0.42,y:topY+70*fw.scale},
        {x:fw.x+w*0.55,y:fw.y},{x:fw.x-w*0.38,y:fw.y}], shaft, null);
      for (let i = 0; i < 26; i++) { // slanted rain streaks under the wall
        const rx = fw.x - w * 0.42 + hash(i + 410) * w * 0.9;
        const ry = topY + 90 * fw.scale + hash(i + 420) * (fw.y - topY) * 0.75;
        line(ctx, {x:rx, y:ry}, {x:rx - 16 * fw.scale - 4, y:ry + 44 * fw.scale + 8},
          'rgba(190,225,255,0.4)', 1.6);
      }
      for (let i = 0; i < 9; i++) { // stacked cloud bank, lit rim on the dawn side
        const cxp = fw.x - w * 0.46 + i * w * 0.115;
        const cyp = topY + (i % 3) * 34 * fw.scale;
        const r = (150 + hash(i + 430) * 130) * fw.scale;
        ctx.beginPath(); ctx.ellipse(cxp, cyp, r, r * 0.42, 0, 0, 7);
        ctx.fillStyle = state.lightIdx === 2 ? 'rgba(16,26,48,0.92)' : 'rgba(44,58,92,0.88)'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(cxp + r * 0.3, cyp - r * 0.3, r * 0.62, r * 0.2, 0, 0, 7);
        ctx.fillStyle = 'rgba(255,196,150,0.35)'; ctx.fill();
      }
    }
  }
  // archipelago islands: low mounds with a lit rim, framing the roads
  for (const [idx, idz, iw] of [[-1650, 2750, 900], [1350, 2950, 760], [-350, 3400, 1100]]) {
    const ip = P(idx, 0, idz);
    if (!ip || ip.depth > 8500) continue;
    const w = iw * ip.scale, h = 150 * ip.scale;
    ctx.beginPath(); ctx.ellipse(ip.x, ip.y, w / 2, h, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = state.lightIdx === 2 ? 'rgba(14,30,50,0.95)' : 'rgba(30,74,96,0.92)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(ip.x + w * 0.12, ip.y - h * 0.55, w * 0.3, h * 0.42, 0, Math.PI, 0);
    ctx.closePath(); ctx.fillStyle = 'rgba(255,205,160,0.22)'; ctx.fill();
  }
  // harbour town on the far shore: quay, rooftops, lit windows (the place
  // the lantern chain serves) — harbour/dockyard biomes only
  if (state.biome.id === 'harbour' || state.biome.id === 'dockyard') {
    const t0 = P(-1350, 0, 2350), t1 = P(650, 0, 2350);
    if (t0 && t1 && t0.depth < 8000) {
      poly(ctx, [{x:t0.x,y:t0.y},{x:t1.x,y:t1.y},{x:t1.x,y:t1.y+14},{x:t0.x,y:t0.y+14}],
        '#10263e', null);
      const wallCols = ['#7a5a4a', '#5a6a7a', '#8a6a52', '#4a5f74', '#96684e'];
      for (let i = 0; i < 26; i++) {
        const f = i / 25, hx = t0.x + (t1.x - t0.x) * f;
        const hs = t0.scale * (0.85 + hash(i + 610) * 0.5);
        const hw = 74 * hs, hh = (66 + hash(i + 620) * 96) * hs;
        ctx.fillStyle = state.lightIdx === 2 ? '#16283f' : wallCols[i % wallCols.length];
        ctx.fillRect(hx - hw / 2, t0.y - hh, hw, hh);
        poly(ctx, [{x:hx-hw*0.58,y:t0.y-hh},{x:hx+hw*0.58,y:t0.y-hh},{x:hx,y:t0.y-hh-30*hs}],
          '#2a2438', null);
        ctx.fillStyle = '#ffd98a'; // lit windows
        for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++)
          if (hash(i * 9 + wy * 3 + wx + 630) > 0.45)
            ctx.fillRect(hx - hw * 0.32 + wx * hw * 0.28,
              t0.y - hh + 12 * hs + wy * hh * 0.28, Math.max(2, 7 * hs), Math.max(2.5, 9 * hs));
      }
      // church spire + harbour clock tower as skyline landmarks
      const sp = t0.x + (t1.x - t0.x) * 0.34, ss = t0.scale;
      ctx.fillStyle = '#3a4a63'; ctx.fillRect(sp - 16 * ss, t0.y - 190 * ss, 32 * ss, 190 * ss);
      poly(ctx, [{x:sp-22*ss,y:t0.y-190*ss},{x:sp+22*ss,y:t0.y-190*ss},{x:sp,y:t0.y-292*ss}],
        '#241f36', null);
      ctx.fillStyle = '#ffe9a3'; ctx.beginPath();
      ctx.arc(sp, t0.y - 160 * ss, Math.max(3, 11 * ss), 0, 7); ctx.fill();
    }
  }
  // quay cranes on the far shore
  for (const dx of [-1250, -820, 980]) {
    const base = P(dx, 0, 2100), top = P(dx, 300, 2100);
    if (!base || !top || base.depth > 6500) continue;
    const w = Math.max(6, 90 * base.scale);
    ctx.fillStyle = state.lightIdx === 2 ? 'rgba(13,24,42,0.95)' : 'rgba(34,50,74,0.92)';
    ctx.fillRect(top.x - w * 0.09, top.y, w * 0.18, base.y - top.y);
    ctx.fillRect(top.x - w * 0.85, top.y, w * 1.7, Math.max(4, w * 0.12));
    line(ctx, { x: top.x + w * 0.8, y: top.y }, { x: top.x + w * 0.8, y: top.y + (base.y - top.y) * 0.45 },
      'rgba(15,26,44,0.9)', 2);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(top.x + w * 0.8 - 6, top.y + (base.y - top.y) * 0.45, 12, 9);
  }
  // container ship at anchor, lantern string along the rail
  const ship = state.biome.id === 'harbour' ? P(-780, 0, 1480) : P(-620, 0, 1750);
  if (ship && ship.depth < 6500) {
    const w = 560 * ship.scale, h = 64 * ship.scale;
    poly(ctx, [{x:ship.x-w/2,y:ship.y-h*0.4},{x:ship.x+w/2,y:ship.y-h*0.4},
      {x:ship.x+w*0.42,y:ship.y+4},{x:ship.x-w*0.42,y:ship.y+4}], '#16283f', '#0b1526', 2.5);
    const cols = ['#c65a3a', '#2f7f8f', '#c9a13b', '#4a6fa5', '#7a4a8f', '#3f8f5a'];
    cols.forEach((col, i) => { ctx.fillStyle = col;
      const bx = ship.x - w * 0.4 + i * w * 0.13;
      ctx.fillRect(bx, ship.y - h * 0.4 - 26 * ship.scale, w * 0.115, 24 * ship.scale);
      if (i % 2) ctx.fillRect(bx, ship.y - h * 0.4 - 50 * ship.scale, w * 0.115, 22 * ship.scale);
    });
    ctx.fillStyle = '#e8eef4';
    ctx.fillRect(ship.x + w * 0.36, ship.y - h * 0.4 - 74 * ship.scale, w * 0.09, 74 * ship.scale);
    ctx.fillStyle = '#ffe9a3';
    for (let i = 0; i < 10; i++) { ctx.beginPath();
      ctx.arc(ship.x - w * 0.46 + i * w * 0.1,
        ship.y - h * 0.62 + Math.sin(i * 1.15) * 5 * ship.scale, Math.max(1.8, 5 * ship.scale), 0, 7); ctx.fill(); }
    reflect(ship, 90 * ship.scale + 18, 'rgba(255,233,163,0.28)');
  }
  // lighthouse on the breakwater + sweeping beam + reflection
  const lhDz = state.biome.id === 'harbour' ? 1580 : 1950;
  const lhBase = P(430, 0, lhDz), lhTop = P(430, 340, lhDz);
  if (lhBase && lhTop && lhBase.depth < 7000) {
    const w = Math.max(10, 64 * lhBase.scale);
    poly(ctx, [{x:lhBase.x-w*2.2,y:lhBase.y},{x:lhBase.x+w*2.2,y:lhBase.y},
      {x:lhBase.x+w*1.5,y:lhBase.y+10},{x:lhBase.x-w*1.5,y:lhBase.y+10}], '#12263f', null);
    for (let i = 0; i < 5; i++) {
      const f0 = i / 5, f1 = (i + 1) / 5, ww = w * (1 - i * 0.1);
      ctx.fillStyle = i % 2 ? '#e84f3d' : '#f2f5f8';
      ctx.fillRect(lhBase.x - ww / 2, lhBase.y + (lhTop.y - lhBase.y) * f1, ww,
        (lhBase.y - lhTop.y) / 5 + 1);
    }
    ctx.fillStyle = '#14213a';
    ctx.fillRect(lhTop.x - w * 0.34, lhTop.y - 16 * lhBase.scale - 4, w * 0.68, 16 * lhBase.scale + 6);
    const lampY = lhTop.y - 8 * lhBase.scale - 2;
    const beamA = Math.sin(state.t * 0.5) * 0.55 + 2.65; // sweep across the roads
    const bl = 620 * lhBase.scale + 120;
    const grad = ctx.createLinearGradient(lhTop.x, lampY,
      lhTop.x + Math.cos(beamA) * bl, lampY + Math.sin(beamA) * bl * 0.35);
    grad.addColorStop(0, 'rgba(255,233,163,0.5)'); grad.addColorStop(1, 'rgba(255,233,163,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(lhTop.x, lampY);
    ctx.lineTo(lhTop.x + Math.cos(beamA) * bl, lampY + Math.sin(beamA) * bl * 0.35 - bl * 0.06);
    ctx.lineTo(lhTop.x + Math.cos(beamA) * bl, lampY + Math.sin(beamA) * bl * 0.35 + bl * 0.06);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(lhTop.x, lampY, Math.max(4, 13 * lhBase.scale), 0, 7);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
    reflect(lhBase, 130 * lhBase.scale + 26, 'rgba(255,233,163,0.34)');
  }
  // lantern-buoy channel leading home
  for (let i = 0; i < 6; i++) {
    const b = P(-520 + i * 215, 6, 620 + i * 210);
    if (!b || b.depth > 5500) continue;
    const r = Math.max(3, 15 * b.scale);
    poly(ctx, [{x:b.x-r,y:b.y},{x:b.x+r,y:b.y},{x:b.x+r*0.4,y:b.y-r*1.5},{x:b.x-r*0.4,y:b.y-r*1.5}],
      i % 2 ? '#c65a3a' : '#2f7f8f', '#0b1526', 2);
    ctx.beginPath(); ctx.arc(b.x, b.y - r * 1.9, Math.max(2.5, r * 0.55), 0, 7);
    ctx.fillStyle = '#ffd34d'; ctx.fill();
    reflect(b, 56 * b.scale + 12, 'rgba(255,211,77,0.30)');
  }
}

// Saltwind lantern chain in the world: poles on the water, glowing heads,
// a dashed guide line leg to leg. Lit = warm amber with a corridor pool on
// the water; the next dark lantern pulses so the route reads at a glance.
function drawLanternChain(ctx, cam, state) {
  const chain = state.lanterns;
  if (!chain) return;
  const pts = chain.lanterns.map(l => ({
    l, head: project3d(cam, l), base: project3d(cam, { x: l.x, y: 0, z: l.z }),
  }));
  // guide line between consecutive heads
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (!a.head || !b.head || a.head.depth > 7000) continue;
    ctx.beginPath(); ctx.moveTo(a.head.x, a.head.y); ctx.lineTo(b.head.x, b.head.y);
    ctx.strokeStyle = a.l.lit && b.l.lit ? 'rgba(255,196,92,0.75)' : 'rgba(255,220,160,0.30)';
    ctx.lineWidth = a.l.lit && b.l.lit ? 3 : 2;
    ctx.setLineDash([9, 8]); ctx.stroke(); ctx.setLineDash([]);
  }
  const next = chain.lanterns.find(l => !l.lit);
  for (const { l, head, base } of pts) {
    if (!head || !base || head.depth > 7000) continue;
    const s = head.scale;
    if (l.lit && base) { // corridor pool of light on the water
      ctx.beginPath(); ctx.ellipse(base.x, base.y, Math.max(16, 190 * s),
        Math.max(5, 52 * s), 0, 0, 7);
      ctx.fillStyle = 'rgba(255,190,90,0.16)'; ctx.fill();
    }
    line(ctx, base, head, 'rgba(12,22,40,0.92)', Math.max(2, 7 * s));
    const r = Math.max(4.5, 31 * s);
    if (l.lit) {
      const glow = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, r * 3.4);
      glow.addColorStop(0, 'rgba(255,226,160,0.95)');
      glow.addColorStop(0.35, 'rgba(255,176,72,0.55)');
      glow.addColorStop(1, 'rgba(255,176,72,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(head.x - r * 3.4, head.y - r * 3.4, r * 6.8, r * 6.8);
    }
    // lantern cage: cap, glass, base
    poly(ctx, [{x:head.x-r*0.8,y:head.y-r*0.55},{x:head.x+r*0.8,y:head.y-r*0.55},
      {x:head.x,y:head.y-r*1.25}], '#14213a', null);
    ctx.beginPath(); ctx.roundRect(head.x - r * 0.62, head.y - r * 0.55, r * 1.24, r * 1.15, r * 0.3);
    ctx.fillStyle = l.lit ? '#ffca6a' : 'rgba(90,110,140,0.85)'; ctx.fill();
    ctx.strokeStyle = '#0b1526'; ctx.lineWidth = Math.max(1.5, 3 * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(head.x, head.y, r * 0.3, 0, 7);
    ctx.fillStyle = l.lit ? '#fff6dc' : 'rgba(200,215,235,0.6)'; ctx.fill();
    if (next && l === next) { // pulsing target ring on the next dark lantern
      const pr = r * (2.1 + Math.sin(state.t * 4.5) * 0.35);
      ctx.beginPath(); ctx.arc(head.x, head.y, pr, 0, 7);
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.5; ctx.stroke();
    }
  }
}

export function drawWorld(ctx, state, cam) {
  drawSky(ctx, state);
  drawTerrain(ctx, state, cam);
  const field = state.field;
  if (field.drop) { // fire / drop zone
    const p = project3d(cam, field.drop);
    if (p) {
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 220 * p.scale, 62 * p.scale, 0, 0, 7);
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 4; ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const fx = p.x + (hash(i + 40) - 0.5) * 300 * p.scale;
        const fh = (26 + hash(i + 60) * 44) * p.scale * (1 + Math.sin(state.t * 7 + i) * 0.18);
        poly(ctx, [{x:fx-9*p.scale,y:p.y},{x:fx,y:p.y-fh},{x:fx+9*p.scale,y:p.y}],
          i % 2 ? 'rgba(255,120,40,0.9)' : 'rgba(255,190,60,0.9)', null);
      }
    }
  }
  drawHarbour(ctx, cam, state);
  drawLanternChain(ctx, cam, state);
  drawCarrier(ctx, cam, field.deck, state);
  if (field.beacon) { // rescue beacon + flare + survivor raft
    const p = project3d(cam, field.beacon);
    if (p) {
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 60 * p.scale, 16 * p.scale, 0, 0, 7);
      ctx.fillStyle = '#e84f3d'; ctx.fill(); ctx.strokeStyle = '#0b1526'; ctx.lineWidth = 2.5; ctx.stroke();
      const flareY = p.y - (120 + Math.sin(state.t * 1.7) * 16) * p.scale;
      line(ctx, p, { x: p.x + 14 * p.scale, y: flareY }, 'rgba(255,120,80,0.65)', 2.5);
      const glow = ctx.createRadialGradient(p.x + 14 * p.scale, flareY, 2, p.x + 14 * p.scale, flareY, 54 * p.scale + 12);
      glow.addColorStop(0, 'rgba(255,220,160,0.98)'); glow.addColorStop(0.35, 'rgba(255,120,60,0.75)');
      glow.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = glow; ctx.fillRect(p.x - 70, flareY - 70, 160, 160);
      ctx.beginPath(); ctx.arc(p.x + 14 * p.scale, flareY, 6, 0, 7); ctx.fillStyle = '#fff2cf'; ctx.fill();
    }
  }
  for (const ring of field.rings) {
    const p = project3d(cam, ring); if (!p) continue;
    const r = Math.max(7, ring.r * p.scale);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.94, 0, 0, 7);
    ctx.strokeStyle = ring.done ? 'rgba(124,252,154,0.95)' : 'rgba(255,211,77,0.95)';
    ctx.lineWidth = Math.max(2.5, 7 * p.scale); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.82, r * 0.77, 0, 0, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
  const pylonTops = field.pylons.map(p => drawPylon(ctx, cam, p, state,
    state.tether.latched && state.tether.pylon === p));
  // traffic + rivals (small silhouettes, labelled when near)
  const drawOther = (o, label, hue, sizeM) => {
    const p = project3d(cam, o); if (!p || p.depth > 5200) return;
    const size = Math.max(20, sizeM * p.scale);
    drawAircraft(ctx, p.x, p.y, size, (o.roll || 0) * 0.8, hue, { t: state.t });
    if (p.depth < 2600 && label) {
      ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8,16,30,0.72)';
      const w = ctx.measureText(label).width + 14;
      ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - size * 0.62 - 24, w, 21, 6); ctx.fill();
      ctx.fillStyle = '#ffe9a3'; ctx.fillText(label, p.x, p.y - size * 0.62 - 9);
    }
    return p;
  };
  for (const t of state.traffic) drawOther(t, t.label || null, t.hue, 34);
  for (const r of state.rivals) {
    const p = drawOther(r, r.stallT > 0 ? `${r.name} STALLED` : state.hideRivalLabels ? null : r.name, r.hue, 40);
    if (p && r.stallT > 0) for (let i = 0; i < 3; i++) { // wake ring
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 40 + i * 30 + Math.sin(state.t * 6) * 6,
        (40 + i * 30) * 0.42, 0, 0, 7);
      ctx.strokeStyle = `rgba(190,235,255,${0.75 - i * 0.2})`; ctx.lineWidth = 3.5; ctx.stroke();
    }
  }
  // tether cable + tangent arc
  const heroP = project3d(cam, state.plane);
  if (state.tether.latched && heroP) {
    const idx = field.pylons.indexOf(state.tether.pylon);
    const top = pylonTops[idx];
    if (top) {
      line(ctx, heroP, top, 'rgba(10,18,34,0.95)', 4.5);
      line(ctx, heroP, top, '#ffd34d', 1.8);
      ctx.beginPath();
      ctx.arc(top.x, top.y, Math.hypot(heroP.x - top.x, heroP.y - top.y),
        Math.atan2(heroP.y - top.y, heroP.x - top.x) - 0.16,
        Math.atan2(heroP.y - top.y, heroP.x - top.x) + 0.10);
      ctx.strokeStyle = 'rgba(255,211,77,0.75)'; ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // cargo pod on its pendulum cable (never on a carrier recovery: the deck
  // approach flies clean with hook and gear, no sling load dangling below)
  if (state.cargo.attached && heroP && state.mode !== 'deck') {
    const off = cargoOffset(state.cargo);
    const pod = { x: heroP.x + off.x * 1.5, y: heroP.y + Math.abs(off.y) * 1.5 + 26 };
    line(ctx, { x: heroP.x - 8, y: heroP.y + 16 }, pod, 'rgba(10,18,34,0.9)', 3);
    ctx.save(); ctx.translate(pod.x, pod.y); ctx.rotate(state.cargo.swingX * 0.8);
    ctx.fillStyle = state.cargo.type === 'tank' ? '#2f9e8f' : '#e8862e';
    ctx.strokeStyle = '#0b1526'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-34, -17, 68, 34, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-34, -4, 68, 7);
    ctx.fillStyle = '#0b1526'; ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.cargo.type === 'tank' ? 'WATER' : state.cargo.type === 'sling' ? 'RESCUE' : 'CARGO', 0, 14);
    ctx.restore();
  }
  // hero aircraft
  if (heroP) drawAircraft(ctx, heroP.x, heroP.y, state.heroSize || 300,
    -state.plane.roll * 0.85, state.aircraft.hue,
    { flame: state.tether.surgeKt > 12 || state.plane.throttle > 0.93, t: state.t,
      hook: state.mode === 'deck' || state.mode === 'rescue', gear: state.aero.gearDown });
  // weather particles
  if (state.wx.rain > 0.12) {
    ctx.strokeStyle = `rgba(190,225,255,${0.25 + state.wx.rain * 0.4})`; ctx.lineWidth = 1.6;
    ctx.beginPath();
    const n = Math.floor(state.wx.rain * 170);
    for (let i = 0; i < n; i++) {
      const x = (hash(i + 700) * 1400 + state.t * 260) % 1400 - 60;
      const y = (hash(i + 900) * 900 + state.t * 980) % 900 - 50;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }
  if (state.wx.lightning > 0.4 && Math.sin(state.t * 0.9) > 0.93) {
    ctx.fillStyle = 'rgba(230,240,255,0.28)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  return heroP;
}
