(() => {
  const o=G.objectId,g=G.groundId;
  const survey={
    ruin:{name:'古代遗迹',color:'#e6d1ff'},
    shaft:{name:'古矿井',color:'#ead49b'},
    wreck:{name:'沉船',color:'#e8b582'},
    camp:{name:'废弃营地',color:'#eaaa7b'}
  };
  const dry=n=>n===g.grass||n===g.forest||n===g.meadow||n===g.dirt;
  const distance=(x,y,point)=>Math.hypot(x+.5-point[0],y+.5-point[1]);
  function depth(world){
    if(world.depth)return world.depth;
    const state=new Uint8Array(world.obj.length),{w}=world,queue=[];
    function neighbors(i,visit){
      if(i%w)visit(i-1);
      if(i%w<w-1)visit(i+1);
      if(i>=w)visit(i-w);
      if(i+w<state.length)visit(i+w);
    }
    for(let i=0;i<state.length;i++)if(world.ground[i]===g.rock_floor){
      neighbors(i,n=>{if(!state[i]&&world.ground[n]!==g.rock_floor){state[i]=1;queue.push(i);}});
    }
    for(let k=0;k<queue.length;k++)neighbors(queue[k],i=>{
      if(!state[i]&&world.ground[i]===g.rock_floor){state[i]=state[queue[k]]+1;queue.push(i);}
    });
    return state;
  }
  function sensitive(world,position){
    const cells=[];
    for(let i=0;i<world.obj.length;i++)
      if(world.obj[i]>=10||[g.wood_floor,g.stone_floor,g.brick_floor,g.carpet_red,g.carpet_blue].includes(world.ground[i]))
        cells.push([i%world.w,Math.floor(i/world.w)]);
    for(const point of [world.spawn,position])if(point)cells.push([Math.floor(point[0]),Math.floor(point[1])]);
    const flags=new Uint8Array(world.obj.length);
    for(const [x,y] of cells)for(let dy=-12;dy<=12;dy++)for(let dx=-12;dx<=12;dx++)
      if(dx*dx+dy*dy<144&&G.inside(x+dx,y+dy,world))flags[G.index(x+dx,y+dy,world)]=1;
    return flags;
  }
  const offsets=(r,circle)=>Array.from({length:2*r+1},(_,i)=>i-r).flatMap(y=>
    Array.from({length:2*r+1},(_,i)=>[i-r,y]).filter(([x,y])=>!circle||Math.hypot(x,y)<=r+.4));
  function patchMeadows(world,mutate,protectedCells){
    const {w,seed,ground,obj,explored,objData}=world,eligible=[];
    const next=new Uint8Array(obj.length);
    for(let i=0;i<ground.length;i++)if(ground[i]===g.grass)eligible.push([i,G.fbm((i%w)/30,Math.floor(i/w)/30,seed+3131,3)]);
    eligible.sort((a,b)=>b[1]-a[1]);
    for(const [i] of eligible.slice(0,Math.floor(eligible.length*.15))){
      if(explored[i]||protectedCells[i]||obj[i]>=10||objData.has(i))continue;
      const x=i%w,y=Math.floor(i/w),r=G.hash2(x,y,seed+3132);
      ground[i]=g.meadow;
      obj[i]=r<.18?o.flower:r<.26?o.tallgrass:r<.28?o.tree:r<.31?o.bush:0;
      if(obj[i]===o.flower)objData.set(i,{c:Math.floor(G.hash2(x,y,seed+3133)*4)});
      next[i]=1;
    }
    for(const [start] of eligible){
      if(!next[start])continue;
      const queue=[start];next[start]=0;
      const trees=[];
      for(let k=0;k<queue.length;k++){
        const i=queue[k],x=i%w,y=Math.floor(i/w);
        for(const [dx,dy] of G.directions){
          if(!G.inside(x+dx,y+dy,world))continue;
          const j=G.index(x+dx,y+dy,world);
          if(next[j]){next[j]=0;queue.push(j);}
          if(!obj[i]&&obj[j]===o.tree)trees.push(i);
        }
      }
      if(trees.length)mutate(trees[Math.floor(G.hash2(start,0,seed)*trees.length)],o.wild_hive);
    }
  }
  G.generateMainStructures=(world,position)=>{
    if(world.structures)return;
    const {w,h,seed,ground,obj,objData,explored}=world;
    const mt=depth(world),protectedCells=sensitive(world,position);
    world.structures={};
    const reserved=new Set(),center=world.spawn;
    function mutate(i,id,data){
      obj[i]=id;
      if(data)objData.set(i,data);else objData.delete(i);
    }
    function find(footprint,centerOk,cellOk,score){
      const candidates=[];
      for(let y=12;y<h-12;y++)for(let x=12;x<w-12;x++){
        const i=y*w+x;
        if(!reserved.has(i)&&centerOk(i,x,y))candidates.push([i,score(i,x,y)]);
      }
      candidates.sort((a,b)=>a[1]-b[1]);
      for(const pristine of [true,false]){
        for(const [i] of candidates){
          if(footprint.every(([dx,dy])=>{
            const cell=i+dy*w+dx;
            return !reserved.has(cell)&&obj[cell]<10&&!objData.has(cell)&&
              (pristine?!explored[cell]&&!protectedCells[cell]:!protectedCells[cell])&&cellOk(cell);
          }))return i;
        }
      }
      return null;
    }
    function install(key,i,footprint,draw){
      if(i===null)return;
      const x=i%w,y=Math.floor(i/w);
      world.structures[key]=[x+.5,y+.5];
      for(const [dx,dy] of footprint)reserved.add(i+dy*w+dx);
      draw((dx,dy,id,data)=>mutate(i+dy*w+dx,id,data),x,y);
    }
    const disc=offsets(10,true),clear=offsets(12,true),open=i=>dry(ground[i]);
    const ruinScore=(i,x,y)=>Math.abs(distance(x,y,center)-70)+G.hash2(x,y,seed)*18;
    let ruin=find(clear,open,open,ruinScore);
    if(ruin===null)ruin=find(disc,open,i=>ground[i]>=g.sand,ruinScore);
    install('ruin',ruin,disc,(set,x,y)=>{
      const urns=[];
      for(const [dx,dy] of disc){
        const i=(y+dy)*w+x+dx,r=G.hash2(x+dx,y+dy,seed+654),d=Math.hypot(dx,dy);
        if(r>.15||!dry(ground[i]))ground[i]=g.ruin_floor;
        const boundary=d>=9.5&&Math.min(Math.abs(dx),Math.abs(dy))>1&&r>.3;
        set(dx,dy,boundary?o.ruin_wall:0);
        if(d>2&&d<9&&r<.23)urns.push([dx,dy]);
      }
      for(const [dx,dy] of urns.slice(0,6))set(dx,dy,o.urn);
      const landmarks=[
        [0,0,o.altar],[-5,-5,o.star_pillar],[-5,5,o.star_pillar],[5,-5,o.star_pillar],[5,5,o.star_pillar],
        [0,-7,o.stele,{page:0}],[-7,0,o.stele,{page:1}],[7,0,o.stele,{page:2}],
        [0,7,o.ruin_chest,{loot:'ruinLoot'}],[-2,-3,o.sentinel,{active:true}],[2,-3,o.sentinel,{active:true}],
        [-2,3,o.sentinel], [2,3,o.sentinel], [4,5,o.npc_tent,{npc:'ige'}]
      ];
      for(const entry of landmarks)set(...entry);
    });
    const square=offsets(2,false);
    const shaft=find(square,i=>mt[i]>=6,i=>ground[i]===g.rock_floor,
      (i,x,y)=>distance(x,y,world.structures.ruin??center));
    install('shaft',shaft,square,set=>{
      for(const [x,y] of square)set(x,y,Math.abs(x)===2&&Math.abs(y)===2?o.torch:0);
      set(0,0,o.old_shaft);
      for(const [dx,dy] of offsets(3,false)){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==3||Math.min(Math.abs(dx),Math.abs(dy))===0)continue;
        const i=shaft+dx+dy*w;
        if(!protectedCells[i]&&!explored[i]&&obj[i]===o.stone)mutate(i,o.stone_wall);
      }
    });
    const sand=i=>ground[i]===g.sand;
    const shore=i=>sand(i)&&[i-1,i+1,i-w,i+w].some(j=>ground[j]<g.sand);
    const wreck=find(offsets(1,false),shore,i=>ground[i]>=g.water,
      (i,x,y)=>Math.abs(distance(x,y,center)-40)+G.hash2(x,y,seed)*6);
    install('wreck',wreck,offsets(1,false),set=>{
      set(0,0,o.wreck);
      const spots=offsets(1,false).filter(([dx,dy])=>dx||dy);
      spots.sort(([x,y],[a,b])=>ground[wreck+b*w+a]-ground[wreck+y*w+x]);
      for(const [j,[dx,dy]] of spots.slice(0,5).entries())
        set(dx,dy,j===0?o.ruin_chest:o.driftwood,j===0?{loot:'wreckLoot'}:null);
    });
    const small=offsets(1,false);
    for(let n=1;n<=3;n++){
      const camp=find(small,open,open,(i,x,y)=>{
        const d=distance(x,y,center);
        return (d<30?30-d:d>100?d-100:0)+G.hash2(x,y,seed+n*123)*30;
      });
      install('camp'+n,camp,small,set=>{
        for(const [dx,dy] of small)set(dx,dy,0);
        set(0,0,o.campfire_cold);set(-1,-1,o.npc_tent);
        set(1,0,o.chest,{items:G.structureLoot('campLoot',18,seed^camp)});
        set(0,-1,o.urn);set(1,1,o.urn);
      });
    }
    for(const i of reserved)protectedCells[i]=1;
    patchMeadows(world,mutate,protectedCells);
  };
  G.refreshDriftwood=()=>{
    const {seed,w,ground,obj}=G.world,rng=G.mulberry32(seed^G.day*11);
    const count=Math.floor(rng()*4);
    let made=0;
    for(let tries=0;tries<250&&made<count;tries++){
      const i=Math.floor(rng()*ground.length);
      if(ground[i]!==g.sand||obj[i]||![i-1,i+1,i-w,i+w].some(j=>ground[j]<g.sand))continue;
      G.setObject(i,o.driftwood);made++;
    }
  };
  G.structureLoot=(table,size,seed)=>{
    const entries=G.STORY[table],rng=G.mulberry32(seed||0),slots=Array(size).fill(null);
    const weighted=['ancientLoot','campLoot','urnLoot'].includes(table);
    if(!weighted){entries.forEach(([key,count],i)=>slots[i]=G.stack(key,count));return slots;}
    const total=entries.reduce((sum,[,weight])=>sum+weight,0);
    const picks=2+Math.floor(rng()*3);
    for(let i=0;i<picks;i++){
      let roll=rng()*total;
      const entry=entries.find(([,weight])=>(roll-=weight)<0)?.[0];
      if(entry)slots[i]=G.stack(...entry);
    }
    return slots;
  };
  G.structureMarks=(ctx,scale)=>{
    const entries=G.world.structures??{};
    for(const [key,[x,y]] of Object.entries(entries)){
      const known=G.world.explored[G.index(x|0,y|0)]||key==='shaft'&&G.quest?.done.includes(11);
      const rumor=key==='ruin'&&(G.day>=4||G.player.tutorial>=10);
      if(!known&&!rumor)continue;
      const mark=survey[key.startsWith('camp')?'camp':key]??{name:G.NPC_DATA[key]?.name??({dock:'码头',arena:'守护者'}[key]??''),color:'#eacb95'};
      if(!mark.name)continue;
      const dx=known?0:Math.round(G.hash2(x,y,G.seed)*12-6),dy=known?0:Math.round(G.hash2(y,x,G.seed)*12-6);
      ctx.fillStyle=mark.color;ctx.font='bold 11px sans-serif';
      ctx.fillText(known?mark.name:'？',(x+dx)*scale+3,(y+dy)*scale-4);
      ctx.fillRect((x+dx)*scale-2,(y+dy)*scale-2,4,4);
    }
  };
})();
