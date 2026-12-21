// cockpit_avionics_hud.js — Saltwind Lantern Run v3 cockpit: slim translucent
// panels so the harbour world stays visible — horizon + pitch ladder +
// flight-path vector + AOA tape, speed/altitude tapes, compass, systems
// (fuel/bingo, hull, cable, trim, flap), lantern-chain chip (lit count +
// ADF homing to the next dark lantern), radar, ILS needles, checklist,
// ATC ticker, diegetic callouts, menu, briefing with archipelago route map
// (islands, lantern chain, storm front), debrief.
// step/check surface: drawHud(), drawMenu(), drawBriefing(), drawDebrief().
import { AIRCRAFT, UPGRADE_SYSTEMS, UPGRADE_TIERS, fleetStats } from './aircraft_fleet_8.js';
import { SORTIES, BIOMES } from './sorties_biomes_24.js';
import { WEATHER_CELLS, LIGHT_PHASES } from './weather_cells_8.js';
import { RIVAL_PILOTS } from './rival_pilots_ai_8.js';
import { MODES, CONTRACTS, contractProgress } from './contracts_modes_16x5.js';
import { FLAP_NOTCHES } from './aero_trim_stall.js';
import { fuelPct, enduranceClock } from './fuel_reserve_burn.js';
import { checklistLabel } from './approach_landing_physics.js';
import { HARBOUR_NAME, DISPATCH_SHIFTS, dispatchForSortie, leagueTable,
  playerRank, repTier, unlockedShifts } from './harbour_dispatch_season_12.js';
import { drawAircraft } from './world_terrain_weather_3d.js';

