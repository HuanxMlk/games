(() => {
  'use strict';
  const { size, minHeight, maxHeight } = G.data;
  const count = size * size;
  const h = new Int8Array(count);
  const mat = new Uint8Array(count);
  const flags = new Uint8Array(count);
  const index = (x, y) => y * size + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size;
  function change(x, y) {
    terrain.version++;
    if (!batchDepth) G.emit('terrain', x, y);
    else batchDirty = true;
  }
  let batchDepth = 0;
  let batchDirty = false;
  const terrain = G.terrain = {
    h, mat, flags, index, inside, size, count, version: 0, elevationVersion: 0,
    cell: i => ({ x: i % size, y: Math.floor(i / size) }),
    height: (x, y) => inside(x, y) ? h[index(x, y)] : minHeight,
    setHeight(x, y, height, material) {
      if (!inside(x, y)) return false;
      const i = index(x, y);
      height = G.clamp(Math.round(height), minHeight, maxHeight);
      material ??= mat[i];
      if (h[i] === height && mat[i] === material) return false;
      if(h[i]!==height)terrain.elevationVersion++;
      h[i] = height;
      mat[i] = material;
      change(x, y);
      return true;
    },
    setFlag(x, y, flag, enabled = true) {
      if (!inside(x, y)) return false;
      const i = index(x, y);
      const value = enabled ? flags[i] | flag : flags[i] & ~flag;
      if (flags[i] === value) return false;
      flags[i] = value;
      change(x, y);
      return true;
    },
    batch(action) {
      batchDepth++;
      try { return action(); }
      finally {
        if (--batchDepth === 0 && batchDirty) {
          batchDirty = false;
          G.emit('terrain');
        }
      }
    },
    each4(i, visit) {
      const x = i % size;
      if (x > 0) visit(i - 1);
      if (x < size - 1) visit(i + 1);
      if (i >= size) visit(i - size);
      if (i < count - size) visit(i + size);
    }
  };
})();
