(() => {
  'use strict';
  const T=G.terrain;
  const tide=G.tide;
  const C=G.camera;
  let until=0;
  let version=-1;
  let height;
  let previous=[];
  const flood=new Uint8Array(T.count);
  const visited=new Int32Array(T.count);
  const work=new Int32Array(600);
  let mark=0;
  let leaks=[];
  let count=0;
  let cachedLine;

  function inspectPocket(seed, plug) {
    if (seed === plug || visited[seed] === mark) return;
    let tail=1;
    let built=false;
    let escaped=false;
    work[0]=seed;
    visited[seed]=mark;
    for (let read=0;read<tail;read++) {
      const i=work[read];
      if (i<T.size || i>=T.count-T.size || i%T.size===0 || i%T.size===T.size-1 ||
        T.flags[i]&G.data.flags.ABYSS) { escaped=true; break; }
      const step=j=>{
        if (visited[j]===mark || j===plug || !flood[j]) return;
        if (tail>=work.length) { escaped=true; return; }
        visited[j]=mark;
        work[tail++]=j;
      };
      T.each4(i,j=>{
        if (T.flags[j]&G.data.flags.BUILT) built=true;
        step(j);
      });
      if (escaped) break;
    }
    return !escaped && built && tail>=3 ? tail : 0;
  }

  function calculate(level = tide.prediction().high) {
    tide.ensureSpill();
    if (version===tide.revision && height===level) return {flood,leaks,count};
    version=tide.revision;
    height=level;
    count=0;
    for (let i=0;i<T.count;i++) {
      flood[i]=Number(tide.spill[i]<level && T.h[i]<level);
      count+=flood[i];
    }
    leaks=[];
    for (let i=T.size+1;i<T.count-T.size-1;i++) {
      if (!flood[i] || i%T.size===0 || i%T.size===T.size-1 || T.h[i]<level-2) continue;
      const east=i+1, west=i-1, north=i-T.size, south=i+T.size;
      const horizontal=!flood[east]&&!flood[west]&&flood[north]&&flood[south];
      const vertical=!flood[north]&&!flood[south]&&flood[east]&&flood[west];
      if (!horizontal&&!vertical) continue;
      const rim=horizontal?[east,west]:[north,south];
      if (!rim.some(j=>T.flags[j]&G.data.flags.BUILT)) continue;
      const channel=horizontal?[north,south]:[east,west];
      let pocket=0;
      for (const seed of channel) { mark++; pocket=Math.max(pocket,inspectPocket(seed,i)||0); }
      if (pocket) leaks.push({...T.cell(i),index:i,pocket});
    }
    if (G.mode==='terraform' && previous.length>leaks.length) G.audio.effect('sealed');
    if (leaks.length && visible()) G.hints.show('leak',leaks[0]);
    previous=leaks;
    return {flood,leaks,count};
  }
  function visible() { return G.mode==='terraform' || G.clock<until; }
  function show() { until=G.clock+4; calculate(); }
  G.preview={calculate,visible,show};
  G.on('forecast',show);
  G.on('dusk',show);
  G.on('world',()=>{until=0;version=-1;previous=[];cachedLine=null;});
  G.on('step',()=>{
    if(tide.waitUntil===null||G.clock%1>.035)return;
    if(calculate().leaks.some(item=>tide.wet(item.x,item.y)))tide.stopWait(G.data.text.leak);
  });
  G.on('drawWorld',g=>{
    if (!visible()) return;
    const {flood,leaks}=calculate();
    const b=C.bounds(1);
    const size=C.cell;
    const level=tide.prediction().high;
    const key=[b.x0,b.y0,b.x1,b.y1,version,level,tide.floodVersion,G.settings.quality].join(',');
    if(cachedLine?.key!==key){
      const x0=b.x0-5,y0=b.y0-5,x1=b.x1+5,y1=b.y1+5;
      const low=G.settings.quality==='low';
      const flooded=(x,y)=>!T.inside(x,y)||Boolean(flood[T.index(x,y)]);
      const line=G.paper.trace(flooded,x0,y0,x1,y1,{low,edges:true,complement:true}).line;
      const shadows=[];
      const heights=new Set();
      const exposed=(x,y)=>T.inside(x,y)&&flooded(x,y)&&!tide.wet(x,y);
      for(let y=b.y0;y<=b.y1;y++)for(let x=b.x0;x<=b.x1;x++)if(exposed(x,y))heights.add(T.height(x,y));
      for(const h of [...heights].sort((a,b)=>a-b)){
        const shape=G.paper.trace((x,y)=>exposed(x,y)&&T.height(x,y)===h,x0,y0,x1,y1,{low});
        shadows.push({h,path:shape.path});
      }
      cachedLine={key,line,shadows};
    }
    for(const {h,path} of cachedLine.shadows){
      const p=C.screen(0,0,h);
      g.save();
      g.translate(p.x,p.y);
      g.scale(size,size);
      g.fillStyle='#aa91d541';
      g.fill(path);
      g.clip(path);
      const hatching=new Path2D();
      const worldWidth=b.x1-b.x0+b.y1-b.y0;
      for(let x=b.x0-1;x<=b.x1+worldWidth*.5;x+=.45){
        hatching.moveTo(x,b.y0-1);
        hatching.lineTo(x-(b.y1-b.y0+2)*.5,b.y1+1);
      }
      g.lineWidth=.04;
      g.strokeStyle='#a687d858';
      g.stroke(hatching);
      g.restore();
    }
    const origin=C.screen(0,0,level);
    g.save();
    g.translate(origin.x,origin.y);
    g.scale(size,size);
    g.setLineDash([5/size,4/size]);
    g.lineWidth=1.3/size;
    g.strokeStyle='#dfc4fae6';
    g.stroke(cachedLine.line);
    g.restore();
    for (const item of G.interactables()) {
      if (!T.inside(item.x,item.y) || !flood[T.index(item.x,item.y)] || item.hidden) continue;
      const p=C.screen(item.x,item.y,item.h);
      if (p.x<0||p.y<0||p.x>C.w||p.y>C.h) continue;
      g.strokeStyle='#e4c8ff';
      g.lineWidth=1.4;
      g.beginPath();
      g.moveTo(p.x+4,p.y-14);
      g.bezierCurveTo(p.x+7,p.y-18,p.x+10,p.y-10,p.x+13,p.y-14);
      g.stroke();
    }
    const jump=Math.sin(G.clock*8)*3;
    for (const item of leaks) {
      const p=C.screen(item.x,item.y);
      const y=p.y-14+jump;
      G.render.polygon(g,'#e8604c',[[p.x-6,y],[p.x+6,y],[p.x,y+9]]);
      G.render.ellipse(g,p.x,y-2,3,4,'#ff8d73');
      if (tide.waitUntil!==null && tide.wet(item.x,item.y)) tide.stopWait(G.data.text.leak);
    }
  });
  G.on('dawn',()=>{
    if (tide.groups.length) G.hints.show('pools',T.cell(tide.groups[0].deepest));
  });
})();
