// Keyboard + mouse-drag steering. One-shot keys (gear, flaps, drop) fire once per press.
export function createInput(canvas) {
  const keys = new Set(); let drag = null; const queued = { gear: false, flaps: false, drop: false };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) {
      if (k === 'g') queued.gear = true;
      if (k === 'f') queued.flaps = true;
      if (k === 'b' || k === ' ') queued.drop = true;
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); drag = null; });
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; } });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  return {
    read() {
      let bank = (keys.has('a') || keys.has('arrowleft') ? -1 : 0) + (keys.has('d') || keys.has('arrowright') ? 1 : 0);
      let pitch = (keys.has('arrowup') ? 1 : 0) + (keys.has('arrowdown') ? -1 : 0);
      // W/S throttle, arrows pitch/bank, A/D bank too — the classic mailplane layout.
      let throttle = (keys.has('w') || keys.has('shift') ? 1 : 0) + (keys.has('s') || keys.has('control') ? -1 : 0);
      if (drag) { bank += Math.max(-1, Math.min(1, (drag.dx || 0) / 130)); pitch += Math.max(-1, Math.min(1, -(drag.dy || 0) / 130)); }
      const out = { bank: Math.max(-1, Math.min(1, bank)), pitch: Math.max(-1, Math.min(1, pitch)), throttle, ...queued };
      queued.gear = queued.flaps = queued.drop = false;
      return out;
    },
  };
}
