// Synthesised WebAudio: engine hum, wind, ring chime, touchdown thump. No audio files.
let ctx = null, engine = null, engineGain = null, windGain = null;
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination); engine.start();
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(bp).connect(windGain).connect(ctx.destination); noise.start();
  } catch { ctx = null; }
}
export function updateAudio(state, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(46 + state.throttle * 74 + state.speed * 0.22, t, 0.08);
  engineGain.gain.setTargetAtTime(flying && state.fuel > 0 ? 0.028 + state.throttle * 0.05 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.09, state.speed / 1400 + state.weather.rain * 0.03) : 0, t, 0.15);
}
export function chime(kind) {
  if (!ctx) return;
  const notes = kind === 'ring' ? [880, 1318] : kind === 'land' ? [523, 659, 784, 1046] : kind === 'crash' ? [110, 73] : [660];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = kind === 'crash' ? 'square' : 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.12, ctx.currentTime + i * 0.11);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.11 + 0.4);
    o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * 0.11); o.stop(ctx.currentTime + i * 0.11 + 0.45);
  });
}
