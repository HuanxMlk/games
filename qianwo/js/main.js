(() => {
  'use strict';
  const step = 1 / 60;
  let previous;
  let accumulator = 0;
  G.metrics = { renderMs: 0, fps: 60 };
  G.worldgen.generate();
  G.emit('ready');

  function frame(now) {
    const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, .1);
    previous = now;
    if (!document.hidden && !G.paused && !matchMedia('(orientation: portrait) and (max-width: 700px)').matches) {
      accumulator += dt;
      while (accumulator >= step) {
        G.clock += step;
        G.emit('step', step);
        G.camera.update(step);
        accumulator -= step;
      }
    }
    const start = performance.now();
    G.render.frame(accumulator / step);
    G.metrics.renderMs = G.mix(G.metrics.renderMs, performance.now() - start, .06);
    if (dt > 0) G.metrics.fps = G.mix(G.metrics.fps, 1 / dt, .04);
    G.emit('frame', dt);
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { previous = undefined; accumulator = 0; });
  requestAnimationFrame(frame);

  const canvas = G.render.canvas;
  const pointers = new Map();
  function midpoint() {
    const [a, b] = pointers.values();
    if (!b) return { x: a.x, y: a.y, gap: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: G.distance(a, b) };
  }
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = midpoint();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = midpoint();
    G.camera.pan(after.x - before.x, after.y - before.y);
    if (after.gap && before.gap) G.camera.zoom(G.camera.cell * after.gap / before.gap, after.x, after.y);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => pointers.delete(event.pointerId));
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    G.camera.zoom(G.camera.cell * Math.exp(-event.deltaY * .0015), event.clientX, event.clientY);
  }, { passive: false });
})();
