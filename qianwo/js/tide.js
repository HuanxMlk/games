(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data.tide;
  const W = T.size;
  const connected = new Uint8Array(T.count);
  const surface = new Float32Array(T.count).fill(-Infinity);
  const pools = new Float32Array(T.count).fill(-Infinity);
  const spill = new Int8Array(T.count);
  const next = new Int32Array(T.count);
  const heads = new Int32Array(21);
  const work = new Int32Array(T.count);
  const seen = new Uint8Array(T.count);
  const gates = new Map();
  let terrainRevision = -1;
  let gateRevision = 0;
  let lastGate = -1;
  let lastQuarter;
  let poolGroups = [];
  let retry = false;
  const reward = [];
  const surgeCells = new Map();
  let surges = [];
  const zone = new Map();
  let zoneLevel;
  const cellLevel = (i,level) => (zone.has(i) ? zoneLevel : level) + (surgeCells.get(i) || 0);

  function prediction(day = tide.day, diff = tide.diff) {
    const phase = (day + 1) % 8;
    const difficulty = D.difficulties[diff] || D.difficulties.high;
    const base = Math.min(difficulty.cap, difficulty.base + Math.floor((day - 1) / difficulty.every));
    const extra = day <= 8 ? Math.floor(D.extra[phase] / 2) : D.extra[phase];
    const ending = G.story?.progress?.ending;
    if(ending===1)return {day,phase,low:D.lows[phase],high:2};
    if(ending===2)return {day,phase,low:-4,high:0};
    if(ending===3)return {day,phase,low:D.lows[phase],high:Math.min(3,base+extra)};
    return { day, phase, low: D.lows[phase], high: base + extra };
  }
  function smooth(a, b, f) { return G.mix(a, b, (1 - Math.cos(Math.PI * f)) / 2); }
  function at(t, day = tide.day) {
    const { low, high } = prediction(day);
    const mid = (low + high) / 2;
    if (t < D.lowAt) return smooth(mid, low, t / D.lowAt);
    if (t <= D.riseAt) return low;
    if (t < D.highAt) return smooth(low, high, (t - D.riseAt) / (D.highAt - D.riseAt));
    if (t <= D.fallAt) return high;
    return smooth(high, mid, (t - D.fallAt) / (D.length - D.fallAt));
  }

  function waterHeight(i) {
    const gate = gates.get(i);
    return gate?.open ? gate.sill ?? Math.max(-8, T.h[i] - 3) : T.h[i];
  }

  // A lowest-first traversal records the lowest spill elevation for every cell.
  // Comparing the result to any level gives the same mask as a four-way BFS.
  function ensureSpill() {
    if (terrainRevision === T.version && lastGate === gateRevision) return;
    terrainRevision = T.version;
    lastGate = gateRevision;
    spill.fill(127);
    heads.fill(-1);
    function add(i, level) {
      spill[i] = level;
      const bucket = level + 8;
      next[i] = heads[bucket];
      heads[bucket] = i;
    }
    for (let i = 0; i < T.count; i++) {
      if (i < W || i >= T.count - W || i % W === 0 || i % W === W - 1 ||
        T.flags[i] & G.data.flags.ABYSS) add(i, waterHeight(i));
    }
    for (let k = -8; k <= 12; k++) {
      const bucket = k + 8;
      while (heads[bucket] !== -1) {
        const i = heads[bucket];
        heads[bucket] = next[i];
        if (i % W > 0 && spill[i - 1] === 127) add(i - 1, Math.max(k, waterHeight(i - 1)));
        if (i % W < W - 1 && spill[i + 1] === 127) add(i + 1, Math.max(k, waterHeight(i + 1)));
        if (i >= W && spill[i - W] === 127) add(i - W, Math.max(k, waterHeight(i - W)));
        if (i < T.count - W && spill[i + W] === 127) add(i + W, Math.max(k, waterHeight(i + W)));
      }
    }
    tide.revision++;
    retry = true;
  }

  function collectPools() {
    const previousAreas=new Map(poolGroups.map(group=>[group.deepest,group.originalArea]));
    seen.fill(0);
    const groups = [];
    for (let i = 0; i < T.count; i++) {
      if (seen[i] || !(pools[i] > T.h[i])) continue;
      let low = pools[i];
      let read = 0;
      let end = 1;
      work[0] = i;
      seen[i] = 1;
      const link = j => {
        if (seen[j] || !(pools[j] > T.h[j])) return;
        work[end++] = j;
        seen[j] = 1;
        low = Math.min(low, pools[j]);
      };
      const cells = [];
      let deepest = i;
      while (read < end) {
        const j = work[read++];
        cells.push(j);
        if (T.h[j] < T.h[deepest]) deepest = j;
        T.each4(j, link);
      }
      for (const j of cells) {
        pools[j] = low > T.h[j] ? low : -Infinity;
        surface[j] = pools[j];
      }
      groups.push({ cells, deepest, low, originalArea:Math.max(cells.length,previousAreas.get(deepest)||0) });
    }
    return groups;
  }

  function floodSurge(level) {
    connected.fill(0);
    let tail=0;
    const push=i=>{
      if(connected[i]||waterHeight(i)>=cellLevel(i,level))return;
      connected[i]=1;work[tail++]=i;
    };
    for(let i=0;i<T.count;i++){
      if(i<W||i>=T.count-W||i%W===0||i%W===W-1||T.flags[i]&G.data.flags.ABYSS)push(i);
    }
    for(let read=0;read<tail;read++)T.each4(work[read],push);
  }
  function updateSurges() {
    surgeCells.clear();
    for(const wave of surges){
      for(let y=Math.ceil(wave.y-wave.radius);y<=wave.y+wave.radius;y++){
        for(let x=Math.ceil(wave.x-wave.radius);x<=wave.x+wave.radius;x++){
          if(!T.inside(x,y)||Math.hypot(x-wave.x,y-wave.y)>wave.radius)continue;
          const i=T.index(x,y);
          surgeCells.set(i,Math.max(wave.amount,surgeCells.get(i)||0));
        }
      }
    }
    retry=true;
  }
  function surge(point,radius,amount,duration) {
    surges.push({x:point.x,y:point.y,radius,amount,until:G.clock+duration});
    updateSurges();recalculate(true);
  }
  function setZone(level,covers) {
    if(level===null){zone.clear();zoneLevel=undefined;}
    else {
      zoneLevel=level;
      if(covers){
        zone.clear();
        for(let i=0;i<T.count;i++){const p=T.cell(i);if(covers(p.x,p.y))zone.set(i,1);}
      }
    }
    recalculate(true);
  }
  function recalculate(force = false) {
    const start = performance.now();
    ensureSpill();
    const level = tide.level;
    const quarter = Math.floor(level * 4);
    // Heights are integral. Refresh immediately when crossing the dry side of an integer.
    const threshold = Math.ceil(level);
    const key = quarter + ':' + threshold;
    if (!force && !retry && lastQuarter === key) return;
    retry = false;
    lastQuarter = key;
    let hasPool = false;
    const localized = surgeCells.size || zone.size;
    if (localized) floodSurge(level);
    for (let i = 0; i < T.count; i++) {
      const former = surface[i];
      const local = cellLevel(i,level);
      const ocean = localized ? !!connected[i] : spill[i] < local;
      connected[i] = Number(ocean);
      if (ocean) {
        pools[i] = -Infinity;
        surface[i] = local;
      } else {
        const retained = Math.min(former, spill[i]);
        pools[i] = surface[i] = retained > T.h[i] ? retained : -Infinity;
        hasPool ||= pools[i] > -Infinity;
      }
    }
    poolGroups = hasPool ? collectPools() : [];
    tide.floodMs = performance.now() - start;
    tide.floodVersion++;
  }

  function evaporate() {
    const ended=[];
    for (const group of poolGroups) {
      const next = group.low - D.evaporation;
      if (next <= T.h[group.deepest]) {
        ended.push(group);
        const point = T.cell(group.deepest);
        const drop = { ...point, amount: G.clamp(Math.floor(group.originalArea / 8), 1, 6) };
        if (G.items) G.items.pile('amber', drop.amount, point.x, point.y, { fragment: true, source: 'pool' });
        else reward.push(drop);
      }
      for (const i of group.cells) pools[i] = surface[i] = next > T.h[i] ? next : -Infinity;
    }
    poolGroups = collectPools();
    tide.floodVersion++;
    for(const group of ended)G.emit('evaporated',group);
  }

  function setGate(gate) {
    gates.set(T.index(gate.x, gate.y), gate);
    gateRevision++;
  }
  function deleteGate(gate) {
    gates.delete(T.index(gate.x, gate.y));
    gateRevision++;
  }
  function openGate(gate, open = !gate.open) {
    if (gate.open === open) return false;
    gate.open = open;
    gateRevision++;
    recalculate();
    return true;
  }
  function levelAt(x, y) {
    if (!T.inside(x, y)) return -Infinity;
    const i = T.index(x, y);
    if (connected[i]) return cellLevel(i,tide.level);
    return pools[i];
  }
  function wet(x, y, height = T.height(x, y)) { return height < levelAt(x, y); }
  function stopWait(reason) {
    if (tide.waitUntil === null) return;
    tide.waitUntil = null;
    tide.waitLabel = null;
    if (reason) G.say(reason);
    G.emit('waitEnded', reason);
  }
  function wait(until) {
    if (G.echoes?.recording || G.boss?.active || G.terraform?.queue.length) return false;
    tide.waitUntil = tide.day * D.length + until + (until <= tide.t ? D.length : 0);
    tide.waitLabel = null;
    G.emit('waitStarted');
    return true;
  }
  // 等到某一天的某个时刻（第 9 步一路等到第 6 天退潮，§32.2.2）。
  function waitFor(day, t, label) {
    if (G.echoes?.recording || G.boss?.active || G.terraform?.queue.length) return false;
    const until = day * D.length + t;
    if (until <= tide.day * D.length + tide.t) return false;
    tide.waitUntil = until;
    tide.waitLabel = label || null;
    G.emit('waitStarted');
    return true;
  }
  function step(dt) {
    if (surges.some(wave=>wave.until<=G.clock)) {
      surges=surges.filter(wave=>wave.until>G.clock);updateSurges();
    }
    const waiting=tide.waitUntil!==null;
    const old = tide.t;
    const oldDay = tide.day;
    const speed = tide.waitUntil === null ? tide.speed : 1;
    tide.t += dt * speed * (tide.freezeTime ? 0 : 1);
    if (tide.waitUntil !== null && tide.day * D.length + tide.t >= tide.waitUntil - 1e-7) {
      tide.t = tide.waitUntil - tide.day * D.length;
      stopWait();
    }
    if (tide.t >= D.length) {
      tide.t -= D.length;
      tide.day++;
    }
    tide.level = tide.lock ?? at(tide.t);
    recalculate();
    if (oldDay !== tide.day) {
      evaporate();
      G.emit('dawn', tide.day);
    }
    if (old < D.riseAt && tide.t >= D.riseAt) G.emit('dusk', tide.day, waiting);
    if (old < D.highAt && tide.t >= D.highAt) G.emit('highTide', tide.day);
  }
  function restore(entries,areas=[]) {
    poolGroups=areas.map(([deepest,originalArea])=>({deepest,originalArea}));
    surface.fill(-Infinity);
    pools.fill(-Infinity);
    for (const [i, value] of entries || []) surface[i] = pools[i] = value;
    recalculate(true);
  }
  const tide = G.tide = {
    day: 1, t: 0, diff: 'high', lock: null, level: -1, speed: 1, waitUntil: null, revision: 0, floodVersion: 0, floodMs: 0,
    at, prediction, connected, pools, spill, ensureSpill, recalculate, evaporate, restore,
    wet, levelAt, gates, setGate, deleteGate, openGate, wait, waitFor, waitLabel: null, stopWait, reward, surgeCells, surge, setZone, cellLevel,
    get groups() { return poolGroups; },
    get zoneLevel() { return zone.size ? zoneLevel : undefined; },
    movement(actor) { return actor.wetFor>0 && !(actor.abilities?.tidewalk && actor.tidewalkLeft>0) ? D.wetSpeed : 1; },
    get darkness() {
      if (this.t <= D.riseAt) return 0;
      if (this.t < D.highAt) return smooth(0, .62, (this.t - D.riseAt) / (D.highAt - D.riseAt));
      if (this.t <= D.fallAt) return .62;
      return smooth(.62, 0, (this.t - D.fallAt) / (D.length - D.fallAt));
    }
  };
  G.on('world', () => {
    gates.clear();
    surgeCells.clear();
    surges=[];
    zone.clear();
    zoneLevel=undefined;
    gateRevision++;
    reward.length = 0;
    tide.day = 1;
    tide.t = 0;
    tide.lock = null;
    tide.speed = 1;
    tide.waitUntil = null;
    tide.freezeTime = false;
    tide.level = at(0);
    restore([]);
  });
  G.on('step', step);
  G.on('playerStep', (actor, dt) => {
    if (!wet(actor.gx, actor.gy, actor.h)) {
      actor.wetFor = 0;
      actor.fogDamage = 0;
      actor.tidewalkDry=(actor.tidewalkDry||0)+dt;
      if(actor.tidewalkDry>=4)actor.tidewalkLeft=D.tidewalkTime;
      return;
    }
    stopWait('雾到了脚边');
    actor.wetFor = (actor.wetFor || 0) + dt;
    actor.tidewalkDry=0;
    if (actor.abilities.tidewalk && (actor.tidewalkLeft??D.tidewalkTime)>0){
      actor.tidewalkLeft=(actor.tidewalkLeft??D.tidewalkTime)-dt;return;
    }
    actor.fogDamage = (actor.fogDamage || 0) + dt;
    if (actor.fogDamage + 1e-7 >= D.damageEvery) {
      actor.fogDamage -= D.damageEvery;
      G.actor.inflict(actor, 1);
    }
  });
  G.on('damage', actor => { if (actor === G.player) stopWait('你受伤了'); });
})();
