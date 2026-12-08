(() => {
  'use strict';
  const T = G.terrain;
  const C = G.camera;
  const tide = G.tide;
  let cached;
  let lastVersion;
  let levelBefore;
  let crest = false;
  const dim = document.createElement('canvas');
  const shade = dim.getContext('2d');

  function getPaths(level) {
    const first = C.world(0, 0, level);
    const last = C.world(C.w, C.h, level);
    const box = [Math.floor(first.x) - 5, Math.floor(first.y) - 5,
      Math.ceil(last.x) + 5, Math.ceil(last.y) + 5];
    const key = [G.seed, G.settings.quality, ...box].join(',');
    if (cached?.key === key && lastVersion === tide.floodVersion && Math.abs(cached.level - level) < .01) return cached;
    const levels = new Set([level]);
    if (tide.zoneLevel!==undefined) levels.add(tide.zoneLevel);
    for (const i of tide.surgeCells.keys()) levels.add(tide.cellLevel(i,level));
    const surfaces=[];
    for(const height of [...levels].sort((a,b)=>a-b)){
      const low=C.world(0,0,height);
      const high=C.world(C.w,C.h,height);
      const line=new Path2D();
      const ocean=G.paper.trace((x,y)=>{
        if(!T.inside(x,y))return height===level&&level>G.data.minHeight;
        const i=T.index(x,y);
        if(Math.abs(tide.cellLevel(i,level)-height)>.001)return false;
        const depth=height-T.h[i];
        return Boolean(tide.connected[i])&&depth>0;
      },Math.floor(low.x)-5,Math.floor(low.y)-5,Math.ceil(high.x)+5,Math.ceil(high.y)+5,
      {low:G.settings.quality==='low',edges:true,complement:true});
      line.addPath(ocean.line);
      surfaces.push({height,ocean:ocean.path,line});
    }
    const pools = new Map();
    for (const group of tide.groups) for (const i of group.cells) {
      const height = tide.pools[i];
      if (!Number.isFinite(height)) continue;
      const { x, y } = T.cell(i);
      if (x < box[0] || y < box[1] - 8 || x > box[2] || y > box[3] + 8) continue;
      if (!pools.has(height)) pools.set(height, new Set());
      pools.get(height).add(i);
    }
    for (const [height, cells] of pools) {
      const a = C.world(0, 0, height), b = C.world(C.w, C.h, height);
      pools.set(height, G.paper.trace((x, y) => T.inside(x, y) && cells.has(T.index(x, y)),
        Math.floor(a.x) - 5, Math.floor(a.y) - 5, Math.ceil(b.x) + 5, Math.ceil(b.y) + 5,
        { low: G.settings.quality === 'low', edges: true }));
    }
    lastVersion = tide.floodVersion;
    cached = { key, surfaces, level, pools };
    return cached;
  }

  G.on('world', () => { cached = null; levelBefore = undefined; });
  G.on('drawFog', g => {
    const level = tide.level;
    if (levelBefore !== level) crest = level > levelBefore;
    levelBefore = level;
    const { surfaces, pools } = getPaths(level);
    const highQuality=G.settings.quality!=='low';
    const special=G.specialNights.active;
    const tint=G.data.nights[special]?.color||(tide.darkness?'164,155,217':'150,140,205');
    for(const {height,ocean,line} of surfaces){
      const origin=C.screen(0,0,height);
      g.save();
      g.translate(origin.x,origin.y);
      g.scale(C.cell,C.cell);
      g.fillStyle=`rgba(${tint},.62)`;
      g.fill(ocean);
      if(highQuality&&height===level){
        g.save();
        g.clip(ocean);
        for(let i=0;i<40;i++){
          const px=C.x+((G.hash(i,17,1)*1.35+G.clock*(.001+i%9*.0003))%1.35-.675)*C.w/C.cell;
          const py=C.y+level*G.data.lift+(G.hash(i,27,3)-.5)*C.h/C.cell;
          G.render.ellipse(g,px,py,1+G.hash(i,1,4)*5,.06+G.hash(i,3,3)*.38,'#e3dafa2e');
        }
        g.restore();
      }
      if(special==='firefly'&&height===level){
        const [min,max]=G.data.nights.firefly.lights;
        const count=min+Math.floor(G.hash(G.tide.day,3,G.seed)*(max-min+1));
        g.save();
        g.clip(ocean);
        for(let i=0;i<count;i++){
          const a=G.hash(i,41,G.seed);
          const b=G.hash(i,57,G.seed);
          const x=C.x+((a+G.clock*(.004+b*.004))%1-.5)*C.w/C.cell;
          const y=C.y+level*G.data.lift+(b-.5)*C.h/C.cell+Math.sin(G.clock*2+i)*.25;
          const size=.06+a*.077;
          if(highQuality)G.render.ellipse(g,x,y,size*2.1,size*2.1,'#d3b1ff29');
          G.render.ellipse(g,x,y,size,size,'#e3c5ffcf');
        }
        g.restore();
      }
      if(crest&&highQuality){
        g.strokeStyle=`rgba(233,224,251,${.1+Math.sin(G.clock*2)*.03})`;
        g.lineWidth=(3.5+2*Math.sin(G.clock*2))/C.cell;
        g.stroke(line);
      }
      g.strokeStyle=`rgba(232,223,251,${.65+Math.sin(G.clock*1.7)*.12})`;
      g.lineWidth=1.4/C.cell;
      g.stroke(line);
      g.restore();
    }
    for (const [height, pool] of pools) {
      g.save();
      const origin=C.screen(0,0,height);
      g.translate(origin.x,origin.y);
      g.scale(C.cell,C.cell);
      g.fillStyle = special==='hunt'?`rgba(${tint},.70)`:'rgba(120,108,190,.70)';
      g.fill(pool.path);
      g.strokeStyle = `rgba(205,201,248,${.24 + Math.sin(G.clock * 2 + height) * .1})`;
      g.lineWidth = 1 / C.cell;
      g.stroke(pool.line);
      g.restore();
    }
  });

  G.on('drawLight', g => {
    const alpha = tide.darkness;
    if (alpha) {
      const w = Math.ceil(C.w / 4);
      const h = Math.ceil(C.h / 4);
      if (dim.width !== w || dim.height !== h) { dim.width = w; dim.height = h; }
      shade.globalCompositeOperation = 'source-over';
      shade.clearRect(0, 0, w, h);
      shade.fillStyle = `rgba(22,18,58,${alpha})`;
      shade.fillRect(0, 0, w, h);
      shade.globalCompositeOperation = 'destination-out';
      const lights = [...(G.lights?.() || []), { ...(G.home || G.data.places.camp), radius: 3, hidden: G.home && tide.wet(G.home.x, G.home.y) },
        { ...G.player, radius: 2.5 }];
      for (const light of lights) {
        if (light.hidden || !light.radius) continue;
        const position = C.screen(light.x, light.y, light.h);
        const x = position.x / 4;
        const y = (position.y - 4) / 4;
        const r = light.radius * C.cell / 4;
        if (x < -r || x > w+r || y < -r || y > h+r) continue;
        const gradient = shade.createRadialGradient(x, y, 0, x, y, r);
        gradient.addColorStop(0, '#000');
        gradient.addColorStop(.4, '#000c');
        gradient.addColorStop(1, '#0000');
        shade.fillStyle = gradient;
        shade.fillRect(x-r, y-r, r*2, r*2);
      }
      g.drawImage(dim, 0, 0, C.w, C.h);
    }
    if (G.player.wetFor > .05) {
      const distance = Math.max(C.w, C.h) * .55;
      const fade = g.createRadialGradient(C.w/2, C.h/2, distance * .44, C.w/2, C.h/2, distance);
      fade.addColorStop(0, '#9c62cc00');
      fade.addColorStop(1, '#9c62cc87');
      g.fillStyle = fade;
      g.fillRect(0, 0, C.w, C.h);
    }
  });
})();
