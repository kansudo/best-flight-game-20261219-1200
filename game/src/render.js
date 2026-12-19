// Chase-view renderer: projected archipelago, lit instruments, the mailplane in frame.
import { DEG, angleDiff, bearingToTarget, distanceToTarget, headingDeg, targetIsland } from './flight.js';
import { runwayAltitude } from './world.js';

export function project(state, view, x, y, alt) {
  const dx = x - state.x, dy = y - state.y;
  const s = Math.sin(state.heading), c = Math.cos(state.heading);
  const fwd = dx * s + dy * c, lat = dx * c - dy * s;
  if (fwd < 30) return null;
  const focal = view.h * 0.95;
  return { x: view.w / 2 + lat / fwd * focal, y: view.horizon - (alt - state.alt) / fwd * focal, scale: focal / fwd, fwd };
}

export function drawScene(ctx, w, h, state, world, now) {
  const view = { w, h, horizon: h * 0.47 + state.pitch * h * 0.55 + state.bank * h * 0.03 };
  const wx = state.weather;
  const sky = ctx.createLinearGradient(0, 0, 0, view.horizon);
  sky.addColorStop(0, wx.sky[0]); sky.addColorStop(1, wx.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, view.horizon + 2);
  drawSunAndStars(ctx, w, view, state, now);
  drawClouds(ctx, w, h, state, view, now);
  const sea = ctx.createLinearGradient(0, view.horizon, 0, h);
  sea.addColorStop(0, wx.sea); sea.addColorStop(1, shade(wx.sea, -38));
  ctx.fillStyle = sea; ctx.fillRect(0, view.horizon, w, h - view.horizon);
  drawWaves(ctx, w, h, state, view, now);
  const sorted = [...world.islands].sort((a, b) => dist(state, b) - dist(state, a));
  for (const isl of sorted) drawIsland(ctx, state, view, isl, now);
  for (const ring of state.rings) drawRing(ctx, state, view, ring, now);
  drawTargetBeacon(ctx, state, view, world, now);
  if (wx.rain > 0) drawRain(ctx, w, h, wx, now);
  if (wx.fog > 0.15) { ctx.fillStyle = `rgba(226,232,235,${wx.fog * 0.34})`; ctx.fillRect(0, view.horizon - h * 0.16, w, h * 0.42); }
  const shakeX = Math.sin(now * 31) * state.shake * 4, shakeY = Math.cos(now * 27) * state.shake * 3;
  drawMailplane(ctx, w / 2 + shakeX, h * 0.61 + shakeY, Math.min(w, h) * 0.0022, state, now);
}

function dist(state, isl) { return Math.hypot(state.x - isl.x, state.y - isl.y); }

function drawSunAndStars(ctx, w, view, state, now) {
  const night = state.weather.light < 0.5;
  if (night) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 130; i++) { const x = (i * 173.3) % w, y = (i * 97.7) % (view.horizon * 0.92); ctx.globalAlpha = 0.35 + (i % 5) / 8; ctx.fillRect(x, y, 2, 2); }
    ctx.globalAlpha = 1;
  }
  const sx = w * 0.78, sy = view.horizon * (night ? 0.34 : 0.52);
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
  glow.addColorStop(0, night ? 'rgba(240,244,255,0.95)' : 'rgba(255,214,120,0.95)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, 7); ctx.fill();
  ctx.fillStyle = night ? '#eef2ff' : '#ffd97a'; ctx.beginPath(); ctx.arc(sx, sy, night ? 24 : 34, 0, 7); ctx.fill();
  if (night) { ctx.fillStyle = state.weather.sky[0]; ctx.beginPath(); ctx.arc(sx + 15, sy - 8, 19, 0, 7); ctx.fill(); }
}

