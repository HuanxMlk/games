(() => {
  const g=G.groundId,o=G.objectId;
  function tunnel(w,a,b,radius=1){
    const {w:width,h}=w,dx=b[0]-a[0],dy=b[1]-a[1],steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
    for(let j=0;j<=steps;j++){
      const x=Math.floor(a[0]+dx*j/steps),y=Math.floor(a[1]+dy*j/steps);
      for(let b=y-radius;b<=y+radius;b++)for(let a=x-radius;a<=x+radius;a++){
        if(a<2||b<2||a>=width-2||b>=h-2)continue;
        const i=G.index(a,b,w);w.ground[i]=g.cave_floor;w.obj[i]=0;
      }
    }
  }
  G.cavePoint=(x,y,up=false)=>{
    const v=up?4/3:.75,def=G.REGIONS[up?'main':'cavern'];
    return [G.clamp(Math.round(x*v),3,def.w-4)+.5,G.clamp(Math.round(y*v),3,def.h-4)+.5];
  };
  G.regionGenerators.cavern=(seed,{w,h})=>{
    const n=w*h,ground=new Uint8Array(n).fill(g.cave_floor),obj=new Uint8Array(n).fill(o.stone);
    const origin=G.regions.main.structures?.shaft??G.regions.main.spawn;
    const spawn=G.cavePoint(...origin);
    const world={w,h,seed,spawn,ground,obj,...G.regionState(w,h),structures:{shaft:spawn}};
    const coords=i=>[i%w,i/w|0],noise=Array.from({length:n},(_,i)=>{
      const [x,y]=coords(i);return G.fbm(x/14,y/14,seed,4);
    });
    const threshold=noise.slice().sort((a,b)=>b-a)[Math.floor(n*.38)];
    const rng=G.mulberry32(seed);
    for(let i=0;i<n;i++){
      const [x,y]=coords(i),distance=Math.hypot(x-spawn[0],y-spawn[1]),r=rng();
      if(x<2||y<2||x>=w-2||y>=h-2)continue;
      if(noise[i]>=threshold){
        obj[i]=0;
        const wet=G.fbm(x/9,y/9,seed+9,3);
        if(wet>.72&&distance>60)ground[i]=g.lava;
        else if(wet>.66)ground[i]=g.water;
        else if(G.fbm(x/22,y/22,seed+33,3)>.555){
          ground[i]=g.moss;
          obj[i]=r<.002?o.shell_egg:r<.012?o.crystal_cluster:r<.112?o.cave_mushroom:0;
        }else if(r<.003)obj[i]=o.urn;
        else if(r<.023)obj[i]=o.old_root;
        else if(r<.053)obj[i]=o.stalagmite;
      }else obj[i]=r<.023?o.coal_ore:r<.042?o.iron_ore:r<.063?o.amber_rock:
        r<.075&&distance>30?o.gold_ore:r<.087&&distance>40?o.crystal_ore:r<.11&&distance>50?o.silver_ore:o.stone;
    }
    for(let j=0;j<12;j++){
      let x=15+rng()*(w-30),y=15+rng()*(h-30),angle=rng()*Math.PI*2,length=60+Math.floor(rng()*61);
      for(let k=0;k<length;k++){
        const a=x,b=y;angle+=(rng()-.5)*.8;
        x=G.clamp(x+Math.cos(angle)*1.3,3,w-4);y=G.clamp(y+Math.sin(angle)*1.3,3,h-4);
        tunnel(world,[a,b],[x,y]);
      }
    }
    const dx=spawn[0]<w/2?1:-1,dy=spawn[1]<h/2?1:-1;
    const cx=Math.floor(spawn[0]+dx*38),cy=Math.floor(spawn[1]+dy*8);
    const bx=dx>0?w-26:26,by=dy>0?h-30:30;
    tunnel(world,spawn,[cx-dx*6,cy]);tunnel(world,[cx+dx*6,cy],[bx,by-11]);
    for(let y=cy-4;y<=cy+4;y++)for(let x=cx-4;x<=cx+4;x++){
      const i=G.index(x,y,world);ground[i]=g.cave_floor;
      obj[i]=x===cx-4||x===cx+4||y===cy-4||y===cy+4?o.stone:0;
    }
    const blocked=[];
    for(let y=cy-1;y<=cy+1;y++)for(const side of [-1,1]){
      const i=G.index(cx+side*4,y,world);obj[i]=side===-dx?o.rubble:o.stone;
      if(side===-dx)blocked.push(i);
    }
    for(const [id,x,y] of [[o.npc_tent,cx+1,cy-2],[o.anvil,cx+1,cy+1],[o.campfire_cold,cx-1,cy+2],[o.torch,cx-2,cy-2]]){
      obj[G.index(x,y,world)]=id;
    }
    world.structures.yue=[cx+.5,cy+.5];world.rubble=blocked;
    G.makeArena(world,bx,by,12,g.cave_floor,o.stone,'worm_king');
    for(let j=0;j<3;j++){
      const x=Math.floor((spawn[0]+cx+bx)/3+(j-1)*14),y=Math.floor((spawn[1]+cy+by)/3)+(j-1)*11;
      if(Math.hypot(x-cx,y-cy)<11||Math.hypot(x-bx,y-by)<14)continue;
      tunnel(world,[x,y],[x,y],2);obj[G.index(x,y,world)]=o.campfire_cold;
      const c=G.index(x+1,y,world);obj[c]=o.chest;
      world.objData.set(c,{items:G.structureLoot('campLoot',18,seed+j)});
    }
    return world;
  };
})();
