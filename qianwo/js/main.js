(() => {
  'use strict';
  const step = 1 / 60;
  let previous;
  let accumulator = 0;
  G.metrics = { renderMs: 0, fps: 60 };
  G.worldgen.generate();
  G.emit('ready');

  G.simulate = (dt,live=false) => {
    const ticks = G.tide.waitUntil === null ? 1 : G.data.tide.waitSpeed;
    for (let i = 0; i < ticks; i++) {
      if (i && G.tide.waitUntil === null) break;
      G.clock += dt;
      G.emit('step', dt);
      if(live&&G.feedback.sample(performance.now()).frozen)break;
    }
  };
  let previousZoom;
  G.on('waitStarted', () => { previousZoom = G.camera.cell; });
  G.on('world', () => { previousZoom = undefined; });
  let worldHeld=false;
  let painted=false;
  function frame(now) {
    const lastFrame=previous;
    const elapsed=lastFrame===undefined?0:(now-lastFrame)/1000;
    const dt=Math.min(elapsed,.1);
    previous = now;
    let effects=G.feedback.sample(now);
    const passage = G.cinema.active;
    G.cinema.advance(dt);
    G.camera.zoomFactor=passage ? 1 : effects.zoom;
    if (!passage && !document.hidden && !G.paused && !matchMedia('(orientation: portrait) and (max-width: 700px)').matches) {
      const stress=G.debug?.stressMs||0;
      if(stress){
        const until=performance.now()+stress;
        while(performance.now()<until){}
      }
      const targetZoom = G.tide.waitUntil !== null ? 16 : previousZoom;
      if (targetZoom) {
        G.camera.zoom(G.mix(G.camera.cell, targetZoom, 1-Math.exp(-dt*3)));
        if (G.tide.waitUntil === null && Math.abs(G.camera.cell-targetZoom)<.1) previousZoom=undefined;
      }
      const running=lastFrame===undefined?0:Math.min(dt,Math.max(0,(now-Math.max(lastFrame,effects.freezeUntil))/1000));
      accumulator=effects.frozen?0:accumulator+running*effects.speed;
      while (accumulator >= step) {
        G.simulate(step,true);
        G.camera.update(step);
        accumulator -= step;
        effects=G.feedback.sample(performance.now());
        if(effects.frozen){accumulator=0;break;}
      }
    }
    const canvas=G.render.canvas;
    const shift=effects.x||effects.y?`translate(${effects.x}px,${effects.y}px)`:'';
    if(canvas.style.transform!==shift)canvas.style.transform=shift;
    const start = performance.now();
    if(G.ui.title?.active){
      G.render.resize();
      G.ui.title.draw(now);
    }else if(passage||!effects.frozen||!worldHeld)G.render.frame(passage||effects.frozen?1:accumulator/step);
    worldHeld=effects.frozen&&!G.ui.title?.active;
    if(!painted){
      painted=true;
      document.documentElement.classList.add('scene-ready');
    }
    G.metrics.renderMs = G.mix(G.metrics.renderMs, performance.now() - start, .06);
    if (elapsed > 0) G.metrics.fps = G.mix(G.metrics.fps, 1 / elapsed, .04);
    G.emit('frame', dt, elapsed);
    requestAnimationFrame(frame);
  }
  function resetTiming() {
    previous=undefined;accumulator=0;
  }
  document.addEventListener('visibilitychange',resetTiming);
  window.addEventListener('pagehide',resetTiming);
  window.addEventListener('pageshow',resetTiming);
  requestAnimationFrame(frame);

})();