const INK = 'rgba(7,14,28,0.60)', LINE = 'rgba(140,220,255,0.42)';
const TXT = '#eaf6ff', DIM = '#9fc6e8', AMBER = '#ffd34d', GREEN = '#7cfc9a', RED = '#ff6a5a';
function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, s, x, y, size = 16, color = TXT, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`; ctx.textAlign = align;
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function bar(ctx, x, y, w, pct, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * Math.max(0, Math.min(1, pct / 100))), 11, 5); ctx.fill();
}

function drawHorizon(ctx, state) {
  const cx = 640, cy = 372, p = state.plane;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-p.roll * 0.55);
  const pitchPx = p.pitch * 190;
  // pitch ladder
  for (const deg of [-20, -10, 10, 20]) {
    const y = pitchPx - deg * 3.4, w = deg % 20 === 0 ? 128 : 82;
    ctx.strokeStyle = 'rgba(160,235,255,0.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(-34, y); ctx.moveTo(34, y); ctx.lineTo(w, y); ctx.stroke();
    text(ctx, String(Math.abs(deg)), -w - 8, y + 5, 14, DIM, 'right');
    text(ctx, String(Math.abs(deg)), w + 8, y + 5, 14, DIM, 'left');
  }
  // horizon line with centre gap
  ctx.strokeStyle = '#bff1ff'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-178, pitchPx); ctx.lineTo(-46, pitchPx);
  ctx.moveTo(46, pitchPx); ctx.lineTo(178, pitchPx); ctx.stroke();
  ctx.restore();
  // fixed aircraft symbol + flight-path vector
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - 58, cy); ctx.lineTo(cx - 18, cy); ctx.lineTo(cx, cy + 12);
  ctx.lineTo(cx + 18, cy); ctx.lineTo(cx + 58, cy); ctx.stroke();
  const fpvX = cx + Math.sin(p.heading * 0) + (state.wx ? state.wx.crosswindKt * 0.7 : 0);
  const fpvY = cy - p.vsiFpm / 46;
  ctx.strokeStyle = GREEN; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(fpvX, fpvY, 13, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fpvX - 24, fpvY); ctx.lineTo(fpvX - 13, fpvY);
  ctx.moveTo(fpvX + 13, fpvY); ctx.lineTo(fpvX + 24, fpvY);
  ctx.moveTo(fpvX, fpvY - 13); ctx.lineTo(fpvX, fpvY - 22); ctx.stroke();
  // AOA tape (right of centre)
  const aoa = state.aero.aoaDeg, tx = cx + 258, ty = cy - 70;
  panel(ctx, tx, ty, 52, 140, 10);
  text(ctx, 'AOA', tx + 26, ty + 21, 13.5, DIM, 'center');
  const frac = Math.max(0, Math.min(1, aoa / 18));
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(tx + 12, ty + 32, 28, 76, 6); ctx.fill();
  ctx.fillStyle = aoa > 13 ? RED : aoa > 10 ? AMBER : GREEN;
  ctx.beginPath(); ctx.roundRect(tx + 12, ty + 108 - frac * 76, 28, Math.max(5, frac * 76), 6); ctx.fill();
  text(ctx, `${aoa.toFixed(0)}°`, tx + 26, ty + 132, 18, aoa > 13 ? RED : TXT, 'center', 800);
  if (state.aero.stalled) text(ctx, 'STALL', cx, cy - 118, 30, RED, 'center', 900);
  else if (state.aero.buffet > 0.25) text(ctx, 'BUFFET', cx, cy - 118, 21, AMBER, 'center', 900);
}

function drawTapes(ctx, state) {
  const p = state.plane;
  // compass tape
  panel(ctx, 460, 14, 360, 38, 10);
  const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  for (let d = -40; d <= 40; d += 10) {
    const v = ((Math.round(hdg / 10) * 10 + d) % 360 + 360) % 360;
    const x = 640 + (v - hdg > 180 ? v - hdg - 360 : v - hdg < -180 ? v - hdg + 360 : v - hdg) * 4.4;
    if (x < 472 || x > 808) continue;
    const label = v === 0 ? 'N' : v === 90 ? 'E' : v === 180 ? 'S' : v === 270 ? 'W' : String(v / 10).padStart(2, '0');
    text(ctx, label, x, 40, 15, v % 90 === 0 ? AMBER : DIM, 'center');
  }
  ctx.fillStyle = AMBER; ctx.beginPath();
  ctx.moveTo(640, 56); ctx.lineTo(632, 66); ctx.lineTo(648, 66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(7,14,28,0.78)'; ctx.beginPath(); ctx.roundRect(602, 58, 76, 26, 8); ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, 640, 77, 16, TXT, 'center', 800);
  // speed tape (left) + altitude tape (right)
  const tape = (x, title, value, unit, step, fmt) => {
    panel(ctx, x, 252, 78, 240, 12);
    text(ctx, title, x + 39, 276, 13, DIM, 'center');
    for (let i = -3; i <= 3; i++) {
      const v = Math.round((value + i * step) / step) * step, y = 372 - (v - value) / step * 34;
      if (y < 306 || y > 446 || Math.abs(y - 372) < 30) continue; // titles + centre box stay clear
      text(ctx, fmt(v), x + 39, y + 5, 14.5, i === 0 ? 'transparent' : DIM, 'center');
    }
    ctx.fillStyle = 'rgba(255,211,77,0.92)'; ctx.beginPath(); ctx.roundRect(x + 6, 353, 66, 38, 8); ctx.fill();
    text(ctx, fmt(Math.round(value)), x + 39, 379, 22, '#14213a', 'center', 900);
    text(ctx, unit, x + 39, 482, 13, DIM, 'center');
  };
  tape(18, 'SPEED KT', p.speedKt, '', 20, v => String(v));
  tape(1184, 'ALT FT', p.altFt, '', 200, v => String(v));
  text(ctx, `VS ${p.vsiFpm >= 0 ? '+' : ''}${Math.round(p.vsiFpm)} FPM`, 1223, 516, 13.5,
    p.vsiFpm < -900 ? RED : DIM, 'center');
  text(ctx, `G ${state.tether.gLoad.toFixed(1)}`, 57, 516, 15.5,
    state.tether.gLoad > 4.6 ? RED : TXT, 'center', 800);
}

function drawSystems(ctx, state) {
  const x = 18, y = 576, w = 272;
  panel(ctx, x, y, w, 176, 14);
  const fp = fuelPct(state.fuel), hull = Math.round(state.dmg.hull / state.dmg.hullMax * 100);
  const cable = Math.round(state.dmg.cablePct);
  text(ctx, 'SYSTEMS', x + 14, y + 25, 14.5, DIM);
  text(ctx, state.fuel.bingo ? 'BINGO FUEL' : `ENDUR ${enduranceClock(state.fuel)}`,
    x + w - 14, y + 25, 14.5, state.fuel.bingo ? RED : GREEN, 'right', 800);
  const row = (label, pct, val, yy, color) => {
    text(ctx, label, x + 14, yy + 11, 15.5, TXT, 'left', 800);
    bar(ctx, x + 84, yy, 96, pct, color);
    text(ctx, val, x + w - 14, yy + 11, 15.5, TXT, 'right', 800);
  };
  row('FUEL', fp, `${fp}% ${enduranceClock(state.fuel)}`, y + 38, fp < 18 ? RED : fp < 35 ? AMBER : GREEN);
  row('HULL', hull, `${hull}%`, y + 66, hull < 55 ? RED : hull < 75 ? AMBER : GREEN);
  row('CABLE', cable, `${cable}%`, y + 94, cable < 60 ? RED : cable < 85 ? AMBER : GREEN);
  const trim = state.aero.trimDeg;
  text(ctx, `TRIM ${trim >= 0 ? '+' : ''}${trim.toFixed(1)}°`, x + 14, y + 132, 16, TXT, 'left', 800);
  text(ctx, `FLAP ${FLAP_NOTCHES[state.aero.flapIdx].deg}°`, x + 118, y + 132, 16, TXT, 'left', 800);
  text(ctx, state.aero.gearDown ? 'GEAR ▼' : 'GEAR ▲', x + w - 14, y + 132, 16,
    state.aero.gearDown ? GREEN : DIM, 'right', 800);
  text(ctx, `FLOW ${state.fuel.flowKgMin.toFixed(0)} KG/MIN · STALL ${state.plane.stallKt} KT`,
    x + 14, y + 158, 13.5, DIM);
}

function drawRadarAdf(ctx, state) {
  const x = 990, y = 576, w = 272, h = 176;
  panel(ctx, x, y, w, h, 14);
  const cx = x + 78, cy = y + 96, r = 64;
  ctx.strokeStyle = LINE; ctx.lineWidth = 1.6;
  for (const rr of [r, r * 0.66, r * 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  const plot = (o, color, size) => {
    const dx = o.x - state.plane.x, dz = o.z - state.plane.z;
    const sh = Math.sin(state.plane.heading), ch = Math.cos(state.plane.heading);
    const fwd = dx * sh + dz * ch, right = dx * ch - dz * sh;
    const px = cx + Math.max(-r, Math.min(r, right / 46)), py = cy - Math.max(-r, Math.min(r, fwd / 46));
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, size, 0, 7); ctx.fill();
  };
  for (const t of state.traffic) plot(t, '#ffd34d', 3.4);
  for (const rv of state.rivals) plot(rv, '#ff6a5a', 4);
  if (state.field.beacon) plot(state.field.beacon, '#7cfc9a', 5.5);
  if (state.field.deck) plot(state.field.deck, '#bff1ff', 5);
  if (state.lanterns) for (const l of state.lanterns.lanterns)
    plot(l, l.lit ? '#ffca6a' : 'rgba(150,175,205,0.7)', l.lit ? 3.6 : 2.6);
  ctx.fillStyle = '#fff'; ctx.beginPath();
  ctx.moveTo(cx, cy - 9); ctx.lineTo(cx - 6, cy + 7); ctx.lineTo(cx + 6, cy + 7); ctx.closePath(); ctx.fill();
  text(ctx, 'RADAR · ATC', x + 14, y + 25, 14.5, DIM);
  const adf = state.adf;
  text(ctx, adf ? `BCN ${adf.rangeNm.toFixed(1)} NM` : 'BCN —', x + w - 14, y + 27, 17,
    adf && adf.rangeNm < 0.6 ? GREEN : AMBER, 'right', 900);
  if (adf) { // ADF needle
    const nx = x + 208, ny = y + 84;
    ctx.strokeStyle = LINE; ctx.beginPath(); ctx.arc(nx, ny, 30, 0, 7); ctx.stroke();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.sin(adf.relRad) * 26, ny - Math.cos(adf.relRad) * 26); ctx.stroke();
    text(ctx, 'ADF', nx, ny + 50, 13.5, DIM, 'center');
  }
  const near = state.nearestTraffic;
  text(ctx, near ? `${near.id} • ${state.nearestNm.toFixed(1)} NM` : 'NO TRAFFIC',
    x + w - 14, y + 150, 16, near && state.nearestNm < 0.4 ? RED : TXT, 'right', 800);
  text(ctx, `${state.traffic.length} TRACKS`, x + w - 14, y + 168, 12.5, DIM, 'right');
}

function drawChecklist(ctx, state) {
  if (!state.showChecklist) return;
  const list = state.activeChecklist, x = 880, y = 104, w = 272;
  const h = 52 + list.items.length * 30;
  panel(ctx, x, y, w, h, 14);
  text(ctx, `${list.kind === 'landing' ? 'LANDING CHECK' : 'TAKEOFF CHECK'} ${checklistLabel(list)}`,
    x + 16, y + 32, 18, checklistLabel(list).startsWith(String(list.items.length)) ? GREEN : AMBER, 'left', 900);
  list.items.forEach((item, i) => {
    const yy = y + 66 + i * 30;
    ctx.strokeStyle = item.done ? GREEN : DIM; ctx.lineWidth = 2.4;
    ctx.strokeRect(x + 16, yy - 15, 18, 18);
    if (item.done) { ctx.beginPath(); ctx.moveTo(x + 19, yy - 6); ctx.lineTo(x + 24, yy - 1);
      ctx.lineTo(x + 32, yy - 13); ctx.strokeStyle = GREEN; ctx.stroke(); }
    text(ctx, `${i + 1}  ${item.name}`, x + 46, yy, 16, item.done ? GREEN : TXT);
  });
}

function drawIls(ctx, state) {
  if (!state.ils) return;
  const cx = 640, cy = 372;
  ctx.strokeStyle = 'rgba(124,252,154,0.9)'; ctx.lineWidth = 3;
  const locX = cx + state.ils.locDots * 52;
  ctx.beginPath(); ctx.moveTo(locX, cy - 92); ctx.lineTo(locX, cy + 92); ctx.stroke();
  const gsY = cy - state.ils.gsDots * 40;
  ctx.beginPath(); ctx.moveTo(cx - 92, gsY); ctx.lineTo(cx + 92, gsY); ctx.stroke();
  panel(ctx, 440, 96, 400, 44, 10);
  text(ctx, `ILS ${state.ils.rangeNm.toFixed(1)} NM · DECK ${state.ils.deckHeaveM >= 0 ? '+' : ''}${state.ils.deckHeaveM} M · CRAB ${state.ils.crabDeg}°`,
    640, 125, 17, GREEN, 'center', 800);
}

export function drawHud(ctx, state) {
  drawTapes(ctx, state);
  drawHorizon(ctx, state);
  drawIls(ctx, state);
  drawSystems(ctx, state);
  drawRadarAdf(ctx, state);
  drawChecklist(ctx, state);
  // sortie + objective (top-left)
  panel(ctx, 18, 14, 348, 88, 12);
  text(ctx, state.sortie.name.toUpperCase(), 32, 40, 18, TXT, 'left', 900);
  text(ctx, state.objectiveText, 32, 62, 14.5, AMBER);
  const dsp = state.dispatchInfo;
  // shortened + auto-fit so the dispatch line always ends inside the
  // 392 px panel (text starts x34, panel edge x410) in every shot
  const dspLine = dsp ? `SHIFT ${dsp.shiftIdx + 1}/12 · FRONT +${dsp.windDeltaKt}KT · PAY x${dsp.rewardMult}`
    : HARBOUR_NAME.toUpperCase();
  let dspSize = 13.5;
  ctx.font = `800 ${dspSize}px system-ui, sans-serif`;
  while (ctx.measureText(dspLine).width > 318 && dspSize > 11) {
    dspSize -= 0.5; ctx.font = `800 ${dspSize}px system-ui, sans-serif`;
  }
  text(ctx, dspLine, 32, 86, dspSize, GREEN, 'left', 800);
  // checklist / beacon chip (top-right)
  const chip = `CHK ${checklistLabel(state.activeChecklist)}${state.adf ? ` • BCN ${state.adf.rangeNm.toFixed(1)} NM` : ''}`;
  panel(ctx, 990, 14, 272, 76, 10);
  text(ctx, chip, 1126, 40, 17.5, GREEN, 'center', 900);
  const li = state.lanternInfo;
  const lanternLine = li
    ? (li.litCount >= 12 ? 'LANTERN 12/12 · CORRIDOR LIT'
      : `LANTERN ${li.litCount}/12 · NEXT ${li.homing.rangeNm.toFixed(1)} NM`)
    : 'LANTERN —/12';
  text(ctx, lanternLine, 1126, 68, 15.5, AMBER, 'center', 900);
  // ATC ticker (bottom centre)
  panel(ctx, 360, 752, 560, 36, 10);
  text(ctx, state.atcLine, 640, 776, 15.5, DIM, 'center');
  // diegetic callout
  if (state.callout) {
    ctx.font = '900 30px system-ui, sans-serif';
    const w = ctx.measureText(state.callout).width + 44;
    ctx.beginPath(); ctx.roundRect(640 - w / 2, 150, w, 52, 14);
    ctx.fillStyle = 'rgba(255,211,77,0.96)'; ctx.fill();
    ctx.strokeStyle = '#14213a'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, state.callout, 640, 187, 30, '#14213a', 'center', 900);
  }
  if (state.warning) {
    ctx.font = '900 24px system-ui, sans-serif';
    const w = ctx.measureText(state.warning).width + 40;
    ctx.beginPath(); ctx.roundRect(640 - w / 2, 214, w, 44, 12);
    ctx.fillStyle = 'rgba(190,32,24,0.94)'; ctx.fill();
    text(ctx, state.warning, 640, 245, 24, '#fff', 'center', 900);
  }
  if (state.msg) {
    ctx.font = '800 18px system-ui, sans-serif';
    const mw = ctx.measureText(state.msg).width + 36;
    ctx.beginPath(); ctx.roundRect(640 - mw / 2, 700, mw, 34, 10);
    ctx.fillStyle = 'rgba(7,14,28,0.82)'; ctx.fill();
    ctx.strokeStyle = LINE; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, state.msg, 640, 723, 18, TXT, 'center', 800);
  }
  if (state.paused) { panel(ctx, 520, 330, 240, 84, 16);
    text(ctx, 'PAUSED', 640, 382, 34, TXT, 'center', 900); }
}

// Lantern Harbour backdrop: lighthouse beam, quay cranes, cargo ship and
// lantern buoys with water reflections — the place every sortie flies from.
function drawHarbourBackdrop(ctx, state) {
  const horizon = 512;
  ctx.fillStyle = 'rgba(10,24,44,0.88)';
  ctx.fillRect(0, horizon, 1280, 288); // harbour water
  // quay skyline + cranes (right side, behind panels' right edge)
  ctx.fillStyle = '#12263f';
  ctx.fillRect(880, horizon - 26, 400, 26);
  for (const cx of [950, 1080, 1200]) {
    ctx.fillRect(cx, horizon - 128, 12, 104);
    ctx.fillRect(cx - 58, horizon - 128, 128, 10);
    ctx.fillRect(cx + 58, horizon - 118, 3, 44);
    ctx.fillStyle = '#ffd34d'; ctx.fillRect(cx + 50, horizon - 76, 18, 12);
    ctx.fillStyle = '#12263f';
  }
  // cargo ship with container stacks + lantern string
  ctx.fillStyle = '#0d1e33';
  ctx.beginPath(); ctx.moveTo(660, horizon - 4); ctx.lineTo(880, horizon - 4);
  ctx.lineTo(852, horizon + 22); ctx.lineTo(688, horizon + 22); ctx.closePath(); ctx.fill();
  const boxCols = ['#c65a3a', '#2f7f8f', '#c9a13b', '#4a6fa5', '#7a4a8f'];
  boxCols.forEach((c, i) => { ctx.fillStyle = c;
    ctx.fillRect(692 + i * 34, horizon - 30 - (i % 2) * 16, 30, 15);
    ctx.fillRect(692 + i * 34, horizon - 15, 30, 13); });
  ctx.fillStyle = '#e8eef4'; ctx.fillRect(838, horizon - 52, 30, 48);
  ctx.fillStyle = '#ffe9a3';
  for (let i = 0; i < 9; i++) { ctx.beginPath();
    ctx.arc(676 + i * 24, horizon - 44 + Math.sin(i * 1.1) * 5, 3.2, 0, 7); ctx.fill(); }
  // lighthouse on the breakwater, beam sweeping the roads
  const lx = 612, ly = horizon;
  ctx.fillStyle = '#0d1e33'; ctx.fillRect(lx - 70, ly - 8, 150, 14);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#e84f3d' : '#f2f5f8';
    const w = 30 - i * 3; ctx.fillRect(lx - w / 2, ly - 34 - i * 26, w, 26); }
  ctx.fillStyle = '#14213a'; ctx.fillRect(lx - 13, ly - 182, 26, 20);
  const beamA = Math.sin(state.t * 0.45) * 0.5 - 0.35;
  const grad = ctx.createLinearGradient(lx, ly - 172, lx + Math.cos(beamA) * 460, ly - 172 + Math.sin(beamA) * 460);
  grad.addColorStop(0, 'rgba(255,233,163,0.55)'); grad.addColorStop(1, 'rgba(255,233,163,0)');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(lx, ly - 172);
  ctx.lineTo(lx + Math.cos(beamA - 0.07) * 460, ly - 172 + Math.sin(beamA - 0.07) * 460);
  ctx.lineTo(lx + Math.cos(beamA + 0.07) * 460, ly - 172 + Math.sin(beamA + 0.07) * 460);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(lx, ly - 172, 8, 0, 7); ctx.fillStyle = '#fff3c4'; ctx.fill();
  // lantern buoys + reflections
  for (let i = 0; i < 7; i++) {
    const bx = 640 + i * 92, by = horizon + 52 + (i % 3) * 34;
    ctx.fillStyle = i % 2 ? '#ffd34d' : '#ff8a5a';
    ctx.beginPath(); ctx.arc(bx, by, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,211,77,0.35)';
    ctx.fillRect(bx - 2, by + 8, 4, 26 + (i % 3) * 10);
  }
  ctx.fillStyle = 'rgba(255,233,163,0.30)';
  ctx.fillRect(lx - 3, ly + 10, 6, 92); // lighthouse reflection
}

export function drawMenu(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#2a3f7d'); g.addColorStop(0.55, '#c96a4a'); g.addColorStop(0.64, '#f2a65a');
  g.addColorStop(0.65, '#1d4258'); g.addColorStop(1, '#10283e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  ctx.beginPath(); ctx.arc(1010, 470, 52, 0, 7); ctx.fillStyle = '#fff3c4'; ctx.fill();
  drawHarbourBackdrop(ctx, state);
  drawAircraft(ctx, 950, 252, 400, -0.4, state.aircraft.hue, { flame: true, t: state.t, hook: true });
  text(ctx, 'SALTWIND', 52, 92, 64, '#fff', 'left', 900);
  text(ctx, 'LANTERN RUN v3 — STORM-SEASON SKYHOOK COURIER', 56, 128, 22, AMBER, 'left', 800);
  text(ctx, 'Light the 12 harbour lanterns before the front snuffs them.', 56, 158, 18, TXT);
  text(ctx, 'A 3.8G whip buys +195 kt, paid in fuel, cable and hull.', 56, 182, 18, TXT);
  panel(ctx, 48, 188, 560, 292, 16);
  text(ctx, 'MODE  (UP / DOWN or click)', 72, 224, 16, DIM);
  MODES.forEach((m, i) => {
    const y = 258 + i * 44, sel = i === state.modeIdx;
    if (sel) { ctx.fillStyle = 'rgba(255,211,77,0.92)'; ctx.beginPath();
      ctx.roundRect(64, y - 28, 528, 40, 10); ctx.fill(); }
    text(ctx, `${i + 1}. ${m.name}`, 80, y, 21, sel ? '#14213a' : TXT, 'left', 800);
  });
  panel(ctx, 48, 496, 560, 176, 16);
  const a = state.aircraft, s = state.sortie;
  text(ctx, `AIRCRAFT LEFT/RIGHT   ${a.name} · ${a.role}`, 72, 532, 18, TXT, 'left', 800);
  text(ctx, `SORTIE  Tab   ${s.name} · ${BIOMES.find(b => b.id === s.biome).name}`, 72, 566, 18, TXT);
  text(ctx, `WEATHER  Q   ${WEATHER_CELLS[state.weatherIdx].name} · ${LIGHT_PHASES[state.lightIdx].name} (E)`, 72, 598, 18, TXT);
  text(ctx, 'ENTER  briefing, then fly      H  hangar / upgrades', 72, 640, 18, AMBER, 'left', 800);
  panel(ctx, 656, 496, 576, 176, 16);
  const dsp = state.dispatchInfo;
  text(ctx, '12 dispatch shifts · front walks the 8 biomes', 680, 532, 18, TXT, 'left', 800);
  text(ctx, dsp ? `Shift ${dsp.shiftIdx + 1}: ${dsp.shift.name} · ${dsp.label}` : '', 680, 562, 17, GREEN, 'left', 800);
  text(ctx, '12 lanterns · 8 aircraft · 24 sorties · 8 weather cells', 680, 594, 17, TXT);
  text(ctx, 'Space latch/release · B flaps · G gear · T/R trim · 1-5 checklist', 680, 626, 16, DIM);
  text(ctx, 'Arrows/WASD fly · Shift/Ctrl throttle · X drop cargo · P pause', 680, 652, 16, DIM);
}

export function drawBriefing(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#16294d'); g.addColorStop(0.5, '#3d3a63'); g.addColorStop(1, '#0d1b30');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  const a = fleetStats(state.aircraftIdx, state.tiers), s = state.sortie;
  const season = state.dispatch, dsp = state.dispatchInfo
    || dispatchForSortie(season ? season.shiftIdx : 0, s.biome);
  text(ctx, `SALTWIND LANTERN RUN v3 · ${s.name.toUpperCase()}`, 40, 46, 29, '#fff', 'left', 900);
  text(ctx, `${MODES[state.modeIdx].name} · ${WEATHER_CELLS[state.weatherIdx].name} · ${LIGHT_PHASES[state.lightIdx].name} · wind ${s.windKt} kt + front ${dsp.windDeltaKt} kt · par ${s.parSec}s · pay x${dsp.rewardMult}`,
    40, 74, 16.5, AMBER);
  // aircraft cutaway: title clear above, labels in the four corners, the
  // airframe between them touching no text
  panel(ctx, 32, 90, 430, 334, 16);
  text(ctx, `${a.name} — ${a.role}`, 52, 122, 20, TXT, 'left', 800);
  drawAircraft(ctx, 247, 222, 238, -0.05, a.hue, { hook: true, gear: true, t: state.t });
  ctx.strokeStyle = LINE; ctx.lineWidth = 1.6;
  for (const [x1, y1, x2, y2, label, align] of [
    [330, 196, 442, 152, `ADF ${a.adfNm} NM`, 'right'],
    [150, 252, 52, 300, `WINCH ${a.winchG}G`, 'left'],
    [140, 190, 52, 152, `WIRE ${a.wireKt} KT`, 'left'],
    [352, 238, 442, 300, `STALL ${a.stallKt} KT`, 'right']]) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2 - 8); ctx.stroke();
    text(ctx, label, x2, y2, 14.5, DIM, align, 800);
  }
  const rows = [['WEIGHT', `${Math.round(a.weightKg)} KG`, a.weightKg / 60],
    ['FUEL', `${a.fuelKg} KG · BINGO 18%`, a.fuelKg / 12],
    ['CARGO', `${a.cargoKg} KG MAX`, a.cargoKg / 26],
    ['CG', `${a.cgPct}% MAC`, a.cgPct * 2.4]];
  rows.forEach(([label, val, pct], i) => {
    const y = 326 + i * 25;
    text(ctx, label, 52, y + 11, 14.5, DIM, 'left', 800);
    bar(ctx, 132, y, 138, Math.min(100, pct), i === 1 ? AMBER : GREEN);
    text(ctx, val, 442, y + 11, 14.5, TXT, 'right', 800);
  });
  // upgrades: pips end well before the tier name, nothing clipped
  panel(ctx, 32, 438, 430, 194, 16);
  text(ctx, 'UPGRADES  (H cycle system, U fit next tier)', 52, 470, 15.5, DIM, 'left', 800);
  UPGRADE_SYSTEMS.forEach((sys, i) => {
    const y = 500 + i * 28, sel = i === state.upgradeSel;
    text(ctx, sys.name, 52, y, 16.5, sel ? AMBER : TXT, 'left', sel ? 900 : 700);
    for (let t = 0; t < 4; t++) {
      ctx.fillStyle = t <= state.tiers[i] ? GREEN : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.roundRect(196 + t * 34, y - 13, 27, 14, 4); ctx.fill();
    }
    text(ctx, UPGRADE_TIERS[state.tiers[i]], 442, y, 14, DIM, 'right');
  });
  // archipelago route map: islands, the 12-lantern chain, storm front,
  // carrier and harbour — the world the sortie flies through
  panel(ctx, 478, 90, 400, 296, 16);
  const litN = state.lanterns ? state.lanterns.litCount : 0;
  text(ctx, `ARCHIPELAGO ROUTE · LANTERN ${litN}/12 LIT`, 498, 118, 16, AMBER, 'left', 900);
  const mx = 494, my = 130, mw = 368, mh = 216;
  const sea = ctx.createLinearGradient(0, my, 0, my + mh);
  sea.addColorStop(0, '#274b6e'); sea.addColorStop(1, '#173650');
  ctx.fillStyle = sea; ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  // islands
  for (const [ix, iy, iw, ih] of [[0.16,0.3,86,34],[0.62,0.18,104,40],[0.38,0.62,92,36],
      [0.82,0.55,78,30],[0.12,0.82,96,34],[0.7,0.86,88,32]]) {
    ctx.beginPath(); ctx.ellipse(mx + ix * mw, my + iy * mh, iw / 2, ih / 2, 0, 0, 7);
    ctx.fillStyle = '#2e6b5e'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(mx + ix * mw - iw * 0.12, my + iy * mh - ih * 0.16,
      iw * 0.3, ih * 0.3, 0, 0, 7);
    ctx.fillStyle = '#4a9a7a'; ctx.fill();
  }
  // storm front band across the north-east with rain hatching
  ctx.save(); ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 10); ctx.clip();
  ctx.fillStyle = 'rgba(30,42,72,0.82)';
  ctx.beginPath(); ctx.moveTo(mx + mw * 0.52, my); ctx.lineTo(mx + mw, my);
  ctx.lineTo(mx + mw, my + mh * 0.52); ctx.lineTo(mx + mw * 0.72, my + mh * 0.34);
  ctx.lineTo(mx + mw * 0.58, my + mh * 0.16); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,255,0.5)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const rx = mx + mw * (0.6 + (i % 8) * 0.05), ry = my + 14 + Math.floor(i / 8) * 44 + (i % 3) * 12;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 20); ctx.stroke();
  }
  ctx.restore();
  // storm label sits in the empty north-west sea, clear of the lantern
  // chain (11/12 ride the north-east corner under the front band)
  text(ctx, `STORM FRONT +${dsp.windDeltaKt}KT`, mx + 12, my + 20, 13.5, '#bcd8ff', 'left', 900);
  text(ctx, 'snuffs lit lanterns', mx + 12, my + 37, 12, '#9fc6e8', 'left', 600);
  // lantern chain route: S-curve harbour (SW) to carrier roads (NE)
  const chainPts = [];
  for (let i = 0; i < 12; i++) {
    const f = i / 11;
    chainPts.push({ x: mx + 58 + f * (mw - 150) + Math.sin(f * 5.2) * 26,
      y: my + mh - 30 - f * (mh - 64) });
  }
  ctx.beginPath();
  chainPts.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
  ctx.strokeStyle = 'rgba(255,211,77,0.85)'; ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 6]); ctx.stroke(); ctx.setLineDash([]);
  chainPts.forEach((pt, i) => {
    const lit = i < litN, next = i === litN;
    if (lit) { ctx.beginPath(); ctx.arc(pt.x, pt.y, 13, 0, 7);
      ctx.fillStyle = 'rgba(255,190,90,0.35)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(pt.x, pt.y, next ? 8 : 6.5, 0, 7);
    ctx.fillStyle = lit ? '#ffca6a' : '#5a708c'; ctx.fill();
    ctx.strokeStyle = next ? '#ffd34d' : '#0b1526'; ctx.lineWidth = next ? 3 : 1.6; ctx.stroke();
    text(ctx, String(i + 1), pt.x, pt.y + 3.5, 9.5, lit ? '#14213a' : '#dfeaf6', 'center', 900);
  });
  // harbour town (SW) + carrier (NE) markers
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i < 8; i++) ctx.fillRect(mx + 14 + (i % 4) * 11, my + mh - 26 + Math.floor(i / 4) * 11, 7, 8);
  text(ctx, 'HARBOUR', mx + 12, my + mh - 40, 11.5, '#ffe9a3', 'left', 900);
  const cvx = mx + mw - 52, cvy = my + mh - 44;
  ctx.save(); ctx.translate(cvx, cvy); ctx.rotate(-0.5);
  ctx.fillStyle = '#8fb4d8'; ctx.fillRect(-26, -6, 52, 12);
  ctx.fillStyle = '#eaf6ff'; ctx.fillRect(8, -11, 10, 6); ctx.restore();
  text(ctx, 'CARRIER', cvx, cvy + 24, 11.5, '#bff1ff', 'center', 900);
  text(ctx, 'lit legs shelter from shear · low pass lights next · 40cr/lit',
    498, 372, 12.5, DIM, 'left', 600);
  // 24 sorties, compact under the map
  panel(ctx, 478, 398, 400, 234, 16);
  text(ctx, '24 NAMED SORTIES · 8 BIOMES', 498, 424, 15.5, DIM, 'left', 800);
  SORTIES.forEach((so, i) => {
    const col = i < 12 ? 0 : 1, rowI = i % 12;
    const x = 498 + col * 196, y = 448 + rowI * 15.5;
    const sel = so === s;
    if (sel) { ctx.fillStyle = 'rgba(255,211,77,0.9)'; ctx.beginPath();
      ctx.roundRect(x - 7, y - 12, 190, 16, 6); ctx.fill(); }
    text(ctx, so.name, x, y, 12.5, sel ? '#14213a' : TXT, 'left', sel ? 900 : 600);
  });
  // weather cells, front marker on the cell the front is feeding
  panel(ctx, 894, 90, 354, 238, 16);
  text(ctx, '8 WEATHER CELLS', 914, 122, 17, DIM, 'left', 800);
  WEATHER_CELLS.forEach((w, i) => {
    const y = 148 + i * 23, sel = i === state.weatherIdx;
    text(ctx, `${w.name} · ${w.windKt}kt`, 914, y, 15.5, sel ? AMBER : TXT, 'left', sel ? 900 : 600);
  });
  text(ctx, `Front over ${dsp.frontBiome.name}: +${dsp.windDeltaKt} kt here, pay x${dsp.rewardMult}`,
    914, 322, 14.5, GREEN, 'left', 800);
  // harbour league: player + 8 rivals, points and last-shift gain
  panel(ctx, 894, 342, 354, 290, 16);
  text(ctx, `HARBOUR LEAGUE · YOU #${season ? playerRank(season) : 9} OF 9`, 914, 374, 17, DIM, 'left', 800);
  if (season) leagueTable(season).forEach((row, i) => {
    const y = 402 + i * 26;
    if (row.player) { ctx.fillStyle = 'rgba(255,211,77,0.18)'; ctx.beginPath();
      ctx.roundRect(906, y - 19, 330, 25, 7); ctx.fill(); }
    ctx.fillStyle = `hsl(${row.hue} 75% 58%)`; ctx.beginPath(); ctx.arc(926, y - 5, 7, 0, 7); ctx.fill();
    text(ctx, `${i + 1}. ${row.name}`, 942, y, 15.5, row.player ? AMBER : TXT, 'left', row.player ? 900 : 700);
    text(ctx, `${row.points} pts`, 1146, y, 15.5, TXT, 'right', 800);
    text(ctx, row.delta ? `+${row.delta}` : '—', 1228, y, 14.5, GREEN, 'right', 800);
  });
  // dispatch season strip: 12 shifts, front + reputation unlocks + contracts
  panel(ctx, 32, 646, 1216, 122, 16);
  const rep = season ? season.reputation : 0;
  text(ctx, `DISPATCH SEASON · SHIFT ${dsp.shiftIdx + 1}/12 ${dsp.shift.name.toUpperCase()} · REP ${rep} ${repTier(rep).name.toUpperCase()} · ${unlockedShifts(rep)}/12 SHIFTS UNLOCKED · N NEXT SHIFT`,
    52, 678, 16.5, TXT, 'left', 900);
  DISPATCH_SHIFTS.forEach((sh, i) => {
    const x = 52 + i * 62, y = 692, cur = i === dsp.shiftIdx, locked = rep < sh.repReq;
    ctx.fillStyle = cur ? AMBER : locked ? 'rgba(255,255,255,0.14)' : 'rgba(124,252,154,0.55)';
    ctx.beginPath(); ctx.roundRect(x, y, 52, 26, 7); ctx.fill();
    text(ctx, locked ? `R${sh.repReq}` : String(i + 1), x + 26, y + 18, 14,
      cur ? '#14213a' : locked ? DIM : '#0d2a18', 'center', 900);
  });
  const gold = contractProgress(state.stats).filter(c => c.grade === 'gold').length;
  text(ctx, `16 contracts · ${gold} gold · ${CONTRACTS[state.contractIdx % 16].name} gold ${CONTRACTS[state.contractIdx % 16].gold}`,
    812, 710, 15.5, AMBER, 'left', 800);
  text(ctx, 'ENTER launch · Esc menu · Tab sortie · Q weather · E light · LEFT/RIGHT aircraft',
    52, 748, 16.5, AMBER, 'left', 800);
}

