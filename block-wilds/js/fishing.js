(() => {
  const current=()=>G.player.fishing;
  const weighted=entries=>{
    let roll=Math.random()*entries.reduce((a,[,n])=>a+n,0);
    return entries.find(([,weight])=>(roll-=weight)<0)?.[0]??entries.at(-1)?.[0];
  };
  const waterKey=t=>G.GROUNDS[G.world.ground[t.i]]?.key;
  G.fishingWater=(t,def=G.heldItem())=>t.inside&&def?.rod&&(
    ['deep_water','water','marsh_water','cave_water'].includes(waterKey(t))||
    G.world.obj[t.i]===G.objectId.ice_hole&&G.objectId.ice_hole!=null||
    waterKey(t)==='lava'&&def.id==='star_rod');
  const conditions={
    day:()=>!G.isNight(),night:()=>G.isNight(),
    rain:()=>['rain','storm'].includes(G.weather?.key),
    fog:()=>G.weather?.key==='fog',snow:()=>['snow','blizzard'].includes(G.weather?.key),
    aurora:()=>G.weather?.key==='aurora'&&G.isNight(),
    noon:()=>G.time>=150&&G.time<=210&&(!G.weather||G.weather.key==='clear'),
    lava:s=>s.water==='lava',lava_night:s=>s.water==='lava'&&G.isNight(),
    abyss:s=>s.water==='deep_water'&&G.isNight()&&(G.moonPhase?.()??(G.day-1)%8)===0&&
      (G.litPillarCount?.()??0)>=3&&!G.player.stats.fish?.abyss_shade
  };
  function pickLoot(state){
    const roll=Math.random(),lucky=G.hasAccessory('lucky_shell')||G.hasStatus(G.player,'fortune'),threshold=lucky?.06:.03;
    if(roll<threshold)return {item:weighted(G.fishingTreasure),difficulty:1,treasure:true};
    if(roll<threshold+.12)return {item:weighted(G.fishingJunk),difficulty:1};
    const pool=Object.values(G.FISH).filter(def=>{
      const same=def.region===G.currentRegion||def.region==='sea'&&['deep_water','water'].includes(state.water)&&G.currentRegion!=='cavern';
      return same&&(!def.condition||conditions[def.condition](state));
    }).map(def=>[def,def.weight]);
    const fish=weighted(pool)??G.FISH.silverfin;
    return {item:[fish.key,1],fish,difficulty:fish.difficulty};
  }
  G.stopFishing=(message='')=>{
    if(!current())return;
    G.player.fishing=null;
    if(message)G.note(message);
  };
  G.startFishing=(t,def=G.heldItem())=>{
    if(!G.fishingWater(t,def)||Math.hypot(G.player.x-t.x-.5,G.player.y-t.y-.5)>5)return false;
    if(current()){G.stopFishing('收起了鱼竿');return true;}
    const p=G.player,weather=G.weather?.key,rain=['rain','storm'].includes(weather);
    const delay=(3+Math.random()*9)*(G.hasAccessory('tide_ring')?.7:1)*(rain?.8:1);
    p.fishing={stage:'cast',x:t.x+.5,y:t.y+.5,water:waterKey(t),sx:p.x,sy:p.y,
      castAt:G.clock,biteAt:G.clock+delay+.4,rod:def.id,serial:G.input.serial};
    G.faceDirection(...G.combatDirection(t.x+.5,t.y+.5));G.sound('shoot');
    return true;
  };
  G.fishPosition=state=>{
    const t=(G.clock-state.started)/(state.period/2);
    return 1-Math.abs(1-t%2);
  };
  function resetZone(state){
    state.center=state.width/2+.07+Math.random()*(.86-state.width);
  }
  function land(state){
    const p=G.player,{item,fish,treasure}=state.loot;
    G.giveOrDrop(G.stack(...item));
    if(treasure)p.coins+=20+Math.floor(Math.random()*41);
    if(fish){
      const cm=Math.max(1,Math.round(fish.cm*(.7+Math.random()*.6))),stats=p.stats;
      stats.fish??={};const best=stats.fish[fish.key]??0;
      stats.fish[fish.key]=Math.max(best,cm);
      G.banner={text:fish.name+' · '+cm+' 厘米',sub:best?'':'新！',until:G.clock+2.5};
      stats.fishCount=(stats.fishCount||0)+1;
    }else G.note((treasure?'钓到小宝箱：':'钓到：')+G.ITEMS[item[0]].name);
    G.burst(state.x,state.y,'#aeeafa',15);
    G.sound('fishCatch');G.stopFishing();G.wearTool();
  }
  G.fishAct=()=>{
    const s=current();if(!s)return false;
    if(s.stage==='cast'||s.stage==='wait'){G.stopFishing('收起了鱼竿');return true;}
    if(s.stage==='bite'){
      if(s.until<G.clock){G.stopFishing('鱼跑了');return true;}
      const [width,period,count]=G.fishingPace[s.loot.difficulty-1];
      Object.assign(s,{stage:'game',started:G.clock,until:G.clock+10,width:width*G.heldItem().rod*(G.hasAccessory('angler_glove')?1.25:1),
        period,required:count,hit:0,miss:0});
      resetZone(s);return true;
    }
    const success=Math.abs(G.fishPosition(s)-s.center)<=s.width/2;
    s.flash=G.clock+.18;s.success=success;
    if(success){
      s.hit++;G.sound('fishHit');
      if(s.hit>=s.required)land(s);else resetZone(s);
    }else{
      s.miss++;G.sound('fishMiss');
      if(s.miss>=3)G.stopFishing('鱼挣脱了');
    }
    return true;
  };
  G.updateFishing=()=>{
    const s=current();
    if(!s)return;
    if(G.dead||G.regionTransition||G.player.roll||G.heldItem()?.id!==s.rod||G.dist(s,G.player)>5.5){
      G.stopFishing();return;
    }
    if(s.stage==='cast'&&G.clock-s.castAt>=.4){s.stage='wait';G.sound('bobber');}
    if(s.stage==='wait'&&G.clock>=s.biteAt){
      s.stage='bite';s.loot=pickLoot(s);s.until=G.clock+.8;G.sound('bite');
    }else if((s.stage==='bite'||s.stage==='game')&&G.clock>s.until)G.stopFishing('鱼跑了');
  };
  G.drawFishing=ctx=>{
    const s=current();if(!s)return;
    const {left,top,tile}=G.view,p=G.player;
    const progress=s.stage==='cast'?G.clamp((G.clock-s.castAt)/.4,0,1):1;
    const x=(s.sx+(s.x-s.sx)*progress)*tile-left;
    const y=(s.sy+(s.y-s.sy)*progress)*tile-top-Math.sin(progress*Math.PI)*tile*.5;
    const px=p.x*tile-left,py=p.y*tile-top;
    ctx.strokeStyle='#e2d7b9bf';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px+3,py-4);ctx.lineTo(x,y);ctx.stroke();
    ctx.fillStyle=s.stage==='bite'?'#f7d889':'#e67863';ctx.fillRect(x-3,y-3,6,5);
    ctx.strokeStyle='#9de4eb';ctx.beginPath();ctx.ellipse(x,y+2,6+Math.sin(G.visualTime*5)*3,3,0,0,Math.PI*2);ctx.stroke();
    if(s.stage==='bite'){
      ctx.font='bold 22px sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffe08c';
      ctx.fillText('！',px,py-26);return;
    }
    if(s.stage!=='game')return;
    const w=160,h=16,l=px-w/2,t=py-48;
    ctx.fillStyle=s.flash>G.clock?(s.success?'#299453':'#a34158'):'#182338';ctx.fillRect(l-3,t-3,w+6,h+6);
    ctx.fillStyle='#27475a';ctx.fillRect(l,t,w,h);
    ctx.fillStyle='#79cb8b';ctx.fillRect(l+(s.center-s.width/2)*w,t,w*s.width,h);
    ctx.fillStyle='#fff7ce';ctx.fillRect(l+G.fishPosition(s)*w-1,t-2,3,h+4);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px sans-serif';
    ctx.fillText(s.hit+' / '+s.required+'    失误 '+s.miss+' / 3',px,t-13);
  };
})();
