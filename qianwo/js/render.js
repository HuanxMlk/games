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
    const s = C.cell * item.scale * (item.kind === 'rock' ? .55 + .09 * item.hits : 1);
    g.save();
    G.atmosphere.rim(g, item);
    g.translate(point.x + Math.sin(G.clock * 39) * (item.shake > G.clock ? 2 : 0), point.y);
    ellipse(g, s * .21, s * .12, s * .59, s * .27, '#15262848');
    const fold=G.feedback.fold(item);
    if (item.kind === 'tree'||fold) {
      if(fold){
        polygon(g,'#675846',[[-.12*s,0],[-.08*s,-.24*s],[.06*s,-.24*s],[.15*s,0]]);
        const f=fold.f;
        const bend=f*f;
        g.rotate((fold.angle.x||fold.angle.y*.4)*bend*1.36);
        g.scale(1,1-bend*.72);
        g.globalAlpha=1-bend*.62;
      }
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

  function position(actor) {
    if ((!actor.motion && !actor.zip && actor.kind !== 'player') || actor.previousX === undefined) return actor;
    const f=render.interpolation;
    return {x:G.mix(actor.previousX,actor.x,f),y:G.mix(actor.previousY,actor.y,f),h:G.mix(actor.previousH,actor.h,f)};
  }

  function frame(alpha) {
    G.ui.resetNames();
    render.interpolation=G.tide.waitUntil===null?alpha:1;
    resize();
    const scene = G.cinema?.scene;
    const split = Math.ceil(scene?.level ?? G.tide.level);
    G.atmosphere.prepare();
    G.renderTerrain.prepare(C, split, render.dpr, scene?.title ? 'title' : G.cinema.detailedTerrain);
    const terrain = group => G.renderTerrain.draw(context, C, group, split);
    context.fillStyle = G.data.palette[0];
    context.fillRect(0, 0, C.w, C.h);
    const bounds = C.bounds(2);
    const objects = [...G.resourceIndex.range(bounds.x0, bounds.y0, bounds.x1, bounds.y1),
      ...(G.renderEntities?.(bounds) || [])];
    G.emit('scenery', objects, bounds);
    objects.sort((a, b) => a.y - b.y || a.id - b.id);
    function drawObjects(lower) {
      for (const item of objects) {
        if (item.hidden || scene?.title && item === G.player || ((item.h ?? T.height(Math.round(item.x), Math.round(item.y))) < split) !== lower) continue;
        if (item.kind === 'tree' || item.kind === 'rock' || item.kind === 'deadwood' || item.kind === 'stump') resource(context, item);
        else G.emit('drawEntity', context, item, alpha);
      }
    }
    terrain('lower');
    drawObjects(true);
    G.emit('drawFog', context);
    terrain('upper');
    G.emit('drawPools', context);
    if (scene?.quiet) G.atmosphere.openSea(context, scene.level ?? G.tide.level);
    drawObjects(false);
    if (!scene?.quiet) G.emit('drawWorld', context, alpha);
    G.emit('drawLight', context);
    if (!scene?.quiet) {
      G.emit('drawLabels', context);
      G.emit('drawFeedback', context);
    }
    render.entities = objects.length;
  }

  function bufferBytes() {
    const texture=G.data.paper.textureSize**2*4;
    return canvas.width*canvas.height*4+texture+(G.map?.sheetBytes||0)+(G.atmosphere?.sheetBytes||0);
  }

  const render = G.render = { frame, resize, bufferBytes, reset() { canvas.width = canvas.width; }, canvas, context, ellipse, polygon, position, interpolation: 1, dpr: 1, entities: 0 };
})();

