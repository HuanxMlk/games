(() => {
  'use strict';
  const D=G.data,T=G.terrain,V=D.world,M=D.materials;
  let exclusions;
  function cell(x,y,h,mat=M.ancient,noGrow=false) {
    T.setHeight(x,y,h,mat);
    if(noGrow||mat===M.ancient)T.setFlag(x,y,D.flags.NOGROW);
    exclusions.add(T.index(x,y));
  }
  function flat(x0,y0,x1,y1,h,mat,only) {
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      if(!only||only(x,y))cell(x,y,h,mat);
    }
  }
  function ramp(points,material=M.earth) {
    for(let j=1;j<points.length;j++){
      const [x0,y0,h0]=points[j-1], [x1,y1,h1]=points[j];
      const steps=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
      for(let i=0;i<=steps;i++){
        const f=i/(steps||1);
        const x=Math.round(G.mix(x0,x1,f)),y=Math.round(G.mix(y0,y1,f));
        const h=Math.round(G.mix(h0,h1,f));
        cell(x,y,h,material);
        // Land two diagonal feet on a continuous flight of steps.
        if(i>0&&x!==x0&&y!==y0)cell(x+Math.sign(x0-x1),y,h,material);
      }
    }
  }
  function stampTerrain(legacyTrials) {
    exclusions=new Set();
    for(let y=117;y<=122;y++)for(let x=107;x<=116;x++){
      const rim=x===107||x===116;
      cell(x,y,rim?2:x===110||x===112||(x+y)%4===0?0:1,M.earth);
    }
    for(const p of V.meadowRim)cell(p.x,p.y,p.x%2?1:0,M.sand);
    for(let y=124;y<=130;y++)for(let x=107;x<=116;x++)cell(x,y,Math.floor((124-y)/2),M.sand);
    flat(105,101,111,106,5,M.earth);
    ramp([[111,108,3],[111,106,3],[111,104,4],[110,103,5]]);
    flat(96,133,108,146,-4,M.ancient);
    flat(96,133,108,145,-1,M.ancient,(x,y)=>x===96||x===108||y===139&&x!==102);
    ramp([[116,121,2],[118,125,0],[115,129,-2],[112,132,-3],[102,133,-4]],M.sand);
    cell(102,139,-4);
    ramp([[102,145,-4],[102,150,-6],[102,152,-8]],M.ancient);
    for(const p of V.plates)cell(p.x,p.y,-4);
    flat(21,80,30,88,-4,M.ancient);
    flat(30,80,35,88,8,M.rock,(x,y)=>x>=31);
    ramp([[23,76,0],[24,80,-4]],M.sand);
    ramp([[7,85,-8],[15,85,-6],[21,85,-4]],M.sand);
    cell(35,79,2,M.rock);
    flat(72,17,89,29,-7,M.ancient);
    flat(72,17,89,29,-1,M.ancient,(x,y)=>x===72||x===89||y===17||y===29);
    ramp([[81,7,-8],[81,16,-7]],M.sand);
    ramp([[94,35,0],[92,31,-1],[88,30,-2],[87,28,-3],[85,26,-5],[83,26,-7]],M.ancient);
    cell(81,17,-1);
    flat(47,91,57,100,-6,M.ancient);
    ramp([[65,88,6],[61,88,3],[57,89,0],[55,91,-3],[54,95,-6]],M.ancient);
    cell(54,95,-6);
    flat(85,108,91,114,3,M.earth,(x,y)=>x===85||x===91||y===108||y===114);
    flat(86,109,90,113,0,M.ancient);
    cell(88,108,3,M.earth);
    flat(126,90,130,94,0,M.sand);
    cell(128,92,6,M.rock);
    for(const p of [...V.wrecks,...V.ancient,...V.memories]){
      if(p.h!==undefined)cell(p.x,p.y,p.h,T.mat[T.index(p.x,p.y)]);
    }
    for(const p of V.driftingWrecks)cell(p.x,p.y,-7,M.sand);
    const drainage = [{x:142,y:106},...V.driftingWrecks];
    for(const p of [...drainage,...V.wrecks]){
      const offsets=[p.x,159-p.x,p.y,159-p.y];
      const side=offsets.indexOf(Math.min(...offsets));
      const ends=[[7,p.y],[152,p.y],[p.x,7],[p.x,152]];
      ramp([[p.x,p.y,p.h??-7],[...ends[side],-8]],M.sand);
    }
    if(!legacyTrials)G.trialTerrain.stamp(cell);
    return exclusions;
  }

  function verify(legacyTrials) {
    let land=0,high=0,largest=0;
    const trees=new Set(G.trees.map(tree=>T.index(tree.x,tree.y)));
    const seen=new Uint8Array(T.count);
    for(let i=0;i<T.count;i++){
      if(T.h[i]>=1)land++;
      if(T.h[i]>=6)high++;
    }
    let woodland=0;
    for(let i=0;i<T.count;i++){
      if(T.h[i]<6||seen[i])continue;
      const queue=[i];seen[i]=1;
      let treeCount=0;
      for(let read=0;read<queue.length;read++){
        const j=queue[read];if(trees.has(j))treeCount++;
        T.each4(j,k=>{if(!seen[k]&&T.h[k]>=6){queue.push(k);seen[k]=1;}});
      }
      largest=Math.max(largest,queue.length);
      if(queue.length>=150)woodland=Math.max(woodland,treeCount);
    }
    const {x,y}=D.places.camp;
    const routes={};
    const actor={x,y,ignoreStory:true};
    for(const site of ['peak','southEntry','westEntry','northEntry','abyssGate']){
      const target=D.places[site];
      routes[site]=!!G.path.find(actor,target);
    }
    for(const site of legacyTrials?[]:V.trials){
      routes[site.id]=[site.near,...(site.bells||[]),...(site.pads||[])]
        .every(target=>!!G.path.find(actor,target));
    }
    const terrace=T.height(x-6,y-10)>=5;
    const ratio=high/land;
    return {ratio,largest,woodland,terrace,routes,ok:ratio>=.2&&ratio<=.35&&largest>=150&&woodland>=60&&terrace&&Object.values(routes).every(Boolean)};
  }
  G.worldContent={stampTerrain,verify};
})();
