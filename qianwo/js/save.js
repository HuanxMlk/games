(() => {
  'use strict';
  const T = G.terrain;
  const prefix = 'qianwo.slot.';
  const encode = array => btoa(String.fromCharCode(...new Uint8Array(array.buffer)));
  function decode(encoded) {
    const raw = atob(encoded);
    if (raw.length !== T.count) throw Error('invalid terrain');
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }
  const point = item => Number.isInteger(item?.x)&&Number.isInteger(item?.y)&&T.inside(item.x,item.y);
  const records = values => Array.isArray(values)&&values.every(item=>item&&typeof item==='object'&&point(item));
  function valid(data) {
    if (data?.v!==1 || !Number.isInteger(data.seed) || !Object.hasOwn(G.data.tide.difficulties,data.diff) ||
      !Number.isInteger(data.day) || data.day<1 || !Number.isFinite(data.t) || data.t<0 || data.t>=G.data.tide.length ||
      !point(data.player) || !Array.isArray(data.player.carry) || !data.player.carry.every(item=>Object.hasOwn(G.data.items,item)) ||
      !Number.isFinite(data.player.hp) || !Number.isInteger(data.player.capacity) || data.player.capacity<0 || data.player.capacity>30 ||
      !Number.isInteger(data.player.maxHp) || data.player.maxHp<1 || data.player.maxHp>20 ||
      ['trees','rocks','piles','structures'].some(key=>!records(data[key])) ||
      ['blueprints','beasts','remnants','crystals'].some(key=>data[key]!==undefined&&!records(data[key]))) return false;
    for(const item of data.structures)if(!['home',...Object.keys(G.data.build)].includes(item.kind)||
      (item.kind==='yard'||item.kind==='mill')&&(!item.stock||Array.isArray(item.stock))||
      item.cells&&!records(item.cells))return false;
    for(const plan of data.blueprints||[])if(!Object.hasOwn(G.data.build,plan.building)||!records(plan.cells)||
      !plan.cost||!plan.delivered)return false;
    if(data.echoes!==undefined&&(!Array.isArray(data.echoes)||data.echoes.some(actor=>
      typeof actor?.name!=='string'||!point(actor.startCell)||!Array.isArray(actor.steps)||
      !Number.isInteger(actor.carryCap)||actor.carryCap<0||actor.carryCap>30||
      actor.steps.some(step=>!step||!Number.isFinite(step.t)))))return false;
    if(data.pools!==undefined&&(!Array.isArray(data.pools)||data.pools.some(entry=>!Array.isArray(entry)||
      !Number.isInteger(entry[0])||entry[0]<0||entry[0]>=T.count||!Number.isFinite(entry[1]))))return false;
    if(data.poolAreas!==undefined&&(!Array.isArray(data.poolAreas)||data.poolAreas.some(entry=>!Array.isArray(entry)||
      !Number.isInteger(entry[0])||entry[0]<0||entry[0]>=T.count||!Number.isInteger(entry[1])||entry[1]<1||entry[1]>T.count)))return false;
    return new Int8Array(decode(data.h).buffer).every(h=>h>=G.data.minHeight&&h<=G.data.maxHeight) &&
      decode(data.mat).every(mat=>mat<=G.data.materials.ancient) && decode(data.flags).every(flag=>flag<=31);
  }
  function read(slot) {
    if(![1,2,3].includes(Number(slot))) return null;
    try {
      const raw=localStorage.getItem(prefix+slot);
      if(!raw)return null;
      const data=JSON.parse(raw);
      return valid(data)?data:{broken:true};
    } catch { return {broken:true}; }
  }
  function stores(items) {
    return items.map(({ builtAt, darkUntil, ringUntil, darkTime, ringTime, ...item })=>({
      ...item,
      ...(darkUntil>G.clock?{darkTime:darkUntil-G.clock}:{}),
      ...(ringUntil>G.clock?{ringTime:ringUntil-G.clock}:{})
    }));
  }
  function snapshot() {
    const p = G.player;
    const pools = [];
    const where=p.dead?p.home:{x:p.gx,y:p.gy};
    G.tide.pools.forEach((height, i) => { if (Number.isFinite(height)) pools.push([i, height]); });
    const state = {
      v: 1, introSeen: true, seed: G.seed, diff: G.tide.diff, day: G.tide.day, t: G.tide.t,
      player: { x: where.x, y: where.y, hp: p.dead?p.maxHp:p.hp, maxHp: p.maxHp, carry: p.carry, capacity: p.capacity,
        abilities: p.abilities, homeId: p.home.id },
      h: encode(T.h), mat: encode(T.mat), flags: encode(T.flags), pools,
      poolAreas:G.tide.groups.map(group=>[group.deepest,group.originalArea]),
      trees: G.trees, rocks: G.rocks, piles: G.piles.map(({wetSince, ...pile}) => ({...pile, wetAge: wetSince === undefined ? 0 : G.clock - wetSince})),
      structures: stores(G.structs), keys: G.keys, hints: G.hints?.pack(), stats: G.stats
    };
    G.emit('pack', state);
    return state;
  }
  function write(slot = save.active) {
    if (![1,2,3].includes(Number(slot)) || !G.player || G.cinema?.active) return false;
    try {
      localStorage.setItem(prefix + slot, JSON.stringify(snapshot()));
      G.emit('saved', slot);
      return true;
    } catch { return false; }
  }
  function load(slot) {
    const data = read(slot);
    if (!data || data.broken) return false;
    try {
      const height = new Int8Array(decode(data.h).buffer);
      const mat = decode(data.mat);
      const flags = decode(data.flags);
      G.tide.diff = data.diff;
      const legacyTrials=!data.trials;
      G.worldgen.generate(data.seed,{legacyTrials});
      const changed=new Set();
      const newGround=new Set();
      if(legacyTrials){
        const preserved=G.data.flags.BUILT|G.data.flags.FORT|G.data.flags.STRUCT;
        for(let i=0;i<T.count;i++){
          if((flags[i]&preserved)||height[i]!==T.h[i]||mat[i]!==T.mat[i])changed.add(i);
        }
      }
      T.batch(() => {
        for (let i = 0; i < T.count; i++) {
          const x = i % T.size;
          const y = (i / T.size) | 0;
          T.setHeight(x, y, height[i], mat[i]);
          T.setFlag(x, y, 255, false);
          T.setFlag(x, y, flags[i]);
        }
        if(legacyTrials)G.trialTerrain.stamp((x,y,h,material)=>{
          const i=T.index(x,y);
          if(changed.has(i))return;
          T.setHeight(x,y,h,material);
          T.setFlag(x,y,G.data.flags.NOGROW);
          newGround.add(i);
        });
      });
      for (const entity of [...data.trees, ...data.rocks, ...data.piles, ...data.structures]) G.reserveId(entity.id);
      const unchanged=item=>!newGround.has(T.index(item.x,item.y));
      G.trees = data.trees.filter(unchanged);
      G.rocks = data.rocks.filter(unchanged);
      G.piles = data.piles;
      for (const pile of G.piles) pile.wetSince = pile.wetAge ? G.clock - pile.wetAge : undefined;
      G.structs = data.structures;
      for(const item of G.structs){
        if(item.darkTime)item.darkUntil=G.clock+item.darkTime;
        if(item.ringTime)item.ringUntil=G.clock+item.ringTime;
      }
      G.home = G.structs.find(item => item.kind === 'home') || G.home;
      G.resources.refresh();
      const p = G.player;
      Object.assign(p, data.player);
      p.home = G.structs.find(item => item.id === data.player.homeId) || G.home;
      G.actor.teleport(p, data.player.x, data.player.y);
      G.camera.center(p.x, p.y);
      G.keys = G.clamp(Number(data.keys)||0,0,3)|0;
      G.stats = data.stats || { economy: {} };
      G.hints?.restore(data.hints);
      G.tide.day = data.day;
      G.tide.t = data.t;
      G.tide.level = G.tide.at(data.t);
      G.emit('restoreStructures', data);
      G.tide.restore(data.pools?.filter(([i])=>!newGround.has(i)),data.poolAreas?.filter(([i])=>!newGround.has(i)));
      G.emit('restore', data);
      save.active = slot;
      return true;
    } catch { return false; }
  }
  const save = G.save = { read, write, load, snapshot, active: 0,
    remove(slot) { try { localStorage.removeItem(prefix + slot); return true; } catch { return false; } } };
  let elapsed = 0;
  G.on('step', dt => {
    if (!save.active) return;
    elapsed += dt;
    if (elapsed >= 30) { elapsed = 0; write(); }
  });
  G.on('dawn', () => write());
  window.addEventListener('pagehide', () => write());
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
})();
