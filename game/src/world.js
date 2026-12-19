// Deterministic archipelago and the 36-mission post schedule.
import { CARGO, ISLAND_NAMES, MODES, WEATHERS } from './data.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function buildWorld(seed = 1912) {
  const rand = rng(seed);
  const islands = ISLAND_NAMES.map((name, i) => {
    const ring = Math.floor(i / 8), a = (i % 8) / 8 * Math.PI * 2 + ring * 0.42;
    const dist = ring === 0 ? 0 : 2600 + ring * 2800 + rand() * 900;
    return {
      id: i, name,
      x: Math.round(Math.cos(a) * dist + (i === 0 ? 0 : (rand() - 0.5) * 900)),
      y: Math.round(Math.sin(a) * dist + (i === 0 ? 0 : (rand() - 0.5) * 900)),
      radius: 520 + Math.round(rand() * 620),
      height: 40 + Math.round(rand() * 210),
      hue: Math.round(rand() * 40),
      airfield: i % 2 === 0,
      runwayHeading: Math.round(rand() * 11) * 15,
      runwayLength: 620 + Math.round(rand() * 380),
      seed: Math.floor(rand() * 1e9),
    };
  });
  islands[0].x = 0; islands[0].y = 0; islands[0].radius = 980; islands[0].height = 90; islands[0].airfield = true; islands[0].runwayHeading = 0;
  return { islands, airfields: islands.filter((i) => i.airfield) };
}

export const MISSION_TYPES = ['delivery', 'rings', 'landing', 'storm', 'night', 'rescue'];

// Weather pools per mission kind. Together they cover all 12 weathers, and the
// rotation counters below guarantee every one is actually scheduled.
const WEATHER_POOLS = {
  storm: ['storm', 'gale', 'snow'],
  night: ['night', 'moonrain'],
  day: ['clear', 'breeze', 'haze', 'showers', 'dusk', 'fogbank', 'thermal'],
};

export function buildMissions(world) {
  const fields = world.airfields;
  const poolUse = { storm: 0, night: 0, day: 0 };
  return Array.from({ length: 36 }, (_, i) => {
    const type = MISSION_TYPES[i % MISSION_TYPES.length];
    const from = fields[i % fields.length];
    let to = fields[(i * 5 + 3) % fields.length];
    if (to.id === from.id) to = fields[(i + 1) % fields.length];
    const pool = type === 'storm' ? 'storm' : type === 'night' ? 'night' : 'day';
    const weatherId = WEATHER_POOLS[pool][poolUse[pool]++ % WEATHER_POOLS[pool].length];
    const weather = WEATHERS.find((w) => w.id === weatherId);
    const cargo = CARGO[(i * 5) % CARGO.length];
    const rings = type === 'rings' ? 8 : type === 'delivery' ? 3 : type === 'rescue' ? 5 : 2;
    const dx = to.x - from.x, dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const ringList = Array.from({ length: rings }, (_, r) => {
      const t = (r + 1) / (rings + 1);
      return { x: from.x + dx * t + Math.sin(i + r * 1.7) * 420, y: from.y + dy * t + Math.cos(i * 2 + r) * 420, alt: 260 + ((i * 37 + r * 83) % 420), radius: 95, passed: false };
    });
    return {
      id: i, type, from: from.id, to: to.id, weatherId: weather.id, cargoId: cargo.id,
      title: `${type[0].toUpperCase() + type.slice(1)}: ${cargo.name} to ${to.name}`,
      brief: type === 'rings' ? `Thread ${rings} rings, then land at ${to.name}.`
        : type === 'landing' ? `Short hop — grease the landing at ${to.name}.`
        : type === 'rescue' ? `Drop ${cargo.name} low over ${to.name} (B), then land.`
        : `Carry ${cargo.name} from ${from.name} to ${to.name} and land.`,
      rings: ringList, distance: Math.round(distance),
      // Par is a cruise-speed leg plus approach time; reward pays for distance and rings.
      par: Math.round(70 + distance / 52), reward: Math.round(40 + distance / 160 + rings * 10),
    };
  });
}

export function missionForMode(modeId, missions, index = 0) {
  if (modeId === 'campaign') return missions[Math.min(index, missions.length - 1)];
  const type = { rings: 'rings', landing: 'landing', storm: 'storm', night: 'night' }[modeId];
  if (type) { const pool = missions.filter((m) => m.type === type); return pool[index % pool.length]; }
  return missions[0]; // free flight borrows the first route as a suggestion, no fail state
}

export function modeExists(id) { return MODES.some((m) => m.id === id); }
export function weatherById(id) { return WEATHERS.find((w) => w.id === id) || WEATHERS[0]; }
/** The one altitude a runway is drawn at and landed on — renderer and flight model share it. */
export function runwayAltitude(island) { return island.height * 0.4 + 4; }

/** Position in runway coordinates: lon along the strip, lat across it. Null off an airfield. */
export function runwayCoords(island, x, y) {
  if (!island.airfield) return null;
  const a = island.runwayHeading * Math.PI / 180;
  const dx = x - island.x, dy = y - island.y;
  return { lon: dx * Math.sin(a) + dy * Math.cos(a), lat: dx * Math.cos(a) - dy * Math.sin(a) };
}

/** True only on the paved strip itself, not anywhere near the island centre. */
export function onRunwayStrip(island, x, y) {
  const c = runwayCoords(island, x, y);
  return !!c && Math.abs(c.lon) <= island.runwayLength / 2 && Math.abs(c.lat) <= 46;
}

export function groundHeightAt(world, x, y) {
  // Airfields are graded flat: over the strip (and its shoulder) the ground is
  // exactly the drawn runway altitude, so touchdown happens where the strip is.
  let flat = null, flatDist = Infinity;
  for (const isl of world.airfields) {
    const c = runwayCoords(isl, x, y);
    if (Math.abs(c.lon) <= isl.runwayLength / 2 + 90 && Math.abs(c.lat) <= 110) {
      const d = Math.hypot(x - isl.x, y - isl.y);
      if (d < flatDist) { flat = isl; flatDist = d; }
    }
  }
  if (flat) return runwayAltitude(flat);
  let h = 0;
  for (const isl of world.islands) {
    const d = Math.hypot(x - isl.x, y - isl.y);
    if (d < isl.radius) h = Math.max(h, isl.height * (1 - (d / isl.radius) ** 2));
  }
  return h;
}
