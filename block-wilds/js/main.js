(() => {
  G.resetGame=world=>{
    G.cancelTouchGestures?.();G.touchPick=null;
    G.world=world;G.player=G.makePlayer(world.spawn);
    G.time=10;G.day=1;G.clock=0;G.drops=[];G.mobs=[];G.projectiles=[];G.notes=[];
    G.dead=false;G.sleepUntil=0;G.saveElapsed=0;G.savedUntil=0;G.banner=null;G.shake=null;G.paused=false;G.blockPlayer=false;G.titleMode=false;
    G.view.x=G.player.x;G.view.y=G.player.y;
    G.resetMap();G.resetEffects();
    G.rebuildLights?.();G.resetMobs?.();
  };
  let acc=0,last=performance.now();
  function frame(now) {
    const dt=Math.min(.1,(now-last)/1000);last=now;
    if(!G.touchPortrait)G.handleUI?.();
    G.syncTouchUI?.();
    if(!G.paused&&!G.titleMode&&!G.touchPortrait){
      acc+=dt;
      while(acc>=G.C.TICK){update(G.C.TICK);acc-=G.C.TICK;}
    } else acc=0;
    if(dt>0)G.fps=G.fps?G.fps*.95+(1/dt)*.05:1/dt;
    G.render(dt);
    requestAnimationFrame(frame);
  }
  function update(dt){
    G.clock+=dt;
    G.updatePlayer(dt);G.updateMobs?.(dt);G.updateProjectiles?.(dt);G.updateDrops?.(dt);
    G.tickWorld();G.explore?.();G.updateTime?.(dt);G.updateSurvival?.(dt);G.updateTutorial?.(dt);G.autosave?.(dt);G.updateEffects(dt);
  }
  if(new URLSearchParams(location.search).get('debug')==='1'){
    G.debug={
      give(key,n=1){if(Object.hasOwn(G.ITEMS,key)&&Number.isSafeInteger(n)&&n>0)G.giveOrDrop(G.stack(key,n));},
      setTime(t){if(Number.isFinite(t))G.time=(t%600+600)%600;},
      tp(x,y){
        if(!G.inside(x,y))return;
        G.player.x=G.view.x=x;G.player.y=G.view.y=y;G.explore();
      },
      spawn(key){
        if(!Object.hasOwn(G.MOBS,key))return null;
        for(let i=0;i<32;i++){
          const a=i*Math.PI/16,x=G.player.x+Math.cos(a)*5,y=G.player.y+Math.sin(a)*5;
          if(G.canMove(x,y,G.MOBS[key].radius,key==='watcher'?'fly':'mob'))return G.createMob(key,x,y);
        }
        return null;
      },
      heal(){G.player.hp=G.player.food=20;G.player.foodDebt=G.player.regen=G.player.starve=0;},
      reveal(){G.world.explored.fill(1);G.resetMap();}
    };
  }
  G.audio.init();
  G.resetGame(G.makeWorld(G.seedFor('')));
  G.openTitle?.();
  requestAnimationFrame(frame);
})();
