import assert from 'node:assert/strict';
import { AIRCRAFT, CARGO, DENSITY, MODES, WEATHERS } from '../game/src/data.js';
import { buildMissions, buildWorld, groundHeightAt, missionForMode, onRunwayStrip, runwayAltitude, weatherById } from '../game/src/world.js';
import { DEG, createFlight, fuelRangeMeters, simulateRoute, stepFlight } from '../game/src/flight.js';

let checks = 0; const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const world = buildWorld(); const missions = buildMissions(world);

// Claimed density is real.
ok(world.islands.length === DENSITY.islands, '24 islands');
ok(world.airfields.length === DENSITY.airfields, '12 airfields');
ok(missions.length === DENSITY.missions, '36 missions');
ok(AIRCRAFT.length === DENSITY.aircraft && WEATHERS.length === DENSITY.weathers, '8 aircraft, 12 weathers');
ok(MODES.length === DENSITY.modes && CARGO.length === DENSITY.cargo, '6 modes, 16 cargo');
ok(new Set(world.islands.map((i) => i.name)).size === 24, 'island names unique');
ok(new Set(missions.map((m) => m.type)).size === 6, 'all 6 mission types occur');
for (const m of missions) {
  ok(world.islands[m.from].airfield && world.islands[m.to].airfield && m.from !== m.to, `mission ${m.id} route`);
  ok(weatherById(m.weatherId).id === m.weatherId, `mission ${m.id} weather exists`);
  ok(m.rings.length >= 2, `mission ${m.id} has rings`);
}
for (const mode of MODES) ok(missionForMode(mode.id, missions, 2), `mode ${mode.id} yields a mission`);
for (const w of WEATHERS) ok(missions.some((m) => m.weatherId === w.id), `weather ${w.id} actually scheduled`);
ok(new Set(missions.map((m) => m.weatherId)).size === 12, 'all 12 weathers actually scheduled');
// Every leg fits inside the starter plane's fuel range, cargo and approach included.
for (const m of missions) {
  const cargo = CARGO.find((c) => c.id === m.cargoId);
  ok(m.distance + 1800 < fuelRangeMeters(AIRCRAFT[0], cargo.weight) * 0.92, `mission ${m.id} reachable on one tank`);
  ok(m.par > 0 && m.reward > 0, `mission ${m.id} has par and reward`);
}

// Every aircraft can fly, burn fuel, and stall when slow.
for (const ac of AIRCRAFT) {
  const s = createFlight(ac, missions[0], world);
  const fuel0 = s.fuel;
  for (let i = 0; i < 300; i++) stepFlight(s, world, { throttle: 1, pitch: 0.2, bank: 0.3 }, 1 / 60);
  ok(s.fuel < fuel0 && s.speed > 0 && Number.isFinite(s.alt), `${ac.id} flies and burns fuel`);
  s.speed = ac.stall * 0.6; s.alt = 900; stepFlight(s, world, {}, 1 / 60);
  ok(s.stall, `${ac.id} stalls below stall speed`);
}