function drawClouds(ctx, w, h, state, view, now) {
  ctx.fillStyle = state.weather.light < 0.5 ? 'rgba(120,140,180,0.5)' : 'rgba(255,255,255,0.88)';
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 389 + now * (4 + state.weather.wind)) % (w + 320)) - 160;
    const cy = 34 + (i * 67) % Math.max(60, view.horizon * 0.62);
    const s = 17 + (i % 5) * 9;
    for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.18, 0.7], [0.85, 0.15, 0.75], [0.2, -0.3, 0.62]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, s * r, s * r * 0.42, 0, 0, 7); ctx.fill();
    }
  }
}

function drawWaves(ctx, w, h, state, view, now) {
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const t = ((i / 22) + (now * state.speed * 0.004) % (1 / 22)) ** 1.7;
    const y = view.horizon + 8 + t * (h - view.horizon);
    ctx.beginPath();
    for (let x = -20; x < w + 20; x += 46) ctx.lineTo(x, y + Math.sin(x * 0.02 + i * 2 + now * 2) * 2.5);
    ctx.stroke();
  }
}

function islandPolygon(ctx, state, view, isl, shrink, altScale) {
  ctx.beginPath(); let started = false;
  for (let i = 0; i <= 22; i++) {
    const a = i / 22 * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 3 + isl.seed % 9) * 0.14 + Math.cos(a * 5 + isl.seed % 7) * 0.08;
    const p = project(state, view, isl.x + Math.cos(a) * isl.radius * shrink * wobble, isl.y + Math.sin(a) * isl.radius * shrink * wobble, isl.height * altScale);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath(); return started;
}

