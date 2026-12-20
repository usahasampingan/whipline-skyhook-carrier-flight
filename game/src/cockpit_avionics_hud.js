// cockpit_avionics_hud.js — artificial horizon + pitch ladder + flight-path
// vector + AOA tape, speed/altitude tapes, compass, systems panel
// (fuel/bingo, hull, cable, trim, flap), radar + ADF, ILS needles,
// checklist panel, ATC ticker, diegetic callouts, menu/briefing/debrief.
// step/check surface: drawHud(), drawMenu(), drawBriefing(), drawDebrief().
import { AIRCRAFT, UPGRADE_SYSTEMS, UPGRADE_TIERS, fleetStats } from './aircraft_fleet_8.js';
import { SORTIES, BIOMES } from './sorties_biomes_24.js';
import { WEATHER_CELLS, LIGHT_PHASES } from './weather_cells_8.js';
import { RIVAL_PILOTS } from './rival_pilots_ai_8.js';
import { MODES, CONTRACTS, contractProgress } from './contracts_modes_16x5.js';
import { FLAP_NOTCHES } from './aero_trim_stall.js';
import { fuelPct, enduranceClock } from './fuel_reserve_burn.js';
import { checklistLabel } from './approach_landing_physics.js';
import { drawAircraft } from './world_terrain_weather_3d.js';

const INK = 'rgba(7,14,28,0.78)', LINE = 'rgba(140,220,255,0.55)';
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
    const y = pitchPx - deg * 3.4, w = deg % 20 === 0 ? 150 : 96;
    ctx.strokeStyle = 'rgba(160,235,255,0.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(-34, y); ctx.moveTo(34, y); ctx.lineTo(w, y); ctx.stroke();
    text(ctx, String(Math.abs(deg)), -w - 8, y + 5, 14, DIM, 'right');
    text(ctx, String(Math.abs(deg)), w + 8, y + 5, 14, DIM, 'left');
  }
  // horizon line with centre gap
  ctx.strokeStyle = '#bff1ff'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-215, pitchPx); ctx.lineTo(-46, pitchPx);
  ctx.moveTo(46, pitchPx); ctx.lineTo(215, pitchPx); ctx.stroke();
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
  const aoa = state.aero.aoaDeg, tx = cx + 252, ty = cy - 74;
  panel(ctx, tx, ty, 58, 148, 10);
  text(ctx, 'AOA', tx + 29, ty + 22, 14, DIM, 'center');
  const frac = Math.max(0, Math.min(1, aoa / 18));
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(tx + 14, ty + 34, 30, 82, 6); ctx.fill();
  ctx.fillStyle = aoa > 13 ? RED : aoa > 10 ? AMBER : GREEN;
  ctx.beginPath(); ctx.roundRect(tx + 14, ty + 116 - frac * 82, 30, Math.max(5, frac * 82), 6); ctx.fill();
  text(ctx, `${aoa.toFixed(0)}°`, tx + 29, ty + 140, 19, aoa > 13 ? RED : TXT, 'center', 800);
  if (state.aero.stalled) text(ctx, 'STALL', cx, cy - 118, 30, RED, 'center', 900);
  else if (state.aero.buffet > 0.25) text(ctx, 'BUFFET', cx, cy - 118, 21, AMBER, 'center', 900);
}

