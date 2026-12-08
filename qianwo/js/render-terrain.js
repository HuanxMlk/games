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

  function shade(hex, factor) {
    const number = parseInt(hex.slice(1), 16);
    const channels = [number >> 16, (number >> 8) & 255, number & 255];
    return 'rgb(' + channels.map(channel => Math.min(255, Math.round(channel * factor))).join(',') + ')';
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

  function paperFace(g, shape, color, low) {
    if (!low) fill(g, shape.path, '#10182632', .4, .33);
    fill(g, shape.path, shade(color, low ? .76 : .65), 0, D.lift);
    if (!low) fill(g, shape.path, shade(color, .76), 0, D.lift / 2);
    g.fillStyle = color;
    g.fill(shape.path);
  }

  function drawOverview(context, camera, split, group) {
    const low = G.settings.quality === 'low';
    const pad = 8, span = D.size + pad * 2, resolution = 4;
    if (overview?.version !== T.elevationVersion || overview.low !== low) {
      const layers = [];
      for (let k = D.minHeight + 1; k <= D.maxHeight; k++) {
        const shape = G.paper.trace((x,y) => T.height(x,y) >= k, -pad, -pad, D.size+pad, D.size+pad, { low });
        if (shape.empty) break;
        layers.push({ k, shape });
      }
      overview = { version:T.elevationVersion, low, layers,
        lower:surface(null,span*resolution), upper:surface(null,span*resolution) };
    }
    if (overview.split !== split) {
      overview.split = split;
      for (const part of ['lower','upper']) {
        const g=overview[part].getContext('2d');
        g.setTransform(resolution,0,0,resolution,pad*resolution,pad*resolution);
        g.clearRect(-pad,-pad,span,span);
        for (const { k, shape } of overview.layers) {
          if ((k < split) !== (part === 'lower')) continue;
          g.save();
          g.translate(0,-k*D.lift);
          paperFace(g,shape,D.palette[k-D.minHeight],low);
          if(!low)G.paper.grain(g,shape.path);
          g.restore();
        }
      }
    }
    const p=camera.screen(-pad,-pad,0);
    context.drawImage(overview[group],p.x,p.y,span*camera.cell,span*camera.cell);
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
        warmSand ||= k > 0 && mat === D.materials.sand;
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

  function stone(g, path, x0, y0, x1, y1) {
    g.fillStyle = '#8f8d9c';
    g.fill(path);
    g.save();
    g.clip(path);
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
    g.strokeStyle = '#47465b64';
    g.lineWidth = .041;
    g.stroke(seams);
    g.lineWidth = .029;
    g.stroke(cracks);
    g.fillStyle = '#bcc59195';
    g.fill(moss);
    g.restore();
  }

  function* geometry(chunk, low) {
    const layers = [];
    const x0 = chunk.x * side, y0 = chunk.y * side;
    const pad = D.paper.margin;
    const left = x0 - pad, right = x0 + side + pad;
    let max = D.minHeight, min = D.maxHeight;
    for (let y = y0 - 5; y <= y0 + side + 8; y++) {
      for (let x = x0 - 2; x <= x0 + side + 2; x++) {
        const height = T.height(x, y);
        max = Math.max(max, height);
        min = Math.min(min, height);
      }
    }
    // At minimum one solid layer must remain below the split.
    for (let k = Math.max(D.minHeight + 1, min - 1); k <= max; k++) {
      const lift = -k * D.lift;
      const top = y0 + Math.floor(-lift) - pad - 1;
      const bottom = y0 + side + Math.ceil(-lift) + pad;
      const options = { low, highlight: !low };
      const shape = G.paper.trace((x, y) => T.height(x, y) >= k, left, top, right, bottom, options);
      if (shape.empty) continue;
      const texture = marks(k, left, top, right, bottom);
      const region = (belongs, opt) => G.paper.trace((x, y) =>
        T.inside(x, y) && T.height(x, y) === k && belongs(T.index(x, y)), left, top, right, bottom, opt);
      const built = texture.built ? region(i => T.flags[i] & D.flags.BUILT, { low }).path : null;
      const fort = texture.fort ? region(i => T.flags[i] & D.flags.FORT, { low, edges: !low }) : null;
      const slab = texture.ancient ? region(i => T.mat[i] === D.materials.ancient, { low, stone: true }).path : null;
      const dunes = texture.warmSand ? region(i => T.mat[i] === D.materials.sand, { low }).path : null;
      layers.push({ k, lift, shape, texture, built, fort, slab, dunes, left, top, right, bottom });
      yield;
    }
    return { layers, max };
  }

  function* build(chunk, draft, split, resolution, low) {
    const x0 = chunk.x * side, y0 = chunk.y * side;
    const { layers, max } = chunk.dirty || chunk.low !== low ? yield* geometry(chunk, low) : chunk;
    draft.lower = split > D.minHeight ? surface(null, side * resolution) : null;
    draft.upper = split <= max ? surface(null, side * resolution) : null;
    const lower = draft.lower?.getContext('2d');
    const upper = draft.upper?.getContext('2d');
    for (const g of [lower, upper]) {
      if (!g) continue;
      g.setTransform(resolution, 0, 0, resolution, -x0 * resolution, -y0 * resolution);
    }
    const base = lower || upper;
    base.fillStyle = D.palette[0];
    base.fillRect(x0, y0, side, side);
    for (const layer of layers) {
      const { k, lift, shape, texture, built, fort, slab, dunes, left, top, right, bottom } = layer;
      const g = k < split ? lower : upper;
      const color = D.palette[k - D.minHeight];
      g.save();
      g.translate(0, lift);
      paperFace(g, shape, color, low);
      if (dunes) {
        g.save();
        g.clip(shape.path);
        g.fillStyle = D.paper.warmSand;
        g.fill(dunes);
        g.restore();
      }
      if (built) {
        g.fillStyle = '#f3a64426';
        g.fill(built);
      }
      if (slab) stone(g, slab, left - 2, top, right + 2, bottom);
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
      g.restore();
      yield;
    }
    Object.assign(chunk, draft, { layers, max, split, resolution, low, dirty: false });
  }

  function prepare(camera, split, dpr) {
    stamp++;
    built = 0;
    buildMs = 0;
    maxBuildMs = 0;
    const lowQuality = G.settings.quality === 'low';
    const resolution = Math.round((camera.cell < 12 ? 6 : lowQuality ? 10 : 14) * dpr);
    const a = camera.world(0, 0), b = camera.world(camera.w, camera.h);
    const visible = { x0:Math.floor(a.x/side), y0:Math.floor(a.y/side),
      x1:Math.floor(b.x/side), y1:Math.floor(b.y/side) };
    const margin = 3;
    const wanted = [];
    frame = [];
    for (let y = Math.floor((a.y-margin)/side); y <= Math.floor((b.y+margin)/side); y++) {
      for (let x = Math.floor((a.x-margin)/side); x <= Math.floor((b.x+margin)/side); x++) {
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
    const priority = chunk => !chunk.visible ? 2 : chunk.lower || chunk.upper ? 1 : 0;
    wanted.sort((a,b)=>priority(a)-priority(b)||distance(a)-distance(b));
    const inactive = [...cache.entries()].filter(([, chunk]) => chunk.used !== stamp)
      .sort((a, b) => a[1].used - b[1].used);
    let bytes = memory();
    const budget = D.perf.maxBytes - G.render.bufferBytes();
    const reserve = side * side * resolution * resolution * 8 * D.perf.builds;
    for (const [key, chunk] of inactive) {
      if (cache.size <= D.perf.maxChunks && bytes <= budget - reserve) break;
      bytes -= sizeOf(chunk);
      cache.delete(key);
    }
    const ready = chunk => !chunk.dirty && chunk.split === split && chunk.resolution === resolution && chunk.low === lowQuality;
    if (work && (work.chunk.used !== stamp || work.split !== split || work.resolution !== resolution)) work = null;
    const pending = wanted.filter(chunk => !ready(chunk));
    while (built < D.perf.builds && buildMs < D.perf.chunkMs * .6) {
      if (!work) {
        const chunk = pending.shift();
        if (!chunk || memory() + reserve / D.perf.builds > budget) break;
        const draft = {};
        work = { chunk, draft, split, resolution, stages: build(chunk, draft, split, resolution, lowQuality) };
      } else if (pending[0] === work.chunk) pending.shift();
      const start = performance.now();
      const { done } = work.stages.next();
      const duration = performance.now() - start;
      buildMs += duration;
      maxBuildMs = Math.max(maxBuildMs, duration);
      if (done) {
        built++;
        const index = pending.indexOf(work.chunk);
        if (index >= 0) pending.splice(index, 1);
        work = null;
      }
    }
  }

  function sizeOf(chunk) {
    return ((chunk.lower?.width ?? 0) ** 2 + (chunk.upper?.width ?? 0) ** 2) * 4;
  }
  function memory() {
    let bytes = (work ? sizeOf(work.draft) : 0) + (overview ? sizeOf(overview) : 0);
    for (const chunk of cache.values()) bytes += sizeOf(chunk);
    return bytes;
  }
  function draw(context, camera, group, split) {
    const fillMissing = overview?.split === split && frame.some(chunk=>!chunk.lower&&!chunk.upper);
    if (fillMissing) {
      const clip=new Path2D();
      for (const chunk of frame) if (!chunk.lower&&!chunk.upper) {
        const p=camera.screen(chunk.x*side,chunk.y*side,0);
        clip.rect(p.x,p.y,side*camera.cell,side*camera.cell);
      }
      context.save();
      context.clip(clip);
      drawOverview(context,camera,split,group);
      context.restore();
    }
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
  G.on('world', () => { cache.clear(); work = overview = null; G.paper.texture(); });
  G.on('terrain', (x, y) => {
    for (const chunk of cache.values()) {
      if (x === undefined ||
        (x >= chunk.x * side - D.paper.margin && x <= (chunk.x + 1) * side + D.paper.margin &&
         y >= chunk.y * side - 9 && y <= (chunk.y + 1) * side + 11)) {
        chunk.dirty = true;
        if (work?.chunk === chunk) work = null;
      }
    }
  });
  G.renderTerrain = { prepare, draw, drawOverview, stats: () => ({ chunks: cache.size, bytes: memory(), buildMs, maxBuildMs, built, blank: frame.filter(c => !c.lower && !c.upper).length }) };
})();