function drawIsland(ctx, state, view, isl, now) {
  const d = dist(state, isl);
  if (d > 15000) return;
  const centre = project(state, view, isl.x, isl.y, isl.height * 1.5);
  if (!centre && d > isl.radius) return;
  if (islandPolygon(ctx, state, view, isl, 1, 0.06)) { ctx.fillStyle = '#e9d8a6'; ctx.fill(); }
  if (islandPolygon(ctx, state, view, isl, 0.86, 0.9)) { ctx.fillStyle = `hsl(${128 + isl.hue} 42% ${state.weather.light < 0.5 ? 24 : 36}%)`; ctx.fill(); }
  if (islandPolygon(ctx, state, view, isl, 0.5, 1.9)) { ctx.fillStyle = `hsl(${105 + isl.hue} 38% ${state.weather.light < 0.5 ? 20 : 30}%)`; ctx.fill(); }
  // Contour rings and tree clusters so the island reads as relief, not a flat board.
  for (const [shrink, altScale] of [[0.72, 1.25], [0.38, 2.15]]) {
    if (islandPolygon(ctx, state, view, isl, shrink, altScale)) {
      ctx.strokeStyle = 'rgba(20,60,35,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  if (d < 6500) {
    for (let i = 0; i < 26; i++) {
      const a = (isl.seed % 628) / 100 + i * 2.39996, rr = isl.radius * (0.25 + ((i * 37) % 55) / 100);
      const p = project(state, view, isl.x + Math.cos(a) * rr, isl.y + Math.sin(a) * rr, isl.height * (1 - (rr / isl.radius) ** 2) + 14);
      if (!p) continue;
      const tr = Math.min(17, Math.max(2, p.scale * 26));
      ctx.fillStyle = `hsl(${120 + isl.hue} 45% ${state.weather.light < 0.5 ? 16 : 24}%)`;
      ctx.beginPath(); ctx.arc(p.x, p.y, tr, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(p.x - tr * 0.3, p.y - tr * 0.35, tr * 0.45, 0, 7); ctx.fill();
    }
  }
  if (centre && d < 7000) {
    const s = Math.min(25, Math.max(2, centre.scale * 60));
    // village houses + lighthouse, lit at night
    for (let i = 0; i < 9; i++) {
      const hx = centre.x + Math.sin(isl.seed + i * 2.4) * s * 2.6, hy = centre.y + Math.cos(isl.seed + i * 1.9) * s * 0.8;
      ctx.fillStyle = ['#fff3e0', '#ffe0b2', '#f8bbd0'][i % 3]; ctx.fillRect(hx - s * 0.32, hy - s * 0.3, s * 0.64, s * 0.5);
      ctx.fillStyle = '#b23a2e'; ctx.beginPath(); ctx.moveTo(hx - s * 0.42, hy - s * 0.3); ctx.lineTo(hx, hy - s * 0.72); ctx.lineTo(hx + s * 0.42, hy - s * 0.3); ctx.fill();
      if (state.weather.light < 0.6) { ctx.fillStyle = '#ffd166'; ctx.fillRect(hx - 2, hy - s * 0.14, 4, 4); }
    }
    if (isl.id % 3 === 0) {
      ctx.fillStyle = '#f8f9fa'; ctx.fillRect(centre.x + s * 2.2, centre.y - s * 2.4, s * 0.5, s * 2.4);
      ctx.fillStyle = '#e63946'; ctx.fillRect(centre.x + s * 2.2, centre.y - s * 1.7, s * 0.5, s * 0.5);
      const beam = 0.25 + 0.2 * Math.sin(now * 1.4 + isl.id);
      ctx.fillStyle = `rgba(255,209,102,${beam})`;
      ctx.beginPath(); ctx.moveTo(centre.x + s * 2.45, centre.y - s * 2.45); ctx.lineTo(centre.x + s * 9, centre.y - s * 3.4); ctx.lineTo(centre.x + s * 9, centre.y - s * 1.4); ctx.fill();
    }
    if (isl.id === state.mission.to) {
      ctx.font = `700 ${Math.max(13, Math.min(22, centre.scale * 280))}px Georgia, serif`;
      ctx.textAlign = 'center';
      const label = isl.name + (isl.airfield ? ' ✈' : '');
      const tw = ctx.measureText(label).width + 26, ly = centre.y - s * 3.4;
      ctx.fillStyle = 'rgba(9,32,42,0.72)'; roundRect(ctx, centre.x - tw / 2, ly - 24, tw, 34, 17); ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.lineWidth = 1.6; roundRect(ctx, centre.x - tw / 2, ly - 24, tw, 34, 17); ctx.stroke();
      ctx.fillStyle = '#fff8e6'; ctx.fillText(label, centre.x, ly);
    }
  }
  if (isl.airfield) drawRunway(ctx, state, view, isl, now);
}

function drawRunway(ctx, state, view, isl, now) {
  const a = isl.runwayHeading * DEG, L = isl.runwayLength / 2, W = 46;
  const corners = [[-W, -L], [W, -L], [W, L], [-W, L]].map(([lat, lon]) => project(state, view,
    isl.x + Math.sin(a) * lon + Math.cos(a) * lat, isl.y + Math.cos(a) * lon - Math.sin(a) * lat, runwayAltitude(isl)));
  if (corners.some((p) => !p)) return;
  ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
  ctx.fillStyle = '#3d4451'; ctx.fill(); ctx.strokeStyle = '#f8f9fa'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.setLineDash([10, 9]); ctx.lineWidth = 3;
  const midA = project(state, view, isl.x - Math.sin(a) * L, isl.y - Math.cos(a) * L, runwayAltitude(isl) + 1);
  const midB = project(state, view, isl.x + Math.sin(a) * L, isl.y + Math.cos(a) * L, runwayAltitude(isl) + 1);
  if (midA && midB) { ctx.beginPath(); ctx.moveTo(midA.x, midA.y); ctx.lineTo(midB.x, midB.y); ctx.stroke(); }
  ctx.setLineDash([]);
  // threshold lights, chasing toward the runway
  for (let i = 0; i < 9; i++) {
    const t = -L + (i / 8) * isl.runwayLength;
    for (const side of [-1, 1]) {
      const p = project(state, view, isl.x + Math.sin(a) * t + Math.cos(a) * W * side, isl.y + Math.cos(a) * t - Math.sin(a) * W * side, runwayAltitude(isl) + 3);
      if (!p) continue;
      const on = (Math.floor(now * 3) + i) % 3 !== 0;
      ctx.fillStyle = on ? '#ffe66d' : '#b08900';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(8, Math.max(2, p.scale * 14)), 0, 7); ctx.fill();
    }
  }
}

function drawRing(ctx, state, view, ring, now) {
  const p = project(state, view, ring.x, ring.y, ring.alt);
  if (!p || p.fwd > 9000) return;
  const r = Math.max(7, ring.radius * p.scale);
  ctx.lineWidth = Math.max(3, r * 0.09);
  ctx.strokeStyle = ring.passed ? 'rgba(80,220,140,0.85)' : '#ffb703';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = ring.passed ? 'rgba(80,220,140,0.4)' : 'rgba(255,183,3,0.45)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.98, r * 1.16, 0, 0, 7); ctx.stroke();
  // pennants on the hoop
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + now * 0.4;
    ctx.fillStyle = i % 2 ? '#e4572e' : '#fff8e6';
    ctx.beginPath(); const px = p.x + Math.cos(a) * r * 0.82, py = p.y + Math.sin(a) * r;
    ctx.moveTo(px, py); ctx.lineTo(px + 13, py + 5); ctx.lineTo(px, py + 10); ctx.fill();
  }
}

