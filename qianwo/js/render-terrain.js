(() => {
  'use strict';
  const D = G.data;
  const T = G.terrain;
  const side = D.chunk;
  const cache = new Map();
  let stamp = 0;
  let frame = [];
  let buildMs = 0;
  let built = 0;

  function shade(hex, factor) {
    const number = parseInt(hex.slice(1), 16);
    const channels = [number >> 16, (number >> 8) & 255, number & 255];
    return 'rgb(' + channels.map(channel => Math.min(255, Math.round(channel * factor))).join(',') + ')';
  }

  // Samples live at cell centers. Solid runs need only one rectangle each.
  function contour(sample, threshold, x0, y0, x1, y1, edges) {
    const path = new Path2D();
    const cornerX = [0, 1, 1, 0];
    const cornerY = [0, 0, 1, 1];
    const points = [0, 0, 0, 0];
    for (let y = y0; y < y1; y++) {
      let run = -Infinity;
      points[1] = sample(x0, y);
      points[2] = sample(x0, y + 1);
      for (let x = x0; x <= x1; x++) {
        points[0] = points[1];
        points[3] = points[2];
        points[1] = sample(x + 1, y);
        points[2] = sample(x + 1, y + 1);
        let mask = 0;
        for (let n = 0; n < 4; n++) if (points[n] > threshold) mask |= 1 << n;
        if (mask === 15 && x < x1) {
          if (run === -Infinity) run = x;
          continue;
        }
        if (run !== -Infinity) {
          path.rect(run, y, x - run, 1);
          run = -Infinity;
        }
        if (!mask || x === x1) continue;
        const separated = (mask === 5 || mask === 10) &&
          (points[0] + points[1] + points[2] + points[3]) / 4 <= threshold;
        const crosses = [];
        const vertex = (n, m) => {
          const f = (threshold - points[n]) / (points[m] - points[n]);
          return [x + G.mix(cornerX[n], cornerX[m], f), y + G.mix(cornerY[n], cornerY[m], f)];
        };
        if (separated) {
          for (let n = 0; n < 4; n++) if (mask & (1 << n)) {
            const a = vertex(n, (n + 3) & 3);
            const b = vertex(n, (n + 1) & 3);
            path.moveTo(...a);
            path.lineTo(x + cornerX[n], y + cornerY[n]);
            path.lineTo(...b);
            path.closePath();
            if (edges) { edges.moveTo(...a); edges.lineTo(...b); }
          }
          continue;
        }
        let start = true;
        for (let n = 0; n < 4; n++) {
          const m = (n + 1) & 3;
          if (mask & (1 << n)) {
            path[start ? 'moveTo' : 'lineTo'](x + cornerX[n], y + cornerY[n]);
            start = false;
          }
          if ((mask >> n & 1) !== (mask >> m & 1)) {
            const point = vertex(n, m);
            path[start ? 'moveTo' : 'lineTo'](...point);
            start = false;
            if (edges) crosses.push(point);
          }
        }
        path.closePath();
        for (let i = 0; i < crosses.length; i += 2) {
          edges.moveTo(...crosses[i]);
          edges.lineTo(...crosses[i + 1]);
        }
      }
    }
    return path;
  }

  function surface(canvas, size) {
    const sheet = canvas || document.createElement('canvas');
    if (sheet.width !== size || sheet.height !== size) {
      sheet.width = size;
      sheet.height = size;
    }
    return sheet;
  }

  function fill(context, path, color, dx, dy) {
    context.translate(dx, dy);
    context.fillStyle = color;
    context.fill(path);
    context.translate(-dx, -dy);
  }

  function marks(context, k, x0, y0, x1, y1) {
    for (let y = Math.max(0, y0); y <= Math.min(D.size - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(D.size - 1, x1); x++) {
        const i = T.index(x, y);
        if (T.h[i] !== k) continue;
        const sy = y - k * D.lift;
        const flags = T.flags[i];
        const mat = T.mat[i];
        if (mat === D.materials.ancient) {
          context.fillStyle = '#8c8a9e';
          context.fillRect(x - .39, sy - .39, .78, .78);
          context.strokeStyle = '#adaaaf';
          context.lineWidth = .035;
          context.strokeRect(x - .29, sy - .29, .58, .58);
        }
        if (flags & D.flags.BUILT) {
          context.fillStyle = '#ee9e3830';
          context.fillRect(x - .4, sy - .4, .8, .8);
        }
        if (flags & D.flags.FORT) {
          context.strokeStyle = '#c9c3b4';
          context.lineWidth = .045;
          context.strokeRect(x - .43, sy - .43, .86, .86);
        }
        const n = G.hash(x, y, 11);
        if (n < .28 && k > -3 && mat !== D.materials.ancient) {
          context.strokeStyle = mat === D.materials.rock ? '#f2eee42e' : '#f0e9bb24';
          context.lineWidth = .035;
          context.beginPath();
          context.moveTo(x - n, sy + .13);
          context.lineTo(x + .21, sy - .04);
          context.stroke();
        }
      }
    }
  }

  function build(chunk, split, resolution, lowQuality) {
    const start = performance.now();
    const x0 = chunk.x * side;
    const y0 = chunk.y * side;
    const x1 = x0 + side;
    const y1 = y0 + side;
    let max = D.minHeight;
    for (let y = y0 - 5; y <= y1 + 7; y++) {
      for (let x = x0 - 2; x <= x1 + 2; x++) max = Math.max(max, T.height(x, y));
    }
    const lower = split > D.minHeight;
    const upper = split <= max;
    chunk.lower = lower ? surface(chunk.lower, side * resolution) : null;
    chunk.upper = upper ? surface(chunk.upper, side * resolution) : null;
    const lowerContext = chunk.lower?.getContext('2d');
    const upperContext = chunk.upper?.getContext('2d');
    for (const context of [lowerContext, upperContext]) {
      if (!context) continue;
      context.resetTransform();
      context.clearRect(0, 0, side * resolution, side * resolution);
      context.setTransform(resolution, 0, 0, resolution, -x0 * resolution, -y0 * resolution);
    }
    if (lowerContext) {
      lowerContext.fillStyle = D.palette[0];
      lowerContext.fillRect(x0, y0, side, side);
    }
    if (!lowerContext && upperContext) {
      upperContext.fillStyle = D.palette[0];
      upperContext.fillRect(x0, y0, side, side);
    }
    for (let k = D.minHeight + 1; k <= max; k++) {
      const context = k < split ? lowerContext : upperContext;
      const y = -k * D.lift;
      const color = D.palette[k - D.minHeight];
      const firstRow = y0 + Math.floor(-y) - 2;
      const lastRow = y1 + Math.ceil(-y) + 2;
      const path = contour(T.height, k - .5, x0 - 2, firstRow, x1 + 1, lastRow);
      if (!lowQuality) {
        fill(context, path, '#10182638', .45, y + .35);
        fill(context, path, shade(color, .62), 0, y + D.lift);
        fill(context, path, shade(color, .72), 0, y + D.lift / 2);
      }
      fill(context, path, color, 0, y);
      marks(context, k, x0 - 1, firstRow, x1 + 1, lastRow);
    }
    chunk.split = split;
    chunk.resolution = resolution;
    chunk.low = lowQuality;
    chunk.dirty = false;
    buildMs += performance.now() - start;
    built++;
  }

  function prepare(camera, split, dpr) {
    stamp++;
    built = 0;
    buildMs = 0;
    const desiredResolution = Math.round((camera.cell <= 22.5 ? 22 : 36) * dpr);
    const lowQuality = G.settings.quality === 'low';
    const a = camera.world(0, 0);
    const b = camera.world(camera.w, camera.h);
    frame = [];
    for (let y = Math.floor(a.y / side); y <= Math.floor(b.y / side); y++) {
      for (let x = Math.floor(a.x / side); x <= Math.floor(b.x / side); x++) {
        const key = x + ',' + y;
        if (!cache.has(key)) cache.set(key, { x, y, dirty: true });
        const chunk = cache.get(key);
        chunk.used = stamp;
        frame.push(chunk);
      }
    }
    const textureBudget = Math.floor(Math.sqrt(D.perf.maxBytes / (frame.length * 8)) / side);
    const resolution = Math.min(desiredResolution, textureBudget);
    const distance = chunk => Math.hypot((chunk.x + .5) * side - camera.x, (chunk.y + .5) * side - camera.y);
    frame.sort((a, b) => distance(a) - distance(b));
    if(memory()>D.perf.maxBytes-side*side*resolution*resolution*8){
      for(const chunk of [...frame].reverse()){
        if(memory()<=D.perf.maxBytes-side*side*resolution*resolution*8)break;
        if(chunk.resolution<=resolution)continue;
        chunk.lower=null;chunk.upper=null;chunk.dirty=true;
      }
    }
    for (const chunk of frame) {
      if (built === D.perf.builds) break;
      if (chunk.dirty || chunk.split !== split || chunk.resolution !== resolution || chunk.low !== lowQuality) {
        build(chunk, split, resolution, lowQuality);
      }
    }
    const inactive = [...cache.entries()].filter(([, chunk]) => chunk.used !== stamp)
      .sort((a, b) => a[1].used - b[1].used);
    let bytes = memory();
    for (const [key, chunk] of inactive) {
      if (cache.size <= D.perf.maxChunks && bytes <= D.perf.maxBytes) break;
      bytes -= sizeOf(chunk);
      cache.delete(key);
    }
  }

  function sizeOf(chunk) {
    return ((chunk.lower?.width ?? 0) ** 2 + (chunk.upper?.width ?? 0) ** 2) * 4;
  }
  function memory() {
    let bytes = 0;
    for (const chunk of cache.values()) bytes += sizeOf(chunk);
    return bytes;
  }
  function draw(context, camera, group) {
    for (const chunk of frame) {
      const sheet = chunk[group];
      if (!sheet) continue;
      const a = camera.screen(chunk.x * side, chunk.y * side, 0);
      const b = camera.screen((chunk.x + 1) * side, (chunk.y + 1) * side, 0);
      const dpr = G.render.dpr;
      const left = Math.round(a.x * dpr) / dpr;
      const top = Math.round(a.y * dpr) / dpr;
      const right = Math.round(b.x * dpr) / dpr;
      const bottom = Math.round(b.y * dpr) / dpr;
      context.drawImage(sheet, left, top, right - left, bottom - top);
    }
  }
  G.on('terrain', (x, y) => {
    for (const chunk of cache.values()) {
      if (x === undefined ||
        (x >= chunk.x * side - 2 && x <= (chunk.x + 1) * side + 2 &&
         y >= chunk.y * side - 5 && y <= (chunk.y + 1) * side + 7)) chunk.dirty = true;
    }
  });
  G.renderTerrain = { contour, prepare, draw, stats: () => ({ chunks: cache.size, bytes: memory(), buildMs, built }) };
})();
