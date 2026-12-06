(() => {
  const o=G.objectId,g=G.groundId,types=G.ANIMALS;
  G.animalHint=(mob,def=G.heldItem())=>{
    if(mob?.key==='glimfox'&&def?.id==='glowcap')return '喂食';
    const species=types[mob?.key];
    if(!species||!def)return '';
    if(species.food.includes(def.id))return '喂食';
    if(species.shorn&&mob.tame&&def.id==='shears')return '剪毛';
    return '';
  };
  const ready=a=>a.tame&&!a.grownAt&&(a.nextBreed??0)<=G.worldTime&&(a.fedUntil??0)>G.worldTime;
  function feed(a){
    a.fedUntil=G.worldTime+600;
    G.sound(({peepbird:'bird',hornwool:'sheep'})[a.key]??'rabbit');G.burst(a.x,a.y,'#ec87a3',5);
    if(!ready(a)||G.animals.length>=30)return;
    const mate=G.animals.find(b=>b!==a&&b.key===a.key&&ready(b)&&G.dist(a,b)<=5);
    if(!mate)return;
    a.birthAt=G.worldTime+60;mate.nextBreed=a.nextBreed=G.worldTime+1200;
  }
  G.animalInteract=(a,def=G.heldItem())=>{
    if(!a||G.dist(a,G.player)>2.2)return false;
    if(G.tameFox(a,def))return true;
    const action=G.animalHint(a,def);
    if(action==='剪毛'){
      if((a.woolAt??0)>G.worldTime){G.note('羊毛还没长回来');return true;}
      a.woolAt=G.worldTime+600;
      G.giveOrDrop(G.stack('wool',1+Math.floor(Math.random()*2)));G.wearTool();
      G.sound('harvest');return true;
    }
    if(action!=='喂食')return false;
    if(!a.tame){
      if(G.animals.length>=30){G.note('这个区域最多养 30 只动物');return true;}
      const index=G.mobs.indexOf(a);if(index<0)return true;
      G.mobs.splice(index,1);G.animals.push(a);
      a.tame=true;a.friendly=true;a.productDay=G.day;
      G.note('驯养了'+G.MOBS[a.key].name);
    }
    G.consumeSelected();feed(a);return true;
  };
  G.animalDawn=(world,region)=>{
    for(const a of world.animals){
      const from=Math.max(a.productDay??G.day-1,G.day-3);
      if(!types[a.key]||from>=G.day)continue;
      a.pending??={};
      for(let day=from+1;day<=G.day;day++){
        const rng=G.mulberry32(world.seed^day*1441^Math.floor(a.x*103+a.y*653));
        for(const [id,chance] of types[a.key].product){
          if(rng()<chance)a.pending[id]=Math.min(3,(a.pending[id]||0)+1);
        }
      }
      a.productDay=G.day;
      for(const [i,state] of world.objData){
        if(world.obj[i]!==o.feeder||Math.hypot(i%world.w+.5-a.x,Math.floor(i/world.w)+.5-a.y)>5)continue;
        const j=state.items.findIndex(s=>types[a.key].food.includes(s?.id));
        if(j<0)continue;
        if(--state.items[j].count===0)state.items[j]=null;
        if(world===G.world)feed(a);
        else a.fedUntil=G.worldTime+600;
        break;
      }
    }
  };
  function tickAnimal(a,dt){
    if(a.grownAt<=G.worldTime)delete a.grownAt;
    if(a.birthAt<=G.worldTime){
      if(G.animals.length<30&&G.canAddMob())G.animals.push({key:a.key,x:a.x,y:a.y,radius:a.radius,
        tame:true,friendly:true,grownAt:G.worldTime+600,productDay:G.day});
      delete a.birthAt;
    }
    if(a.pending&&G.dist(a,G.player)<=3){
      for(const [id,count] of Object.entries(a.pending))if(count>0)G.drop(G.stack(id,count),a.x,a.y,{force:.25});
      delete a.pending;
    }
    if(!a.dirAt||a.dirAt<=G.clock){
      a.dirAt=G.clock+1.3+Math.random()*3;a.dir=Math.random()*Math.PI*2;
    }
    const mother=a.grownAt&&G.animals.find(b=>b!==a&&b.key===a.key&&!b.grownAt&&G.dist(a,b)<6);
    const angle=mother&&G.dist(a,mother)>1.4?Math.atan2(mother.y-a.y,mother.x-a.x):a.dir;
    G.move(a,Math.cos(angle)*dt*.52,Math.sin(angle)*dt*.52,a.grownAt?a.radius*.6:a.radius,'mob');
  }
  G.updateAnimals=dt=>{for(const a of G.animals.slice())if(types[a.key])tickAnimal(a,dt);};
  function enoughFlowers(i){
    const w=G.world,x=i%w.w,y=Math.floor(i/w.w);
    let flowers=0;
    for(let b=y-6;b<=y+6;b++)for(let a=x-6;a<=x+6;a++){
      if(!G.inside(a,b)||Math.hypot(a-x,b-y)>6)continue;
      const j=G.index(a,b),id=w.obj[j];
      if(id===o.flower||id===o.flowerpot&&Number.isInteger(w.objData.get(j)?.c)||w.ground[j]===g.meadow)flowers++;
      if(flowers>=4)return true;
    }
    return false;
  }
  G.tickHives=()=>{
    for(const [i,state] of G.world.objData){
      if(G.world.obj[i]!==o.beehive)continue;
      if(!enoughFlowers(i)){state.nextHoney=G.worldTime+900;continue;}
      if(state.nextHoney>G.worldTime)continue;
      const produced=Math.floor((G.worldTime-state.nextHoney)/900)+1;
      state.honey=Math.min(3,state.honey+produced);state.nextHoney+=900*produced;
    }
  };
  G.harvestHoney=(t,state)=>{
    if(!state.honey){G.note(enoughFlowers(t.i)?'蜂蜜还没酿好':'周围需要至少 4 朵花');return;}
    G.giveOrDrop(G.stack('honey',state.honey));
    for(let n=0;n<state.honey;n++)if(Math.random()<.5)G.giveOrDrop(G.stack('wax'));
    G.player.stats.honey=(G.player.stats.honey||0)+state.honey;state.honey=0;
    G.sound('harvest');
  };
  G.spawnFarmAnimal=(terrain,counts)=>{
    if(G.currentRegion!=='main'||G.time>=360||![g.grass,g.meadow].includes(terrain))return null;
    const pick=Math.random()<.57?'peepbird':'hornwool';
    return (counts[pick]||0)<(pick==='peepbird'?6:4)?pick:null;
  };
})();