function drawTargetBeacon(ctx, state, view, world, now) {
  const t = targetIsland(state, world);
  const p = project(state, view, t.x, t.y, t.height + 60);
  if (!p) return;
  const grad = ctx.createLinearGradient(0, p.y - 260, 0, p.y);
  grad.addColorStop(0, 'rgba(255,209,102,0)'); grad.addColorStop(1, 'rgba(255,209,102,0.5)');
  ctx.fillStyle = grad; ctx.fillRect(p.x - 7, p.y - 260, 14, 260);
  ctx.fillStyle = '#ffd166'; ctx.font = '26px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('▼', p.x, p.y - 268 - Math.sin(now * 3) * 6);
}

function drawRain(ctx, w, h, wx, now) {
  ctx.strokeStyle = 'rgba(210,230,245,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
  const n = Math.round(130 * wx.rain);
  for (let i = 0; i < n; i++) {
    const x = (i * 97.3 + now * 260) % w, y = (i * 61.7 + now * 720) % h;
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

export function drawMailplane(ctx, cx, cy, u, state, now) {
  // True chase view from behind and slightly above: the tail is nearest the
  // camera (large, low in frame), the nose and propeller are far (small, high).
  const ac = state.aircraft;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.bank * 0.72); ctx.scale(u * 1.04, u * 0.8); // foreshortening: wider than tall
  // exhaust puffs trailing toward the camera
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-16 - i * 10, 58 + i * 7 + Math.sin(now * 9 + i) * 3, 5 + i * 2.6, 0, 7); ctx.fill(); }

  // main wing: wide, slightly swept back toward the camera, tips thinner (farther feel)
  const wing = (side) => {
    const tipY = 6 - state.bank * side * 20;
    ctx.beginPath();
    ctx.moveTo(side * 14, -34);                       // root leading edge (toward nose)
    ctx.lineTo(side * 172, tipY - 14);                // tip leading edge
    ctx.lineTo(side * 178, tipY + 4);                 // tip trailing edge
    ctx.lineTo(side * 18, 8);                         // root trailing edge
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -36, 0, 12);
    g.addColorStop(0, shade(ac.paint, 38)); g.addColorStop(1, shade(ac.paint, -30));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(20,30,40,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = ac.accent;                        // tip band
    ctx.beginPath();
    ctx.moveTo(side * 138, tipY - 11); ctx.lineTo(side * 172, tipY - 14);
    ctx.lineTo(side * 178, tipY + 4); ctx.lineTo(side * 140, tipY + 2); ctx.closePath(); ctx.fill();
    // aileron line + roundel on the upper surface
    ctx.strokeStyle = 'rgba(20,30,40,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 60, -2 - state.bank * side * 8); ctx.lineTo(side * 150, tipY + 1); ctx.stroke();
    ctx.fillStyle = '#fff8e6'; ctx.beginPath(); ctx.ellipse(side * 104, -12 - state.bank * side * 13, 16, 10, side * 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#bc4749'; ctx.beginPath(); ctx.ellipse(side * 104, -12 - state.bank * side * 13, 8.5, 5.5, side * 0.12, 0, 7); ctx.fill();
    // strut down to the fuselage + wingtip light
    ctx.strokeStyle = 'rgba(30,40,50,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(side * 18, 30); ctx.lineTo(side * 92, -6 - state.bank * side * 11); ctx.stroke();
    ctx.fillStyle = side < 0 ? '#ff5964' : '#6bf178';
    ctx.beginPath(); ctx.arc(side * 176, tipY - 4, 5.5, 0, 7); ctx.fill();
  };
  wing(-1); wing(1);

  // fuselage in foreshortening: narrow nose far away, wide tail near the camera
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, shade(ac.paint, -38)); body.addColorStop(0.42, shade(ac.paint, 30));
  body.addColorStop(0.62, shade(ac.paint, 8)); body.addColorStop(1, shade(ac.paint, -38));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-11, -82);                                // nose, far and small
  ctx.quadraticCurveTo(0, -92, 11, -82);
  ctx.quadraticCurveTo(24, -40, 30, 6);                // widening toward camera
  ctx.quadraticCurveTo(34, 48, 24, 78);
  ctx.quadraticCurveTo(12, 92, 0, 92);                 // tail cone, nearest
  ctx.quadraticCurveTo(-12, 92, -24, 78);
  ctx.quadraticCurveTo(-34, 48, -30, 6);
  ctx.quadraticCurveTo(-24, -40, -11, -82);
  ctx.fill(); ctx.strokeStyle = 'rgba(20,30,40,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // spine highlight running away from the camera
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, -78); ctx.quadraticCurveTo(3, -10, 0, 84); ctx.stroke();
  // mail stripe + sacks slung either side of the rear fuselage
  ctx.fillStyle = ac.accent; ctx.fillRect(-29, 44, 58, 10);
  ctx.fillStyle = '#8a6d3b';
  for (const sx of [-34, 34]) { ctx.beginPath(); ctx.ellipse(sx, 40, 14, 19, sx * 0.012, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff8e6'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✉', -34, 46); ctx.fillText('✉', 34, 46);

  // canopy on top of the fuselage, pilot seen from behind
  const glass = ctx.createLinearGradient(0, -46, 0, 16);
  glass.addColorStop(0, 'rgba(200,240,255,0.96)'); glass.addColorStop(1, 'rgba(70,130,170,0.92)');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -16, 17, 32, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(0, -4, 10, 0, 7); ctx.fill();   // helmet, back of head
  ctx.fillStyle = '#f2cc8f'; ctx.fillRect(-11, -12, 22, 6);                            // goggle strap
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(-6, -30, 5, 13, 0.25, 0, 7); ctx.stroke();             // glass glint

  // tailplane nearest the camera, below the fin
  ctx.fillStyle = shade(ac.paint, -6);
  ctx.beginPath();
  ctx.moveTo(-72, 66); ctx.lineTo(-14, 54); ctx.lineTo(14, 54); ctx.lineTo(72, 66);
  ctx.lineTo(62, 84); ctx.lineTo(-62, 84); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.5)'; ctx.stroke();
  ctx.fillStyle = ac.accent; ctx.fillRect(-72, 66, 18, 14); ctx.fillRect(54, 66, 18, 14);
  // vertical fin rising from the tail toward the viewer, accent rudder
  ctx.beginPath();
  ctx.moveTo(-4, 88); ctx.quadraticCurveTo(-6, 34, 2, 6);      // leading edge sweeping up-forward
  ctx.quadraticCurveTo(14, 22, 15, 52); ctx.lineTo(13, 88); ctx.closePath();
  ctx.fillStyle = ac.accent; ctx.fill(); ctx.strokeStyle = 'rgba(20,30,40,0.5)'; ctx.stroke();
  ctx.strokeStyle = 'rgba(20,30,40,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(8, 30); ctx.lineTo(9, 86); ctx.stroke();   // rudder hinge

  // propeller at the far nose: a vertical disc seen from behind, foreshortened
  ctx.save(); ctx.translate(0, -88);
  ctx.beginPath(); ctx.ellipse(0, 0, 38, 17, 0, 0, 7); ctx.clip();
  ctx.fillStyle = 'rgba(40,40,45,0.20)'; ctx.fillRect(-38, -17, 76, 34);
  ctx.scale(1, 0.45); ctx.rotate(now * 42);
  ctx.fillStyle = 'rgba(60,45,30,0.9)';
  ctx.fillRect(-38, -4, 76, 8); ctx.fillRect(-4, -38, 8, 76);
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,40,45,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -88, 38, 17, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = '#333'; ctx.beginPath(); ctx.ellipse(0, -88, 8, 6, 0, 0, 7); ctx.fill();  // spinner

  // landing gear hanging below the wing roots
  if (state.gear) {
    ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = 5;
    for (const sx of [-38, 38]) {
      ctx.beginPath(); ctx.moveTo(sx * 0.55, 18); ctx.lineTo(sx, 74); ctx.stroke();
      ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.ellipse(sx, 84, 11, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ced4da'; ctx.beginPath(); ctx.arc(sx, 84, 5, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawHud(ctx, w, h, state, world) {
  const t = targetIsland(state, world);
  panel(ctx, 16, 14, 492, 92);
  ctx.fillStyle = '#ffd166'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(state.mission.title.toUpperCase(), 32, 40);
  ctx.fillStyle = '#f4f1de'; ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillText(state.mission.brief, 32, 64);
  ctx.fillStyle = '#a8dadc'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`Rings ${state.ringsPassed}/${state.rings.length}  Score ${state.score}  ${fmtTime(state.time)}/par ${fmtTime(state.mission.par)}  Reward ${state.mission.reward}  ${state.cargo.weight}kg${state.cargo.fragile ? ' fragile' : ''}`, 32, 88);

  panel(ctx, w - 316, 14, 300, 92);
  ctx.fillStyle = '#ffd166'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText(`${state.weather.name} · wind ${state.weather.wind} m/s`, w - 300, 40);
  ctx.fillStyle = '#f4f1de'; ctx.font = '15px system-ui, sans-serif';
  const rel = angleDiff(bearingToTarget(state, world), state.heading);
  const arrow = Math.abs(rel) < 0.15 ? '↑ ahead' : rel > 0 ? '→ right' : '← left';
  ctx.fillText(`${t.name} ${arrow} · ${(distanceToTarget(state, world) / 1000).toFixed(1)} km`, w - 300, 64);
  ctx.fillStyle = state.gear ? '#6bf178' : '#ffb4a2'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`GEAR ${state.gear ? 'DOWN' : 'UP (G)'}   FLAPS ${state.flaps ? 'DOWN' : 'UP (F)'}`, w - 300, 88);

  drawMinimap(ctx, w - 196, 118, 180, state, world);
  drawInstruments(ctx, w, h, state);

  if (state.messageTime > 0 && state.message) {
    ctx.font = '700 21px Georgia, serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(state.message).width + 44;
    panel(ctx, (w - tw) / 2, 122, tw, 44);
    ctx.fillStyle = '#fff8e6'; ctx.fillText(state.message, w / 2, 151);
  }
  if (state.stall) {
    ctx.fillStyle = 'rgba(180,20,20,0.88)'; roundRect(ctx, w / 2 - 150, 178, 300, 46, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — nose down!', w / 2, 209);
  }
  if (state.fuel < 18 && !state.finished) {
    ctx.fillStyle = '#ffb703'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.fuel <= 0 ? 'ENGINE OUT — glide to a runway!' : 'LOW FUEL', w / 2, 246);
  }
}

