// Skyward Post catalogue: every aircraft, weather, cargo type and mode the game claims.
export const DENSITY = { islands: 24, airfields: 12, missions: 36, aircraft: 8, weathers: 12, modes: 6, cargo: 16 };
export const DENSITY_LINE = '24 islands · 12 airfields · 36 missions · 8 aircraft · 12 weathers · 6 modes · 16 cargo types';

export const AIRCRAFT = [
  { id:'kestrel', name:'Kestrel Mailplane', paint:'#e4572e', accent:'#ffd166', cruise:52, maxSpeed:78, stall:24, climb:9, turn:0.85, fuel:100, hull:100, stars:0, blurb:'Forgiving first post plane' },
  { id:'albatross', name:'Albatross Freighter', paint:'#2a9d8f', accent:'#f4f1de', cruise:48, maxSpeed:70, stall:22, climb:7, turn:0.62, fuel:150, hull:130, stars:3, blurb:'Slow, huge tanks, heavy loads' },
  { id:'swift', name:'Swift Courier', paint:'#4361ee', accent:'#ffd166', cruise:66, maxSpeed:98, stall:30, climb:12, turn:1.05, fuel:85, hull:80, stars:6, blurb:'Fast hands, thirsty engine' },
  { id:'heron', name:'Heron Seaplane', paint:'#f2cc8f', accent:'#bc4749', cruise:50, maxSpeed:72, stall:21, climb:8, turn:0.78, fuel:115, hull:110, stars:9, blurb:'Gentle stall, sea landings' },
  { id:'falcon', name:'Falcon Racer', paint:'#7209b7', accent:'#4cc9f0', cruise:78, maxSpeed:118, stall:36, climb:15, turn:1.25, fuel:75, hull:70, stars:14, blurb:'Ring-trial thoroughbred' },
  { id:'pelican', name:'Pelican Ambulance', paint:'#f8f9fa', accent:'#e63946', cruise:55, maxSpeed:80, stall:23, climb:10, turn:0.8, fuel:125, hull:105, stars:18, blurb:'Steady in rough air' },
  { id:'osprey', name:'Osprey Stormrunner', paint:'#264653', accent:'#e9c46a', cruise:62, maxSpeed:92, stall:27, climb:13, turn:0.95, fuel:110, hull:140, stars:24, blurb:'Built for storm post' },
  { id:'phoenix', name:'Phoenix Nightliner', paint:'#9d0208', accent:'#ffba08', cruise:70, maxSpeed:105, stall:29, climb:14, turn:1.1, fuel:135, hull:115, stars:32, blurb:'Lit wingtips, long night legs' },
];

export const WEATHERS = [
  { id:'clear', name:'Clear dawn', wind:1, gust:0.2, rain:0, fog:0.05, light:1, sky:['#8ecae6','#ffe5b4'], sea:'#12707e' },
  { id:'breeze', name:'Trade breeze', wind:4, gust:0.8, rain:0, fog:0.08, light:1, sky:['#7fc8bc','#fef3c7'], sea:'#0f766e' },
  { id:'haze', name:'Sea haze', wind:2, gust:0.4, rain:0, fog:0.45, light:0.9, sky:['#b8c6db','#f5e6cc'], sea:'#5b8e99' },
  { id:'showers', name:'Passing showers', wind:5, gust:1.4, rain:0.5, fog:0.25, light:0.85, sky:['#6d8ea0','#d9e2ec'], sea:'#155e6b' },
  { id:'gale', name:'Harbour gale', wind:10, gust:2.6, rain:0.25, fog:0.2, light:0.8, sky:['#5c7c8a','#cfd8dc'], sea:'#0b4f5c' },
  { id:'storm', name:'Storm front', wind:14, gust:4.2, rain:1, fog:0.4, light:0.62, sky:['#334155','#7d8a99'], sea:'#083344' },
  { id:'dusk', name:'Amber dusk', wind:3, gust:0.6, rain:0, fog:0.12, light:0.72, sky:['#5b4b8a','#ff9e6d'], sea:'#155263' },
  { id:'night', name:'Starlit night', wind:2, gust:0.3, rain:0, fog:0.1, light:0.34, sky:['#0b1026','#274060'], sea:'#0a2e3f' },
  { id:'moonrain', name:'Moonlit rain', wind:6, gust:1.6, rain:0.7, fog:0.3, light:0.42, sky:['#16213e','#3d5a80'], sea:'#0d3446' },
  { id:'fogbank', name:'Fog bank', wind:1, gust:0.2, rain:0.1, fog:0.8, light:0.78, sky:['#aebfc6','#e8e3d5'], sea:'#6b939e' },
  { id:'thermal', name:'Thermal noon', wind:3, gust:2.0, rain:0, fog:0.04, light:1.05, sky:['#56ccf2','#e0f7fa'], sea:'#0891b2' },
  { id:'snow', name:'High snow squall', wind:8, gust:3.0, rain:0.85, fog:0.55, light:0.82, sky:['#93a8bb','#f1f5f9'], sea:'#376a7a' },
];

export const CARGO = ['love letters','seed packets','brass clock gears','birthday cake','medicine vials','map scrolls','violin strings','fresh bread','lighthouse bulbs','wedding rings','school books','honey jars','camera film','wool blankets','tide charts','baby chicks (very loud)']
  .map((name, i) => ({ id: `cargo-${i}`, name, weight: 4 + (i * 7) % 38, fragile: i % 3 === 0 }));

export const MODES = [
  { id:'campaign', name:'Campaign Post', blurb:'36 sorted missions, stars unlock aircraft' },
  { id:'free', name:'Free Flight', blurb:'No clock — explore all 24 islands' },
  { id:'rings', name:'Ring Trial', blurb:'Thread every ring, then land' },
  { id:'landing', name:'Landing School', blurb:'Short hops, graded touchdowns' },
  { id:'storm', name:'Storm Run', blurb:'Rough weather, medicine must get through' },
  { id:'night', name:'Night Mail', blurb:'Lit runways and star navigation' },
];

export const ISLAND_NAMES = ['Port Lumen','Gullrest','Tidewater','Amber Cay','North Bell','Saffron Isle','Kite Harbour','Moth Island','Brine Rock','Lantern Shoal','Violet Atoll','Cinder Cay','Mermaid Steps','Foghorn Point','Juniper Isle','Saltmarsh','Ember Reef','Pearl Landing','Widow Rock','Compass Cay','Driftwood','Heron Bank','Stormwatch','Last Post'];
