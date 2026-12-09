(() => {
  'use strict';
  const G = window.G = {};
  const events = new Map();
  let id = 0;
  G.on = (type, listener) => {
    if (!events.has(type)) events.set(type, new Set());
    const listeners = events.get(type);
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  G.emit = (type, ...args) => {
    for (const listener of events.get(type) || []) listener(...args);
  };
  G.clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  G.mix = (a, b, amount) => a + (b - a) * amount;
  G.distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  G.clock = 0;
  G.playClock = 0;
  G.settings = { quality: 'high', movement: 'follow', left: false };
  G.nextId = () => ++id;
  G.reserveId = value => { id = Math.max(id, value); };
  G.random = seed => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  G.hash = (x, y, seed) => {
    let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  };
  G.entity = (kind, x, y, extra) => ({ id: G.nextId(), kind, x, y, ...extra });

  // Points index themselves on construction. Moving actors maintain their own positions.
  G.spatial = entries => {
    const bins = new Map();
    const key = (x, y) => y * G.data.size + x;
    for (const item of entries) {
      const cell = key(item.x, item.y);
      if (!bins.has(cell)) bins.set(cell, []);
      bins.get(cell).push(item);
    }
    return {
      at(x, y) { return bins.get(key(x, y)) || []; },
      *range(x0, y0, x1, y1) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const items = bins.get(key(x, y));
          if (items) yield* items;
        }
      }
    };
  };
})();
