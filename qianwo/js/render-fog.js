(() => {
  'use strict';
  const D = G.data;
  const F = D.atmosphere;
  const T = G.terrain;
  const C = G.camera;
  const tide = G.tide;
  const dim = document.createElement('canvas');
  const shade = dim.getContext('2d');
  const mist = document.createElement('canvas');
  mist.width = mist.height = 64;
  const soft = mist.getContext('2d');
  const cloud = soft.createRadialGradient(32, 32, 0, 32, 32, 32);
  cloud.addColorStop(0, '#e9dcfc');
  cloud.addColorStop(.4, '#e9dcfc80');
  cloud.addColorStop(1, '#e9dcfc00');
  soft.fillStyle = cloud;
  soft.fillRect(0, 0, 64, 64);

  let cached, cachedPools, beforeLevel, crest, lights = [], dark = 0;
  let shore = [], shoreVersion, shoreLevel, shoreWet, shorePaths;
  let fogDrawMs = 0;
  const highQuality = () => G.settings.quality !== 'low';
  const scene = () => G.cinema?.scene;
  const clock = () => scene()?.clock ?? G.clock;

  function viewport(height, margin) {
    const a = C.world(0, 0, height), b = C.world(C.w, C.h, height);
    return [Math.floor(a.x) - margin, Math.floor(a.y) - margin,
      Math.ceil(b.x) + margin, Math.ceil(b.y) + margin];
  }

  function getPaths(level, visual) {
    const view = viewport(level, 0);
    const low = !highQuality();
    const localized = !visual && (tide.zoneLevel !== undefined || tide.surgeCells.size > 0);
    const version = visual ? T.elevationVersion : localized ? tide.floodVersion : tide.revision;
    const bandsKey = [Math.ceil(level), ...F.depths.map(cut => Math.floor(level - cut))].join(',');
    if (cached && cached.visual === visual && cached.localized === localized && cached.version === version && cached.low === low &&
      (!localized ? cached.bandsKey === bandsKey : Math.abs(cached.level - level) < .01) &&
      view.every((v, i) => i < 2 ? v >= cached.view[i] - 3 : v <= cached.view[i] + 3)) {
      if (!localized && cached.ocean) cached.ocean.height = level;
      return cached.surfaces;
    }
    const levels = new Set([level]);
    if (!visual) {
      if (tide.zoneLevel !== undefined) levels.add(tide.zoneLevel);
      for (const i of tide.surgeCells.keys()) levels.add(tide.cellLevel(i, level));
    }
    const surfaces = [];
    const depth = (x, y, height) => {
      if (!T.inside(x, y)) return height === level ? level - D.minHeight : -Infinity;
      const i = T.index(x, y);
      const connected = visual ? tide.spill[i] < height :
        tide.connected[i] && Math.abs(tide.cellLevel(i, level) - height) < .001;
      return connected ? height - T.h[i] : -Infinity;
    };
    const options = { low, edges: true, complement: true };
    function cutSurface(height, sample) {
      const box = viewport(height, 9);
      const [x0, y0, x1, y1] = box;
      const width = x1 - x0 + 1;
      const depths = new Float64Array(width * (y1 - y0 + 1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        depths[(y - y0) * width + x - x0] = sample(x, y);
      }
      const read = (x, y) => depths[(y - y0) * width + x - x0];
      const water = G.paper.trace((x, y) => read(x, y) > 0, ...box, options);
      if (water.empty) return;
      const bands = low ? [] : F.depths.map(cut => G.paper.trace((x, y) => read(x, y) >= cut,
        ...box, { complement: true }).path);
      surfaces.push({ height, water, bands });
    }
    for (const height of [...levels].sort((a, b) => a - b)) cutSurface(height, (x,y) => depth(x,y,height));

    cached = { surfaces, ocean: surfaces.find(surface => surface.height === level),
      view, level, visual, localized, version, low, bandsKey };
    return surfaces;
  }

  function poolPaths(level) {
    if (!tide.groups.length) return [];
    const low = !highQuality();
    const box = viewport(level, 12);
    if (cachedPools?.version === tide.floodVersion && cachedPools.terrain === T.elevationVersion && cachedPools.low === low &&
      box.every((v, i) => i < 2 ? v >= cachedPools.box[i] - 3 : v <= cachedPools.box[i] + 3)) {
      return cachedPools.surfaces;
    }
    const levels = new Map();
    const [x0, y0, x1, y1] = box;
    for (let y = Math.max(0, y0); y <= Math.min(T.size - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(T.size - 1, x1); x++) {
        const height = tide.pools[T.index(x, y)];
        if (!Number.isFinite(height)) continue;
        const b = levels.get(height);
        if (b) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
        else levels.set(height, [x, y, x, y]);
      }
    }
    const surfaces = [];
    for (const [height, cells] of levels) {
      const depth = (x, y) => T.inside(x, y) && tide.pools[T.index(x, y)] === height ?
        height - T.height(x, y) : -Infinity;
      const water = G.paper.trace((x, y) => depth(x, y) > 0, ...box, { low, edges: true, complement: true });
      if (water.empty) continue;
      const bands = low ? [] : F.depths.map(cut =>
        G.paper.trace((x, y) => depth(x, y) >= cut, ...box, { complement: true }).path);
      surfaces.push({ height, water, bands, pool: true, cells, cover: cover(height, cells, low) });
    }
    surfaces.sort((a, b) => a.height - b.height);
    cachedPools = { version: tide.floodVersion, terrain: T.elevationVersion, low, box, surfaces };
    return surfaces;
  }

  // 困雾画在整层地形之后（坑底常高于潮位，原先会被上层地形盖住，§32.4.3）。
  // 这里描出挡在雾面前方、比雾面高的地形（顶面加崖面，崖面只算到雾面高度），画完雾再抠掉。
  function cover(height, [px0, py0, px1, py1], low) {
    const x0 = px0 - 2, x1 = px1 + 2, y0 = py0 - 2;
    const reach = Math.ceil((D.maxHeight - height) * D.lift) + 2;
    const y1 = py1 + reach;
    let max = -Infinity;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (T.inside(x, y)) max = Math.max(max, T.height(x, y));
    // 每层画在顶面和崖脚两处，两份之间正好是崖面；全部并进一条路径，一次填完。
    let mask = null;
    for (let k = Math.floor(height) + 1; k <= max; k++) {
      const shape = G.paper.trace((x, y) => T.inside(x, y) && T.height(x, y) >= k, x0, y0 - Math.ceil(k * D.lift), x1, y1, { low });
      if (shape.empty) continue;
      mask ??= new Path2D();
      mask.addPath(shape.path, new DOMMatrix().translate(0, -(k - height) * D.lift));
      mask.addPath(shape.path, new DOMMatrix().translate(0, Math.min(0, -(k - 1 - height) * D.lift)));
    }
    return mask;
  }

  function collectShore() {
    if (shoreVersion === tide.floodVersion) return;
    shoreVersion = tide.floodVersion;
    const falling = tide.level < shoreLevel;
    shoreLevel = tide.level;
    shore = shore.filter(mark => G.clock - mark.when < F.wetSeconds);
    const dry = new Map();
    for (let i = 0; i < T.count; i++) {
      const wet = Boolean(tide.connected[i] || Number.isFinite(tide.pools[i]));
      if (falling && shoreWet[i] && !wet) {
        const height = T.h[i];
        if (!dry.has(height)) dry.set(height, new Set());
        dry.get(height).add(i);
      }
      shoreWet[i] = wet;
    }
    for (const [height, cells] of dry) shore.push({ when: G.clock, cells, height });
    shorePaths = null;
  }

  function drawShore(g) {
    if (!highQuality() || scene() || !shore.some(mark => G.clock - mark.when < F.wetSeconds)) return;
    const box = viewport(0, 10);
    const key = box.join(',');
    if (shorePaths?.key !== key) {
      const marks = shore.map(mark => ({
        ...mark, path: G.paper.trace((x,y) => T.inside(x,y) && mark.cells.has(T.index(x,y)),
          ...box).path
      }));
      shorePaths = { key, marks };
    }
    for (const { when, path, height } of shorePaths.marks) {
      const opacity = .2 * (1 - (G.clock - when) / F.wetSeconds);
      if (opacity <= 0 || height < tide.level) continue;
      const p = C.screen(0, 0, height);
      g.save();
      g.translate(p.x, p.y);
      g.scale(C.cell, C.cell);
      g.fillStyle = `rgba(53,42,85,${opacity})`;
      g.fill(path);
      g.restore();
    }
  }

  function foam(g, rings, time, height) {
    const [x0, y0, x1, y1] = viewport(height, 1);
    const dots = new Path2D();
    for (const ring of rings) {
      let rest = (time * .47) % F.foamSpacing;
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length;
        const x = ring[i], y = ring[i + 1], dx = ring[j] - x, dy = ring[j + 1] - y;
        const length = Math.hypot(dx, dy);
        if (!length) continue;
        for (; rest < length; rest += F.foamSpacing) {
          const px = x + (dx * rest - dy * .07) / length;
          const py = y + (dy * rest + dx * .07) / length;
          if (px < x0 || py < y0 || px > x1 || py > y1) continue;
          const r = .03 + G.hash(Math.floor(px * 2), Math.floor(py * 2), 227) * .036;
          dots.moveTo(px + r, py);
          dots.arc(px, py, r, 0, Math.PI * 2);
        }
        rest -= length;
      }
    }
    const speed = Math.max(0, tide.at(Math.min(D.tide.length, tide.t + 1)) - tide.level);
    g.fillStyle = `rgba(246,233,255,${.23 + Math.min(.49,speed*4)})`;
    g.fill(dots);
  }

  function puffs(g, time, height) {
    for (let i = 0; i < F.puffs; i++) {
      const a = G.hash(i, 17, 1), b = G.hash(i, 27, 3);
      const x = C.x + ((a + time * (.004 + i % 4 * .0008)) % 1.25 - .625) * C.w / C.cell;
      const y = C.y + height * D.lift + (b - .5) * C.h / C.cell;
      const width = 3 + a * 7, tall = width / (2 + 2 * b);
      g.globalAlpha = F.puffAlpha * (.55 + a * .45);
      g.drawImage(mist, x - width / 2, y - tall / 2, width, tall);
    }
    g.globalAlpha = 1;
    const phase = tide.prediction().phase;
    if (dark > .25 && phase >= 3 && phase <= 5) {
      const x = C.x + Math.sin(time * .05) * 2, y = C.y + height * D.lift;
      const shimmer = g.createLinearGradient(x - 3, y - 1, x + 3, y + 1);
      shimmer.addColorStop(0, 'transparent');
      shimmer.addColorStop(.5, `rgba(219,216,255,${dark * .15})`);
      shimmer.addColorStop(1, 'transparent');
      g.fillStyle = shimmer;
      g.fillRect(x - 16, y - C.h / C.cell, 32, 2 * C.h / C.cell);
    }
    g.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const y = light.y + (height - light.h) * D.lift;
      if (Math.abs(light.x - C.x) > C.w / C.cell / 2 + light.radius) continue;
      const glow = g.createRadialGradient(light.x, y, 0, light.x, y, light.radius);
      glow.addColorStop(0, `rgba(255,186,96,${Math.min(.15,dark * light.pulse * .18)})`);
      glow.addColorStop(1, 'rgba(255,186,96,0)');
      g.fillStyle = glow;
      g.fillRect(light.x-light.radius,y-light.radius,light.radius*2,light.radius*2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  // 困雾表面缓慢移动的光斑（只在高画质、已被 water.path 裁切时调用）。
  function glints(g, time, height) {
    const [x0, y0, x1, y1] = viewport(height, 2);
    g.globalCompositeOperation = 'lighter';
    for (const group of tide.groups) {
      if (!group.cells?.length || !(group.low === height)) continue;
      const anchor = T.cell(group.deepest);
      if (anchor.x < x0 - 12 || anchor.x > x1 + 12 || anchor.y < y0 - 12 || anchor.y > y1 + 12) continue;
      const count = Math.min(F.poolGlints * 3, Math.max(1, Math.round(group.cells.length / 8)));
      for (let i = 0; i < count; i++) {
        const cell = T.cell(group.cells[Math.floor(G.hash(group.deepest, i, 61) * group.cells.length)]);
        const a = G.hash(cell.x, cell.y, i + 5) * Math.PI * 2;
        const x = cell.x + Math.sin(time * .23 + a) * .9, y = cell.y + Math.cos(time * .17 + a * 1.3) * .6;
        const size = 1.4 + G.hash(i, group.deepest, 9) * 1.2;
        g.globalAlpha = .16 + .1 * Math.sin(time * .6 + a);
        g.drawImage(mist, x - size / 2, y - size / 3, size, size * .66);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  function fireflies(g, height, time) {
    const [min,max] = D.nights.firefly.lights;
    const count = min + Math.floor(G.hash(tide.day,3,G.seed) * (max-min+1));
    for (let i = 0; i < count; i++) {
      const a = G.hash(i,41,G.seed), b = G.hash(i,57,G.seed);
      const x = C.x + ((a+time*(.004+b*.004))%1-.5)*C.w/C.cell;
      const y = C.y+height*D.lift+(b-.5)*C.h/C.cell+Math.sin(time*2+i)*.25;
      const size = .06+a*.077;
      if(highQuality()) G.render.ellipse(g,x,y,size*2.1,size*2.1,'#d3b1ff29');
      G.render.ellipse(g,x,y,size,size,'#e3c5ffcf');
    }
  }

  G.on('world', () => {
    cached = cachedPools = null;
    beforeLevel = undefined;
    shore = [];
    shoreVersion = shoreLevel = undefined;
    shoreWet = new Uint8Array(T.count);
    shorePaths = null;
  });
  G.on('step', collectShore);
  G.on('drawWorld', drawShore);
  let poolPass = null;
  function paint(g, { height, water, bands, pool }, { level, time, special, oceanTint }) {
    const p = C.screen(0,0,height);
    g.save();
    g.translate(p.x,p.y);
    g.scale(C.cell,C.cell);
    // 困雾用自己的颜色，浅处也至少 opacity[1]，一眼看得出（§32.4.3）。
    const tint = pool ? F.poolFog : oceanTint;
    g.fillStyle = `rgba(${tint},${highQuality() ? F.opacity[pool ? 1 : 0] : Math.max(F.lowOpacity, pool ? F.opacity[1] : 0)})`;
    g.fill(water.path);
    if (highQuality() || special === 'firefly') {
      g.save();
      g.clip(water.path);
      if (highQuality()) {
        // Translucent coats compound to the specified total coverage.
        if (!pool) {
          g.fillStyle = `rgba(${tint},${(F.opacity[1]-F.opacity[0])/(1-F.opacity[0])})`;
          g.fill(bands[0]);
        }
        g.strokeStyle = `rgba(${tint},.08)`;
        g.lineWidth = .14;
        g.stroke(bands[0]);
        const deep = tint.split(',').map(v => Math.round(v * .81)).join(',');
        g.fillStyle = `rgba(${deep},${(F.opacity[2]-F.opacity[1])/(1-F.opacity[1])})`;
        g.fill(bands[1]);
        g.strokeStyle = `rgba(${deep},.075)`;
        g.stroke(bands[1]);
        if (!pool && height === level) puffs(g, time, height);
        if (pool) glints(g, time, height);
        for (let i = 3; i >= 1; i--) {
          g.lineWidth = F.shoreGlow * 2 * i / 3;
          g.strokeStyle = `rgba(229,216,252,${i === 3 ? .055 : .085})`;
          g.stroke(water.line);
        }
        if (crest && !pool) foam(g, water.rings, time, height);
      }
      if (special === 'firefly' && height === level) fireflies(g,height,time);
      g.restore();
    }
    g.strokeStyle = '#eee4faba';
    g.lineWidth = (pool ? 1.8 : 1.4)/C.cell;
    g.stroke(water.line);
    g.restore();
  }

  G.on('drawFog', g => {
    const start = performance.now();
    const view = scene(), level = view?.level ?? tide.level, time = clock();
    if (beforeLevel !== level) crest = level > beforeLevel;
    beforeLevel = level;
    const special = view ? null : G.specialNights.active;
    const oceanTint = D.nights[special]?.color || (dark > .18 ? F.nightFog : F.dayFog);
    const visual = view?.level !== undefined;
    const context = { level, time, special, oceanTint };
    for (const surface of getPaths(level, visual)) paint(g, surface, context);
    poolPass = visual ? null : { surfaces: poolPaths(level), context };
    fogDrawMs = performance.now()-start;
  });

  const poolCanvas = document.createElement('canvas');
  const poolContext = poolCanvas.getContext('2d');
  G.on('drawPools', g => {
    const pass = poolPass;
    poolPass = null;
    if (!pass?.surfaces.length) return;
    const start = performance.now();
    const canvas = G.render.canvas, dpr = G.render.dpr;
    // 只清、只贴雾所在的那块屏幕。
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { height, cells: [x0, y0, x1, y1] } of pass.surfaces) {
      const a = C.screen(x0 - 1, y0 - 1, height), b = C.screen(x1 + 2, y1 + 2, height);
      left = Math.min(left, a.x); top = Math.min(top, a.y); right = Math.max(right, b.x); bottom = Math.max(bottom, b.y);
    }
    const sx = Math.max(0, Math.floor(left * dpr)), sy = Math.max(0, Math.floor(top * dpr));
    const sw = Math.min(canvas.width, Math.ceil(right * dpr)) - sx, sh = Math.min(canvas.height, Math.ceil(bottom * dpr)) - sy;
    if (sw <= 0 || sh <= 0) return;
    // 缓冲只按雾的范围分配（按 128 取整只增不减，屏幕尺寸为上限）。
    if (poolCanvas.width < sw || poolCanvas.height < sh) {
      poolCanvas.width = Math.min(canvas.width, Math.max(poolCanvas.width, Math.ceil(sw / 128) * 128));
      poolCanvas.height = Math.min(canvas.height, Math.max(poolCanvas.height, Math.ceil(sh / 128) * 128));
    }
    const p = poolContext;
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.clearRect(0, 0, sw, sh);
    p.setTransform(dpr, 0, 0, dpr, -sx, -sy);
    // 由低到高：高雾面的遮挡格对低雾面同样是遮挡，按顺序抠不会误伤。
    for (const surface of pass.surfaces) {
      paint(p, surface, pass.context);
      if (!surface.cover) continue;
      const o = C.screen(0, 0, surface.height);
      p.save();
      p.translate(o.x, o.y);
      p.scale(C.cell, C.cell);
      p.globalCompositeOperation = 'destination-out';
      p.fillStyle = '#000';
      p.fill(surface.cover);
      p.restore();
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(poolCanvas, 0, 0, sw, sh, sx, sy, sw, sh);
    g.restore();
    fogDrawMs += performance.now() - start;
  });

  // Feather the distant seabed into the open ocean at the world boundary.
  // The simulation, close camera, and tidal contours still see the original floor.
  function openSea(g, level) {
    const floor = D.palette[0];
    const depth = level - D.minHeight;
    const tint = (dark > .18 ? F.nightFog : F.dayFog).split(',').map(Number);
    let color = [1, 3, 5].map(offset => parseInt(floor.slice(offset, offset + 2), 16));
    const coat = (ink, alpha) => { color = color.map((value, i) => Math.round(G.mix(value, ink[i], alpha))); };
    if (depth > 0) {
      const low = !highQuality();
      coat(tint, low ? F.lowOpacity : F.opacity[0]);
      if (!low && depth >= F.depths[0]) coat(tint, (F.opacity[1] - F.opacity[0]) / (1 - F.opacity[0]));
      if (!low && depth >= F.depths[1]) {
        coat(tint.map(value => Math.round(value * .81)), (F.opacity[2] - F.opacity[1]) / (1 - F.opacity[1]));
      }
    }
    const ocean = 'rgba(' + color.join(',') + ',';
    const { seaInset, seaFeather, northSeaFeather } = D.cinema;
    const screen = (coordinate, vertical) => vertical ? C.screen(0, coordinate, 0).y : C.screen(coordinate, 0, 0).x;
    function fade(outer, inner, vertical) {
      const from = screen(outer, vertical), to = screen(inner, vertical);
      const length = vertical ? C.h : C.w;
      if (from < to ? to <= 0 : to >= length) return;
      const gradient = vertical ? g.createLinearGradient(0, from, 0, to) : g.createLinearGradient(from, 0, to, 0);
      gradient.addColorStop(0, ocean + '1)');
      gradient.addColorStop(1, ocean + '0)');
      g.fillStyle = gradient;
      const left = from < to ? 0 : to, right = from < to ? to : length;
      if (vertical) g.fillRect(0, left, C.w, right - left);
      else g.fillRect(left, 0, right - left, C.h);
    }
    const east = D.size - seaInset - .75;
    fade(seaInset, seaInset + seaFeather, false);
    fade(east, east - seaFeather, false);
    fade(seaInset + 1, seaInset + 1 + northSeaFeather, true);
    fade(east, east - seaFeather, true);
  }

  function dawn() {
    return G.clamp((tide.t - (D.tide.length - F.dawnSeconds)) / F.dawnSeconds, 0, 1);
  }

  function prepare() {
    const view = scene();
    dark = view?.dark ?? (tide.t > D.tide.fallAt ? .62 * (1 - dawn()) : tide.darkness);
    lights = [];
    if (!dark) return;
    const home = G.home || D.places.camp;
    const sources = [...(G.lights?.() || [])];
    if (view || !tide.wet(home.x, home.y)) sources.push({ ...home, radius: 3 });
    if (!view) sources.push({ ...G.player, radius: 2.5 });
    const time = clock();
    for (const source of sources) {
      const h = source.h ?? T.height(source.x, source.y);
      const p = C.screen(source.x,source.y,h);
      const r = source.radius * C.cell;
      if (p.x + r < 0 || p.x - r > C.w || p.y + r < 0 || p.y - r > C.h) continue;
      const pulse = 1 + F.pulse * Math.sin(time*1.8 + G.hash(source.x,source.y,17)*Math.PI*2);
      lights.push({ ...source, h, p, r, pulse });
    }
  }

  function rim(g, item) {
    if (!highQuality() || !dark) return;
    const light = lights.find(light => light.id !== item.id && G.distance(light,item) < light.radius);
    if (!light) return;
    const p = C.screen(item.x,item.y,item.h);
    g.shadowColor = '#ffdb997d';
    g.shadowBlur = 2;
    g.shadowOffsetX = G.clamp((light.p.x-p.x)*.12,-1.6,1.6);
    g.shadowOffsetY = G.clamp((light.p.y-p.y)*.12,-1.6,1.6);
  }

  G.on('drawLight', g => {
    if (dark) {
      const w = Math.ceil(C.w / 4), h = Math.ceil(C.h / 4);
      if (dim.width !== w || dim.height !== h) { dim.width = w; dim.height = h; }
      shade.globalCompositeOperation = 'source-over';
      shade.clearRect(0,0,w,h);
      const tint = `rgba(${F.indigo},${dark/.62})`;
      shade.fillStyle = tint;
      if (!scene() && dawn() > 5/6) {
        const sweep = shade.createLinearGradient(0,0,0,h);
        sweep.addColorStop(0,'transparent');
        sweep.addColorStop(Math.min(.999,(dawn()*6-5)*.9), tint);
        sweep.addColorStop(1,tint);
        shade.fillStyle = sweep;
      }
      shade.fillRect(0,0,w,h);
      shade.globalCompositeOperation = 'destination-out';
      for (const { p, r, pulse } of lights) {
        const x=p.x/4, y=(p.y-4)/4, radius=r/4;
        const gradient=shade.createRadialGradient(x,y,0,x,y,radius);
        gradient.addColorStop(0,'#000');
        gradient.addColorStop(Math.max(0,1-C.cell/r),`rgba(0,0,0,${.76*pulse})`);
        gradient.addColorStop(1,'transparent');
        shade.fillStyle=gradient;
        shade.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      g.globalCompositeOperation = 'multiply';
      g.drawImage(dim,0,0,C.w,C.h);
      g.globalCompositeOperation = 'source-over';
    }
    if (!scene() && G.player.wetFor > .05) {
      const distance=Math.max(C.w,C.h)*.55;
      const fade=g.createRadialGradient(C.w/2,C.h/2,distance*.44,C.w/2,C.h/2,distance);
      fade.addColorStop(0,'#9c62cc00');
      fade.addColorStop(1,'#9c62cc87');
      g.fillStyle=fade;
      g.fillRect(0,0,C.w,C.h);
    }
  });

  function echoGlow(g,p,actor) {
    if (!highQuality() || !dark || actor.kind !== 'echo') return;
    const radius=F.echoRadius*C.cell;
    const tint=actor.color || '#82d7df';
    const halo=g.createRadialGradient(p.x,p.y-C.cell*.65,0,p.x,p.y-C.cell*.65,radius);
    halo.addColorStop(0,tint);
    halo.addColorStop(1,'transparent');
    const alpha=g.globalAlpha;
    g.globalAlpha=alpha*Math.min(F.echoAlpha,dark*.3);
    g.fillStyle=halo;
    g.fillRect(p.x-radius,p.y-C.cell*.65-radius,2*radius,2*radius);
    g.globalAlpha=alpha;
  }

  G.atmosphere = { prepare, openSea, rim, echoGlow, get fogDrawMs() { return fogDrawMs; },
    get sheetBytes() { return (dim.width*dim.height+mist.width*mist.height+poolCanvas.width*poolCanvas.height)*4; } };
})();