function drawTapes(ctx, state) {
  const p = state.plane;
  // compass tape
  panel(ctx, 440, 14, 400, 40, 10);
  const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  for (let d = -40; d <= 40; d += 10) {
    const v = ((Math.round(hdg / 10) * 10 + d) % 360 + 360) % 360;
    const x = 640 + (v - hdg > 180 ? v - hdg - 360 : v - hdg < -180 ? v - hdg + 360 : v - hdg) * 4.4;
    if (x < 452 || x > 828) continue;
    const label = v === 0 ? 'N' : v === 90 ? 'E' : v === 180 ? 'S' : v === 270 ? 'W' : String(v / 10).padStart(2, '0');
    text(ctx, label, x, 40, 15, v % 90 === 0 ? AMBER : DIM, 'center');
  }
  ctx.fillStyle = AMBER; ctx.beginPath();
  ctx.moveTo(640, 56); ctx.lineTo(632, 66); ctx.lineTo(648, 66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(7,14,28,0.78)'; ctx.beginPath(); ctx.roundRect(602, 58, 76, 26, 8); ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, 640, 77, 16, TXT, 'center', 800);
  // speed tape (left) + altitude tape (right)
  const tape = (x, title, value, unit, step, fmt) => {
    panel(ctx, x, 236, 92, 272, 12);
    text(ctx, title, x + 46, 262, 14, DIM, 'center');
    for (let i = -3; i <= 3; i++) {
      const v = Math.round((value + i * step) / step) * step, y = 372 - (v - value) / step * 34;
      text(ctx, fmt(v), x + 46, y + 5, 15, i === 0 ? 'transparent' : DIM, 'center');
    }
    ctx.fillStyle = 'rgba(255,211,77,0.92)'; ctx.beginPath(); ctx.roundRect(x + 8, 352, 76, 40, 8); ctx.fill();
    text(ctx, fmt(Math.round(value)), x + 46, 379, 24, '#14213a', 'center', 900);
    text(ctx, unit, x + 46, 500, 13, DIM, 'center');
  };
  tape(18, 'SPEED KT', p.speedKt, '', 20, v => String(v));
  tape(1170, 'ALT FT', p.altFt, '', 200, v => String(v));
  text(ctx, `VS ${p.vsiFpm >= 0 ? '+' : ''}${Math.round(p.vsiFpm)} FPM`, 1216, 528, 14,
    p.vsiFpm < -900 ? RED : DIM, 'center');
  text(ctx, `G ${state.tether.gLoad.toFixed(1)}`, 64, 528, 16,
    state.tether.gLoad > 4.6 ? RED : TXT, 'center', 800);
}

function drawSystems(ctx, state) {
  const x = 18, y = 556, w = 308;
  panel(ctx, x, y, w, 196, 14);
  const fp = fuelPct(state.fuel), hull = Math.round(state.dmg.hull / state.dmg.hullMax * 100);
  const cable = Math.round(state.dmg.cablePct);
  text(ctx, 'SYSTEMS', x + 16, y + 28, 15, DIM);
  text(ctx, state.fuel.bingo ? 'BINGO FUEL' : `ENDUR ${enduranceClock(state.fuel)}`,
    x + w - 16, y + 28, 15, state.fuel.bingo ? RED : GREEN, 'right', 800);
  const row = (label, pct, val, yy, color) => {
    text(ctx, label, x + 16, yy + 12, 16, TXT, 'left', 800);
    bar(ctx, x + 92, yy, 128, pct, color);
    text(ctx, val, x + w - 16, yy + 12, 16, TXT, 'right', 800);
  };
  row('FUEL', fp, `${fp}% ${enduranceClock(state.fuel)}`, y + 44, fp < 18 ? RED : fp < 35 ? AMBER : GREEN);
  row('HULL', hull, `${hull}%`, y + 76, hull < 55 ? RED : hull < 75 ? AMBER : GREEN);
  row('CABLE', cable, `${cable}%`, y + 108, cable < 60 ? RED : cable < 85 ? AMBER : GREEN);
  const trim = state.aero.trimDeg;
  text(ctx, `TRIM ${trim >= 0 ? '+' : ''}${trim.toFixed(1)}°`, x + 16, y + 152, 17, TXT, 'left', 800);
  text(ctx, `FLAP ${FLAP_NOTCHES[state.aero.flapIdx].deg}°`, x + 128, y + 152, 17, TXT, 'left', 800);
  text(ctx, state.aero.gearDown ? 'GEAR ▼' : 'GEAR ▲', x + w - 16, y + 152, 17,
    state.aero.gearDown ? GREEN : DIM, 'right', 800);
  text(ctx, `FLOW ${state.fuel.flowKgMin.toFixed(0)} KG/MIN · STALL ${state.plane.stallKt} KT`,
    x + 16, y + 180, 14, DIM);
}

function drawRadarAdf(ctx, state) {
  const x = 954, y = 556, w = 308, h = 196;
  panel(ctx, x, y, w, h, 14);
  const cx = x + 86, cy = y + 104, r = 72;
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
  ctx.fillStyle = '#fff'; ctx.beginPath();
  ctx.moveTo(cx, cy - 9); ctx.lineTo(cx - 6, cy + 7); ctx.lineTo(cx + 6, cy + 7); ctx.closePath(); ctx.fill();
  text(ctx, 'RADAR · ATC', x + 16, y + 28, 15, DIM);
  const adf = state.adf;
  text(ctx, adf ? `BCN ${adf.rangeNm.toFixed(1)} NM` : 'BCN —', x + w - 16, y + 30, 18,
    adf && adf.rangeNm < 0.6 ? GREEN : AMBER, 'right', 900);
  if (adf) { // ADF needle
    const nx = x + 238, ny = y + 92;
    ctx.strokeStyle = LINE; ctx.beginPath(); ctx.arc(nx, ny, 34, 0, 7); ctx.stroke();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.sin(adf.relRad) * 30, ny - Math.cos(adf.relRad) * 30); ctx.stroke();
    text(ctx, 'ADF', nx, ny + 56, 14, DIM, 'center');
  }
  const near = state.nearestTraffic;
  text(ctx, near ? `${near.id} • ${state.nearestNm.toFixed(1)} NM` : 'NO TRAFFIC',
    x + w - 16, y + 168, 17, near && state.nearestNm < 0.4 ? RED : TXT, 'right', 800);
  text(ctx, `${state.traffic.length} TRACKS`, x + w - 16, y + 188, 13, DIM, 'right');
}