export function drawDebrief(ctx, state) {
  ctx.fillStyle = 'rgba(8,16,30,0.88)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 110, 700, 580, 20);
  text(ctx, state.resultTitle, 640, 180, 40, state.resultOk ? GREEN : RED, 'center', 900);
  text(ctx, state.resultLine, 640, 218, 19, TXT, 'center');
  const rows = [
    ['Score', state.score], ['Whips / surge peak', `${state.stats.whips} / ${state.stats.surgeKt} kt`],
    ['Rings / gates', `${state.stats.gates}`], ['Wake-stalls', state.stats.wakeStalls],
    ['Fuel left', `${fuelPct(state.fuel)}%`], ['Hull / cable', `${Math.round(state.dmg.hull)}% / ${Math.round(state.dmg.cablePct)}%`],
    ['Checklists complete', state.stats.checklists], ['Near misses', state.stats.nearMiss],
    ...(state.dispatchRecord ? [['Dispatch shift',
      `${state.dispatchRecord.shiftIdx + 1}/12 · ${state.dispatchRecord.credits} cr · rep ${state.dispatchRecord.reputation} · league #${state.dispatchRecord.playerRank}`]] : []),
  ];
  rows.forEach(([k, v], i) => {
    const y = 272 + i * 38;
    text(ctx, k, 360, y, 19, DIM); text(ctx, String(v), 920, y, 19, TXT, 'right', 800);
  });
  const grades = contractProgress(state.stats);
  text(ctx, `Contracts: ${grades.filter(g => g.grade === 'gold').length} gold · ` +
    `${grades.filter(g => g.grade === 'silver').length} silver · ` +
    `${grades.filter(g => g.grade === 'bronze').length} bronze`, 640, 604, 19, AMBER, 'center', 800);
  text(ctx, 'ENTER fly again · Esc menu', 640, 650, 18, TXT, 'center', 800);
}
