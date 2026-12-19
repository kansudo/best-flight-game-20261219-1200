// Skyward Post entry point: title, flight, results, screenshot staging.
import { AIRCRAFT, DENSITY_LINE, MODES } from './data.js';
import { buildMissions, buildWorld, missionForMode, runwayAltitude } from './world.js';
import { DEG, createFlight, stepFlight } from './flight.js';
import { drawHud, drawScene, fmtTime } from './render.js';
import { createInput } from './input.js';
import { chime, startAudio, updateAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
const world = buildWorld();
const missions = buildMissions(world);
const input = createInput(canvas);

let progress = { stars: 0, mission: 0, aircraft: 'kestrel' };
try { progress = { ...progress, ...JSON.parse(localStorage.getItem('skyward-post') || '{}') }; } catch { /* fresh logbook */ }
function saveProgress() { try { localStorage.setItem('skyward-post', JSON.stringify(progress)); } catch { /* private mode */ } }

let screen = 'title';
let modeId = 'campaign';
let aircraft = AIRCRAFT.find((a) => a.id === progress.aircraft) || AIRCRAFT[0];
let state = null;
let lastRings = 0;

function newFlight(missionIndex = progress.mission) {
  const mission = missionForMode(modeId, missions, missionIndex);
  state = createFlight(aircraft, mission, world, modeId);
  lastRings = 0;
  return state;
}
newFlight();

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

function showTitle() {
  screen = 'title';
  const mission = missionForMode(modeId, missions, progress.mission);
  overlay.innerHTML = `<div class="panel">
    <h1>✉ SKYWARD POST</h1>
    <p class="tagline">Fly the mail between island airfields. Thread the rings, mind the weather, land gently.</p>
    <p class="density">${DENSITY_LINE}</p>
    <div class="modes">${MODES.map((m) => `<button data-mode="${m.id}" class="${m.id === modeId ? 'selected' : ''}"><b>${m.name}</b><span>${m.blurb}</span></button>`).join('')}</div>
    <div class="plane-picker">${AIRCRAFT.map((a) => {
      const locked = progress.stars < a.stars;
      return `<button data-plane="${a.id}" class="${a.id === aircraft.id ? 'selected' : ''} ${locked ? 'locked' : ''}" ${locked ? 'disabled' : ''}>✈ ${a.name}${locked ? ` · ★${a.stars}` : ''}</button>`;
    }).join('')}</div>
    <p class="controls">Next route: <b>${mission.title}</b> — ${mission.brief} Par ${fmtTime(mission.par)}, reward ${mission.reward}.<br>
    <b>W/S</b> throttle · <b>←→ / A D</b> bank · <b>↑↓</b> pitch · <b>G</b> gear · <b>F</b> flaps · <b>B</b> drop cargo · drag mouse to steer · ★ ${progress.stars} in your logbook</p>
    <div class="row"><button class="big" id="takeoff">Take off ✈</button></div>
  </div>`;
  overlay.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { modeId = b.dataset.mode; newFlight(); showTitle(); }));
  overlay.querySelectorAll('[data-plane]').forEach((b) => b.addEventListener('click', () => {
    aircraft = AIRCRAFT.find((a) => a.id === b.dataset.plane); progress.aircraft = aircraft.id; saveProgress(); newFlight(); showTitle();
  }));
  document.getElementById('takeoff').addEventListener('click', (e) => { e.currentTarget.blur(); startAudio(); newFlight(); screen = 'flying'; overlay.innerHTML = ''; status.textContent = state.mission.brief; });
}

function showResult() {
  screen = 'result';
  const won = state.landed && state.stars > 0;
  if (won && modeId === 'campaign') { progress.stars += state.stars; progress.mission = Math.min(35, progress.mission + 1); saveProgress(); }
  chime(state.crashed ? 'crash' : 'land');
  overlay.innerHTML = `<div class="panel">
    <h2>${state.crashed ? '💥 Down in the drink' : state.stars > 0 ? '✉ Mail delivered!' : '✈ Landed — route incomplete'}</h2>
    <div class="stars">${'★'.repeat(state.stars)}<span class="dim">${'★'.repeat(3 - state.stars)}</span></div>
    <p class="tagline">${state.grade}</p>
    <div class="result-grid">
      <div><b>${state.score}</b>score</div><div><b>${state.ringsPassed}/${state.rings.length}</b>rings</div>
      <div><b>${fmtTime(state.time)} / par ${fmtTime(state.mission.par)}</b>flight time</div><div><b>${state.rewardEarned}/${state.mission.reward}</b>reward</div>
      <div><b>${Math.round(state.fuel)}</b>fuel left</div><div><b>${Math.round(state.hull)}%</b>hull · ★ ${progress.stars} logbook</div>
    </div>
    <p class="density">${DENSITY_LINE}</p>
    <p class="controls">${MODES.map((m) => m.name).join(' · ')}<br>${AIRCRAFT.map((a) => a.name.replace(' Mailplane', '').replace(' Freighter', '').replace(' Courier', '').replace(' Seaplane', '').replace(' Racer', '').replace(' Ambulance', '').replace(' Stormrunner', '').replace(' Nightliner', '')).join(' · ')}</p>
    <div class="row"><button class="big" id="again">${won ? 'Next route ✈' : 'Fly it again ✈'}</button>
    <button id="menu" style="text-align:center;font-weight:700">Post office (menu)</button></div>
  </div>`;
  document.getElementById('again').addEventListener('click', (e) => { e.currentTarget.blur(); startAudio(); newFlight(); screen = 'flying'; overlay.innerHTML = ''; });
  document.getElementById('menu').addEventListener('click', () => { newFlight(); showTitle(); });
  status.textContent = state.grade;
}

