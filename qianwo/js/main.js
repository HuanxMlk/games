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

})();
