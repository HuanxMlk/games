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
      ['trees','rocks','piles'].some(key=>!records(data[key])) || !Array.isArray(data.structures) ||
      data.blueprints!==undefined&&!Array.isArray(data.blueprints) ||
      ['beasts','remnants','crystals'].some(key=>data[key]!==undefined&&!records(data[key]))) return false;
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
  function structures(data) {
    const warnings=[];
    function keep(item, plan=false) {
      const kind=plan?item?.building:item?.kind;
      const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
      const isStock=kind==='yard'||kind==='mill';
      const height=item?.high;
      if (G.build.validShape(kind,item,item?.cells,plan) &&
        (height===undefined||Number.isFinite(height)&&height>=G.data.minHeight&&height<=G.data.maxHeight) &&
        (!item.orientation||point(item.orientation)) && (!isStock||plan||record(item.stock)) &&
        (!plan||record(item.cost)&&record(item.delivered))) return true;
      warnings.push({ message:G.data.title.removedBuilding, kind, x:item?.x, y:item?.y });
      return false;
    }
    data.structures=data.structures.filter(item=>keep(item));
    if (data.blueprints) data.blueprints=data.blueprints.filter(item=>keep(item,true));
    data.warnings=warnings;
    return data;
  }

  function read(slot) {
    if(![1,2,3].includes(Number(slot))) return null;
    try {
      const raw=localStorage.getItem(prefix+slot);
      if(!raw)return null;
      const data=JSON.parse(raw);
      return valid(data)?structures(data):{broken:true};
    } catch { return {broken:true}; }
  }
  function stores(items) {
    return items.map(({ builtAt, darkUntil, ringUntil, darkTime, ringTime, ...item })=>({
      ...item,
      ...(darkUntil>G.clock?{darkTime:darkUntil-G.clock}:{}),
      ...(ringUntil>G.clock?{ringTime:ringUntil-G.clock}:{})
    }));
  }
  const still = ({ shake, ...item }) => item;
  function snapshot() {
    const p = G.player;
    const pools = [];
    const where=p.dead?p.home:{x:p.gx,y:p.gy};
    G.tide.pools.forEach((height, i) => { if (Number.isFinite(height)) pools.push([i, height]); });
    const state = {
      v: 1, introSeen: true, seed: G.seed, diff: G.tide.diff, day: G.tide.day, t: G.tide.t,
      player: { x: where.x, y: where.y, hp: p.dead?p.maxHp:p.hp, maxHp: p.maxHp, carry: p.carry, capacity: p.capacity,
        carryBase: G.data.player.carry, abilities: p.abilities, homeId: p.home.id },
      h: encode(T.h), mat: encode(T.mat), flags: encode(T.flags), pools,
      poolAreas:G.tide.groups.map(group=>[group.deepest,group.originalArea]),
      // 树和石头的 shake 是绝对时钟，不进存档（§32.1.5）。
      trees: G.trees.map(still), rocks: G.rocks.map(still), piles: G.piles.map(({wetSince, ...pile}) => ({...pile, wetAge: wetSince === undefined ? 0 : G.clock - wetSince})),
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
      const structFlag=G.data.flags.STRUCT;
      if (data.warnings.length) {
        for (let i=0;i<flags.length;i++) flags[i]&=~structFlag;
        for (const item of [...data.structures,...(data.blueprints||[])]) for (const cell of item.cells||[item]) {
          flags[T.index(cell.x,cell.y)]|=structFlag;
        }
      }
      G.tide.diff = data.diff;
      const legacyTrials=!data.trials;
      if (legacyTrials) G.worldgen.generate(data.seed, { legacyTrials });
      const changed=new Set();
      const newGround=new Set();
      if(legacyTrials){
        const preserved=G.data.flags.BUILT|G.data.flags.FORT|G.data.flags.STRUCT;
        for(let i=0;i<T.count;i++){
          if((flags[i]&preserved)||height[i]!==T.h[i]||mat[i]!==T.mat[i])changed.add(i);
        }
      }
      const hasHome=data.structures.some(item=>item.kind==='home');
      const restoreTerrain=()=>{
        for (let i = 0; i < T.count; i++) {
          const x = i % T.size;
          const y = (i / T.size) | 0;
          T.setHeight(x, y, height[i], mat[i]);
          T.setFlag(x, y, 255, false);
          T.setFlag(x, y, flags[i]);
        }
      };
      T.batch(() => {
        restoreTerrain();
        if(legacyTrials)G.trialTerrain.stamp((x,y,h,material)=>{
          const i=T.index(x,y);
          if(changed.has(i))return;
          T.setHeight(x,y,h,material);
          T.setFlag(x,y,G.data.flags.NOGROW);
          newGround.add(i);
        });
      });
      if (!legacyTrials) {
        // New islands are not regenerated on load: the saved cells are the island.
        G.seed = data.seed;
        G.worldValidation = undefined;
        G.emit('world', data.seed);
        // World listeners stamp starting terrain (the pit) and structures; put the saved cells back.
        T.batch(restoreTerrain);
      }
      // Older saves predate the cage footholds; untouched cage floor gets them, as in M18.
      T.batch(()=>G.trialTerrain.restoreFootholds());
      for (const entity of [...data.trees, ...data.rocks, ...data.piles, ...data.structures]) G.reserveId(entity.id);
      const unchanged=item=>!newGround.has(T.index(item.x,item.y));
      G.trees = data.trees.filter(unchanged);
      G.rocks = data.rocks.filter(unchanged);
      for (const item of [...G.trees, ...G.rocks]) delete item.shake;
      G.piles = data.piles;
      for (const pile of G.piles) pile.wetSince = pile.wetAge ? G.clock - pile.wetAge : undefined;
      G.structs = hasHome ? data.structures : [G.home,...data.structures];
      for(const item of G.structs){
        if(item.darkTime)item.darkUntil=G.clock+item.darkTime;
        if(item.ringTime)item.ringUntil=G.clock+item.ringTime;
      }
      G.home = G.structs.find(item => item.kind === 'home') || G.home;
      G.resources.refresh();
      const p = G.player;
      Object.assign(p, data.player);
      // v3.5 背负基数 4 → 6：旧档的玩家补上差额（§32.1.3）。
      if (data.player.carryBase === undefined) p.capacity = Math.min(30, p.capacity + G.data.player.carry - G.data.player.legacyCarry);
      delete p.carryBase;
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
      G.saveWarnings = data.warnings;
      return true;
    } catch { return false; }
  }
  G.saveWarnings=[];
  G.on('world',()=>{G.saveWarnings=[];});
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
