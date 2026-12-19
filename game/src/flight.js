// Flight model: throttle, bank, pitch, stall, fuel, damage, rings, landings, crashes.
import { CARGO } from './data.js';
import { groundHeightAt, onRunwayStrip, runwayAltitude, weatherById } from './world.js';

/** Fuel burn per second at a throttle setting, cargo included. Tank size is
 *  already in the fuel units, so it must not divide the burn a second time. */
export function fuelBurnPerSecond(aircraft, throttle, cargoWeight = 0) {
  return (0.10 + throttle * 0.22) * (1 + cargoWeight / 220);
}
/** Still-air range at cruise throttle — every mission leg must fit inside it. */
export function fuelRangeMeters(aircraft, cargoWeight = 0) {
  return aircraft.fuel / fuelBurnPerSecond(aircraft, 0.72, cargoWeight) * aircraft.cruise;
}

export const DEG = Math.PI / 180;
export function headingDeg(plane) { return ((plane.heading / DEG) % 360 + 360) % 360; }
export function angleDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

export function createFlight(aircraft, mission, world, modeId = 'campaign') {
  const from = world.islands[mission.from];
  return {
    aircraft, mission, modeId, weather: weatherById(mission.weatherId),
    x: from.x - Math.sin(from.runwayHeading * DEG) * 1800,
    y: from.y - Math.cos(from.runwayHeading * DEG) * 1800,
    alt: 420, heading: from.runwayHeading * DEG, speed: aircraft.cruise,
    throttle: 0.72, bank: 0, pitch: 0, vspeed: 0, gear: false, flaps: false,
    fuel: aircraft.fuel, hull: aircraft.hull, time: 0, score: 0,
    ringsPassed: 0, dropped: false, landed: false, crashed: false, finished: false,
    cargo: CARGO.find((c) => c.id === mission.cargoId) || CARGO[0],
    onGround: false, groundIsland: null, rewardEarned: 0,
    stall: false, message: mission.brief, messageTime: 6, grade: '', stars: 0,
    rings: mission.rings.map((r) => ({ ...r, passed: false })),
    windDir: (mission.id * 47 % 360) * DEG, shake: 0,
  };
}

export function targetIsland(state, world) { return world.islands[state.mission.to]; }
export function distanceToTarget(state, world) { const t = targetIsland(state, world); return Math.hypot(state.x - t.x, state.y - t.y); }
export function bearingToTarget(state, world) { const t = targetIsland(state, world); return Math.atan2(t.x - state.x, t.y - state.y); }

