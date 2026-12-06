(() => {
  const near=(i,W,N,fn)=>{
    const x=i%W;
    if(x)fn(i-1);
    if(x<W-1)fn(i+1);
    if(i>=W)fn(i-W);
    if(i<N-W)fn(i+W);
  };
  const percentile=(list,p)=>list.sort((a,b)=>a-b)[Math.floor((list.length-1)*p)];
  function terrain(seed, relaxed, {w:W,h:H}) {
    const N=W*H;
    const ground=new Uint8Array(N),obj=new Uint8Array(N), depth=new Uint8Array(N);
    const elevations=[], wet=new Float32Array(N), caves=new Float32Array(N);
    const land=[], mountain=[], caveValues=[];
    for(let i=0;i<N;i++) {
      const x=i%W,y=Math.floor(i/W),edge=Math.max(Math.abs(x/W*2-1),Math.abs(y/H*2-1));
      elevations.push(G.fbm(x/48,y/48,seed,5)-.5*Math.max(0,edge-.65)/.35);
    }
    const sorted=elevations.slice().sort((a,b)=>a-b);
    const [deep,shallow,beach,peak]=[.12,.18,.23,.80].map(q=>sorted[Math.floor(N*q)]);
    for(let i=0;i<N;i++) {
      const x=i%W,y=Math.floor(i/W),e=elevations[i];
      if(x<4||y<4||x>=W-4||y>=H-4||e<deep)continue;
      if(e<shallow)ground[i]=1;
      else if(e<beach)ground[i]=2;
      else if(e>=peak) {
        ground[i]=6; obj[i]=5; mountain.push(i);
        caves[i]=G.fbm(x/10,y/10,seed+4242,3); caveValues.push(caves[i]);
      } else { ground[i]=3; wet[i]=G.fbm(x/40,y/40,seed+777); land.push(wet[i]); }
    }
    const forest=percentile(land,.60), hollow=percentile(caveValues,.92), queue=[];
    for(const i of mountain) near(i,W,N,j=>{if(ground[j]!==6&&!depth[i]){depth[i]=1;queue.push(i);}});
    for(let k=0;k<queue.length;k++) near(queue[k],W,N,j=>{
      if(ground[j]===6&&!depth[j]){depth[j]=depth[queue[k]]+1;queue.push(j);}
    });
    for(const i of mountain)if(depth[i]>=3&&caves[i]>=hollow)obj[i]=0;
    const rng=G.mulberry32(seed+99), veins={};
    const ores=[[6,1,60,4,9],[7,4,30,3,7],[8,8,14,2,5],[9,12,6,1,3]];
    for(const [id,min,rate,lo,hi] of ores) {
      const required=relaxed?Math.max(1,Math.floor(min*.7)):min;
      const candidates=mountain.filter(i=>depth[i]>=required&&obj[i]===5);
      const goal=Math.round(rate*mountain.length/10000);
      veins[id]=0;
      for(let k=0;k<goal&&candidates.length;k++) {
        let i;
        do {
          const n=Math.floor(rng()*candidates.length);
          i=candidates[n];
          const last=candidates.pop();
          if(n<candidates.length)candidates[n]=last;
        } while(obj[i]!==5&&candidates.length);
        if(obj[i]!==5)break;
        const length=lo+Math.floor(rng()*(hi-lo+1));
        const path=[i];
        obj[i]=id;
        while(path.length<length) {
          const next=[];
          near(i,W,N,j=>{if(depth[j]>=required&&obj[j]===5)next.push(j);});
          if(!next.length)break;
          i=next[Math.floor(rng()*next.length)]; obj[i]=id; path.push(i);
        }
        if(path.length>=lo)veins[id]++;
        else for(const cell of path)obj[cell]=5;
      }
    }
    for(let i=0;i<N;i++) {
      if(ground[i]===3&&wet[i]>=forest)ground[i]=4;
      const g=ground[i],x=i%W,y=Math.floor(i/W),r=G.hash2(x,y,seed+5);
      if(g===2&&r<.01)obj[i]=4;
      if(g!==3&&g!==4)continue;
      const tree=g===4?.45:.04, bush=g===4?.03:.02, grass=g===4?.08:.10;
      const adjacent=(x&&obj[i-1]===1)||obj[i-W]===1;
      if(r<tree*(adjacent?.5:1))obj[i]=1;
      else if(r>=tree&&r<tree+bush)obj[i]=2;
      else if(r>=tree+bush&&r<tree+bush+grass)obj[i]=3;
      else if(g===3&&r>=tree+bush+grass&&r<tree+bush+grass+.012)obj[i]=4;
    }
    return {w:W,h:H,ground,obj,depth,veins};
  }
  function findSpawn(world) {
    const {w:W,h:H}=world;
    const inside=(x,y)=>G.inside(x,y,world),index=(x,y)=>G.index(x,y,world);
    const cx=W/2,cy=H/2;
    function valid(x,y) {
      if(!inside(x,y)||world.ground[index(x,y)]!==3)return false;
      for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)
        if(dx*dx+dy*dy<=9&&inside(x+dx,y+dy)&&world.ground[index(x+dx,y+dy)]===6)return false;
      let trees=0;
      for(let dy=-15;dy<=15;dy++)for(let dx=-15;dx<=15;dx++)
        if(dx*dx+dy*dy<=225&&inside(x+dx,y+dy)&&world.obj[index(x+dx,y+dy)]===1)trees++;
      if(trees<10)return false;
      for(let dy=-60;dy<=60;dy++)for(let dx=-60;dx<=60;dx++)
        if(dx*dx+dy*dy<=3600&&inside(x+dx,y+dy)&&world.depth[index(x+dx,y+dy)])return true;
      return false;
    }
    for(let r=0;r<=Math.max(cx,cy);r++)for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++) {
      if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==r||!valid(x,y))continue;
      for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)
        if(dx*dx+dy*dy<=9&&inside(x+dx,y+dy))world.obj[index(x+dx,y+dy)]=0;
      return [x+.5,y+.5];
    }
    return null;
  }
  G.seedFor = value => {
    const raw=value.trim();
    if(!raw)return Math.floor(Math.random()*2**31);
    if(/^[+-]?\d+$/.test(raw))return Number(BigInt.asIntN(32,BigInt(raw)));
    let hash=0;
    for(const ch of raw)hash=Math.imul(hash,31)+ch.codePointAt(0)|0;
    return hash;
  };
  G.makeWorld = seed => {
    for(let tries=0;;tries++) {
      const world=terrain(seed+tries|0,tries>=10,G.REGIONS.main);
      if(world.veins[8]<3||!world.veins[9])continue;
      const spawn=findSpawn(world);
      if(spawn){
        Object.assign(world,{seed:seed+tries|0,spawn},G.regionState(world.w,world.h));
        G.generateMainStructures(world);
        return world;
      }
    }
  };
  G.setObject=(i,id,data)=>{
    const world=G.world;
    world.obj[i]=id;
    if(data)world.objData.set(i,data);
    else world.objData.delete(i);
    G.invalidateRooms?.();G.invalidateFlow?.();
    G.updateLightCell?.(i);
    G.paintMapCell?.(i);
  };
  G.blocked=(x,y,actor)=>{
    if(!G.inside(x,y))return true;
    const i=G.index(x,y),o=G.OBJECTS[G.world.obj[i]];
    return (actor!=='fly'&&!G.GROUNDS[G.world.ground[i]].walk)||!!(o?.solid&&(!o.door||actor!=='player'));
  };
  G.canMove=(x,y,r,actor)=>{
    for(let b=Math.floor(y-r);b<=Math.floor(y+r-1e-8);b++)
      for(let a=Math.floor(x-r);a<=Math.floor(x+r-1e-8);a++)if(G.blocked(a,b,actor))return false;
    return true;
  };
  G.move=(entity,dx,dy,r,actor)=>{
    if(G.canMove(entity.x+dx,entity.y,r,actor))entity.x+=dx;
    if(G.canMove(entity.x,entity.y+dy,r,actor))entity.y+=dy;
  };
  G.occupied=(x,y)=>[G.player,...G.mobs,...G.animals].some(e=>{
    const r=e.radius||G.C.PLAYER_RADIUS;
    return e.x+r>x&&e.x-r<x+1&&e.y+r>y&&e.y-r<y+1;
  });
  G.tickWorld=()=>{
    const {w:W}=G.world;
    for(const [i,state] of G.world.objData) {
      const x=i%W,y=Math.floor(i/W);
      if(state.growAt<=G.worldTime&&!G.occupied(x,y))G.setObject(i,state.growInto??1);
      else if(state.ripeAt<=G.worldTime)G.world.objData.delete(i);
    }
  };
})();
