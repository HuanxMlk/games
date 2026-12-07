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
  function read(slot) {
    try {
      const raw = localStorage.getItem(prefix + slot);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (data?.v !== 1 || !Number.isInteger(data.seed) || !Number.isInteger(data.day) || data.day < 1 ||
        !Number.isFinite(data.t) || data.t < 0 || data.t >= G.data.tide.length ||
        !T.inside(data.player?.x, data.player?.y) || !Array.isArray(data.player.carry) ||
        !Array.isArray(data.trees) || !Array.isArray(data.rocks) || !Array.isArray(data.piles) ||
        !Array.isArray(data.structures)) throw Error('invalid save');
      decode(data.h); decode(data.mat); decode(data.flags);
      return data;
    } catch { return { broken: true }; }
  }
  function snapshot() {
    const p = G.player;
    const pools = [];
    G.tide.pools.forEach((height, i) => { if (Number.isFinite(height)) pools.push([i, height]); });
    const state = {
      v: 1, seed: G.seed, diff: G.tide.diff, day: G.tide.day, t: G.tide.t,
      player: { x: p.gx, y: p.gy, hp: p.hp, maxHp: p.maxHp, carry: p.carry, capacity: p.capacity,
        abilities: p.abilities, homeId: p.home.id },
      h: encode(T.h), mat: encode(T.mat), flags: encode(T.flags), pools,
      trees: G.trees, rocks: G.rocks, piles: G.piles.map(({wetSince, ...pile}) => ({...pile, wetAge: wetSince === undefined ? 0 : G.clock - wetSince})),
      structures: G.structs, keys: G.keys, hints: G.hints?.pack(), stats: G.stats
    };
    G.emit('pack', state);
    return state;
  }
  function write(slot = save.active) {
    if (!slot || !G.player) return false;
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
      G.worldgen.generate(data.seed);
      T.batch(() => {
        for (let i = 0; i < T.count; i++) {
          const x = i % T.size;
          const y = (i / T.size) | 0;
          T.setHeight(x, y, height[i], mat[i]);
          T.setFlag(x, y, 255, false);
          T.setFlag(x, y, flags[i]);
        }
      });
      for (const entity of [...data.trees, ...data.rocks, ...data.piles, ...data.structures]) G.reserveId(entity.id);
      G.trees = data.trees;
      G.rocks = data.rocks;
      G.piles = data.piles;
      for (const pile of G.piles) pile.wetSince = pile.wetAge ? G.clock - pile.wetAge : undefined;
      G.structs = data.structures;
      G.home = G.structs.find(item => item.kind === 'home') || G.home;
      G.resources.refresh();
      const p = G.player;
      Object.assign(p, data.player);
      p.home = G.structs.find(item => item.id === data.player.homeId) || G.home;
      G.actor.teleport(p, data.player.x, data.player.y);
      G.camera.center(p.x, p.y);
      G.keys = data.keys ?? 0;
      G.stats = data.stats || { economy: {} };
      G.hints?.restore(data.hints);
      G.tide.day = data.day;
      G.tide.t = data.t;
      G.tide.level = G.tide.at(data.t);
      G.emit('restoreStructures', data);
      G.tide.restore(data.pools);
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
