(() => {
  'use strict';
  const D = G.data;
  const T = G.terrain;
  function noise(x, y, seed) {
    const a = Math.floor(x);
    const b = Math.floor(y);
    const u = x - a;
    const v = y - b;
    const sx = u * u * (3 - 2 * u);
    const sy = v * v * (3 - 2 * v);
    return G.mix(
      G.mix(G.hash(a, b, seed), G.hash(a + 1, b, seed), sx),
      G.mix(G.hash(a, b + 1, seed), G.hash(a + 1, b + 1, seed), sx), sy
    );
  }
  function fbm(x, y, seed) {
    let sum = 0;
    let amplitude = .5;
    for (let octave = 0; octave < 5; octave++) {
      sum += amplitude * noise(x, y, seed + octave * 17);
      amplitude /= 2;
      x *= 2;
      y *= 2;
    }
    return sum;
  }
  function material(height) {
    return height <= 0 ? D.materials.sand : height < 7 ? D.materials.earth : D.materials.rock;
  }
  function elevation(x, y, seed) {
    if (x < 8 || y < 8 || x >= D.size - 8 || y >= D.size - 8) return D.minHeight;
    const n = fbm(x * .033, y * .033, seed);
    const radius = ((x - 80) / 67) ** 2 + ((y - 81) / 68) ** 2;
    let height = Math.round((n * 1.25 - radius * 1.15 + .35) * 9.5 - 2.2);
    const peak = G.distance({x, y}, D.places.peak);
    height = Math.max(height, Math.round(12 - peak / 4.8 + (n - .5) * 2));
    if (height < -1) {
      const shelf = Math.sqrt(radius) * 11 + n * 3;
      height = Math.max(height, Math.round(5 - shelf));
    }
    const abyss = G.distance({x, y}, D.places.abyss);
    if (abyss <= 16) height = Math.round(Math.min(6, -9 + abyss * 1.35));
    const dx = x - D.places.camp.x;
    const dy = y - D.places.camp.y;
    if (Math.abs(dx) <= 5 && dy >= -5 && dy <= 4 && (Math.abs(dx) < 5 || dy > -5 && dy < 4)) return 3;
    if (Math.abs(dx) <= 4 && dy > 4 && dy <= 11) {
      return Math.abs(dx) === 4 ? 2 : 1;
    }
    if (Math.abs(dx) <= 5 && dy > 11 && dy <= 13) return 0;
    if (Math.abs(dx + 6) <= 5 && Math.abs(dy + 10) <= 3 && (Math.abs(dx + 6) < 5 || Math.abs(dy + 10) < 3)) return 5;
    if (Math.abs(dx) <= 2 && dy >= -8 && dy < -5) return 4;
    return G.clamp(height, D.minHeight, D.maxHeight);
  }

  function northProtection() {
    const band = D.coast;
    const edge = [
      D.places.northEntry, D.world.gates.north, ...D.world.bells, D.world.rewards.north,
      ...D.world.driftingWrecks, ...D.world.memories, ...D.world.ancient,
      ...D.world.trials.flatMap(site => [site, site.near, ...(site.bells || [])])
    ].filter(point => point.y < band.strip + band.guard + band.blend);
    return Array.from({ length: band.strip }, (_, y) =>
      Array.from({ length: D.size }, (_, x) => {
        const distance = Math.min(...edge.map(point => Math.hypot(x - point.x, y - point.y)));
        return G.clamp((distance - band.guard) / band.blend, 0, 1);
      }));
  }

  function northShelf(seed) {
    const band = D.coast;
    // Three noise bands of unrelated wavelength give bays and headlands of uneven size.
    return Array.from({ length: D.size }, (_, x) =>
      band.midpoint + (noise(x / band.wavelength, .8, seed ^ 4421) - .5) * band.variation * 2 +
      (noise(x / band.detail, .43, seed ^ 7121) - .5) * band.irregularity * 2 +
      (noise(x / band.ripple, .27, seed ^ 3301) - .5) * band.irregularity);
  }

  function trimCoast(height, x, y, shelf, protection, seed) {
    const band = D.coast;
    if (!protection[y]) return height;
    // Below the shoreline the shelf drops away quickly so the world edge never cuts a terrace.
    // The jitter keeps successive contours from repeating the shoreline shape.
    const rise = y - shelf[x];
    const cap = rise * (rise < 0 ? band.seaSlope : band.slope) + (noise(x * band.jitterScale, y * band.jitterScale, seed ^ 911) - .5) * band.jitter * 2;
    const fade = G.clamp((band.strip - y) / band.fade, 0, 1);
    const weight = protection[y][x] * fade * fade * (3 - 2 * fade);
    return G.clamp(Math.round(G.mix(height, Math.min(height, cap), weight)), D.minHeight, D.maxHeight);
  }

  // The seabed slopes into the open ocean instead of ending in a cliff at the world boundary.
  function sinkRim(height, x, y, seed) {
    if (height >= 0) return height;
    const rim = D.coast.rim;
    const edge = Math.min(x, y, D.size - 1 - x, D.size - 1 - y);
    const wobble = (noise(x * rim.scale, y * rim.scale, seed ^ 5077) * .6 +
      noise(x * rim.scale * 2.7, y * rim.scale * 2.7, seed ^ 5381) * .4) * rim.wobble;
    const cap = D.minHeight + (edge - rim.start - wobble) * rim.slope + (noise(x * .21, y * .21, seed ^ 6029) - .5) * rim.jitter * 2;
    return G.clamp(Math.min(height, Math.round(cap)), D.minHeight, -1);
  }

  function roundCamp(height, x, y) {
    const dx = x - D.places.camp.x;
    const dy = y - D.places.camp.y;
    if (dx < -11 || dx > 5 || dy < -13 || dy > 4) return height;
    const match = ([a, b]) => a === dx && b === dy;
    if (D.campEdge.terrace.some(match)) return Math.min(2, height);
    if (D.campEdge.shelf.some(match)) return Math.min(4, height);
    return height;
  }

  function fillIsland(items,max,seed,camp) {
    const home=items.filter(item=>G.distance(item,camp)<8);
    const region=items.filter(item=>G.distance(item,camp)>=8);
    region.sort((a,b)=>G.hash(a.x,a.y,seed)-G.hash(b.x,b.y,seed));
    return [...home,...region.slice(0,Math.max(0,max-home.length))];
  }
  function draft(seed, legacyTrials, protection) {
    const random = G.random(seed);
    G.trees = [];
    G.rocks = [];
    const camp = D.places.camp;
    const shelf = protection && northShelf(seed);
    T.batch(() => {
      for (let y = 0; y < D.size; y++) for (let x = 0; x < D.size; x++) {
        const original = elevation(x, y, seed);
        const height = shelf ? sinkRim(roundCamp(trimCoast(original, x, y, shelf, protection, seed), x, y), x, y, seed) : original;
        const abyss = Math.max(Math.abs(x - D.places.abyss.x), Math.abs(y - D.places.abyss.y));
        const mat = abyss < 13 ? D.materials.ancient : material(height);
        T.setHeight(x, y, height, mat);
        T.setFlag(x, y, 255, false);
        if (abyss <= 1) T.setFlag(x, y, D.flags.ABYSS);
        if (G.distance({x, y}, camp) < 8 || mat === D.materials.ancient) continue;
        // Preserve the seeded resource sequence outside the strip.
        if (original >= 1 && original <= 7 && random() < .20 + noise(x * .12, y * .12, seed) * .19) {
          const scale = .72 + random() * .46;
          if (height >= 1) G.trees.push(G.entity('tree', x, y, { scale, hits: 3 }));
        } else if (original >= 4 && random() < .058) {
          const scale = .78 + random() * .42;
          if (height >= 4) G.rocks.push(G.entity('rock', x, y, { scale, hits: 5 }));
        }
      }
    });
    for (const [dx, dy] of [[-3, -2], [-4, 0], [-3, 2], [3, -3], [4, 0], [3, 3]]) {
      G.trees.push(G.entity('tree', camp.x + dx, camp.y + dy, { scale: .86 + random() * .2, hits: 3 }));
    }
    for (const [dx, dy] of [[0, -4], [-2, 3]]) {
      G.rocks.push(G.entity('rock', camp.x + dx, camp.y + dy, { scale: 1, hits: 5 }));
    }
    if(G.worldContent){
      const excluded=T.batch(()=>G.worldContent.stampTerrain(legacyTrials));
      G.trees=G.trees.filter(item=>!excluded.has(T.index(item.x,item.y)));
      G.rocks=G.rocks.filter(item=>!excluded.has(T.index(item.x,item.y)));
      G.trees=fillIsland(G.trees,D.resources.trees,seed+151,camp);
      G.rocks=fillIsland(G.rocks,D.resources.rocks,seed+321,camp);
    }
    G.resourceIndex = G.spatial([...G.trees, ...G.rocks]);
  }
  function generate(seed = D.initialSeed, {legacyTrials=false}={}) {
    let validation;
    let candidate = seed;
    for (let offset = 0; offset < D.generationAttempts; offset++) {
      candidate = (seed + offset * 7919) | 0;
      draft(candidate, legacyTrials);
      validation = G.worldContent?.verify(legacyTrials);
      if (!validation || validation.ok) break;
    }
    if (!legacyTrials) {
      // Keep the original seeded landscape and its validation retry before trimming the edge.
      draft(candidate, false, northProtection());
      if (validation) {
        const shore = G.worldContent.verify(false);
        validation = { ...validation, routes: shore.routes, coastRatio: shore.ratio,
          ok: validation.ok && Object.values(shore.routes).every(Boolean) };
      }
    }
    G.seed=seed;
    G.worldValidation=validation;
    G.emit('world',seed);
    return validation;
  }
  G.worldgen = { generate, material };
})();
