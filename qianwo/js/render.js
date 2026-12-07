(() => {
  'use strict';
  const canvas = document.getElementById('world');
  const context = canvas.getContext('2d', { alpha: false });
  const C = G.camera;
  const T = G.terrain;

  function ellipse(g, x, y, rx, ry, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }

  function polygon(g, color, points) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(...points[0]);
    for (const point of points.slice(1)) g.lineTo(...point);
    g.closePath();
    g.fill();
  }

  function resource(g, item) {
    const point = C.screen(item.x, item.y);
    const s = C.cell * item.scale;
    g.save();
    g.translate(point.x + Math.sin(G.clock * 39) * (item.shake > G.clock ? 2 : 0), point.y);
    ellipse(g, s * .21, s * .12, s * .59, s * .27, '#15262848');
    if (item.kind === 'tree') {
      polygon(g, '#64523c', [[-.085*s, 0], [-.04*s, -.6*s], [.08*s, -.6*s], [.09*s, 0]]);
      ellipse(g, .04*s, -.53*s, .51*s, .43*s, '#31573e');
      ellipse(g, -.035*s, -.71*s, .47*s, .41*s, '#47754d');
      ellipse(g, -.095*s, -.88*s, .34*s, .31*s, '#639160');
      ellipse(g, -.18*s, -1.02*s, .18*s, .08*s, '#8bac731f');
    } else if (item.kind === 'deadwood' || item.kind === 'stump') {
      const rise = item.kind === 'stump' ? .24 : .85;
      polygon(g, '#675846', [[-.12*s, 0], [-.08*s, -rise*s], [.06*s, -rise*s], [.15*s, 0]]);
      if (rise > .3) polygon(g, '#756658', [[-.06*s, -.28*s], [-.38*s, -.65*s], [-.34*s, -.72*s], [.06*s, -.44*s]]);
    } else {
      polygon(g, '#5d5a55', [[-.56*s, 0], [-.26*s, -.52*s], [.34*s, -.47*s], [.61*s, -.08*s], [.24*s, .08*s]]);
      polygon(g, '#9a9485', [[-.56*s, 0], [-.26*s, -.52*s], [.34*s, -.47*s], [.13*s, -.14*s]]);
    }
    g.restore();
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const pw = Math.round(width * dpr);
    const ph = Math.round(height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    C.w = width;
    C.h = height;
    render.dpr = dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(alpha) {
    resize();
    const split = G.tide ? Math.ceil(G.tide.level) : G.data.maxHeight + 1;
    G.renderTerrain.prepare(C, split, render.dpr);
    context.fillStyle = G.data.palette[0];
    context.fillRect(0, 0, C.w, C.h);
    const bounds = C.bounds(2);
    const objects = [...G.resourceIndex.range(bounds.x0, bounds.y0, bounds.x1, bounds.y1),
      ...(G.renderEntities?.(bounds) || [])];
    objects.sort((a, b) => a.y - b.y || a.id - b.id);
    function drawObjects(lower) {
      for (const item of objects) {
        if (item.hidden || ((item.h ?? T.height(item.x, item.y)) < split) !== lower) continue;
        if (item.kind === 'tree' || item.kind === 'rock' || item.kind === 'deadwood' || item.kind === 'stump') resource(context, item);
        else G.emit('drawEntity', context, item, alpha);
      }
    }
    G.renderTerrain.draw(context, C, 'lower');
    drawObjects(true);
    G.emit('drawFog', context);
    G.renderTerrain.draw(context, C, 'upper');
    drawObjects(false);
    G.emit('drawWorld', context, alpha);
    G.emit('drawLight', context);
    G.emit('drawFeedback', context);
    render.entities = objects.length;
  }

  const render = G.render = { frame, resize, canvas, context, ellipse, polygon, dpr: 1, entities: 0 };
})();
