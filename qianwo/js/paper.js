(() => {
  'use strict';
  const D = G.data;

  // Edge midpoints on a clockwise square. Each pair keeps filled land to its right.
  const edgeX = [1, 2, 1, 0];
  const edgeY = [0, 1, 2, 1];
  const segments = [
    [], [0, 3], [1, 0], [1, 3], [2, 1], [0, 3, 2, 1], [2, 0], [2, 3],
    [3, 2], [0, 2], [1, 0, 3, 2], [1, 2], [3, 1], [0, 1], [3, 0], []
  ];

  function noise(x, y, scale, salt) {
    x /= scale;
    y /= scale;
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return G.mix(G.mix(G.hash(ix, iy, salt), G.hash(ix + 1, iy, salt), u),
      G.mix(G.hash(ix, iy + 1, salt), G.hash(ix + 1, iy + 1, salt), u), v);
  }

  function smooth(raw, rounds, amplitude, seed) {
    let points = raw;
    for (let round = 0; round < rounds; round++) {
      const next = new Float64Array(points.length * 2);
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length;
        next[2 * i] = .75 * points[i] + .25 * points[j];
        next[2 * i + 1] = .75 * points[i + 1] + .25 * points[j + 1];
        next[2 * i + 2] = .25 * points[i] + .75 * points[j];
        next[2 * i + 3] = .25 * points[i + 1] + .75 * points[j + 1];
      }
      points = next;
    }
    if (!amplitude) return points;
    const cut = new Float64Array(points.length);
    for (let i = 0; i < points.length; i += 2) {
      const a = (i + points.length - 2) % points.length, b = (i + 2) % points.length;
      const dx = points[b] - points[a], dy = points[b + 1] - points[a + 1];
      const drift = (2 * noise(points[i], points[i + 1], D.paper.wavelength, seed) - 1) *
        amplitude / (Math.hypot(dx, dy) || 1);
      cut[i] = points[i] - dy * drift;
      cut[i + 1] = points[i + 1] + dx * drift;
    }
    return cut;
  }

  function compress(points) {
    const kept = [points[0], points[1]];
    for (let i = 2; i < points.length - 2; i += 2) {
      const x = kept[kept.length - 2], y = kept[kept.length - 1];
      const dx = points[i + 2] - x, dy = points[i + 3] - y;
      const area = Math.abs((points[i] - x) * dy - (points[i + 1] - y) * dx);
      if (area > .0015 * Math.hypot(dx, dy)) kept.push(points[i], points[i + 1]);
    }
    kept.push(points[points.length - 2], points[points.length - 1]);
    return kept;
  }

  function trace(sample, x0, y0, x1, y1, { low = false, stone = false, edges = false, highlight = false, inspect = false, complement = false } = {}) {
    const path = new Path2D();
    const line = edges ? new Path2D() : null;
    const upper = highlight ? new Path2D() : null;
    const rings = inspect || edges ? [] : null;
    const w = x1 - x0 + 3, h = y1 - y0 + 3;
    const samples = new Uint8Array(w * h);
    let count = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const inside = sample(x0 + x - 1, y0 + y - 1) ? 1 : 0;
        samples[y * w + x] = inside;
        count += inside;
      }
    }
    if (!count) return { path, line, upper, rings, empty: true };
    if (!inspect && count === (w - 2) * (h - 2)) {
      path.rect(x0 - .5, y0 - .5, w - 2, h - 2);
      return { path, line, upper, rings };
    }

    // Close against one ring of empty samples outside the padded bounds.
    const stride = (w - 1) * 2 + 1;
    const outgoing = new Map();
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const i = y * w + x;
        const mask = samples[i] | samples[i + 1] << 1 | samples[i + w + 1] << 2 | samples[i + w] << 3;
        const pairs = complement && (mask === 5 || mask === 10) ?
          (mask === 5 ? segments[10] : segments[5]) : segments[mask];
        const origin = 2 * (y * stride + x);
        for (let n = 0; n < pairs.length; n += 2) {
          const reverse = complement && (mask === 5 || mask === 10);
          const a = pairs[n + Number(reverse)], b = pairs[n + Number(!reverse)];
          outgoing.set(origin + edgeX[a] + edgeY[a] * stride, origin + edgeX[b] + edgeY[b] * stride);
        }
      }
    }
    for (const first of outgoing.keys()) {
      const raw = [];
      let point = first;
      do {
        raw.push(x0 - 1 + point % stride / 2, y0 - 1 + Math.floor(point / stride) / 2);
        const next = outgoing.get(point);
        outgoing.delete(point);
        point = next;
      } while (point !== first);
      const smoothed = smooth(raw, stone ? 1 : low ? 2 : 3, low || stone ? 0 : D.paper.cut, G.seed);
      const cut = inspect || edges ? smoothed : compress(smoothed);
      path.moveTo(cut[0], cut[1]);
      let drawingEdge = false, drawingUpper = false;
      for (let i = 0; i < cut.length; i += 2) {
        const j = (i + 2) % cut.length;
        const x = cut[i], y = cut[i + 1], nx = cut[j], ny = cut[j + 1];
        path.lineTo(nx, ny);
        if (!edges && !highlight) continue;
        const real = Math.min(x, nx) > x0 - .18 && Math.max(x, nx) < x1 + .18 &&
          Math.min(y, ny) > y0 - .18 && Math.max(y, ny) < y1 + .18;
        if (edges && real) {
          if (!drawingEdge) line.moveTo(x, y);
          line.lineTo(nx, ny);
        }
        drawingEdge = real;
        const lit = highlight && real && nx > x;
        if (lit) {
          if (!drawingUpper) upper.moveTo(x, y);
          upper.lineTo(nx, ny);
        }
        drawingUpper = lit;
      }
      path.closePath();
      rings?.push(inspect ? { raw, cut } : cut);
    }
    return { path, line, upper, rings };
  }

  const textures = new WeakMap();
  let sheet, seed;
  function texture() {
    if (sheet && seed === G.seed) return sheet;
    seed = G.seed;
    sheet = document.createElement('canvas');
    sheet.width = sheet.height = D.paper.textureSize;
    const g = sheet.getContext('2d');
    const random = G.random(seed ^ 9137);
    const image = g.createImageData(sheet.width, sheet.height);
    for (let y = 0; y < sheet.height; y++) {
      for (let x = 0; x < sheet.width; x++) {
        // Periodic mottling avoids a square edge where the texture repeats.
        const a = x / sheet.width * Math.PI * 2, b = y / sheet.height * Math.PI * 2;
        const value = 128 + Math.sin(a * 2 + Math.sin(b)) * 42 + Math.cos(b * 3 + a) * 30 + random() * 20;
        const i = (y * sheet.width + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
        image.data[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
    g.lineWidth = .6;
    for (let i = 0; i < 1400; i++) {
      const x = random() * sheet.width, y = random() * sheet.height;
      g.strokeStyle = i % 2 ? '#38332c78' : '#fffaf080';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 1, y + 1, x + 2 + random() * 5, y + random() * 3);
      g.stroke();
    }
    return sheet;
  }

  function pattern(g) {
    const tile = texture();
    let cached = textures.get(g);
    if (cached?.tile !== tile) {
      const brush = g.createPattern(tile, 'repeat');
      brush.setTransform(new DOMMatrix().scale(D.paper.textureSpan / tile.width));
      cached = { tile, brush };
      textures.set(g, cached);
    }
    return cached.brush;
  }

  function grain(g, path) {
    g.globalAlpha = D.paper.grain;
    g.fillStyle = pattern(g);
    g.fill(path);
    g.globalAlpha = 1;
  }
  function chartTint(hex, factor) {
    const channels = [1,3,5].map(start => parseInt(hex.slice(start,start+2),16));
    const neutral = channels[0]*.22 + channels[1]*.67 + channels[2]*.11;
    return 'rgb('+channels.map(v => Math.round(G.mix(neutral,v,factor))).join(',')+')';
  }

  function* chart(g, sample, { thumbnail = false } = {}) {
    const ocean = new Path2D();
    ocean.rect(-8,-8,D.size+16,D.size+16);
    g.fillStyle = '#748e97';
    g.fill(ocean);
    g.beginPath();
    for (let y = 4; y < D.size; y += 4.8) for (let x = -2; x < D.size; x += 7.5) {
      if (sample(Math.round(x), Math.round(y)) > -1 || G.hash(Math.floor(x),Math.floor(y),80) < .28) continue;
      const f = G.hash(Math.floor(x),Math.floor(y),76);
      g.moveTo(x+f,y);
      g.quadraticCurveTo(x+1.4,y-.22,x+3+f,y);
    }
    g.strokeStyle = '#dce4d85d';
    g.lineWidth = .24;
    g.stroke();
    yield;
    let coast;
    for(let k = 0; k <= D.maxHeight; k++){
      const level = trace((x,y) => sample(x,y) >= k,-4,-4,D.size+3,D.size+3,
        { edges: k % 3 === 0, low: thumbnail });
      if (level.empty) break;
      if (k === 0) coast = level.line;
      g.fillStyle = chartTint(D.palette[k-D.minHeight],.75);
      g.fill(level.path);
      if (level.line && k) {
        g.strokeStyle = '#20375452';
        g.lineWidth = .4;
        g.stroke(level.line);
      }
      yield;
    }
    if (coast) {
      g.strokeStyle = '#fff5dc';
      g.lineWidth = .61;
      g.stroke(coast);
    }
    grain(g,ocean);
    if (!thumbnail) {
      const x = D.size-13,y = D.size-13;
      g.beginPath();
      g.arc(x,y,6.1,0,Math.PI*2);
      g.moveTo(x,y-8);g.lineTo(x+1.7,y);g.lineTo(x,y+8);g.lineTo(x-1.7,y);g.closePath();
      g.moveTo(x-8,y);g.lineTo(x+8,y);
      g.moveTo(x-1.3,y-8.8);g.lineTo(x-.8,y-11);g.lineTo(x+.7,y-9);g.lineTo(x+1.1,y-11.2);
      g.lineWidth = .32;
      g.strokeStyle = '#f7edc9dc';
      g.stroke();
    }
  }

  function tornEdge() {
    const edge = new Path2D();
    const size = D.size, n = Math.ceil(size / 1.9);
    for(let side=0;side<4;side++)for(let i=0;i<=n;i++){
      const t=i/n*size;
      const jitter = i===0||i===n ? 0 : G.hash(side,i,117)*.83;
      const x=[t,size-jitter,size-t,jitter][side],y=[jitter,t,size-jitter,size-t][side];
      if(!side&&!i)edge.moveTo(x,y);
      else edge.lineTo(x,y);
    }
    edge.closePath();
    return edge;
  }

  G.paper = { trace, texture, grain, noise, chart, tornEdge };
})();
