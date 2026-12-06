(() => {
  G.resetGame=world=>{
    G.cancelTouchGestures?.();G.cancelRegionTransition();
    G.regions={main:world};G.seed=world.seed;G.bindRegion('main',world);
    G.player=G.makePlayer(world.spawn);
    G.time=10;G.day=1;G.clock=0;G.worldTime=10;G.notes=[];
    G.activeSlot=0;G.difficulty='normal';G.changedDifficulty=false;G.worldTitle='';
    G.echo=0;G.echoRecord=0;G.pastClearDay=null;G.endingScene=null;G.raidReset();G.cleared=false;G.clearDay=null;G.tomb=null;G.migratedNotice=false;
    G.godMode=false;G.dead=false;G.sleepUntil=0;G.saveElapsed=0;G.savedUntil=0;G.bossFlashAt=0;G.banner=null;G.shake=null;
    G.paused=false;G.blockPlayer=false;G.titleMode=false;
    G.view.x=G.player.x;G.view.y=G.player.y;
    G.voyage=null;G.geyserAt=0;G.resetPets();G.resetQuest();G.resetProgress();G.resetResidents();G.weatherReset();G.eventsReset();G.rebuildRegion();G.resetLife();G.resetExtra?.();
  };
  let acc=0,last=performance.now(),slowWeather=0;
  function frame(now) {
    const dt=Math.min(.1,(now-last)/1000);last=now;
    G.photoFrame(now);G.music.step();G.audio.step();G.endingFrame(now);G.voyageFrame(now);G.regionFrame(dt);
    if(!G.touchPortrait&&!G.regionTransition)G.handleUI?.();
    if(!G.paused&&!G.titleMode&&!G.touchPortrait&&!G.regionTransition){
      acc+=dt*(G.gameSpeed??1)*(G.bossFlashAt>now?.3:1);
      while(acc>=G.C.TICK&&!G.paused&&!G.regionTransition){update(G.C.TICK);acc-=G.C.TICK;}
    } else acc=0;
    if(dt>0)G.fps=G.fps?G.fps*.95+(1/dt)*.05:1/dt;
    slowWeather=G.fps<45?Math.min(6,slowWeather+dt):Math.max(0,slowWeather-dt*2);
    G.lowWeatherDetail=slowWeather>=5;
    G.syncTouchUI?.();G.syncBoatButton();
    G.render(dt);G.photoCapture();
    requestAnimationFrame(frame);
  }
  function update(dt){
    G.clock+=dt;G.worldTime+=dt;
    if(!G.dead)G.tickStatuses(G.player);
    G.questCheck();G.progressStep();G.updateResidents();G.updatePets(dt);G.updateFields();G.temperatureStep();G.finishHomeCast();G.checkArena();G.updatePlayer(dt);G.stepGate();G.geyserStep();G.raidStep();G.updateMobs?.(dt);G.updateProjectiles?.(dt);G.updateDrops?.(dt);
    G.tickWorld();G.lifeStep(dt);G.weatherStep();G.eventStep();G.updateDefenses();G.explore?.();G.updateTime?.(dt);G.updateSurvival?.(dt);G.updateTutorial?.(dt);G.autosave?.(dt);G.updateEffects(dt);
  }
  if(new URLSearchParams(location.search).get('debug')==='1'){
    G.debug={
      speed(x){if(Number.isFinite(x))G.gameSpeed=G.clamp(x,1,20);return G.gameSpeed??1;},
      setDay(n){
        if(Number.isInteger(n)&&n>0){G.worldTime+=Math.max(0,n-G.day)*600;G.day=n;G.dawn();}
      },
      quest(step){return G.debugQuest(step);},
      unlockAll(){
        for(const key of Object.keys(G.ITEMS))G.player.seen.add(key);
        for(const key of Object.keys(G.MOBS))G.quest.codex.mobs[key]=5;
        for(const key of [...Object.keys(G.CROPS),...G.CODEX_PLANTS])if(!G.quest.codex.plants.includes(key))G.quest.codex.plants.push(key);
        G.player.stats.fish=Object.fromEntries(Object.values(G.FISH).map(f=>[f.key,f.cm]));
        for(const key of Object.values(G.REGIONS).map(r=>r.chart).filter(Boolean))if(!G.count(key))this.give(key);
      },
      grow(){
        for(const state of G.world.objData.values())if(G.CROPS[state.crop]){
          state.stageDays=G.CROPS[state.crop].days;state.matureDay=G.day;state.wilted=false;
        }
      },
      boss(key){return G.spawnBoss(key,G.player.x+5,G.player.y);},
      npc(key){
        if(!G.npcData[key])return;
        G.npcData[key].rescued=true;
        return G.openResident({key,x:G.player.x,y:G.player.y});
      },
      hearts(key,n){if(G.npcData[key])G.npcData[key].points=G.clamp(n,0,10)*10;},
      pillars(n){G.syncPillars(G.clamp(n|0,0,4));},
      tide(){return G.beginRaid();},
      perf(show){
        G.showPerf=typeof show==='boolean'?show:!G.showPerf;
        return {...G.metrics,fps:G.fps,mobs:G.mobs.length+G.animals.length,drops:G.drops.length,
          shots:G.projectiles.length,fields:G.effects.length,voices:G.music.voices};
      },
      clear(){if(G.currentRegion==='main')return G.winEnding();},
      weather(key){return G.setWeather(key,240,true);},
      event(key){return G.triggerEvent(key);},
      moon(n){if(Number.isInteger(n)&&n>=0&&n<8)G.moonOverride=n;},
      coins(n){if(Number.isFinite(n))G.player.coins=Math.max(0,Math.floor(n));},
      region(id,x,y){return G.enterRegion(id,x,y,{instant:true});},
      god(){G.godMode=!G.godMode;return G.godMode;},
      giveSet(name){
        const kits={starter:['wood_axe','wood_pick','wood_sword',['torch',10]],iron:['iron_pick','iron_sword','iron_shield','iron_helmet','iron_armor'],
          crystal:['crystal_pick','crystal_sword','star_staff'],bosskit:['iron_shield','crystal_sword','crystal_spear','wood_bow',['wood_arrow',40],['heal_potion',5]],
          potions:['potion_heal','potion_warm','potion_fire','antidote','frost_flask','poison_flask'],farm:['wood_hoe','wood_can',['wheat_seed',20],['carrot',10],'cookpot','beehive','rain_barrel','compost','shears'],fish:['wood_rod','iron_rod','angler_glove'],
          build:[['wood_wall',30],['wood_floor',30],'door','bed','big_chest'],star:['star_sword','star_shield','star_helmet','star_armor']};
        for(const item of kits[name]??[])Array.isArray(item)?this.give(...item):this.give(item);
      },
      give(key,n=1){if(Object.hasOwn(G.ITEMS,key)&&Number.isSafeInteger(n)&&n>0)G.giveOrDrop(G.stack(key,n));},
      setTime(t){if(Number.isFinite(t))G.time=(t%600+600)%600;},
      tp(x,y){
        if(!G.inside(x,y))return;
        G.player.x=G.view.x=x;G.player.y=G.view.y=y;G.explore();
      },
      spawn(key){return G.spawnNear(key,5);},
      heal(){G.player.hp=G.player.maxHp;G.player.food=20;G.player.foodDebt=G.player.regen=G.player.starve=0;},
      reveal(){G.world.explored.fill(1);G.resetMap();}
    };
  }
  G.audio.init();G.loadSettings();G.migrateSave();
  G.resetGame(G.makeWorld(G.seedFor('')));
  G.openTitle?.();
  requestAnimationFrame(frame);
})();
