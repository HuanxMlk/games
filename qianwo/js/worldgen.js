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

  function fillIsland(items,max,seed,camp) {
    const home=items.filter(item=>G.distance(item,camp)<8);
    const region=items.filter(item=>G.distance(item,camp)>=8);
    region.sort((a,b)=>G.hash(a.x,a.y,seed)-G.hash(b.x,b.y,seed));
    return [...home,...region.slice(0,Math.max(0,max-home.length))];
  }
  function draft(seed,legacyTrials) {
    const random = G.random(seed);
    G.trees = [];
    G.rocks = [];
    const camp = D.places.camp;
    T.batch(() => {
      for (let y = 0; y < D.size; y++) for (let x = 0; x < D.size; x++) {
        const height = elevation(x, y, seed);
        const abyss = Math.max(Math.abs(x - D.places.abyss.x), Math.abs(y - D.places.abyss.y));
        const mat = abyss < 13 ? D.materials.ancient : material(height);
        T.setHeight(x, y, height, mat);
        T.setFlag(x, y, 255, false);
        if (abyss <= 1) T.setFlag(x, y, D.flags.ABYSS);
        if (G.distance({x, y}, camp) < 8 || mat === D.materials.ancient) continue;
        if (height >= 1 && height <= 7 && random() < .20 + noise(x * .12, y * .12, seed) * .19) {
          G.trees.push(G.entity('tree', x, y, { scale: .72 + random() * .46, hits: 3 }));
        } else if (height >= 4 && random() < .058) {
          G.rocks.push(G.entity('rock', x, y, { scale: .78 + random() * .42, hits: 5 }));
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
    for(let offset=0;offset<D.generationAttempts;offset++){
      draft((seed+offset*7919)|0,legacyTrials);
      validation=G.worldContent?.verify(legacyTrials);
      if(!validation||validation.ok)break;
    }
    G.seed=seed;
    G.worldValidation=validation;
    G.emit('world',seed);
    return validation;
  }
  G.worldgen = { generate, material };
})();