function drawInstruments(ctx, w, h, state) {
  const pw = 640, px = (w - pw) / 2, py = h - 148;
  panel(ctx, px, py, pw, 118);
  gauge(ctx, px + 78, py + 52, 46, 'ALT m', Math.round(state.alt), state.alt / 1600);
  gauge(ctx, px + 196, py + 52, 46, 'SPD km/h', Math.round(state.speed * 3.6), state.speed / 120);
  gauge(ctx, px + 314, py + 52, 46, 'HDG °', String(Math.round(headingDeg(state))).padStart(3, '0'), headingDeg(state) / 360);
  gauge(ctx, px + 432, py + 52, 46, 'FUEL', Math.round(state.fuel), state.fuel / state.aircraft.fuel, state.fuel < 18);
  // artificial horizon + hull/throttle bars
  const hx = px + 545, hy = py + 46;
  ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, 34, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-state.bank); ctx.translate(0, state.pitch * 46);
  ctx.fillStyle = '#4cc9f0'; ctx.fillRect(-50, -70, 100, 70);
  ctx.fillStyle = '#8a6d3b'; ctx.fillRect(-50, 0, 100, 70);
  ctx.fillStyle = '#fff'; ctx.fillRect(-50, -1.5, 100, 3);
  ctx.restore();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(hx, hy, 34, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(hx - 22, hy); ctx.lineTo(hx - 7, hy); ctx.lineTo(hx, hy + 6); ctx.lineTo(hx + 7, hy); ctx.lineTo(hx + 22, hy); ctx.stroke();
  bar(ctx, px + 505, py + 92, 82, 'THR', state.throttle, '#ffd166');
  bar(ctx, px + 505, py + 106, 82, 'HULL', state.hull / state.aircraft.hull, state.hull < 35 ? '#ff5964' : '#6bf178');
}

