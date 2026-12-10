(() => {
  'use strict';
  const step = 1 / 60;
  let previous;
  let accumulator = 0;
  G.metrics = { renderMs: 0, frameMs: 0, fps: 60 };
  G.worldgen.generate();
  G.emit('ready');

  G.simulate = (dt,live=false) => {
    G.playClock += dt;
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
  const portrait=matchMedia('(orientation: portrait) and (max-width: 700px)');
  const reported=new Set();
  let badFrames=0;
  let recovery=false;

  function note(phase,error) {
    const key=phase+':'+(error?.stack || String(error));
    if(reported.has(key))return;
    reported.add(key);
    console.error(error);
  }
  function offerRecovery() {
    recovery=true;
    const ui=G.ui, overlay=ui.overlay, words=G.data.title;
    const saved=G.save.write();
    const former={nodes:[...overlay.childNodes],hidden:overlay.hidden,locked:overlay.locked,
      paused:G.paused,click:overlay.onclick};
    const panel=ui.card(saved?words.recovered:words.interrupted);
    if (!saved&&G.save.active) {
      const detail=document.createElement('p');
      detail.textContent=words.noSave;
      panel.append(detail);
    }
    panel.append(ui.button(words.continue,()=>{
      recovery=false;
      badFrames=0;
      resetTiming();
      overlay.replaceChildren(...former.nodes);
      overlay.hidden=former.hidden;
      overlay.locked=former.locked;
      overlay.onclick=former.click;
      G.paused=former.paused;
    }),ui.button(words.back,()=>{
      recovery=false;
      badFrames=0;
      G.cinema.cancel();
      G.ui.title.open(Boolean(G.save.active));
      resetTiming();
    }));
    ui.panel(panel,{dismiss:false,locked:true});
  }
  function testFault(phase) {
    if(G.debug?.consumeFault(phase))throw new Error('自测异常 · '+phase);
  }
  function stepFrame(now,lastFrame,dt,effects,passage) {
    testFault('logic');
    G.cinema.advance(dt);
    G.camera.zoomFactor=passage ? 1 : effects.zoom;
    if (passage || document.hidden || G.paused || portrait.matches) return effects;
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
      accumulator -= step;
      G.simulate(step,true);
      effects=G.feedback.sample(performance.now());
      if(effects.frozen){accumulator=0;break;}
    }
    // 镜头每帧更新一次，用真实帧时间和本帧插值位置（§32.1.1）。
    if(!effects.frozen)G.camera.update(running*effects.speed,accumulator/step);
    return effects;
  }
  function drawFrame(now,effects,passage) {
    testFault('render');
    const canvas=G.render.canvas;
    const shift=effects.x||effects.y?`translate(${effects.x}px,${effects.y}px)`:'';
    if(canvas.style.transform!==shift)canvas.style.transform=shift;
    if(G.ui.title.active){
      G.render.resize();
      G.ui.title.draw(now);
    }else if(passage||!effects.frozen||!worldHeld)G.render.frame(passage||effects.frozen?1:accumulator/step);
    worldHeld=effects.frozen&&!G.ui.title.active;
    if(!painted){
      painted=true;
      document.documentElement.classList.add('scene-ready');
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const start=performance.now();
    const lastFrame=previous;
    const elapsed=lastFrame===undefined?0:(now-lastFrame)/1000;
    const dt=Math.min(elapsed,.1);
    previous=now;
    let effects={x:0,y:0,zoom:1,frozen:false};
    let failed=false;
    const passage=G.cinema.active;
    try {
      effects=stepFrame(now,lastFrame,dt,G.feedback.sample(now),passage);
    } catch(error) {
      failed=true;
      accumulator=0;
      note('logic',error);
    }
    const drawAt=performance.now();
    try {
      drawFrame(now,effects,passage);
    } catch(error) {
      failed=true;
      worldHeld=false;
      G.render.reset();
      note('render',error);
    }
    G.metrics.renderMs=G.mix(G.metrics.renderMs,performance.now()-drawAt,.06);
    if(elapsed>0)G.metrics.fps=G.mix(G.metrics.fps,1/elapsed,.04);
    try { G.emit('frame',dt,elapsed); }
    catch(error) {
      failed=true;
      note('frame',error);
    }
    badFrames=failed?badFrames+1:0;
    if(!recovery&&badFrames===3)offerRecovery();
    G.metrics.frameMs=performance.now()-start;
  }
  function resetTiming() {
    previous=undefined;accumulator=0;
  }
  document.addEventListener('visibilitychange',resetTiming);
  window.addEventListener('pagehide',resetTiming);
  window.addEventListener('pageshow',resetTiming);
  requestAnimationFrame(frame);

})();
