(() => {
  'use strict';
  if (!new URLSearchParams(location.search).has('debug')) return;
  const output = document.getElementById('performance');
  const debug = G.debug = {
    perf(show = true) {
      output.hidden = !show;
      return { ...G.metrics, ...G.renderTerrain.stats(), dpr: G.render.dpr, entities: G.render.entities };
    },
    tp(x, y) {
      if (G.player) G.actor?.teleport(G.player, x, y);
      G.camera.center(x, y);
    },
    tpTo(place) {
      const point = G.data.places[place];
      if (point) debug.tp(point.x, point.y);
    }
  };
  let next = 0;
  G.on('frame', () => {
    if (output.hidden || G.clock < next) return;
    next = G.clock + .2;
    const p = debug.perf();
    output.value = `${p.renderMs.toFixed(1)} ms · ${p.fps.toFixed(0)} 帧 · ${p.chunks} 块 · ${p.entities} 物件`;
  });
})();

if (G.debug) {
  G.debug.ladder = (x, y, dx, dy) => G.path.debugLadders.set(G.terrain.index(x, y), G.terrain.index(x + dx, y + dy));
  G.debug.movement = type => { G.settings.movement = type; };
}