function drawChecklist(ctx, state) {
  if (!state.showChecklist) return;
  const list = state.activeChecklist, x = 954, y = 96, w = 308;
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
  panel(ctx, 18, 14, 392, 74, 12);
  text(ctx, state.sortie.name.toUpperCase(), 34, 42, 19, TXT, 'left', 900);
  text(ctx, state.objectiveText, 34, 68, 15.5, AMBER);
  // checklist / beacon chip (top-right)
  const chip = `CHK ${checklistLabel(state.activeChecklist)}${state.adf ? ` • BCN ${state.adf.rangeNm.toFixed(1)} NM` : ''}`;
  panel(ctx, 954, 14, 308, 44, 10);
  text(ctx, chip, 1108, 43, 19, GREEN, 'center', 900);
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
  if (state.msg) text(ctx, state.msg, 640, 724, 19, TXT, 'center', 800);
  if (state.paused) { panel(ctx, 520, 330, 240, 84, 16);
    text(ctx, 'PAUSED', 640, 382, 34, TXT, 'center', 900); }
}

export function drawMenu(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#1d4e89'); g.addColorStop(0.6, '#7db8dd'); g.addColorStop(1, '#2a5d7a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  drawAircraft(ctx, 930, 300, 460, -0.42, state.aircraft.hue, { flame: true, t: state.t, hook: true });
  text(ctx, 'WHIPLINE', 56, 104, 76, '#fff', 'left', 900);
  text(ctx, 'SKYHOOK & CARRIER FLIGHT SIM', 60, 140, 24, AMBER, 'left', 800);
  text(ctx, 'Every tether whip trades G-load for Mach surge, fuel burn & hull stress.', 60, 172, 18, TXT);
  panel(ctx, 48, 196, 560, 300, 16);
  text(ctx, 'MODE  (↑↓ or click)', 72, 232, 16, DIM);
  MODES.forEach((m, i) => {
    const y = 266 + i * 44, sel = i === state.modeIdx;
    if (sel) { ctx.fillStyle = 'rgba(255,211,77,0.92)'; ctx.beginPath();
      ctx.roundRect(64, y - 28, 528, 40, 10); ctx.fill(); }
    text(ctx, `${i + 1}. ${m.name}`, 80, y, 21, sel ? '#14213a' : TXT, 'left', 800);
  });
  panel(ctx, 48, 512, 560, 168, 16);
  const a = state.aircraft, s = state.sortie;
  text(ctx, `AIRCRAFT ←→   ${a.name} · ${a.role}`, 72, 548, 19, TXT, 'left', 800);
  text(ctx, `SORTIE  Tab   ${s.name} · ${BIOMES.find(b => b.id === s.biome).name}`, 72, 582, 18, TXT);
  text(ctx, `WEATHER  Q   ${WEATHER_CELLS[state.weatherIdx].name} · ${LIGHT_PHASES[state.lightIdx].name} (E)`, 72, 614, 18, TXT);
  text(ctx, 'ENTER  briefing → fly      H  hangar / upgrades', 72, 650, 18, AMBER, 'left', 800);
  panel(ctx, 656, 512, 576, 168, 16);
  text(ctx, '8 aircraft · 40 upgrades · 24 sorties · 8 weather cells', 680, 548, 18, TXT, 'left', 800);
  text(ctx, '8 rival pilots · 14 live ATC tracks · 16 contracts · 5 modes', 680, 580, 18, TXT);
  text(ctx, 'Space latch/release · B flaps · G gear · T/R trim · 1-5 checklist', 680, 614, 17, DIM);
  text(ctx, 'Arrows/WASD fly · Shift/Ctrl throttle · X drop cargo · P pause', 680, 644, 17, DIM);
}

