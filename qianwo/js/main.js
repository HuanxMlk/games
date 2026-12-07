(() => {
  'use strict';
  const step = 1 / 60;
  let previous;
  let accumulator = 0;
  G.metrics = { renderMs: 0, fps: 60 };
  G.worldgen.generate();
  G.emit('ready');

  G.simulate = dt => {
    const ticks = G.tide.waitUntil === null ? 1 : G.data.tide.waitSpeed;
    for (let i = 0; i < ticks; i++) {
      if (i && G.tide.waitUntil === null) break;
      G.clock += dt;
      G.emit('step', dt);
    }
  };
  let previousZoom;
  G.on('waitStarted', () => { previousZoom = G.camera.cell; });
  function frame(now) {
    const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, .1);
    previous = now;
    if (!document.hidden && !G.paused && !matchMedia('(orientation: portrait) and (max-width: 700px)').matches) {
      const targetZoom = G.tide.waitUntil !== null ? 16 : previousZoom;
      if (targetZoom) {
        G.camera.zoom(G.mix(G.camera.cell, targetZoom, 1-Math.exp(-dt*3)));
        if (G.tide.waitUntil === null && Math.abs(G.camera.cell-targetZoom)<.1) previousZoom=undefined;
      }
      accumulator += dt;
      while (accumulator >= step) {
        G.simulate(step);
        G.camera.update(step);
        accumulator -= step;
      }
    }
    const start = performance.now();
    if(G.ui.title?.active){
      G.render.resize();
      G.ui.title.draw(now);
    }else G.render.frame(accumulator / step);
    G.metrics.renderMs = G.mix(G.metrics.renderMs, performance.now() - start, .06);
    if (dt > 0) G.metrics.fps = G.mix(G.metrics.fps, 1 / dt, .04);
    G.emit('frame', dt);
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { previous = undefined; accumulator = 0; });
  requestAnimationFrame(frame);

})();
