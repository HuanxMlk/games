(() => {
  const o=G.objectId,g=G.groundId;
  const watered=ground=>ground===g.tilled_wet;
  const tillable=ground=>ground===g.tilled||watered(ground);
  const groundAt=t=>G.world.ground[t.i],objectAt=t=>G.world.obj[t.i];
  const stateAt=t=>G.world.objData.get(t.i);
  const heldStack=()=>G.player.inv[G.player.selected];
  const baseCrop=state=>G.CROPS[state?.crop];
  const stage=(state,def=baseCrop(state))=>!def?0:Math.min(3,Math.floor((state.stageDays||0)/def.days*3));
  G.cropStage=stage;
  const canWaterCell=t=>t.inside&&tillable(groundAt(t));
  const canFill=t=>t.inside&&(objectAt(t)===o.rain_barrel||['deep_water','water','marsh_water'].includes(G.GROUNDS[groundAt(t)]?.key));
  G.farmHint=(t,def=G.heldItem())=>{
    if(!t.inside)return '';
    const obj=objectAt(t),ground=groundAt(t),state=stateAt(t);
    if(def?.water&&canFill(t))return '装水';
    if(def?.water&&tillable(ground)&&!watered(ground))return heldStack().dur?'浇水':'水壶空了';
    if(obj===o.crop)return state?.wilted||stage(state)===3?'收获':def?.id==='compost_soil'?'施肥':'查看作物';
    if(!obj&&tillable(ground)&&def?.crop)return '播种';
    if(obj===o.beehive)return '收蜂蜜';
    if(obj===o.compost)return '堆肥';
    return '';
  };
  G.markTilled=t=>{G.world.ground[t.i]=g.tilled;G.setObject(t.i,0,{tilledDay:G.day});};
  const moist=(world,i,day)=>{
    const state=world.objData.get(i)??{};
    state.wetDay=day;state.tilledDay??=day;world.objData.set(i,state);
    world.ground[i]=g.tilled_wet;
  };
  G.rainOnFarm=()=>{
    const world=G.world;
    for(const [i] of world.objData){
      if(tillable(world.ground[i])){moist(world,i,G.day);G.paintMapCell(i);}
      if(world.obj[i]===o.rain_barrel){
        const state=world.objData.get(i);state.water=30;
      }
    }
  };
  function canGrow(world,i,region,def){
    if(def.banned?.includes(region))return 0;
    if(def.starLight){
      const x=i%world.w,y=Math.floor(i/world.w);
      for(let b=y-6;b<=y+6;b++)for(let a=x-6;a<=x+6;a++){
        if(!G.inside(a,b,world)||Math.hypot(a-x,b-y)>6)continue;
        if([o.lantern,o.color_lamp].includes(world.obj[G.index(a,b,world)]))return 1;
      }
      return 0;
    }
    return !def.fertile||def.fertile.includes(region)?1:.5;
  }
  G.farmDawn=(world,region,dormant=false)=>{
    for(const [i,state] of world.objData){
      if(!tillable(world.ground[i]))continue;
      const def=baseCrop(state);
      if(def&&state.wild)continue;
      if(def){
        const multiplier=canGrow(world,i,region,def);
        state.stageDays??=0;
        for(let day=Math.max((state.lastDawn??G.day-1)+1,G.day-20);day<=G.day;day++){
          if(stage(state,def)===3){
            state.matureDay??=day-1;
            if(day-state.matureDay>=3)state.wilted=true;
            if(state.wilted)break;
            continue;
          }
          const rain=dormant&&G.farmRainChance?.(region,day-1,world.seed);
          state.stageDays+=multiplier*(state.wetDay===day-1||rain?1:.5);
          if(stage(state,def)===3)state.matureDay=day;
        }
        state.lastDawn=G.day;
      }else if(G.day-(state.tilledDay??G.day)>=3&&(state.wetDay??-1)<G.day-1){
        world.ground[i]=g.dirt;world.objData.delete(i);
      }
      if(watered(world.ground[i])&&state.wetDay<G.day)world.ground[i]=g.tilled;
      if(world===G.world)G.paintMapCell(i);
    }
  };
  function water(t,def){
    const stack=heldStack();
    if(!stack.dur){G.note('水壶空了，去水边装水');return;}
    const p=G.player,[dx,dy]=G.directions[p.facing],width=def.water.size;
    for(let k=0;k<width&&stack.dur>0;k++){
      const offset=width===1?0:k-1,cell=G.cellTarget(t.x+dy*offset,t.y+dx*offset);
      if(!canWaterCell(cell)||watered(groundAt(cell)))continue;
      moist(G.world,cell.i,G.day);G.paintMapCell(cell.i);stack.dur--;
    }
    G.inventoryChanged();G.sound('water');
  }
  function fill(t,def){
    const item=heldStack(),state=stateAt(t);
    if(objectAt(t)===o.rain_barrel){
      const n=Math.min(state.water,def.water.uses-item.dur);
      if(n<=0){G.note(state.water?'水壶已经满了':'桶里没有雨水');return;}
      state.water-=n;item.dur+=n;
    }else item.dur=def.water.uses;
    G.note('已装水');G.sound('water');G.inventoryChanged();
  }
  function plant(t,def){
    const data=G.CROPS[def.crop],prior=stateAt(t);
    if(data.banned?.includes(G.currentRegion)){G.note('这里的气候不适合这种作物');return;}
    const state={...prior,crop:def.crop,plantedAt:G.worldTime,lastDawn:G.day,stageDays:0,fert:-1};
    G.setObject(t.i,o.crop,state);G.consumeSelected();G.sound('place');
  }
  function harvest(t,state,def){
    const drops=state.wilted?[['fiber',1]]:[[state.crop,...def.count]];
    if(!state.wilted&&def.seed!==state.crop&&!def.repeat)drops.push(state.wild?[def.seed,3]:[def.seed,1,def.starLight?1:2]);
    G.rollDrops(drops,t.x+.5,t.y+.5,{force:.8});
    G.sound('harvest');G.burst(t.x+.5,t.y+.5,def.color,8);
    if(def.repeat&&!state.wilted){
      state.stageDays=def.days-def.repeat;state.lastDawn=G.day;delete state.matureDay;state.fert=-1;
    }else G.setObject(t.i,0,{tilledDay:G.day,wetDay:state.wetDay});
    const stats=G.player.stats;stats.harvests=(stats.harvests||0)+1;
    stats.crops??={};stats.crops[state.crop]=(stats.crops[state.crop]||0)+1;
  }
  function compost(t,def,state){
    const ready=state.ready.filter(time=>time<=G.worldTime);
    if(ready.length){
      state.ready=state.ready.filter(time=>time>G.worldTime);
      G.giveOrDrop(G.stack('compost_soil',ready.length));G.sound('harvest');return;
    }
    if(!def?.plant&&def?.id!=='fiber'){G.note('用 5 份植物材料换 1 份腐殖土');return;}
    if(state.ready.length>=5){G.note('堆肥箱已经满了');return;}
    state.feed++;
    if(state.feed>=5){state.feed=0;state.ready.push(G.worldTime+600);}
    G.consumeSelected();G.sound('place');G.note('已加入堆肥 · '+state.feed+'/5');
  }
  G.farmInteract=(t,def=G.heldItem(),primary=false)=>{
    if(!t.inside||!t.near)return false;
    const obj=objectAt(t),ground=groundAt(t),state=stateAt(t);
    if(def?.water){
      if(tillable(ground)){water(t,def);return true;}
      if(!primary&&canFill(t)){fill(t,def);return true;}
    }
    if(obj===o.crop){
      const data=baseCrop(state);
      if(!data)return true;
      if(def?.id==='compost_soil'&&stage(state,data)<3&&!state.wilted){
        if(state.fert===stage(state,data)){G.note('这一阶段已经施过肥');return true;}
        state.stageDays+=1;state.fert=stage(state,data);
        if(state.fert===3)state.matureDay=G.day;
        G.consumeSelected();G.sound('water');return true;
      }
      if(stage(state,data)===3||state.wilted){
        if(primary||G.touchMode)harvest(t,state,data);
        else G.note(state.wilted?'作物已枯萎，左键收取':'已经成熟，左键收获');
      }else{
        const grows=canGrow(G.world,t.i,G.currentRegion,data);
        G.note(grows?data.name+'还要约 '+Math.ceil((data.days-state.stageDays)/grows)+' 天':'星露草需要附近的星光灯或彩灯');
      }
      return true;
    }
    if(!primary&&!obj&&tillable(ground)&&def?.crop){plant(t,def);return true;}
    if(!primary&&obj===o.compost){compost(t,def,state);return true;}
    if(!primary&&obj===o.beehive){G.harvestHoney(t,state);return true;}
    return false;
  };
  G.lifeBuildingState=(t,id)=>{
    if(id===o.beehive)return {honey:0,nextHoney:G.worldTime+900};
    if(id===o.compost)return {feed:0,ready:[]};
    if(id===o.rain_barrel)return {water:0};
    return null;
  };
  G.farmNight=()=>{
    const w=G.world,p=G.player;
    if(!G.isNight()||w.ratNight===G.day||!G.difficultyRules().night)return;
    const crops=[];
    for(const [i,state] of w.objData)if(state.crop&&!state.wilted&&Math.hypot(i%w.w+.5-p.x,Math.floor(i/w.w)+.5-p.y)<=30)crops.push(i);
    if(crops.length<4)return;
    w.ratNight=G.day;
    for(let k=0;k<1+Math.floor(Math.random()*3);k++){
      const m=G.spawnNear('night_rat',12);
      if(m)m.cropTarget=crops[k%crops.length];
    }
  };
  G.ratBehavior=(rat,dt)=>{
    const w=G.world;
    if(!G.isNight()){rat.hp-=dt*5;return;}
    let best=Infinity,target=null;
    for(const [i,state] of w.objData){
      if(!state.crop||state.wilted)continue;
      const x=i%w.w+.5,y=Math.floor(i/w.w)+.5,d=Math.hypot(rat.x-x,rat.y-y);
      if(d>30||d>=best)continue;
      let guarded=false;
      for(let b=Math.floor(y)-6;b<=y+6&&!guarded;b++)for(let a=Math.floor(x)-6;a<=x+6;a++){
        if(G.inside(a,b)&&Math.hypot(a+.5-x,b+.5-y)<=6&&w.obj[G.index(a,b)]===o.scarecrow){guarded=true;break;}
      }
      if(!guarded&&G.lineClear(rat.x,rat.y,x,y)){best=d;target={i,x,y,state};}
    }
    if(!target)return;
    if(best>.6){
      G.move(rat,(target.x-rat.x)/best*2.7*dt,(target.y-rat.y)/best*2.7*dt,rat.radius,'mob');
      rat.gnawAt=0;return;
    }
    rat.gnawAt||=G.clock+3;
    if(rat.gnawAt<=G.clock){
      rat.gnawAt=G.clock+6;target.state.stageDays=Math.max(0,target.state.stageDays-1);delete target.state.matureDay;
      G.burst(target.x,target.y,'#ae925d',5);
    }
  };
})();
