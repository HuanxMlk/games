(() => {
  'use strict';
  if (!new URLSearchParams(location.search).has('debug')) return;
  const output = document.getElementById('performance');
  const faults=new Map();
  const debug = G.debug = {
    fault(phase, frames=1) {
      if (phase!=='logic'&&phase!=='render') return false;
      faults.set(phase,Math.max(0,Math.floor(Number(frames)||0)));
      return true;
    },
    consumeFault(phase) {
      const left=faults.get(phase)||0;
      if (left) faults.set(phase,left-1);
      return left>0;
    },
    perf(show = true) {
      output.hidden = !show;
      const terrain=G.renderTerrain.stats();
      return { ...G.metrics, ...terrain, canvasBytes:terrain.bytes+G.render.bufferBytes(), dpr: G.render.dpr, entities: G.render.entities };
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
    if (output.hidden || performance.now() < next) return;
    next = performance.now() + 200;
    const p = debug.perf();
    output.value = `${p.renderMs.toFixed(1)} ms · ${p.fps.toFixed(0)} 帧 · ${p.chunks} 块 · ${p.entities} 物件`;
  });
})();

if (G.debug) {
  G.debug.ladder = (x, y, dx, dy) => {
    G.path.debugLadders.set(G.terrain.index(x, y), G.terrain.index(x + dx, y + dy));
    G.escape.invalidate();
  };
  G.debug.movement = type => { G.settings.movement = type; };
}

if (G.debug && G.tide) {
  const tide = G.tide;
  G.debug.time = (t) => {
    tide.t = G.clamp(t, 0, G.data.tide.length - .001);
    tide.level = tide.lock ?? tide.at(tide.t);
    tide.recalculate(true);
    return tide.prediction();
  };
  G.debug.day = (day) => { tide.day = Math.max(1, Math.floor(day)); return G.debug.time(tide.t); };
  G.debug.speed = speed => { tide.speed = G.clamp(speed, 0, 120); };
  G.debug.tide = (level) => { tide.lock = level; return G.debug.time(tide.t); };
  G.debug.raise = (x0, y0, x1, y1, levels = 1) => {
    G.terrain.batch(() => {
      for (let y = Math.min(y0,y1); y <= Math.max(y0,y1); y++) for (let x = Math.min(x0,x1); x <= Math.max(x0,x1); x++) {
        G.terrain.setHeight(x, y, G.terrain.height(x, y) + levels);
        if (levels > 0) G.terrain.setFlag(x, y, G.data.flags.BUILT);
      }
    });
    tide.recalculate();
  };
  G.debug.gate = (x, y, open = false) => {
    const gate = { x, y, open };
    tide.setGate(gate);
    tide.recalculate();
    return gate;
  };
  const perf = G.debug.perf;
  G.debug.perf = show => ({ ...perf(show), fogMs: tide.floodMs, fogDrawMs: G.atmosphere.fogDrawMs });
}

if (G.debug && G.items) {
  G.debug.give = (kind, n = 1) => G.items.add(G.player, Object.keys(G.data.items).find(key => G.items.name(key) === kind) || kind, n);
  G.debug.yard = (x, y) => G.items.yard(x, y);
  G.debug.save = slot => G.save.write(slot);
  G.debug.load = slot => G.save.load(slot);
  G.debug.economy = () => {
    console.table(Object.entries(G.stats.economy).map(([day, entry]) => ({ day, ...entry.income,
      支出: Object.values(entry.expense).reduce((a, b) => a+b, 0) })));
    return G.stats.economy;
  };
}

if (G.debug && G.preview) {
  G.debug.preview = () => {
    const {count, leaks} = G.preview.calculate();
    const result = { count, leaks: leaks.map(({x,y})=>({x,y})), danger: G.echoes?.dangerCount || 0 };
    console.info(result);
    return result;
  };
  G.debug.gnaw = (x,y,seconds) => G.terraform.gnaw(x,y,seconds);
}

if (G.debug && G.build) {
  G.debug.learnAll = () => Object.keys(G.data.build).forEach(G.build.unlock);
  G.debug.build = (kind, x, y, extra = {}) => {
    if (!G.build.validShape(kind, {x,y}, extra?.cells)) return G.data.title.badBuilding;
    return G.build.install(kind,x,y,extra);
  };
}

if (G.debug && G.echoes) {
  G.debug.echoes = () => {
    const result=G.echoes.list.map(({id,name,steps,state,cursor})=>({id,name,steps,state,cursor}));
    console.info(result);
    return result;
  };
  G.debug.drown = id => {
    const actor=G.echoes.list.find(e=>e.id===id);
    if(!actor)return false;
    let target;
    let distance=Infinity;
    for(let i=0;i<G.terrain.count;i++){
      const p=G.terrain.cell(i);
      if(!G.tide.wet(p.x,p.y))continue;
      const d=G.distance(p,actor);
      if(d<distance){distance=d;target=p;}
    }
    if(!target)return false;
    G.actor.teleport(actor,target.x,target.y);
    actor.wetFor=G.data.echo.loseAfter;
    return true;
  };
  G.debug.reveal = () => G.map.revealAll();
  G.debug.ability = name => {
    if(!['glide','grapple','tidewalk'].includes(name))return false;
    G.player.abilities[name]=true;
    return true;
  };
}

if (G.debug && G.beasts) G.debug.spawn = (kind,x,y,extra) => G.beasts.spawn(kind, x ?? G.player.gx+5, y ?? G.player.gy, extra);

if (G.debug && G.story) {
  G.debug.keys = n => {G.keys=G.clamp(Math.floor(n),0,3);};
  G.debug.story = step => G.story.jump(step);
  G.debug.boss = () => {G.story.progress.abyssOpen=true;G.debug.tpTo('heart');return G.boss.start(true);};
  G.debug.memories = n => G.exploration.grant(n);
  G.debug.world = seed => G.worldgen.generate(seed);
}

if (G.debug) G.debug.night = kind => G.specialNights.force(kind);

if (G.debug) G.debug.stress = ms => G.debug.stressMs = G.clamp(Number(ms)||0,0,100);