export function drawBriefing(ctx, state) {
  ctx.fillStyle = '#0d1b30'; ctx.fillRect(0, 0, 1280, 800);
  const a = fleetStats(state.aircraftIdx, state.tiers), s = state.sortie;
  text(ctx, `BRIEFING — ${s.name.toUpperCase()}`, 40, 52, 32, '#fff', 'left', 900);
  text(ctx, `${MODES[state.modeIdx].name} · ${WEATHER_CELLS[state.weatherIdx].name} · ${LIGHT_PHASES[state.lightIdx].name} · wind ${s.windKt} kt · par ${s.parSec}s`,
    40, 82, 17, AMBER);
  // cutaway + weight/fuel/CG
  panel(ctx, 32, 104, 452, 330, 16);
  text(ctx, `${a.name} — ${a.role}`, 52, 138, 20, TXT, 'left', 800);
  drawAircraft(ctx, 258, 226, 360, -0.06, a.hue, { hook: true, gear: true, t: state.t });
  ctx.strokeStyle = LINE; ctx.lineWidth = 1.6;
  for (const [x1, y1, x2, y2, label] of [
    [300, 196, 404, 158, `ADF ${a.adfNm} NM`], [150, 262, 62, 304, `WINCH ${a.winchG}G`],
    [110, 200, 52, 166, `WIRE ${a.wireKt} KT`], [380, 238, 452, 288, `STALL ${a.stallKt} KT`]]) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    text(ctx, label, x2, y2 - 6, 14, DIM, x2 > 300 ? 'right' : 'left', 800);
  }
  const rows = [['WEIGHT', `${Math.round(a.weightKg)} KG`, a.weightKg / 60],
    ['FUEL', `${a.fuelKg} KG · BINGO 18%`, a.fuelKg / 12],
    ['CARGO', `${a.cargoKg} KG MAX`, a.cargoKg / 26],
    ['CG', `${a.cgPct}% MAC`, a.cgPct * 2.4]];
  rows.forEach(([label, val, pct], i) => {
    const y = 322 + i * 27;
    text(ctx, label, 52, y + 12, 15, DIM, 'left', 800);
    bar(ctx, 140, y, 190, Math.min(100, pct), i === 1 ? AMBER : GREEN);
    text(ctx, val, 466, y + 12, 15, TXT, 'right', 800);
  });
  // upgrades
  panel(ctx, 32, 448, 452, 212, 16);
  text(ctx, 'UPGRADES  (H to cycle system, U to fit next tier)', 52, 482, 16, DIM, 'left', 800);
  UPGRADE_SYSTEMS.forEach((sys, i) => {
    const y = 514 + i * 29, sel = i === state.upgradeSel;
    text(ctx, sys.name, 52, y, 17, sel ? AMBER : TXT, 'left', sel ? 900 : 700);
    for (let t = 0; t < 4; t++) {
      ctx.fillStyle = t <= state.tiers[i] ? GREEN : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.roundRect(250 + t * 40, y - 14, 32, 15, 4); ctx.fill();
    }
    text(ctx, UPGRADE_TIERS[state.tiers[i]], 466, y, 14, DIM, 'right');
  });
  // 24 sorties
  panel(ctx, 500, 104, 404, 556, 16);
  text(ctx, '24 NAMED SORTIES · 8 BIOMES', 520, 138, 17, DIM, 'left', 800);
  SORTIES.forEach((so, i) => {
    const col = i < 12 ? 0 : 1, rowI = i % 12;
    const x = 520 + col * 196, y = 170 + rowI * 40;
    const sel = so === s;
    if (sel) { ctx.fillStyle = 'rgba(255,211,77,0.9)'; ctx.beginPath();
      ctx.roundRect(x - 8, y - 22, 192, 34, 8); ctx.fill(); }
    text(ctx, so.name, x, y, 14.5, sel ? '#14213a' : TXT, 'left', sel ? 900 : 600);
    text(ctx, BIOMES.find(b => b.id === so.biome).name, x, y + 15, 12, sel ? '#445' : DIM);
  });
  // weather + rivals + contracts
  panel(ctx, 920, 104, 328, 268, 16);
  text(ctx, '8 WEATHER CELLS', 940, 138, 17, DIM, 'left', 800);
  WEATHER_CELLS.forEach((w, i) => {
    const y = 166 + i * 26, sel = i === state.weatherIdx;
    text(ctx, `${w.name} · ${w.windKt}kt`, 940, y, 15.5, sel ? AMBER : TXT, 'left', sel ? 900 : 600);
  });
  panel(ctx, 920, 386, 328, 274, 16);
  text(ctx, '8 RIVAL PILOTS', 940, 420, 17, DIM, 'left', 800);
  RIVAL_PILOTS.forEach((r, i) => {
    const y = 448 + i * 26;
    ctx.fillStyle = `hsl(${r.hue} 75% 58%)`; ctx.beginPath(); ctx.arc(950, y - 5, 7, 0, 7); ctx.fill();
    text(ctx, `${r.name} — ${r.motto}`, 966, y, 14.5, TXT);
  });
  panel(ctx, 32, 674, 1216, 96, 16);
  const gold = contractProgress(state.stats).filter(c => c.grade === 'gold').length;
  text(ctx, `16 CONTRACTS · ${gold} GOLD SO FAR · ${CONTRACTS[state.contractIdx % 16].name}: ${CONTRACTS[state.contractIdx % 16].metric} gold ${CONTRACTS[state.contractIdx % 16].gold}`,
    52, 708, 17, TXT, 'left', 800);
  text(ctx, 'ENTER launch · Esc menu · Tab sortie · Q weather · E light · ←→ aircraft', 52, 742, 17, AMBER, 'left', 800);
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
