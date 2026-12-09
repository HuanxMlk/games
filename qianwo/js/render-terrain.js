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
  let maxBuildMs = 0;
  let work, overview;
  let density = 1;

  function shade(hex, factor) {
    const number = parseInt(hex.slice(1), 16);
    const channels = [number >> 16, (number >> 8) & 255, number & 255];
    return 'rgb(' + channels.map(channel => Math.min(255, Math.round(channel * factor))).join(',') + ')';
  }

  function fill(context, path, color, dx, dy) {
    context.translate(dx, dy);
    context.fillStyle = color;
    context.fill(path);
    context.translate(-dx, -dy);
  }

  function paperFace(g, shape, color, low) {
    if (!low) fill(g, shape.path, '#10182632', .4, .33);
    fill(g, shape.path, shade(color, low ? .76 : .65), 0, D.lift);
    if (!low) fill(g, shape.path, shade(color, .76), 0, D.lift / 2);
    g.fillStyle = color;
    g.fill(shape.path);
  }

  function cliffSegment(k, face, ink, x, y, nx, ny) {
    const dx = nx - x, dy = ny - y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const acrossX = -.56 * dy / length, acrossY = .56 * dx / length;
    const count = Math.ceil(length * 2);
    for (let i = 0; i < count; i++) {
      const m = (i + .5) / count;
      const mx = x + dx * m, my = y + dy * m;
      const high = T.height(Math.round(mx + acrossX), Math.round(my + acrossY));
      const low = T.height(Math.round(mx - acrossX), Math.round(my - acrossY));
      if (high < k || low >= k || high - low < 2) continue;
      const ax = x + dx * i / count, ay = y + dy * i / count;
      const bx = x + dx * (i + 1) / count, by = y + dy * (i + 1) / count;
      if (dx < 0) {
        face.moveTo(ax, ay);
        face.lineTo(bx, by);
        face.lineTo(bx, by + D.lift);
        face.lineTo(ax, ay + D.lift);
        face.closePath();
      }
      if (high === k) {
        ink.moveTo(ax, ay);
        ink.lineTo(bx, by);
      }
    }
  }

  function marks(k, x0, y0, x1, y1) {
    const sand = new Path2D(), grass = new Path2D(), rock = new Path2D();
    let ancient = false, built = false, fort = false, warmSand = false;
    for (let y = Math.max(0, y0); y <= Math.min(D.size - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(D.size - 1, x1); x++) {
        const i = T.index(x, y);
        if (T.h[i] !== k) continue;
        const mat = T.mat[i], flags = T.flags[i];
        built ||= Boolean(flags & D.flags.BUILT);
        fort ||= Boolean(flags & D.flags.FORT);
        if (mat === D.materials.ancient) { ancient = true; continue; }
        warmSand ||= k >= 0 && mat === D.materials.sand;
        const n = G.hash(x, y, 11);
        if (n >= .28 || k <= -3) continue;
        if (mat === D.materials.sand) {
          sand.moveTo(x - .29, y + .13);
          sand.bezierCurveTo(x - .11, y - .02, x + .04, y + .25, x + .26, y + .07);
        } else if (mat === D.materials.rock) {
          rock.moveTo(x - n, y + .13);
          rock.lineTo(x + .21, y - .04);
        } else {
          for (let blade = -1; blade <= 1; blade++) {
            grass.moveTo(x + blade * .075, y + .13);
            grass.quadraticCurveTo(x + blade * .14, y - .08, x + blade * .19 - .04, y - .17 + .08 * Math.abs(blade));
          }
        }
      }
    }
    return { sand, grass, rock, ancient, built, fort, warmSand };
  }

  function stoneMarks(x0, y0, x1, y1) {
    const seams = new Path2D(), cracks = new Path2D(), moss = new Path2D();
    for (let row = Math.floor(y0 / 1.46); row <= Math.ceil(y1 / 1.46); row++) {
      const y = row * 1.46 + G.hash(row, 4, G.seed) * .28;
      const offset = G.hash(row, 12, G.seed) * 1.7;
      seams.moveTo(x0, y);
      seams.lineTo(x1, y);
      for (let col = Math.floor(x0 / 1.7) - 1; col <= Math.ceil(x1 / 1.7); col++) {
        const n = G.hash(col, row, G.seed), x = col * 1.7 + offset + n * .3;
        seams.moveTo(x, y);
        seams.quadraticCurveTo(x + .13, y - .62, x + .24, (row - 1) * 1.46 + G.hash(row - 1, 4, G.seed) * .28);
        if (n < .22) {
          cracks.moveTo(x + .46, y - .01);
          cracks.lineTo(x + .51, y - .2);
          cracks.lineTo(x + .69, y - .25);
          cracks.lineTo(x + .77, y - .51);
        }
        if (n > .65) for (let i = 0; i < 3; i++) {
          const px = x - i * .115, py = y - .22 - G.hash(i + col, row, 881) * .19, r = .033 + i * .013;
          moss.moveTo(px + r, py);
          moss.ellipse(px, py, r, r * .63, -.4, 0, 2 * Math.PI);
        }
      }
    }
    return { seams, cracks, moss };
  }

  function stone(g, slab) {
    const { path, seams, cracks, moss } = slab;
    g.fillStyle = '#8f8d9c';
    g.fill(path);
    g.save();
    g.clip(path);
    g.strokeStyle = '#47465b64';
    g.lineWidth = .041;
    g.stroke(seams);
    g.lineWidth = .029;
    g.stroke(cracks);
    g.fillStyle = '#bcc59195';
    g.fill(moss);
    g.restore();
  }

  function* chunkGeometry(chunk, low) {
    const layers = [];
    const x0 = chunk.x * side, y0 = chunk.y * side;
    const pad = D.paper.margin;
    const left = x0 - pad, right = x0 + side + pad;
    let max = D.minHeight, min = D.maxHeight;
    for (let y = y0 - 5; y <= y0 + side + 8; y++) for (let x = x0 - 2; x <= x0 + side + 2; x++) {
      const height = T.height(x, y);
      max = Math.max(max, height);
      min = Math.min(min, height);
    }
    // At minimum one solid layer must remain below the split.
    for (let k = Math.max(D.minHeight + 1, min - 1); k <= max; k++) {
      const lift = -k * D.lift;
      const top = y0 + Math.floor(-lift) - pad - 1;
      const bottom = y0 + side + Math.ceil(-lift) + pad;
      const face = new Path2D(), ink = new Path2D();
      const options = { low, highlight: !low,
        edgeSegment: (x, y, nx, ny) => cliffSegment(k, face, ink, x, y, nx, ny) };
      let minX = right, minY = bottom, maxX = left, maxY = top, solid = true;
      const shape = G.paper.trace((x, y) => {
        if (T.height(x, y) < k) {
          if (x >= x0 - 1 && x <= x0 + side + 1 && y + lift >= y0 - 1 && y + lift <= y0 + side + 1) solid = false;
          return false;
        }
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        return true;
      }, left, top, right, bottom, options);
      if (shape.empty) continue;
      const texture = marks(k, left, top, right, bottom);
      const region = (belongs, opt) => G.paper.trace((x, y) =>
        T.inside(x, y) && T.height(x, y) === k && belongs(T.index(x, y)), left, top, right, bottom, opt);
      const built = texture.built ? region(i => T.flags[i] & D.flags.BUILT, { low }).path : null;
      const fort = texture.fort ? region(i => T.flags[i] & D.flags.FORT, { low, edges: !low }) : null;
      const slab = texture.ancient ? {
        path: region(i => T.mat[i] === D.materials.ancient, { low, stone: true }).path,
        ...stoneMarks(left - 2, top, right + 2, bottom)
      } : null;
      const dunes = texture.warmSand ? region(i => T.mat[i] === D.materials.sand, { low }).path : null;
      // Includes the cut, antialiasing, paper thickness and offset shadow.
      const bounds = [minX - 1, minY + lift - 1, maxX + 1.5, maxY + lift + 1.5];
      layers.push({ k, lift, shape, texture, built, fort, slab, dunes, face, ink, bounds, solid });
      yield;
    }
    return layers;
  }

  function splitFor(layers, split) {
    const next = layers.findIndex(layer => layer.k >= split);
    return next < 0 ? layers.length : next;
  }

  function* build(chunk, draft, split, resolution, low, raster) {
    const x0 = chunk.x * side, y0 = chunk.y * side;
    if (!chunk.geometry || chunk.geometryLow !== low) {
      chunk.geometry = yield* chunkGeometry(chunk, low);
      chunk.geometryLow = low;
    }
    if (!raster) return;
    const layers = chunk.geometry;
    const partition = splitFor(layers, split);
    function* paintGroup(group, start, end) {
      for (let i = end - 1; i > start; i--) {
        if (!layers[i].solid) continue;
        start = i;
        break;
      }
      const size = side * resolution;
      let left = size, top = size, right = 0, bottom = 0;
      for (let i = start; i < end; i++) {
        const [x1, y1, x2, y2] = layers[i].bounds;
        left = Math.min(left, Math.floor((x1 - x0) * resolution));
        top = Math.min(top, Math.floor((y1 - y0) * resolution));
        right = Math.max(right, Math.ceil((x2 - x0) * resolution));
        bottom = Math.max(bottom, Math.ceil((y2 - y0) * resolution));
      }
      left = Math.max(0, left);
      top = Math.max(0, top);
      right = Math.min(size, right);
      bottom = Math.min(size, bottom);
      if (left >= right || top >= bottom) return;
      const sheet = document.createElement('canvas');
      sheet.width = right - left;
      sheet.height = bottom - top;
      draft[group] = { sheet, left, top };
      const g = sheet.getContext('2d');
      g.setTransform(resolution, 0, 0, resolution, -x0 * resolution - left, -y0 * resolution - top);
      for (let i = start; i < end; i++) {
        paintLayer(g, layers[i], resolution, low);
        yield;
      }
    }
    if (!layers.slice(partition).some(layer => layer.solid)) yield* paintGroup('lower', 0, partition);
    yield* paintGroup('upper', partition, layers.length);
    Object.assign(chunk, { lower: null, upper: null }, draft, { layers, partition, resolution, low, dirty: false });
  }

  function paintLayer(g, layer, resolution, low) {
    const { k, lift, shape, texture, built, fort, slab, dunes, face, ink } = layer;
    const color = D.palette[k - D.minHeight];
    g.save();
    g.translate(0, lift);
    paperFace(g, shape, color, low);
    g.fillStyle = shade(color, D.paper.cliffFace);
    g.fill(face);
    if (dunes) {
      g.save();
      g.clip(shape.path);
      g.fillStyle = D.paper.sand[k];
      g.fill(dunes);
      g.restore();
    }
    if (built) {
      g.fillStyle = '#f3a64426';
      g.fill(built);
    }
    if (slab) stone(g, slab);
    if (!low) {
      G.paper.grain(g, shape.path);
      g.strokeStyle = shade(color, 1.12);
      g.lineWidth = 1 / resolution;
      g.stroke(shape.upper);
    }
    for (const [path, color] of [[texture.rock, '#f2eee439'], [texture.sand, '#f8edbd4a'], [texture.grass, '#eef0b639']]) {
      g.strokeStyle = color;
      g.lineWidth = .035;
      g.stroke(path);
    }
    if (fort) {
      g.save();
      g.clip(fort.path);
      g.strokeStyle = '#f3eee2a5';
      g.lineWidth = .16;
      g.setLineDash([.19, .13]);
      g.stroke(fort.line || fort.path);
      g.restore();
    }
    g.strokeStyle = shade(color, .49);
    g.lineWidth = D.paper.cliffLine;
    g.lineCap = 'round';
    g.stroke(ink);
    g.restore();
  }

  function prepareOverview(low) {
    if (overview?.version === T.elevationVersion && overview.low === low) return;
    const pad = D.paper.margin;
    const layers = [];
    for (let k = D.minHeight + 1; k <= D.maxHeight; k++) {
      const shape = G.paper.trace((x, y) => T.height(x, y) >= k, -pad, -pad, D.size + pad, D.size + pad, { low });
      if (!shape.empty) layers.push({ k, shape });
    }
    overview = { version: T.elevationVersion, low, layers };
  }

  function drawOverview(g, camera, group, split, missing) {
    const p = camera.screen(0, 0, 0);
    g.save();
    g.clip(missing);
    g.translate(p.x, p.y);
    g.scale(camera.cell, camera.cell);
    for (const { k, shape } of overview.layers) {
      if ((k < split) !== (group === 'lower')) continue;
      g.save();
      g.translate(0, -k * D.lift);
      paperFace(g, shape, D.palette[k - D.minHeight], overview.low);
      g.restore();
    }
    g.restore();
  }

  function prepare(camera, split, dpr, vista) {
    stamp++;
    built = 0;
    buildMs = 0;
    maxBuildMs = 0;
    const lowQuality = G.settings.quality === 'low';
    const display = camera.cell * dpr;
    const size = D.perf.vistaStep;
    const resolution = vista === 'title' ? Math.ceil(display * D.perf.vistaDensity) :
      vista ? Math.ceil(display * D.perf.vistaDensity / size) * size : (lowQuality ? 10 : 14) * dpr;
    const minimum = vista ? display * D.perf.vistaDensity : resolution;
    const a = camera.world(0, 0), b = camera.world(camera.w, camera.h);
    const visible = { x0:Math.floor(a.x/side), y0:Math.floor(a.y/side),
      x1:Math.floor(b.x/side), y1:Math.floor(b.y/side) };
    const margin = 3;
    const wanted = [];
    frame = [];
    for (let y = Math.max(-1, Math.floor((a.y - margin) / side)); y <= Math.min(D.size / side, Math.floor((b.y + margin) / side)); y++) {
      for (let x = Math.max(-1, Math.floor((a.x - margin) / side)); x <= Math.min(D.size / side, Math.floor((b.x + margin) / side)); x++) {
        const key = x + ',' + y;
        if (!cache.has(key)) cache.set(key, { x, y, dirty: true });
        const chunk = cache.get(key);
        chunk.used = stamp;
        chunk.visible = x>=visible.x0&&x<=visible.x1&&y>=visible.y0&&y<=visible.y1;
        wanted.push(chunk);
        if(chunk.visible)frame.push(chunk);
      }
    }
    const distance = chunk => Math.hypot((chunk.x + .5) * side - camera.x, (chunk.y + .5) * side - camera.y);
    const priority = chunk => !chunk.visible ? 2 : chunk.layers && chunk.resolution >= minimum ? 1 : 0;
    wanted.sort((a,b)=>priority(a)-priority(b)||distance(a)-distance(b));
    const inactive = [...cache.entries()].filter(([, chunk]) => chunk.used !== stamp)
      .sort((a, b) => a[1].used - b[1].used);
    if (work && (work.chunk.used !== stamp || work.low !== lowQuality || work.resolution < minimum || work.split !== split)) work = null;
    let bytes = memory();
    const budget = D.perf.maxBytes - G.render.bufferBytes();
    const reserve = side * side * resolution * resolution * 8;
    for (const [key, chunk] of inactive) {
      if (cache.size <= Math.max(D.perf.maxChunks, wanted.length) && bytes <= budget - reserve) break;
      bytes -= sizeOf(chunk);
      cache.delete(key);
    }
    if (vista && bytes > budget - reserve) {
      // Prefer visible, usable pixels to overscan or undersampled sheets from an earlier zoom.
      for (const chunk of [...wanted].reverse()) {
        if (bytes <= budget - reserve) break;
        if (chunk === work?.chunk || chunk.visible && chunk.resolution >= minimum) continue;
        bytes -= sizeOf(chunk);
        chunk.lower = chunk.upper = chunk.layers = null;
        chunk.dirty = true;
      }
    }
    const ready = chunk => !chunk.dirty && chunk.resolution >= minimum && chunk.low === lowQuality &&
      chunk.partition === splitFor(chunk.layers, split);
    const pending = wanted.filter(chunk => !ready(chunk));
    while (built < D.perf.builds && buildMs < D.perf.chunkMs * .6) {
      if (!work) {
        const raster = bytes + reserve <= budget;
        const chunk = raster ? pending.shift() : pending.find(item =>
          vista && item.visible && (!item.geometry || item.geometryLow !== lowQuality));
        if (!chunk) break;
        const draft = {};
        work = { chunk, draft, resolution, split, low: lowQuality, stages: build(chunk, draft, split, resolution, lowQuality, raster) };
      } else if (pending[0] === work.chunk) pending.shift();
      const start = performance.now();
      const { done } = work.stages.next();
      const duration = performance.now() - start;
      buildMs += duration;
      maxBuildMs = Math.max(maxBuildMs, duration);
      if (done) {
        built++;
        bytes = memory() - sizeOf(work.draft);
        const index = pending.indexOf(work.chunk);
        if (index >= 0) pending.splice(index, 1);
        work = null;
      }
    }
    frame = frame.map(chunk => {
      const left = Math.round((chunk.x * side - camera.x) * display + camera.w * dpr / 2) / dpr;
      const top = Math.round((chunk.y * side - camera.y) * display + camera.h * dpr / 2) / dpr;
      const right = Math.round(((chunk.x + 1) * side - camera.x) * display + camera.w * dpr / 2) / dpr;
      const bottom = Math.round(((chunk.y + 1) * side - camera.y) * display + camera.h * dpr / 2) / dpr;
      return { chunk, left, top, width: right - left, height: bottom - top,
        fallback: !chunk.layers || vista && (chunk.resolution < minimum || chunk.partition !== splitFor(chunk.layers, split)),
        vector: vista && chunk.geometryLow === lowQuality && chunk.geometry };
    });
    const densities = frame.filter(tile => tile.fallback || tile.chunk.lower || tile.chunk.upper)
      .map(tile => tile.fallback ? 1 : tile.chunk.resolution / (Math.max(tile.width, tile.height) * dpr / side));
    density = densities.length ? Math.min(...densities) : 1;
    if ((!overview || vista) && frame.some(tile => tile.fallback && !tile.vector)) prepareOverview(lowQuality);
  }

  function sizeOf(chunk) {
    const lower = chunk.lower?.sheet, upper = chunk.upper?.sheet;
    return ((lower ? lower.width * lower.height : 0) + (upper ? upper.width * upper.height : 0)) * 4;
  }
  function memory() {
    let bytes = work ? sizeOf(work.draft) : 0;
    for (const chunk of cache.values()) bytes += sizeOf(chunk);
    return bytes;
  }
  function draw(g, camera, group, split) {
    const missing = new Path2D();
    let fallback = false;
    for (const { chunk, left, top, width, height, fallback: useVector, vector } of frame) {
      if (useVector && vector) {
        g.save();
        g.beginPath();
        g.rect(left, top, width, height);
        g.clip();
        g.translate(left, top);
        g.scale(width / side, height / side);
        g.translate(-chunk.x * side, -chunk.y * side);
        for (const layer of vector) {
          if ((layer.k < split) === (group === 'lower')) paintLayer(g, layer, camera.cell * G.render.dpr, chunk.geometryLow);
        }
        g.restore();
      } else if (useVector) {
        missing.rect(left, top, width, height);
        fallback = true;
      } else if (chunk[group]) {
        const { sheet, left: insetX, top: insetY } = chunk[group];
        const scaleX = width / (side * chunk.resolution);
        const scaleY = height / (side * chunk.resolution);
        g.drawImage(sheet, left + insetX * scaleX, top + insetY * scaleY, sheet.width * scaleX, sheet.height * scaleY);
      }
    }
    if (fallback) drawOverview(g, camera, group, split, missing);
  }
  G.on('world', () => { cache.clear(); work = overview = null; G.paper.texture(); });
  G.on('terrain', (x, y) => {
    for (const chunk of cache.values()) {
      if (x === undefined ||
        (x >= chunk.x * side - D.paper.margin && x <= (chunk.x + 1) * side + D.paper.margin &&
         y >= chunk.y * side - 9 && y <= (chunk.y + 1) * side + 11)) {
        chunk.dirty = true;
        chunk.geometry = null;
        if (work?.chunk === chunk) work = null;
      }
    }
  });
  G.renderTerrain = { prepare, draw, stats: () => ({ chunks: cache.size, bytes: memory(), buildMs, maxBuildMs, built, density, blank: 0, fallback: frame.filter(tile => tile.fallback).length }) };
})();