(() => {
  'use strict';
  const C = G.camera;
  const D = G.data;
  const { ellipse, polygon } = G.render;
  const floaters = [];
  let hovered;
  G.on('world', () => { hovered = undefined; floaters.length = 0; });
  G.say = (text, actor = G.player, duration = 1.5, sub) => {
    // 同一处同一句还没消失就只刷新时间，不重复叠。
    const same = floaters.findIndex(item => item.actor === actor && item.text === text);
    if (same >= 0) floaters.splice(same, 1);
    floaters.push({ text, actor, end: G.clock + duration, sub });
    if (floaters.length > 12) floaters.shift();
  };
  function figure(g, actor, opacity = 1, point = G.render.position(actor)) {
    const p = C.screen(point.x, point.y, point.h);
    const scale = C.cell / 22;
    const facing = actor.facing || 1;
    const flutter = Math.sin(G.clock * (actor.motion ? 20 : 4)) * (actor.motion ? 2.5 : .8);
    g.save();
    g.globalAlpha = opacity;
    if (opacity > .25) {
      G.atmosphere.echoGlow(g, p, actor);
      G.atmosphere.rim(g, actor);
    }
    const load=actor.capacity?Math.min(1,(actor.carry?.length||0)/actor.capacity):0;
    const bob=actor.motion?Math.sin(actor.motion.age/actor.motion.duration*Math.PI)*2*(1+G.data.feedback.loadBob*load):0;
    const bump = actor.bump;
    const nudge = bump?.until > G.clock ? D.handling.bump * C.cell *
      Math.sin(Math.PI * (bump.until - G.clock) / D.handling.bumpTime) / Math.hypot(bump.x, bump.y) : 0;
    g.translate(p.x + (bump?.x ?? 0) * nudge, p.y - bob + (bump?.y ?? 0) * nudge);
    const pose = actor.kind === 'player' ? G.cinema?.scene?.pose : undefined;
    const sitting=actor.kind==='player'&&G.tide.waitUntil!==null;
    g.scale(scale, scale*(pose !== undefined ? G.mix(.62, 1, pose) : sitting ? .72 : 1));
    ellipse(g, 3, 2, 10, 4, '#19252c45');
    const fabric = actor.color || '#e8604c';
    polygon(g, fabric, [[-facing*4,-20],[-facing*18,-18+flutter],[-facing*20,-13+flutter],[-facing*6,-15]]);
    G.emit('drawCarry', g, actor);
    polygon(g, actor.cloak || '#eae4d3', [[-2, -21], [3, -21], [9, -1], [-9, -1]]);
    polygon(g, actor.cloakShadow || '#bcb7a6', [[2, -20], [9, -1], [3, -1]]);
    if (pose > .35 && pose < 1) {
      const stretch = Math.sin((pose - .35) / .65 * Math.PI);
      for (const side of [-1, 1]) {
        polygon(g, actor.cloak || '#eae4d3', [[side*3,-15],[side*5,-20],
          [side*(10+stretch*5),-13-stretch*17],[side*(8+stretch*5),-10-stretch*17]]);
      }
    }
    ellipse(g, facing, -26, 5.8, 6.1, actor.skin || '#fff0d6');
    ellipse(g, 3*facing, -26, .85, 1.05, '#243742');
    g.strokeStyle = fabric;
    g.lineWidth = 3.6;
    g.beginPath();
    g.moveTo(-4,-20);
    g.lineTo(4,-19);
    g.stroke();
    g.restore();
  }
  G.render.figure = figure;
  G.renderEntities = () => G.player ? [G.player] : [];
  G.on('drawEntity', (g, item) => {
    if (item.kind === 'player') figure(g, item, item.dead ? G.clamp(item.dead - G.clock, 0, 1) : 1);
  });
  function drawElevation(g, point, h) {
    g.font = 'bold 12px -apple-system, sans-serif';
    g.textAlign = 'left';
    g.lineWidth = 3;
    g.strokeStyle = '#24353c';
    g.fillStyle = '#fff3db';
    g.strokeText(D.text.elevation(h), point.x + C.cell * .55, point.y + 3);
    g.fillText(D.text.elevation(h), point.x + C.cell * .55, point.y + 3);
  }
  function drawRoute(g, actor) {
    const goal = actor.destination;
    if (!goal) return;
    let previous = G.path.height(actor.gx, actor.gy);
    const ground = actor.moveTarget?.options?.closest;
    if (ground) {
      const points = actor.motion ? [actor.motion, ...actor.route] : actor.route;
      for (const next of points) {
        const h = G.path.height(next.x, next.y);
        const point = C.screen(next.x, next.y, h);
        const r = C.cell * (h > previous ? .105 : h < previous ? .05 : .075);
        if (point.x >= 0 && point.x <= C.w && point.y >= 0 && point.y <= C.h) {
          ellipse(g, point.x, point.y, r, r, '#fff3db70');
        }
        previous = h;
      }
    }
    const h = G.path.height(goal.x, goal.y);
    const p = C.screen(goal.x, goal.y, h);
    g.strokeStyle = '#f9f2e6bf';
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(p.x, p.y, 8 + Math.sin(G.clock * 5), 4, 0, 0, Math.PI * 2);
    g.stroke();
    if (ground) drawElevation(g, p, h);
  }
  function drawNeighbors(g, actor) {
    const warning = G.escape.warning;
    if (!warning && !actor.walking && (actor.motion || G.clock - actor.lastStep < D.handling.neighborIdle)) return;
    const { gx, gy } = actor;
    const origin = G.path.height(gx, gy);
    g.globalAlpha = D.handling.edgeAlpha;
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [dx, dy] of G.path.directions) {
      const x = gx + dx, y = gy + dy;
      if (!G.terrain.inside(x, y)) continue;
      const diff = G.path.height(x, y) - origin;
      const step = G.path.edge(gx, gy, x, y, actor);
      const marked = warning?.gx === gx && warning?.gy === gy && warning.x === x && warning.y === y;
      const unsafe = step && (marked || G.escape.risk(actor, step));
      const up = diff >= 2 && !step;
      const down = diff <= -3 && !actor.abilities.glide && step;
      if (!up && !down && !unsafe) continue;
      const p = C.screen(gx + dx * .43, gy + dy * .43, origin);
      const r = C.cell * .16;
      g.strokeStyle = unsafe ? D.escape.edge : up ? '#fff4d6' : '#ffd193';
      g.beginPath();
      if (unsafe) {
        const n = r / Math.hypot(dx, dy);
        g.moveTo(p.x + dy * n, p.y - dx * n);
        g.lineTo(p.x - dy * n, p.y + dx * n);
      } else {
        g.moveTo(p.x - r, p.y);
        g.lineTo(p.x, p.y + (up ? -r : r));
        g.lineTo(p.x + r, p.y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function drawHover(g) {
    const mouse = G.input.mouse();
    const target = mouse && C.pick(mouse.x, mouse.y, false);
    if (!target || document.querySelector('#ring:not([hidden])')) { hovered = undefined; return; }
    const now = performance.now();
    if (!hovered || hovered.x !== target.x || hovered.y !== target.y || hovered.h !== target.h) {
      hovered = { ...target, since: now };
    }
    if (now - hovered.since < D.handling.hoverMs) return;
    const h = G.path.height(target.x, target.y);
    const p = C.screen(target.x, target.y, h);
    const side = C.cell * .94;
    g.strokeStyle = '#f8efdaae';
    g.lineWidth = 1;
    g.strokeRect(p.x - side / 2, p.y - side / 2, side, side);
    drawElevation(g, p, h);
  }
  G.on('drawWorld', g => {
    if (G.paused || G.mode || G.player.dead || G.cinema?.active || G.ui.title?.active) {
      hovered = undefined;
      return;
    }
    g.save();
    drawNeighbors(g, G.player);
    drawRoute(g, G.player);
    drawHover(g);
    g.restore();
  });
  // 同一处的飘字往上叠开，不再压成一团（v3.5 真玩发现）。
  G.on('drawFeedback', g => {
    g.font = 'bold 14px -apple-system, sans-serif';
    g.textAlign = 'center';
    for (let i = floaters.length - 1; i >= 0; i--) if (floaters[i].end <= G.clock) floaters.splice(i, 1);
    const placed = [];
    for (const label of floaters) {
      const point = C.screen(label.actor.x, label.actor.y, label.actor.h);
      let height = point.y - C.cell * 1.6 - 10 * (1 - Math.min(label.end - G.clock, 1));
      const width = g.measureText(label.text).width + 8;
      const tall = label.sub ? 32 : 18;
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find(r => Math.abs(r.x - point.x) < (r.w + width) / 2 && height < r.y + r.h && height + tall > r.y);
        if (!hit) break;
        height = hit.y - tall;
      }
      placed.push({ x: point.x, y: height, w: width, h: tall });
      g.strokeStyle = '#1c2e38';
      g.lineWidth = 3;
      g.strokeText(label.text, point.x, height);
      g.fillStyle = '#fff3db';
      g.fillText(label.text, point.x, height);
      if (label.sub) {
        g.font = '12px -apple-system, sans-serif';
        g.strokeText(label.sub, point.x, height + 15);
        g.fillStyle = '#e6d6ff';
        g.fillText(label.sub, point.x, height + 15);
        g.font = 'bold 14px -apple-system, sans-serif';
      }
    }
  });
})();

G.on('drawWorld',g=>{
  const actor=G.player;
  if(!actor.motion?.grapple)return;
  const from=G.camera.screen(actor.x,actor.y,actor.h);
  const to=G.camera.screen(actor.motion.x,actor.motion.y,actor.motion.h);
  g.lineWidth=1;g.strokeStyle='#e9dfb8';g.beginPath();
  g.moveTo(from.x,from.y-12);g.lineTo(to.x,to.y);g.stroke();
});

G.on('drawFeedback',g=>{
  if(!G.player.dead)return;
  const shade=G.clamp(1-(G.player.dead-G.clock),0,1);
  g.fillStyle=`rgba(15,22,39,${shade*.77})`;
  g.fillRect(0,0,G.camera.w,G.camera.h);
});
