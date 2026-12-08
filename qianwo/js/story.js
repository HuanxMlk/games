(() => {
  'use strict';
  const D=G.data,T=G.terrain,V=D.world;
  let props=[];
  let progress;
  let gates={};
  let lastQuest=-1;
  let objectiveOpen=false;
  const objective=G.hud.objective;
  objective.style.pointerEvents='auto';
  objective.setAttribute('role','button');
  objective.tabIndex=0;
  objective.addEventListener('keydown',event=>{
    if(event.key===' '||event.key==='Enter'){event.preventDefault();objective.click();}
  });
  objective.addEventListener('click',()=>{
    objectiveOpen=!objectiveOpen;
    display(true);
  });

  function add(kind,position,extra={}){
    const item=G.entity(kind,position.x,position.y,extra);
    props.push(item);
    return item;
  }
  function newProgress(){return {step:1,claims:{},southUntil:0,southEntered:false,southOpen:false,westOpen:false,northOpen:false,
    altar:0,abyssOpen:false,bossRetry:0,bossWon:false,logged:false,meadow:false,meadowCheck:0,bells:{},learned:0,earned:0,
    sent:false,built:false,wood:false,ending:0};}
  function roomSouth(x,y){return x>=97&&x<=107&&y>=140&&y<=146;}
  function roomHeart(x,y){return x>=47&&x<=57&&y>=91&&y<=100;}
  function chamber(x,y){return Math.hypot(x-D.places.abyss.x,y-D.places.abyss.y)<13.35||roomHeart(x,y);}
  function southAccess(){return progress.southOpen||G.clock<progress.southUntil;}
  function blocked(x,y,ax,ay){
    if(!progress)return false;
    if(roomSouth(x,y)&&!roomSouth(ax,ay)&&(!southAccess()||G.tide.level>-4))return true;
    if(chamber(x,y)&&!chamber(ax,ay)&&!progress.abyssOpen)return true;
    return false;
  }
  function plateAt(x,y){return props.find(item=>item.kind==='plate'&&item.x===x&&item.y===y);}
  function isNewMoon(){return G.tide.prediction().phase===0;}
  function canUse(item,actor){
    if(item.city&& !item.open && (!isNewMoon()||G.tide.level>-7)){
      if(actor===G.player)G.say(D.text.waitNorth);
      return false;
    }
    return true;
  }

  function refreshLandmarks(){
    const gate=props.find(item=>item.kind==='southGate');
    if(gate)gate.open=southAccess();
    const abyss=props.find(item=>item.kind==='abyssGate');
    if(abyss)abyss.open=progress.abyssOpen;
    for(const item of props)if(item.kind==='relic')item.hidden=!!progress.claims[item.site];
  }
  function claim(item){
    const key=item.site;
    if(progress.claims[key])return false;
    if(key==='south'&&!southAccess()){G.say(D.text.waitSouth);return false;}
    if(key==='west'&&!progress.westOpen){G.say(D.text.westSeal);return false;}
    if(key==='north'&&!progress.northOpen){G.say(D.text.northSeal);return false;}
    progress.claims[key]=true;
    G.player.abilities[item.ability]=true;
    G.items.add(G.player,'key',1);
    if(key==='north')G.build.unlock('echoBell');
    G.say(D.text.rewards,item,3);
    G.audio.effect('formed');
    refreshLandmarks();
    G.emit('relic',key);
    return true;
  }
  function deliver(actor,altar){
    if(progress.westOpen)return false;
    if(progress.altar===3&&actor.kind!=='echo'){
      if(G.items.count(actor,'stone'))G.emit('performed',actor,{type:'put',material:'stone',targetKind:'altar',x:altar.x,y:altar.y});
      G.say(D.text.westEcho,altar);
      return false;
    }
    if(!G.items.use(actor,'stone')){
      if(actor===G.player)G.say(D.text.needStone);
      return false;
    }
    progress.altar++;
    G.emit('performed',actor,{type:'put',material:'stone',targetKind:'altar',x:altar.x,y:altar.y});
    G.audio.effect('drop');
    if(progress.altar===4){
      progress.westOpen=true;
      G.audio.effect('formed');
      G.say(D.text.pressureOpen,altar);
    }else if(actor===G.player)G.say('石 '+progress.altar+'/4',altar);
    return true;
  }
  function strikeBell(item,actor){
    if(progress.northOpen)return true;
    if(G.tide.wet(item.x,item.y)){if(actor===G.player)G.say(D.text.waitNorth);return false;}
    progress.bells[item.id]=G.clock;
    item.flash=G.clock+1.5;
    G.audio.effect('bell');
    G.emit('performed',actor,{type:'use',action:'ancientBell',targetKind:'ancientBell',mechanism:true,x:item.x,y:item.y});
    const times=props.filter(prop=>prop.kind==='ancientBell').map(prop=>progress.bells[prop.id]??-100);
    if(times.every(t=>G.clock-t<=1.5+1e-7)){
      progress.northOpen=true;
      G.say(D.text.pressureOpen,item);
      G.audio.effect('formed');
    }
    return true;
  }
  function trigger(item,actor){
    if(item.kind==='ancientBell')return strikeBell(item,actor);
    if(item.kind==='trialBell')return G.trials.strike(item,actor);
    if(item.kind==='pillar')return G.boss?.strikePillar(item,actor);
    if(item.kind==='plate')return true;
    return false;
  }
  function mechanismTargets(step,actor){
    const command=G.echoPlayback.command;
    const candidates=[...props,...(G.boss?.props||[]),...G.trials.mechanisms].filter(item=>item.kind===step.targetKind&&!item.hidden &&
      (!command?.claims.has(item.id)||command.claims.get(item.id)===actor.id));
    const direct=candidates.filter(item=>item.x===step.x&&item.y===step.y);
    return direct.length?direct:candidates.filter(item=>G.distance(item,step)<=6);
  }
  function claimMechanism(item,actor,command){if(command?.actors.has(actor))command.claims.set(item.id,actor.id);}
  function enterGate(){
    if(progress.abyssOpen){G.say(D.text.waitAbyss);return;}
    if(G.keys<3){G.say(D.text.needKeys);return;}
    progress.abyssOpen=true;
    refreshLandmarks();
    G.audio.effect('formed');
  }

  function display(force=false){
    if(!progress)return;
    const value=progress.ending?0:progress.step;
    if(!force&&value===lastQuest)return;
    lastQuest=value;
    if(!value){objective.textContent='';return;}
    const entry=D.story[value-1];
    const keys='●'.repeat(G.keys)+'○'.repeat(3-G.keys);
    objective.textContent=keys+'  '+entry[0]+(objectiveOpen?' · '+entry[1]:'');
  }
  function check(){
    if(progress.ending)return;
    if(G.items.count(G.player,'wood')>=2)progress.wood=true;
    const p=progress;
    const checks=[p.wood,p.built,G.tide.day>=2,p.earned>=2,G.build.capacity>0,p.sent,
      p.meadow||G.tide.day>=3,p.learned>=2,G.tide.day>=6,p.claims.south,p.claims.west,p.claims.north,
      G.boss?.active||p.bossWon,p.bossWon,false];
    while(p.step<15&&checks[p.step-1])p.step++;
    if(p.step>=8&&p.step<=12) {
      if(G.tide.day>=6&&!p.claims.south)p.step=10;
      else if(p.claims.south&&!p.claims.west)p.step=11;
      else if(p.claims.west&&!p.claims.north&&p.claims.south)p.step=12;
    }
    display();
  }
  function scripts(){
    if(!progress)return;
    const actors=[G.player,...G.echoes.list.filter(actor=>actor.state!=='shattered')];
    const plates=props.filter(item=>item.kind==='plate');
    for(const plate of plates)plate.pressed=actors.some(actor=>actor.gx===plate.x&&actor.gy===plate.y&&!actor.dead);
    if(G.tide.level<=-4&&plates.every(plate=>plate.pressed)&&!progress.southOpen){
      if(progress.southUntil<=G.clock)G.audio.effect('build');
      progress.southUntil=G.clock+10;
    }
    if(roomSouth(G.player.gx,G.player.gy)&&G.clock<progress.southUntil){
      progress.southEntered=true;
      progress.southOpen=true;
    }
    const {gx:x,gy:y}=G.player;
    if(chamber(x,y)&&progress.abyssOpen&&roomHeart(x,y)&&isNewMoon()&&G.tide.t>=D.tide.lowAt&&
      G.tide.t<D.tide.riseAt&&G.tide.level<=-7&&G.tide.day>=progress.bossRetry&&!progress.bossWon&&!G.boss?.active){
      G.boss?.start();
    }
    for(const item of props)if(item.kind==='plate')item.h=T.height(item.x,item.y);
    refreshLandmarks();
    check();
  }

  function initialPools(){
    const pools=[];
    for(let y=18;y<=28;y++)for(let x=73;x<=88;x++){
      if(T.height(x,y)<-1)pools.push([T.index(x,y),-1]);
    }
    for(let y=109;y<=113;y++)for(let x=86;x<=90;x++)pools.push([T.index(x,y),2.5]);
    G.tide.restore(pools);
  }
  G.story={blocked,canUse,plateAt,deliver,trigger,mechanismTargets,claimMechanism,chamber,roomHeart,claim,check,
    get progress(){return progress;},get props(){return props;},get gates(){return gates;},
    jump(step){
      progress.step=G.clamp(step,1,15);
      progress.wood=progress.built=progress.sent=step>6;
      if(step>7)progress.earned=2;
      if(step>9)progress.learned=2;
      display(true);
    }
  };
  G.on('world',()=>{
    props=[];gates={};progress=newProgress();lastQuest=-1;objectiveOpen=false;
    gates.city=G.build.install('gate',V.gates.north.x,V.gates.north.y,{fixed:true,city:true,sill:-7});
    G.build.install('gate',88,108,{fixed:true});
    G.build.install('echoBell',80,24,{fixed:true});
    for(const position of V.plates)add('plate',position);
    for(const position of V.bells)add('ancientBell',position);
    add('southGate',V.gates.south);
    add('abyssGate',V.gates.abyss);
    add('altar',V.altar);
    for(const [site,position] of Object.entries(V.rewards))add('relic',position,{site,ability:position.ability});
    G.tide.level=G.tide.at(G.tide.t);
    initialPools();
    display(true);
  });
  G.on('interactables',items=>items.push(...props));
  G.resources.on('plate',item=>G.resources.approach(G.player,item,()=>true,{range:0}));
  G.resources.on('southGate',item=>G.resources.approach(G.player,item,actor=>{
    if(!southAccess())G.say(D.text.waitSouth);
    else G.actor.route(actor,{x:item.x,y:item.y+2});
  }));
  G.resources.on('abyssGate',item=>G.resources.approach(G.player,item,enterGate));
  G.resources.on('altar',item=>G.resources.approach(G.player,item,actor=>deliver(actor,item)));
  G.resources.on('relic',item=>G.resources.approach(G.player,item,()=>claim(item)));
  G.resources.on('ancientBell',item=>G.resources.approach(G.player,item,actor=>strikeBell(item,actor)));
  G.on('step',scripts);
  G.on('built',item=>{if(item.kind==='yard')progress.built=true;});
  G.on('learned',kind=>{if(D.world.ancient.some(entry=>entry.kind===kind))progress.learned++;});
  G.on('income',(source,n)=>{if(source==='crystal'||source==='firstNight')progress.earned+=n;});
  G.on('performed',(actor,step)=>{
    if(actor.kind==='echo'&&step.type==='put'&&step.material==='wood'&&step.targetKind==='yard')progress.sent=true;
    if(step.type==='act'&&(step.action==='raise'||step.action==='dig')){
      const key=step.action==='raise'?'raised':'dug';
      G.stats[key]=(G.stats[key]||0)+1;
    }
  });
  G.on('dawn',day=>{
    if(day===2)G.say(D.text.secondDay,G.home);
    if(day<3||progress.meadow)return;
    G.tide.ensureSpill();
    const high=G.tide.prediction(day-1).high;
    const guarded=V.meadowRim.every(p=>T.height(p.x,p.y)>=Math.min(12,high+1));
    const p=D.places.meadow;
    if(guarded&&G.tide.spill[T.index(p.x,p.y)]>=high&&!G.tide.wet(p.x,p.y)){
      progress.meadow=true;
      for(const [dx,dy] of [[-3,-2],[2,-2],[-2,1],[2,1]]){
        const x=p.x+dx,y=p.y+dy;
        if(!G.resourceIndex.at(x,y).length)G.trees.push(G.entity('tree',x,y,{hits:D.resources.treeHits,scale:.64}));
      }
      G.resources.refresh();
      G.emit('meadowReveal');
    }
  });
  G.on('dusk',day=>{
    if(day===6)G.hints.show('campWarning',G.home);
    if((day+2)%8===0)G.hints.show('newMoon',G.home);
  });
  G.on('pack',state=>{
    state.story={...progress,bells:{},southUntil:0};
    state.ending=progress.ending;
  });
  G.on('restore',state=>{
    progress={...newProgress(),...state.story,ending:state.ending||0};
    gates.city=G.structs.find(item=>item.city);
    refreshLandmarks();
    display(true);
  });
})();