function gauge(ctx, cx, cy, r, label, value, frac, warn = false) {
  ctx.fillStyle = '#101820'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = warn ? '#ff5964' : '#c99700'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9)); ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = '#ff5964'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11)); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff8e6'; ctx.font = '800 19px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillText(String(value), cx, cy + r - 14);
  ctx.fillStyle = '#a8dadc'; ctx.font = '700 11px system-ui, sans-serif'; ctx.fillText(label, cx, cy + r + 13);
}

function bar(ctx, x, y, wdt, label, frac, color) {
  ctx.fillStyle = '#a8dadc'; ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(label, x - 34, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, x, y - 4, wdt, 8, 4); ctx.fill();
  ctx.fillStyle = color; roundRect(ctx, x, y - 4, wdt * Math.max(0, Math.min(1, frac)), 8, 4); ctx.fill();
}

function drawMinimap(ctx, x, y, size, state, world) {
  panel(ctx, x, y, size, size);
  const scale = size / 19000, cx = x + size / 2, cy = y + size / 2;
  for (const isl of world.islands) {
    ctx.fillStyle = isl.id === state.mission.to ? '#ffd166' : isl.airfield ? '#7fc8bc' : '#4a7c59';
    ctx.beginPath(); ctx.arc(cx + isl.x * scale, cy - isl.y * scale, Math.max(2.5, isl.radius * scale), 0, 7); ctx.fill();
  }
  for (const ring of state.rings) { ctx.strokeStyle = ring.passed ? '#6bf178' : '#ffb703'; ctx.beginPath(); ctx.arc(cx + ring.x * scale, cy - ring.y * scale, 4, 0, 7); ctx.stroke(); }
  ctx.save(); ctx.translate(cx + state.x * scale, cy - state.y * scale); ctx.rotate(state.heading);
  ctx.fillStyle = '#ff5964'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#a8dadc'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('CHART', x + 10, y + 16);
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(9,32,42,0.78)'; roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 1.6; roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function fmtTime(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${String(s).padStart(2, '0')}`; }
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt)), g = Math.max(0, Math.min(255, (n >> 8 & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}
