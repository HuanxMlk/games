(() => {
  const g=G.groundId,o=G.objectId;
  G.islandTerrain=(seed,def,theme)=>{
    const {w,h}=def,n=w*h,ground=new Uint8Array(n),obj=new Uint8Array(n);
    const values=Array.from({length:n},(_,i)=>{
      const x=i%w,y=i/w|0,d=Math.hypot((x+.5-w*.51)/(w*.51),(y+.5-h*.53)/(h*.51));
      return G.fbm(x/(w*.19),y/(h*.19),seed,5)-d*.61;
    });
    const sorted=values.slice().sort((a,b)=>a-b);
    const [deep,shallow,beach,mountain]=theme.levels.map(q=>sorted[Math.floor(n*q)]);
    for(let i=0;i<n;i++){
      const x=i%w,y=i/w|0,v=values[i],wet=G.hash2(x,y,seed+191);
      if(x<4||y<4||x>=w-4||y>=h-4||v<deep)continue;
      ground[i]=v<shallow?theme.water??g.water:v<beach?g.sand:v>mountain?theme.rock??g.rock_floor:theme.land[+(G.fbm(x/27,y/27,seed+77)>.5)];
      if(v>mountain)obj[i]=wet<.02?o.gold_ore:wet<.04?o.iron_ore:wet<.08?o.coal_ore:o.stone;
      else obj[i]=theme.vegetation(ground[i],wet);
    }
    return {w,h,seed,ground,obj,...G.regionState(w,h),structures:{}};
  };
  const reef={levels:[.14,.28,.40,.92],land:[g.coral_sand,g.grass],
    vegetation:(type,r)=>type===g.water?r<.10?o.coral:0:
      type===g.grass?r<.12?o.palm:r<.16?o.bush:r<.26?o.tallgrass:0:
      type===g.coral_sand?r<.08?o.palm:r<.12?o.shell_pile:r<.15?o.tallgrass:0:
      r<.03?o.shell_pile:r<.05?o.driftwood:0};
  function stamp(w,x,y,r,ground){
    for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++)
      if(G.inside(a,b,w)&&Math.hypot(a-x,b-y)<=r){
        const i=G.index(a,b,w);w.ground[i]=ground;w.obj[i]=0;
      }
  }
  G.islandTrail=(w,a,b,bridge=g.wood_floor)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
    let x=Math.floor(a[0]),y=Math.floor(a[1]);
    function clear(x,y){
      if(!G.inside(x,y,w))return;
      const i=G.index(x,y,w),ground=G.GROUNDS[w.ground[i]],obj=G.OBJECTS[w.obj[i]];
      if(ground.walk&&!obj?.solid||obj?.hardness===0)return;
      if(!ground.walk)w.ground[i]=bridge;
      w.obj[i]=0;
    }
    for(let k=0;k<=steps;k++){
      const nx=Math.floor(a[0]+dx*k/steps),ny=Math.floor(a[1]+dy*k/steps);
      if(nx!==x&&ny!==y)clear(x,ny);
      clear(nx,ny);x=nx;y=ny;
    }
  };
  G.makeArena=(w,x,y,r,ground,boundary,theme)=>{
    stamp(w,x,y,r,ground);
    const gates=[];
    const set=(a,b,id)=>{w.obj[G.index(a,b,w)]=id;};
    for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++){
      if(Math.abs(Math.hypot(a-x,b-y)-r)>.47)continue;
      if(Math.abs(a-x)<=1)gates.push(G.index(a,b,w));
      else set(a,b,boundary);
    }
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3+.25;
      set(x+Math.round(Math.cos(a)*(r-2)),y+Math.round(Math.sin(a)*(r-2)),o.brazier);
    }
    w.structures.arena=[x+.5,y+.5];w.arena={key:theme,x:x+.5,y:y+.5,r,gates};
  };
  G.regionGenerators.reef=(seed,def)=>{
    const w=G.islandTerrain(seed,def,reef),x=w.w/2|0;
    let y=8;
    while(y<w.h*.45&&w.ground[G.index(x,y,w)]<g.sand)y++;
    const dock=y, campX=G.clamp(x+(G.hash2(3,4,seed)>.5?18:-18),14,w.w-14),campY=dock+11;
    const arenaX=x+12,arenaY=Math.max(75,campY+24);
    for(let dy=-2;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const i=G.index(x+dx,dock+dy,w);w.ground[i]=g.wood_floor;w.obj[i]=0;
    }
    const boat=G.index(x,dock-3,w);w.ground[boat]=g.water;w.obj[boat]=0;
    w.dock={boat:[x+.5,dock-2.5],land:[x+.5,dock+.5]};
    w.spawn=w.dock.land;w.structures.dock=w.spawn;
    stamp(w,campX,campY,5,g.coral_sand);
    w.obj[G.index(campX+2,campY-1,w)]=o.npc_tent;
    w.obj[G.index(campX+2,campY+1,w)]=o.campfire_cold;
    w.structures.lin=[campX+.5,campY+.5];
    G.makeArena(w,arenaX,arenaY,8,g.coral_sand,o.coral,'coral_king');
    G.islandTrail(w,w.dock.land,w.structures.lin);
    G.islandTrail(w,w.structures.lin,[arenaX+.5,arenaY-7.5]);
    const vault=[Math.max(12,x-23),Math.min(w.h-15,campY+25)];
    stamp(w,...vault,2,g.rock_floor);
    const i=G.index(...vault,w);w.obj[i]=o.ruin_chest;w.objData.set(i,{loot:'reefLoot'});
    return w;
  };
})();
