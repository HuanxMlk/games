(() => {
  const g=G.groundId,o=G.objectId;
  const put=(w,x,y,ground,obj=0)=>{const i=G.index(x,y,w);w.ground[i]=ground;w.obj[i]=obj;return i;};
  function square(w,x,y,r,ground){
    for(let a=x-r;a<=x+r;a++)for(let b=y-r;b<=y+r;b++)put(w,a,b,ground);
  }
  G.islandDock=(w,side)=>{
    const vectors={west:[1,0],east:[-1,0],north:[0,1],south:[0,-1]};
    const [dx,dy]=vectors[side],wide=w.w/2|0,high=w.h/2|0;
    let x=dx===1?6:dx===-1?w.w-7:wide,y=dy===1?6:dy===-1?w.h-7:high;
    while(Math.abs(x-wide)+Math.abs(y-high)>2){
      const ground=G.GROUNDS[w.ground[G.index(x,y,w)]];
      if(ground.walk&&!ground.swim)break;
      x+=dx;y+=dy;
    }
    for(let a=-1;a<=1;a++)for(let b=-2;b<=1;b++)put(w,x+dx*b+dy*a,y+dy*b+dx*a,g.wood_floor);
    const bx=x-dx*3,by=y-dy*3;
    put(w,bx,by,g.water);
    w.spawn=[x+.5,y+.5];w.structures.dock=w.spawn;
    w.dock={land:w.spawn,boat:[bx+.5,by+.5]};
    return w.spawn;
  };
  function house(w,x,y,key,ground){
    square(w,x,y,4,ground);
    for(let b=y-3;b<=y+3;b++)for(let a=x-3;a<=x+3;a++){
      const edge=a===x-3||a===x+3||b===y-3||b===y+3;
      put(w,a,b,g.wood_floor,edge?(a===x&&b===y-3?o.door:o.wood_wall):0);
    }
    put(w,x+1,y+1,g.wood_floor,o.bed);
    put(w,x-1,y+1,g.wood_floor,key==='tai'?o.alchemy:o.chest);
    if(key==='rin')w.objData.set(G.index(x-1,y+1,w),{items:Array(18).fill(null)});
    put(w,x+1,y-1,g.wood_floor,o.torch);put(w,x+2,y-4,ground,o.campfire);
    w.structures[key]=[x+.5,y+.5];
    G.islandTrail(w,w.dock.land,[x+.5,y-3.5]);
  }
  const marshTheme={levels:[.12,.32,.36,.90],land:[g.mud,g.forest],water:g.marsh_water,
    vegetation:(ground,r)=>ground===g.mud?r<.14?o.willow:r<.18?o.giant_mushroom:r<.24?o.reed:r<.26?o.clay_pile:0:
      ground===g.forest?r<.25?o.willow:r<.31?o.giant_mushroom:r<.33?o.bush:r<.41?o.tallgrass:0:
      ground===g.marsh_water?r<.1?o.lilypad:r<.22?o.reed:0:0};
  G.regionGenerators.marsh=(seed,def)=>{
    const w=G.islandTerrain(seed,def,marshTheme),{ground,obj}=w,cx=88,cy=52,bx=38,by=89;
    w.vines=[];
    for(let i=0;i<ground.length;i++){
      const x=i%w.w,y=Math.floor(i/w.w),q=G.hash2(x,y,seed+144);
      if(ground[i]===g.forest&&G.fbm(x/18,y/18,seed+74,3)>.59){
        ground[i]=g.moss;obj[i]=q<.08?o.glowcap:q<.11?o.giant_mushroom:0;
      }
      if(ground[i]===g.marsh_water&&q<.22){ground[i]=g.water;if(obj[i]===o.reed)obj[i]=0;}
      if((ground[i]===g.mud||ground[i]===g.moss)&&!obj[i]&&w.vines.length<20&&q>.86)w.vines.push(i);
    }
    G.islandDock(w,'east');house(w,cx,cy,'tai',g.mud);
    G.makeArena(w,bx,by,10,g.moss,o.ruin_wall,'mushroom_mother');
    w.arena.rings=[];
    for(let n=0;n<6;n++){
      const a=n*Math.PI/3,x=bx+Math.round(Math.cos(a)*6),y=by+Math.round(Math.sin(a)*6);
      w.arena.rings.push({x:x+.5,y:y+.5});
      for(let j=0;j<6;j++){
        const b=j*Math.PI/3;put(w,x+Math.round(2*Math.cos(b)),y+Math.round(2*Math.sin(b)),g.moss,o.glowcap);
      }
    }
    G.islandTrail(w,[cx+.5,cy-3.5],[bx+.5,by-9.5]);
    square(w,35,45,2,g.ruin_floor);
    const chest=put(w,35,45,g.ruin_floor,o.ruin_chest),stele=put(w,36,44,g.ruin_floor,o.stele);
    w.objData.set(chest,{loot:'marshLoot'});w.objData.set(stele,{page:3});
    for(let n=0;n<6;n++){
      const x=65+n%3,y=61+Math.floor(n/3)*2,i=put(w,x,y,g.tilled,o.crop);
      w.objData.set(i,{crop:'pumpkin',stageDays:3,lastDawn:0,matureDay:null,wild:true});
    }
    return w;
  };
  const frostTheme={levels:[.14,.20,.23,.78],land:[g.snow,g.snow],
    vegetation:(type,r)=>type===g.water?0:r<.06?o.pine:r<.09?o.snowberry:r<.14?o.snow_pile:r<.15?o.pebbles:0};
  G.regionGenerators.frost=(seed,def)=>{
    const w=G.islandTerrain(seed,def,frostTheme),{ground,obj}=w,cx=89,cy=84,bx=45,by=39;
    for(let i=0;i<ground.length;i++){
      const x=i%w.w,y=Math.floor(i/w.w),q=G.hash2(x,y,seed+118);
      if(ground[i]===g.water&&q<.5)ground[i]=g.ice;
      if(ground[i]===g.sand)ground[i]=g.snow;
      if(ground[i]===g.snow&&!obj[i]&&G.fbm(x/26,y/26,seed+18,3)>.58&&q<.35)obj[i]=o.pine;
      if(ground[i]===g.rock_floor&&obj[i]===o.stone&&q<.06)obj[i]=q<.035?o.frost_ore:o.ice_block;
    }
    G.islandDock(w,'south');house(w,cx,cy,'rin',g.snow);G.makeArena(w,bx,by,11,g.snow,o.ice_block,'frost_fang');
    for(let y=by-10;y<=by+10;y++)for(let x=bx-10;x<=bx+10;x++){
      const r=Math.hypot(x-bx,y-by);
      if(r<10&&Math.floor(r/2)%2===1)ground[G.index(x,y,w)]=g.ice;
    }
    G.islandTrail(w,[cx+.5,cy-3.5],[bx+.5,by+10.5]);
    square(w,70,58,3,g.rock_floor);
    const vault=put(w,70,58,g.rock_floor,o.ruin_chest);w.objData.set(vault,{loot:'frostLoot'});
    for(let x=67;x<=73;x++)put(w,x,61,g.snow,o.ice_block);
    w.springs=[[39.5,78.5],[91.5,42.5]];
    for(const [x,y] of w.springs)square(w,x|0,y|0,2,g.water);
    return w;
  };
})();