G.on('drawEntity',(g,item)=>{
  const C=G.camera;
  const s=C.cell;
  const p=C.screen(item.x,item.y,item.h);
  if(item.kind==='plate'){
    const tint=item.pressed?'#e7d9ad':'#9a97a1';
    G.render.ellipse(g,p.x,p.y,s*.45,s*.26,'#5d5666');
    G.render.ellipse(g,p.x,p.y-2,s*.36,s*.17,tint);
  }else if(item.kind==='southGate'||item.kind==='abyssGate'){
    const height=item.kind==='abyssGate'?1.6:1.15;
    G.render.polygon(g,'#686477',[[p.x-s*.72,p.y],[p.x-s*.64,p.y-s*height],[p.x-s*.33,p.y-s*(height+.24)],[p.x+s*.33,p.y-s*(height+.24)],[p.x+s*.64,p.y-s*height],[p.x+s*.72,p.y],[p.x+s*.38,p.y],[p.x+s*.30,p.y-s*(height-.32)],[p.x-s*.30,p.y-s*(height-.32)],[p.x-s*.38,p.y]]);
    if(!item.open)G.render.polygon(g,'#a4a0aa',[[p.x-s*.38,p.y],[p.x-s*.30,p.y-s*(height-.32)],[p.x+s*.30,p.y-s*(height-.32)],[p.x+s*.38,p.y]]);
  }else if(item.kind==='altar'){
    G.render.polygon(g,'#9a9199',[[p.x-s*.56,p.y],[p.x-s*.47,p.y-s*.58],[p.x+s*.47,p.y-s*.58],[p.x+s*.55,p.y]]);
    const stones=G.story.progress.altar;
    for(let i=0;i<4;i++){
      const x=p.x+(i-1.5)*s*.19;
      if(i<stones)G.items.glyph(g,'stone',x,p.y-s*.46,s*.26);
      else G.render.ellipse(g,x,p.y-s*.46,s*.06,s*.04,'#60566a');
    }
  }else if(item.kind==='ancientBell'){
    const color=item.flash>G.clock?'#fff1a4':'#c39c66';
    G.render.polygon(g,'#746174',[[p.x-s*.54,p.y],[p.x-s*.47,p.y-s*1.26],[p.x+s*.47,p.y-s*1.26],[p.x+s*.54,p.y],[p.x+s*.34,p.y],[p.x+s*.29,p.y-s*1.03],[p.x-s*.29,p.y-s*1.03],[p.x-s*.34,p.y]]);
    G.render.polygon(g,color,[[p.x-s*.31,p.y-s*.38],[p.x-s*.18,p.y-s*.98],[p.x+s*.17,p.y-s*.98],[p.x+s*.31,p.y-s*.38]]);
  }else if(item.kind==='relic'){
    G.render.ellipse(g,p.x,p.y,s*.55,s*.21,'#bba1a9');
    G.render.ellipse(g,p.x,p.y-s*.55,s*.53,s*.52,'#f5d18832');
    G.items.glyph(g,'key',p.x,p.y-s*.55+Math.sin(G.clock*3)*3,s*1.18);
  }
});
