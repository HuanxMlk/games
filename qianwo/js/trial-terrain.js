(() => {
  'use strict';
  const D=G.data,T=G.terrain,M=D.materials;
  const [dry,steps,bells,lamps,pool,cage]=D.world.trials;

  function stamp(write) {
    const put=(x,y,h,mat=M.earth)=>write(x,y,h,mat,true);
    function square(site,radius,paint) {
      for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
        const [h,mat]=paint(dx,dy,Math.max(Math.abs(dx),Math.abs(dy)));
        put(site.x+dx,site.y+dy,h,mat);
      }
    }
    function line(x,y,dx,dy,heights,mat=M.earth) {
      heights.forEach((h,i)=>put(x+i*dx,y+i*dy,h,mat));
    }

    const basin = dryCells();
    const rim = new Set();
    const inlet = (x,y) => x === dry.x + 3 && Math.abs(y - dry.y) <= 1;
    for (const i of basin) {
      const {x,y}=T.cell(i);
      for (const [dx,dy] of G.path.directions) rim.add(T.index(x+dx,y+dy));
    }
    for (let dy=-5;dy<=5;dy++) for (let dx=-6;dx<=5;dx++) {
      if ((dx/6)**2+(dy/4.8)**2>1.08) continue;
      put(dry.x+dx,dry.y+dy,dx>=4?-1:dx<0?3:2,M.sand);
    }
    for (const i of rim) {
      const {x,y}=T.cell(i);
      if (!basin.has(i) && !inlet(x,y)) put(x,y,4,M.sand);
    }
    for (const i of basin) {
      const {x,y}=T.cell(i);
      put(x,y,-1,M.sand);
    }
    for (let y=dry.y-1;y<=dry.y+1;y++) {
      put(dry.x+3,y,-1,M.sand);
      put(dry.x+4,y,-1,M.sand);
    }
    for(let x=118;x<=125;x++)put(x,dry.y,3,M.sand);
    for(let x=135;x<=152;x++)put(x,dry.y,Math.max(-8,-1-Math.floor((x-135)/2)),M.sand);
    // Carry the existing wreck's drainage around the new sand ridge.
    line(125,116,0,1,[-3,-3,-3,-4,-4],M.sand);
    for(let x=126;x<=136;x++)put(x,120,-4,M.sand);
    line(136,119,0,-1,[-4,-4,-4,-4,-5],M.sand);

    square(steps,5,(x,y,r)=>!r?[8,M.ancient]:[r===5?3:2,M.earth]);
    // Small stone markers leave all four approaches to the column open.
    for(const [x,y] of [[-3,-3],[3,-3],[-3,3],[3,3]])put(steps.x+x,steps.y+y,3,M.ancient);

    for(let y=20;y<=42;y++)for(let x=104;x<=122;x++)put(x,y,y===20||y===42?3:2);
    for(let y=21;y<=41;y++)put(bells.screenX,y,5,M.ancient);

    for(let y=110;y<=120;y++)for(let x=51;x<=59;x++){
      const shelf=y<=112?8:y<=115?6:y<=118?4:3;
      const walkway=Math.max(3,Math.min(8,120-y));
      put(x,y,x>=58?walkway:shelf,(x===51||x===57)&&y!==115&&y<=117?M.ancient:M.earth);
    }
    for(let y=121;y<=152;y++)put(55,y,Math.max(-8,3-Math.floor((y-120)/2)),M.sand);

    square(pool,4,(x,y,r)=>{
      if(r<=1)return [2,M.earth];
      if(r===2)return [8,x===0&&y===-2?M.earth:M.ancient];
      return [y<0?2:3,M.earth];
    });
    for(let y=7;y<17;y++)put(pool.x,y,G.clamp(y-15,-8,2),M.sand);

    square(cage,5,(x,y,r)=>{
      if(r<=1)return [4,M.earth];
      if(r===2&&!(x===-2&&y===0))return [8,M.ancient];
      return [7,M.earth];
    });
    for(let x=7;x<=37;x++){
      const h=G.clamp(x-30,-8,7);
      const width=x>=30?2:0;
      for(let y=cage.y-width;y<=cage.y+width;y++)put(x,y,h,x<35?M.sand:M.earth);
    }
    for (const {x,y,h} of cage.footholds) put(x,y,h,M.ancient);
  }

  function dryCells() {
    const cells=new Set();
    for (const [row,[first,last]] of dry.basin.entries()) {
      for (let x=first;x<=last;x++) cells.add(T.index(dry.x+x,dry.y+row-2));
    }
    return cells;
  }

  function foothold(x,y) {
    return cage.footholds.some(cell=>cell.x===x&&cell.y===y&&T.height(x,y)===cell.h&&
      T.mat[T.index(x,y)]===M.ancient);
  }

  function restoreFootholds() {
    for (const {x,y,h} of cage.footholds) {
      const i=T.index(x,y);
      const used=T.flags[i]&(D.flags.STRUCT|D.flags.BUILT|D.flags.FORT);
      if (!used&&T.h[i]===4&&T.mat[i]===M.earth) T.setHeight(x,y,h,M.ancient);
    }
  }

  G.trialTerrain={stamp,dryCells,foothold,restoreFootholds};
})();