export function stepFlight(state, world, input, dt) {
  if (state.finished) return state;
  dt = Math.min(dt, 0.05);
  const ac = state.aircraft, w = state.weather;
  state.time += dt;
  if (state.messageTime > 0) state.messageTime -= dt;

  state.throttle = clamp(state.throttle + (input.throttle || 0) * dt * 0.55, 0, 1);
  if (state.onGround) return stepGroundRoll(state, world, input, dt);
  const authority = clamp(state.speed / ac.cruise, 0.35, 1.25);
  state.bank += ((input.bank || 0) * 0.95 - state.bank) * Math.min(1, dt * 3.2);
  state.pitch += ((input.pitch || 0) * 0.42 - state.pitch) * Math.min(1, dt * 2.6);
  if (input.gear) state.gear = !state.gear;
  if (input.flaps) state.flaps = !state.flaps;

  const gust = Math.sin(state.time * 1.7 + state.x * 0.001) * w.gust;
  state.heading += Math.tan(state.bank) * ac.turn * authority * dt * 0.55 + gust * dt * 0.004;
  const drag = 0.012 * state.speed + (state.gear ? 3.2 : 0) + (state.flaps ? 4.5 : 0) + Math.abs(state.bank) * 2.2;
  const thrust = state.fuel > 0 ? state.throttle * ac.maxSpeed * 0.028 : 0;
  state.speed = clamp(state.speed + (thrust - drag * 0.028 * state.speed - state.pitch * 14) * dt * 3.2, 0, ac.maxSpeed * 1.18);
  if (state.fuel > 0) state.fuel = Math.max(0, state.fuel - dt * fuelBurnPerSecond(ac, state.throttle, state.cargo.weight));

  // A heavy mail sack raises the stall speed and eats climb, as it should.
  const loadFactor = 1 + state.cargo.weight / 220;
  const stallSpeed = ac.stall * (state.flaps ? 0.82 : 1) * Math.sqrt(loadFactor);
  state.stall = state.speed < stallSpeed && state.alt > groundHeightAt(world, state.x, state.y) + 8;
  let climb = (state.pitch * ac.climb * authority * 2.4 + (state.speed - ac.cruise) * 0.09) / loadFactor;
  if (state.stall) climb -= 13;
  if (w.id === 'thermal') climb += Math.max(0, Math.sin(state.time * 0.5)) * 3.5;
  state.vspeed += (climb - state.vspeed) * Math.min(1, dt * 2.2);
  state.alt += state.vspeed * dt;

  const windX = Math.sin(state.windDir) * w.wind, windY = Math.cos(state.windDir) * w.wind;
  state.x += (Math.sin(state.heading) * state.speed + windX) * dt;
  state.y += (Math.cos(state.heading) * state.speed + windY) * dt;
  state.shake = w.gust * 0.14 + (state.stall ? 0.7 : 0);
  if (w.gust > 3 && state.time % 7 < dt) state.hull = Math.max(1, state.hull - 1); // storm wear, never a silent kill

  // Rings: pass through the hoop volume.
  for (const ring of state.rings) {
    if (!ring.passed && Math.hypot(state.x - ring.x, state.y - ring.y) < ring.radius && Math.abs(state.alt - ring.alt) < ring.radius) {
      ring.passed = true; state.ringsPassed += 1; state.score += 120;
      say(state, `Ring ${state.ringsPassed}/${state.rings.length} — clean through!`);
    }
  }
  if (input.drop && !state.dropped) {
    const t = targetIsland(state, world);
    if (Math.hypot(state.x - t.x, state.y - t.y) < t.radius && state.alt < 520) {
      state.dropped = true;
      const roughDrop = state.cargo.fragile && state.alt > 380;
      state.score += roughDrop ? 120 : 300;
      say(state, roughDrop ? 'Cargo away — but that was high for fragile mail!' : 'Cargo away — parachute open over the island!');
    } else say(state, 'Too far or too high to drop — get low over the target island.');
  }

  const ground = groundHeightAt(world, state.x, state.y);
  if (state.alt <= ground + 2) resolveGroundContact(state, world, ground);
  return state;
}

function alignedWith(state, island) {
  const a = island.runwayHeading * DEG;
  return Math.abs(angleDiff(state.heading, a)) < 0.42 || Math.abs(angleDiff(state.heading, a + Math.PI)) < 0.42;
}

function touchDown(state, island, message) {
  state.onGround = true; state.groundIsland = island ? island.id : null;
  state.alt = (island ? runwayAltitude(island) : 0) + 2;
  state.vspeed = 0; state.bank = 0; state.pitch = 0; state.stall = false;
  state.speed *= 0.85;
  say(state, message);
}

/** Rolling on a runway (or the Heron's floats): brake, refuel, take off again. */
function stepGroundRoll(state, world, input, dt) {
  const ac = state.aircraft;
  state.bank += ((input.bank || 0) * 0.3 - state.bank) * Math.min(1, dt * 3);
  state.heading += (input.bank || 0) * dt * 0.25 * clamp(state.speed / 20, 0, 1);
  const thrust = state.fuel > 0 ? state.throttle * ac.maxSpeed * 0.16 : 0;
  const drag = 2.2 + state.speed * 0.045 + (state.throttle < 0.15 ? 6 : 0);
  state.speed = clamp(state.speed + (thrust - drag) * dt, 0, ac.maxSpeed);
  if (state.fuel > 0 && state.speed > 1) state.fuel = Math.max(0, state.fuel - dt * fuelBurnPerSecond(ac, state.throttle, state.cargo.weight));
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.y += Math.cos(state.heading) * state.speed * dt;
  const island = state.groundIsland != null ? world.islands[state.groundIsland] : null;
  state.alt = (island ? runwayAltitude(island) : 0) + 2;
  if (island && state.speed < 2) state.fuel = Math.min(ac.fuel, state.fuel + dt * 9); // the post office tops you up
  const liftSpeed = ac.stall * 1.12 * Math.sqrt(1 + state.cargo.weight / 220);
  if ((input.pitch || 0) > 0.25 && state.speed > liftSpeed) {
    state.onGround = false; state.groundIsland = null;
    state.alt += 7; state.vspeed = 4.5; state.pitch = 0.24;
    say(state, 'Airborne again — the mail flies on!');
  }
  return state;
}