// Ring pass registers.
{
  const s = createFlight(AIRCRAFT[0], missions[1], world, 'rings');
  const r = s.rings[0]; s.x = r.x; s.y = r.y; s.alt = r.alt;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.ringsPassed === 1 && s.score >= 120, 'ring pass scores');
}
// Cargo drop over target works, far drop does not.
{
  const s = createFlight(AIRCRAFT[0], missions[5], world);
  const t = world.islands[s.mission.to]; s.x = t.x; s.y = t.y; s.alt = 300;
  stepFlight(s, world, { drop: true }, 1 / 60);
  ok(s.dropped, 'low drop over target succeeds');
  const s2 = createFlight(AIRCRAFT[0], missions[5], world); s2.alt = 300;
  stepFlight(s2, world, { drop: true }, 1 / 60);
  ok(!s2.dropped, 'far drop refused');
}
// Gentle aligned gear-down landing succeeds with stars; sea ditch crashes; belly landing graded.
function approach({ gear = true, vspeed = -2, speed = 34, alt = null, overSea = false } = {}) {
  const s = createFlight(AIRCRAFT[0], missions[0], world);
  const t = world.islands[s.mission.to];
  if (overSea) { s.x = t.x + 6000; s.y = t.y + 6000; s.alt = 2; }
  else { s.x = t.x; s.y = t.y; s.alt = alt ?? (t.height * 0.4 + 3); s.heading = t.runwayHeading * DEG; }
  s.gear = gear; s.vspeed = vspeed; s.speed = speed; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  return s;
}
const landed = approach(); ok(landed.landed && landed.stars >= 1, 'gentle landing succeeds');
ok(approach({ overSea: true }).crashed, 'sea ditch crashes');
ok(approach({ gear: false }).grade.includes('Belly'), 'gear-up landing is a belly landing');
ok(approach({ vspeed: -18 }).crashed, 'hard arrival crashes');
// Fuel exhaustion: engine out, still glides.
{
  const s = createFlight(AIRCRAFT[0], missions[0], world);
  s.fuel = 0.01; s.alt = 800;
  for (let i = 0; i < 120; i++) stepFlight(s, world, { throttle: 1 }, 1 / 60);
  ok(s.fuel === 0 && s.speed > 0, 'fuel runs out, glide continues');
}
// Weather actually pushes the plane: storm drift differs from clear.
{
  const a = createFlight(AIRCRAFT[0], { ...missions[0], weatherId: 'clear' }, world);
  const b = createFlight(AIRCRAFT[0], { ...missions[0], weatherId: 'storm' }, world);
  for (let i = 0; i < 600; i++) { stepFlight(a, world, {}, 1 / 60); stepFlight(b, world, {}, 1 / 60); }
  ok(Math.hypot(a.x - b.x, a.y - b.y) > 30, 'storm wind drifts the aircraft');
}
// Planning simulation never mutates the real flight.
{
  const s = createFlight(AIRCRAFT[0], missions[0], world);
  const before = JSON.stringify([s.x, s.y, s.alt, s.fuel, s.ringsPassed]);
  simulateRoute(s, world, 20);
  ok(JSON.stringify([s.x, s.y, s.alt, s.fuel, s.ringsPassed]) === before, 'simulateRoute is pure');
}
// --- fixer regressions ---
// Landing altitude is the drawn runway altitude, and only the strip counts.
{
  const t = world.islands[missions[0].to];
  ok(Math.abs(groundHeightAt(world, t.x, t.y) - runwayAltitude(t)) < 0.001, 'runway ground equals drawn altitude');
  ok(onRunwayStrip(t, t.x, t.y), 'island centre is on the strip');
  const a = t.runwayHeading * DEG;
  const villageX = t.x + Math.cos(a) * 220, villageY = t.y - Math.sin(a) * 220;
  ok(!onRunwayStrip(t, villageX, villageY), 'village beside the strip is not runway');
  const s = createFlight(AIRCRAFT[0], missions[0], world);
  s.x = villageX; s.y = villageY; s.alt = groundHeightAt(world, villageX, villageY) + 1;
  s.heading = a; s.gear = true; s.vspeed = -2; s.speed = 34; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.crashed && !s.landed, 'gentle touchdown off the strip does not count as landing');
}
// Free Flight: land at a non-target airfield, roll to a stop, take off again.
{
  const s = createFlight(AIRCRAFT[0], missions[0], world, 'free');
  const other = world.airfields.find((f) => f.id !== s.mission.to && f.id !== s.mission.from);
  s.x = other.x; s.y = other.y; s.alt = runwayAltitude(other) + 1;
  s.heading = other.runwayHeading * DEG; s.gear = true; s.vspeed = -2; s.speed = 34; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.onGround && !s.finished && !s.crashed, 'free flight touchdown at any airfield');
  s.throttle = 0;
  for (let i = 0; i < 600 && s.speed > 0.5; i++) stepFlight(s, world, { throttle: -1 }, 1 / 60);
  ok(s.speed <= 0.5 && s.onGround, 'free flight rolls to a stop');
  s.fuel = 40;
  const fuelBefore = s.fuel;
  for (let i = 0; i < 300; i++) stepFlight(s, world, {}, 1 / 60);
  ok(s.fuel > fuelBefore, 'parked at an airfield refuels');
  s.throttle = 1;
  for (let i = 0; i < 900 && s.onGround; i++) stepFlight(s, world, { throttle: 1, pitch: 1 }, 1 / 60);
  ok(!s.onGround && s.alt > runwayAltitude(other) + 2, 'free flight takes off again');
}
// Wrong-airfield stop on a route is a refuel stop, not a crash or a win.
{
  const s = createFlight(AIRCRAFT[0], missions[0], world);
  const other = world.airfields.find((f) => f.id !== s.mission.to);
  s.x = other.x; s.y = other.y; s.alt = runwayAltitude(other) + 1;
  s.heading = other.runwayHeading * DEG; s.gear = true; s.vspeed = -2; s.speed = 34; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.onGround && !s.finished, 'wrong airfield is a refuel stop');
}
// Heron seaplane: gentle splashdown works, other planes ditch.
{
  const heron = AIRCRAFT.find((a) => a.id === 'heron');
  const s = createFlight(heron, missions[0], world, 'free');
  const t = world.islands[s.mission.to];
  s.x = t.x + 6000; s.y = t.y + 6000; s.alt = 2; s.gear = false; s.vspeed = -2; s.speed = 30; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.onGround && !s.crashed, 'heron splashdown is a water landing');
  s.throttle = 1;
  for (let i = 0; i < 900 && s.onGround; i++) stepFlight(s, world, { throttle: 1, pitch: 1 }, 1 / 60);
  ok(!s.onGround, 'heron lifts off the water again');
}
// Ring Trial: landing with rings missed earns no stars and no reward.
{
  const s = createFlight(AIRCRAFT[0], missions[1], world, 'rings');
  const t = world.islands[s.mission.to];
  s.x = t.x; s.y = t.y; s.alt = runwayAltitude(t) + 1;
  s.heading = t.runwayHeading * DEG; s.gear = true; s.vspeed = -2; s.speed = 34; s.pitch = 0;
  stepFlight(s, world, {}, 1 / 60);
  ok(s.landed && s.stars === 0 && s.rewardEarned === 0, 'rings missed means no stars, no reward');
  const s2 = createFlight(AIRCRAFT[0], missions[1], world, 'rings');
  s2.rings.forEach((r) => { r.passed = true; }); s2.ringsPassed = s2.rings.length;
  s2.x = t.x; s2.y = t.y; s2.alt = runwayAltitude(t) + 1;
  s2.heading = t.runwayHeading * DEG; s2.gear = true; s2.vspeed = -2; s2.speed = 34; s2.pitch = 0; s2.time = 100;
  stepFlight(s2, world, {}, 1 / 60);
  ok(s2.landed && s2.stars >= 1 && s2.rewardEarned === s2.mission.reward, 'rings threaded pays the reward');
}
// Cargo weight really flies: heavy sack burns more and stalls faster.
{
  const light = { ...missions[0], cargoId: CARGO.reduce((a, b) => (a.weight < b.weight ? a : b)).id };
  const heavy = { ...missions[0], cargoId: CARGO.reduce((a, b) => (a.weight > b.weight ? a : b)).id };
  const a = createFlight(AIRCRAFT[0], light, world), b = createFlight(AIRCRAFT[0], heavy, world);
  for (let i = 0; i < 600; i++) { stepFlight(a, world, {}, 1 / 60); stepFlight(b, world, {}, 1 / 60); }
  ok(b.fuel < a.fuel, 'heavy cargo burns more fuel');
  ok(fuelRangeMeters(AIRCRAFT[0], 41) < fuelRangeMeters(AIRCRAFT[0], 4), 'heavy cargo shortens range');
}
// Thermal weather lifts the plane (and is scheduled, checked above).
{
  const calm = createFlight(AIRCRAFT[0], { ...missions[0], weatherId: 'clear' }, world);
  const lift = createFlight(AIRCRAFT[0], { ...missions[0], weatherId: 'thermal' }, world);
  calm.alt = lift.alt = 700;
  for (let i = 0; i < 600; i++) { stepFlight(calm, world, {}, 1 / 60); stepFlight(lift, world, {}, 1 / 60); }
  ok(lift.alt > calm.alt + 5, 'thermal noon gives real lift');
}

console.log(`skyward-post tests: ${checks} checks passed`);