// --- Screenshot staging: real flight states, placed on final approach ---
function placeBefore(tx, ty, headingDegValue, distance, alt) {
  const a = headingDegValue * DEG;
  state.x = tx - Math.sin(a) * distance; state.y = ty - Math.cos(a) * distance;
  state.heading = a; state.alt = alt; state.speed = aircraft.cruise; state.throttle = 0.74;
  state.bank = -0.13; state.pitch = 0.05; state.gear = true; state.messageTime = 0;
}
function shiftLateral(metres) { state.x += Math.cos(state.heading) * metres; state.y -= Math.sin(state.heading) * metres; }
function stageShot(name) {
  if (name === 'cover') {
    modeId = 'campaign'; newFlight(0);
    const to = world.islands[state.mission.to];
    // Dead ahead of the runway so the strip, label and rings read at a glance;
    // the first ring sits off to the left, clear of the island label.
    placeBefore(to.x, to.y, to.runwayHeading, 920, 275); shiftLateral(-235);
    // Ring fully inside the frame: clear of the left edge and below the density pill.
    state.rings[0] && Object.assign(state.rings[0], { x: state.x + Math.sin(state.heading) * 800 - Math.cos(state.heading) * 330, y: state.y + Math.cos(state.heading) * 800 + Math.sin(state.heading) * 330, alt: 255 });
    if (state.rings[1]) Object.assign(state.rings[1], { x: to.x + Math.cos(state.heading) * 980, y: to.y - Math.sin(state.heading) * 980, alt: 300 });
    if (state.rings[2]) Object.assign(state.rings[2], { x: to.x - Math.cos(state.heading) * 1150, y: to.y + Math.sin(state.heading) * 1150, alt: 290 });
    screen = 'flying';
    overlay.innerHTML = `<div style="position:absolute;left:50%;top:112px;transform:translateX(-50%);text-align:center;pointer-events:none;width:1180px">
      <div style="font-family:Georgia,serif;font-size:62px;font-weight:800;color:#fff8e6;text-shadow:0 3px 0 rgba(188,71,73,.8),0 6px 24px rgba(0,0,0,.45)">✉ SKYWARD POST</div>
      <div style="display:inline-block;background:rgba(9,32,42,.85);border:1.6px solid rgba(255,209,102,.85);border-radius:999px;padding:7px 26px;color:#ffd166;font-weight:800;font-size:20px;white-space:nowrap">${DENSITY_LINE}</div>
</div>`;
  } else if (name === 'flight') {
    modeId = 'rings'; newFlight(0);
    const to = world.islands[state.mission.to];
    // On final to the destination island, next ring dead ahead-left.
    placeBefore(to.x, to.y, to.runwayHeading, 1180, 325); shiftLateral(-270);
    const ring = state.rings[2] || state.rings[0];
    Object.assign(ring, { x: state.x + Math.sin(state.heading) * 620 - Math.cos(state.heading) * 240, y: state.y + Math.cos(state.heading) * 620 + Math.sin(state.heading) * 240, alt: 345 });
    state.rings.forEach((r, i) => { r.passed = i < 2; }); state.ringsPassed = 2; state.score = 240; state.time = 74;
    state.message = 'Ring 2/8 — clean through!'; state.messageTime = 9;
    screen = 'flying'; overlay.innerHTML = '';
  } else if (name === 'mission') {
    modeId = 'night'; newFlight(5);
    const to = world.islands[state.mission.to];
    // Short final, slightly left of centreline so the lit strip fills the
    // centre-right of frame beside the fuselage instead of hiding behind it.
    placeBefore(to.x, to.y, to.runwayHeading, 560, Math.round(runwayAltitude(to) + 50)); shiftLateral(-130);
    state.speed = 35; state.throttle = 0.38; state.flaps = true; state.bank = -0.05; state.pitch = 0.02;
    state.message = `Final approach — ${to.name} runway lit, gear down`; state.messageTime = 9;
    screen = 'flying'; overlay.innerHTML = '';
  } else if (name === 'end') {
    modeId = 'campaign'; newFlight(0);
    const to = world.islands[state.mission.to];
    // Parked on the strip after touchdown: ground altitude, speed zero.
    placeBefore(to.x, to.y, to.runwayHeading, 0, Math.round(runwayAltitude(to) + 2));
    state.speed = 0; state.throttle = 0; state.bank = 0; state.pitch = 0; state.vspeed = 0;
    state.onGround = true; state.groundIsland = to.id;
    state.landed = true; state.finished = true; state.stars = 3; state.score = 1240;
    state.rewardEarned = state.mission.reward;
    state.ringsPassed = state.rings.length; state.rings.forEach((r) => { r.passed = true; });
    state.time = 74; state.fuel = 61; state.hull = 96;
    state.grade = 'Greased it — the postmaster applauds';
    screen = 'result'; showResult(); progress.stars = Math.max(0, progress.stars - 3); saveProgress();
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot); else showTitle();

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  if (screen === 'flying' && !shot) {
    stepFlight(state, world, input.read(), dt);
    if (state.ringsPassed > lastRings) { lastRings = state.ringsPassed; chime('ring'); }
    updateAudio(state, true);
    if (state.finished) showResult();
  } else if (screen === 'title') {
    // Gentle title flypast behind the panel.
    state.heading += dt * 0.02; state.bank = Math.sin(nowMs / 2400) * 0.18;
    state.x += Math.sin(state.heading) * state.speed * dt * 0.55;
    state.y += Math.cos(state.heading) * state.speed * dt * 0.55;
    if (Math.hypot(state.x, state.y) > 5200) { state.x *= 0.4; state.y *= 0.4; }
  }
  drawScene(ctx, innerWidth, innerHeight, state, world, nowMs / 1000);
  if (screen !== 'title') drawHud(ctx, innerWidth, innerHeight, state, world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
