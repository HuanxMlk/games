(() => {
  G.REGIONS={
    main:{name:'主岛',w:256,h:256,gen:'main',music:'main',chart:null},
    reef:{name:'萤光礁',w:112,h:112,gen:'reef',music:'reef',chart:'chart_reef',dist:1},
    marsh:{name:'雾沼岛',w:128,h:128,gen:'marsh',music:'marsh',chart:'chart_marsh',dist:2},
    frost:{name:'霜牙岛',w:128,h:128,gen:'frost',music:'frost',chart:'chart_frost',dist:2},
    ash:{name:'烬火岛',w:128,h:128,gen:'ash',music:'ash',chart:'chart_ash',dist:3},
    cavern:{name:'幽深矿洞',w:192,h:192,gen:'cavern',music:'cavern',chart:null,under:'main'}
  };
  G.regionState=(w,h)=>({explored:new Uint8Array(w*h),bridges:new Set(),bridgeFrom:new Map(),objData:new Map(),
    drops:[],boats:[],animals:[],lastVisit:0,lastSail:null});
  G.regionGenerators={};
  const fade=document.querySelector('#region-fade');
  G.cancelRegionTransition=()=>{G.regionTransition=null;fade.style.opacity=0;fade.textContent='';};
  function generate(id,seed){
    const def=G.REGIONS[id],{w,h}=def;
    if(id==='main')return G.makeWorld(seed);
    if(G.regionGenerators[id])return G.regionGenerators[id](seed,def);
    return {w,h,seed,spawn:[w/2+.5,h/2+.5],ground:new Uint8Array(w*h).fill(3),
      obj:new Uint8Array(w*h),...G.regionState(w,h)};
  }
  G.ensureRegion=id=>{
    if(G.regions[id])return G.regions[id];
    const start=performance.now(),world=generate(id,G.seed^G.seedFor(id));
    G.metrics.generationMs=performance.now()-start;
    return G.regions[id]=world;
  };
  G.regionPoint=(x,y,from,to)=>{
    const a=G.REGIONS[from],b=G.REGIONS[to];
    return [G.clamp(x*b.w/a.w,.5,b.w-.5),G.clamp(y*b.h/a.h,.5,b.h-.5)];
  };
  G.regionArrival=(world,x,y)=>{
    if(!Number.isFinite(x)||!Number.isFinite(y))return world.spawn;
    x=G.clamp(x,.5,world.w-.5);y=G.clamp(y,.5,world.h-.5);
    if(G.canMove(x,y,G.C.PLAYER_RADIUS,'player'))return [x,y];
    const cx=Math.floor(x),cy=Math.floor(y);
    for(let r=0;r<=8;r++)
      for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)
        if(Math.max(Math.abs(dx),Math.abs(dy))===r&&G.canMove(cx+dx+.5,cy+dy+.5,G.C.PLAYER_RADIUS,'player'))
          return [cx+dx+.5,cy+dy+.5];
    return world.spawn;
  };
  G.bindRegion=(id,world)=>{
    G.currentRegion=id;G.world=world;G.drops=world.drops;G.animals=world.animals;G.boats=world.boats;
  };
  G.rebuildRegion=()=>{
    G.activeBoss=null;G.mobs=[];G.projectiles=[];G.effects=[];G.bosses=[];G.npcs=[];
    G.invalidateRooms?.();G.resetMap();G.resetEffects();G.resetFootprints();G.rebuildLights();G.resetMobs();G.resetDefenses();
  };
  function switchRegion(id,x,y,save){
    const first=!G.quest.visited.includes(id);
    const next=G.ensureRegion(id),start=performance.now();
    G.cancelTouchGestures?.();G.stopFishing();G.panels.closePanel();
    G.world.lastVisit=G.worldTime;G.world.drops=G.drops;
    G.regions[id]=next;G.bindRegion(id,next);
    const elapsed=G.worldTime-next.lastVisit;
    next.drops=next.drops.filter(drop=>drop.expiresAt>G.worldTime);
    G.drops=next.drops;
    for(const drop of G.drops){
      drop.age=Math.max(0,300-(drop.expiresAt-G.worldTime));drop.delay=0;drop.vx=drop.vy=0;
    }
    const p=G.player;p.boat=null;
    [p.x,p.y]=G.regionArrival(next,x,y);p.mine=null;p.walking=false;
    G.view.x=p.x;G.view.y=p.y;
    G.rebuildRegion();G.chooseWeather(true);G.tickWorld();G.explore();
    G.followPet();G.resumeLife(next,elapsed);G.resumeRegion?.(next,elapsed);G.questVisit(id,first);G.onRegionEntered?.(id,first);
    G.banner={text:G.REGIONS[id].name,sub:first?'第一次到访':'',until:G.clock+2.5};
    G.metrics.regionMs=performance.now()-start;
    if(save)G.saveGame();
  }
  G.enterRegion=(id,x,y,{instant=false,save=true}={})=>{
    if(!Object.hasOwn(G.REGIONS,id)||G.titleMode||G.regionTransition)return false;
    if(id!=='main'&&G.raid)G.failRaid();
    if(G.activeBoss)return false;
    if(save)G.saveGame();
    if(instant){switchRegion(id,x,y,save);return true;}
    G.cancelTouchGestures?.();
    G.regionTransition={id,x,y,save,elapsed:0,switched:false};
    if(!G.regions[id])fade.textContent='正在生成 '+G.REGIONS[id].name+'……';
    return true;
  };
  G.regionFrame=dt=>{
    const t=G.regionTransition;if(!t)return;
    t.elapsed+=dt;
    if(t.elapsed>=.6&&!t.switched){switchRegion(t.id,t.x,t.y,t.save);t.switched=true;fade.textContent='';}
    if(t.elapsed>=1.2)G.cancelRegionTransition();
    else fade.style.opacity=G.clamp(1-Math.abs(t.elapsed-.6)/.6,0,1);
  };
})();
