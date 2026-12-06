(() => {
  G.resetGame=world=>{
    G.cancelTouchGestures?.();G.cancelRegionTransition();
    G.regions={main:world};G.seed=world.seed;G.bindRegion('main',world);
    G.player=G.makePlayer(world.spawn);
    G.time=10;G.day=1;G.clock=0;G.worldTime=10;G.notes=[];
    G.activeSlot=0;G.difficulty='normal';G.changedDifficulty=false;G.worldTitle='';
    G.echo=0;G.cleared=false;G.clearDay=null;G.tomb=null;G.migratedNotice=false;
    G.godMode=false;G.dead=false;G.sleepUntil=0;G.saveElapsed=0;G.savedUntil=0;G.banner=null;G.shake=null;
    G.paused=false;G.blockPlayer=false;G.titleMode=false;
    G.view.x=G.player.x;G.view.y=G.player.y;
    G.rebuildRegion();G.resetExtra?.();
  };
  let acc=0,last=performance.now();
  function frame(now) {
    const dt=Math.min(.1,(now-last)/1000);last=now;
    G.regionFrame(dt);
    if(!G.touchPortrait&&!G.regionTransition)G.handleUI?.();
    if(!G.paused&&!G.titleMode&&!G.touchPortrait&&!G.regionTransition){
      acc+=dt;
      while(acc>=G.C.TICK&&!G.paused&&!G.regionTransition){update(G.C.TICK);acc-=G.C.TICK;}
    } else acc=0;
    if(dt>0)G.fps=G.fps?G.fps*.95+(1/dt)*.05:1/dt;
    G.syncTouchUI?.();
    G.render(dt);
    requestAnimationFrame(frame);
  }
  function update(dt){
    G.clock+=dt;G.worldTime+=dt;
    if(!G.dead)G.tickStatuses(G.player);
    G.updatePlayer(dt);G.updateMobs?.(dt);G.updateProjectiles?.(dt);G.updateDrops?.(dt);
    G.tickWorld();G.explore?.();G.updateTime?.(dt);G.updateSurvival?.(dt);G.updateTutorial?.(dt);G.autosave?.(dt);G.updateEffects(dt);
  }
  if(new URLSearchParams(location.search).get('debug')==='1'){
    G.debug={
      region(id,x,y){return G.enterRegion(id,x,y,{instant:true});},
      god(){G.godMode=!G.godMode;return G.godMode;},
      giveSet(name){
        const kits={starter:['wood_axe','wood_pick','wood_sword',['torch',10]],iron:['iron_pick','iron_sword','iron_shield','iron_helmet','iron_armor'],
          crystal:['crystal_pick','crystal_sword','star_staff'],bosskit:['iron_shield','crystal_sword','crystal_spear','wood_bow',['wood_arrow',40],['heal_potion',5]],
          build:[['wood_wall',30],['wood_floor',30],'door','bed','big_chest'],star:['star_sword','star_shield','star_helmet','star_armor']};
        for(const item of kits[name]??[])Array.isArray(item)?this.give(...item):this.give(item);
      },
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
      heal(){G.player.hp=G.player.maxHp;G.player.food=20;G.player.foodDebt=G.player.regen=G.player.starve=0;},
      reveal(){G.world.explored.fill(1);G.resetMap();}
    };
  }
  G.audio.init();G.loadSettings();G.migrateSave();
  G.resetGame(G.makeWorld(G.seedFor('')));
  G.openTitle?.();
  requestAnimationFrame(frame);
})();
