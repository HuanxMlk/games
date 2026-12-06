(() => {
  const g=G.groundId,o=G.objectId;
  const theme={levels:[.14,.17,.21,.72],land:[g.ash,g.ash],rock:g.basalt_floor,
    vegetation:(type,r)=>type===g.ash?r<.06?o.ash_tree:r<.09?o.sulfur:r<.11?o.pebbles:0:0};
  G.regionGenerators.ash=(seed,def)=>{
    const w=G.islandTerrain(seed,def,theme),n=w.ground.length,steps=[[-1,0],[1,0],[0,-1],[0,1]],width=w.w;
    const put=(x,y,ground,obj=0)=>{
      const i=G.index(x,y,w);w.ground[i]=ground;w.obj[i]=obj;return i;
    };
    for(let i=0;i<n;i++){
      const x=i%width,y=Math.floor(i/width),ground=w.ground[i],noise=G.fbm(x/22,y/22,seed+55,3),r=G.hash2(x,y,seed+17);
      if(ground===g.ash||ground===g.basalt_floor){
        if(Math.abs(noise-.5)<.024||Math.hypot(x-65,y-59)<8){put(x,y,g.lava);continue;}
      }
      if(ground===g.basalt_floor){
        if(w.obj[i]===o.stone)w.obj[i]=r<.045?o.ember_ore:r<.062?o.crystal_ore:o.basalt;
      }
    }
    for(let i=0;i<n;i++)if(w.obj[i]===o.basalt){
      const x=i%width,y=Math.floor(i/width);
      if(G.hash2(x,y,seed+20)<.25&&steps.some(([a,b])=>w.ground[G.index(x+2*a,y+2*b,w)]===g.lava))w.obj[i]=o.lavaglass_ore;
    }
    const dock=G.islandDock(w,'west');G.makeArena(w,78,72,11,g.basalt_floor,o.basalt,'ember_colossus');
    const path=[[40,43],[51,82],[71,37],[94,59],[103,87]];
    for(const [k,[x,y]] of path.entries()){
      for(let b=y-3;b<=y+3;b++)for(let a=x-3;a<=x+3;a++){
        const wall=(a===x-3||a===x+3||b===y-3||b===y+3)&&G.hash2(a,b,seed)<.65;
        put(a,b,g.basalt_floor,wall?o.stone_wall:0);
      }
      put(x+2,y+1,g.basalt_floor,o.urn);
      const site=put(x,y,g.basalt_floor,o.bottle);w.objData.set(site,{diary:k});
      w.structures['diary'+(k+1)]=[x+.5,y+.5];
    }
    G.islandTrail(w,dock,[40.5,42.5],g.basalt_floor);
    let previous=[40.5,42.5];
    for(const [x,y] of path.slice(1)){
      G.islandTrail(w,previous,[x+.5,y-.5],g.basalt_floor);previous=[x+.5,y-.5];
    }
    G.islandTrail(w,previous,[78.5,82.5],g.basalt_floor);
    G.islandTrail(w,dock,[78.5,61.5],g.basalt_floor);
    const chest=put(99,39,g.basalt_floor,o.ruin_chest);w.objData.set(chest,{loot:'ashLoot'});
    for(let k=0;k<8;k++){
      const x=39+(k%4)*18,y=52+Math.floor(k/4)*36;
      const i=put(x,y,g.ash,o.geyser);w.objData.set(i,{at:0});
    }
    return w;
  };
})();