function finishLanding(state, gradePrefix) {
  const ringsOk = state.mission.type !== 'rings' && state.modeId !== 'rings' || state.ringsPassed >= state.rings.length;
  const dropOk = state.mission.type !== 'rescue' || state.dropped;
  const fragileOk = !state.cargo.fragile || state.vspeed > -4.2;
  state.landed = true; state.finished = true; state.speed = 0; state.throttle = 0;
  const softness = clamp(1 - Math.abs(state.vspeed) / 6.5, 0, 1);
  const parBonus = state.time <= state.mission.par ? 200 : Math.max(0, 200 - Math.round((state.time - state.mission.par) * 2));
  state.rewardEarned = ringsOk && dropOk ? state.mission.reward : 0;
  state.score += Math.round(400 + softness * 300 + state.fuel * 2 + state.hull * 2 + parBonus + state.rewardEarned);
  state.grade = !ringsOk ? `Landed, but only ${state.ringsPassed}/${state.rings.length} rings threaded`
    : !dropOk ? 'Landed, but the cargo never dropped'
    : !fragileOk ? 'Down safely — but the fragile mail rattled hard'
    : gradePrefix || (softness > 0.8 ? 'Greased it — the postmaster applauds' : softness > 0.45 ? 'Firm arrival, mail intact' : 'Heavy thump, mail survived');
  state.stars = ringsOk && dropOk ? (softness > 0.65 && state.hull > 70 && fragileOk ? 3 : softness > 0.3 ? 2 : 1) : 0;
  say(state, state.grade);
}

function resolveGroundContact(state, world, ground) {
  const t = targetIsland(state, world);
  const strip = world.airfields.filter((isl) => onRunwayStrip(isl, state.x, state.y))
    .sort((a, b) => Math.hypot(state.x - a.x, state.y - a.y) - Math.hypot(state.x - b.x, state.y - b.y))[0] || null;
  const gentle = state.vspeed > -6.5, slowEnough = state.speed < state.aircraft.stall * 1.75;
  state.alt = ground + 2;

  // The Heron is a seaplane: a gentle splashdown is a landing, not a ditch.
  if (!strip && ground <= 1 && state.aircraft.id === 'heron' && gentle && slowEnough) {
    if (state.modeId !== 'free' && Math.hypot(state.x - t.x, state.y - t.y) < t.radius) {
      state.alt = 2; finishLanding(state, 'Splashdown by the harbour — floats earn their keep');
    } else touchDown(state, null, 'Splashdown! Throttle up and pitch up to lift off the water.');
    return;
  }
  if (strip && gentle && alignedWith(state, strip)) {
    if (!state.gear) {
      state.hull -= 35; state.crashed = state.hull <= 0; state.finished = true;
      state.grade = 'Belly landing — gear was up!'; state.stars = 0; say(state, state.grade);
    } else if (strip.id === t.id && state.modeId !== 'free' && slowEnough) {
      state.alt = runwayAltitude(strip) + 2;
      finishLanding(state);
    } else if (strip.id === t.id && state.modeId !== 'free') {
      state.crashed = true; state.finished = true; state.hull = Math.max(0, state.hull - 60);
      state.grade = 'Too fast — ran out of runway'; state.stars = 0; say(state, state.grade);
    } else {
      // Free Flight anywhere, or a wrong-airfield stop on a route: roll, refuel, go again.
      touchDown(state, strip, strip.id === t.id
        ? `Touchdown at ${strip.name}. Throttle up, pitch up to fly again.`
        : `${strip.name} — not the delivery island. Refuel here, then take off again.`);
    }
    return;
  }
  state.crashed = true; state.finished = true; state.hull = Math.max(0, state.hull - 80);
  state.grade = ground <= 1 ? 'Ditched in the sea'
    : strip ? 'Ran off the runway sideways'
    : state.vspeed <= -6.5 ? 'Came down far too hard' : 'Missed the runway strip';
  state.stars = 0; say(state, state.grade);
}

export function simulateRoute(state, world, seconds = 30) {
  // Planning helper: flies a copy, never mutates the real flight.
  const copy = JSON.parse(JSON.stringify({ ...state, aircraft: state.aircraft, mission: state.mission, weather: state.weather }));
  copy.aircraft = state.aircraft; copy.mission = state.mission; copy.weather = state.weather;
  for (let t = 0; t < seconds; t += 0.1) stepFlight(copy, world, { bank: 0, pitch: 0, throttle: 0 }, 0.1);
  return copy;
}

function say(state, text) { state.message = text; state.messageTime = 5; }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
