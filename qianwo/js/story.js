(() => {
  'use strict';
  const D=G.data,T=G.terrain,V=D.world;
  const O=D.objective;
  let props=[];
  let progress;
  let gates={};
  let lastQuest=-1;
  let objectiveOpen=false;
  let lastText='', lastCount='', lastSub='', activityAt=0, reminderAt=0;
  let pointerUntil=0, pulseUntil=0, target, refreshAt=0;
  const objective=G.hud.objective;
  objective.style.pointerEvents='auto';
  objective.setAttribute('role','button');
  objective.setAttribute('aria-expanded','false');
  objective.setAttribute('aria-live','polite');
  objective.style.setProperty('--objective-flash',O.flash+'s');
  objective.tabIndex=0;
  objective.addEventListener('keydown',event=>{
    if(event.key===' '||event.key==='Enter'){
      event.preventDefault();
      event.stopPropagation();
      if(!event.repeat)objective.click();
    }
  });
  objective.addEventListener('click',()=>{
    if(lastQuest<=0||G.paused||G.cinema.active)return;
    objectiveOpen=!objectiveOpen;
    objective.setAttribute('aria-expanded',String(objectiveOpen));
    display();
    guide('tap');
    const step=lastQuest, message=description(step);
    G.hints.replay(target||G.player,message,()=>lastQuest!==step||description(step)!==message);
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
  const returnZones = Uint8Array.from({length: T.count}, (_, i) => {
    const {x,y} = T.cell(i);
    return Number(roomSouth(x,y)) | Number(chamber(x,y)) << 1;
  });
  function closedReturnZones(ignoreTide = true) {
    if (!progress) return 0;
    return Number(!southAccess() || !ignoreTide && G.tide.level > -4) | Number(!progress.abyssOpen) << 1;
  }
  function blocked(x,y,ax,ay,ignoreTide=false){
    return Boolean(returnZones[T.index(x,y)] & closedReturnZones(ignoreTide) & ~returnZones[T.index(ax,ay)]);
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

  const nearest = (items, eligible) => {
    let result, distance=Infinity;
    for (const item of items) {
      if (item.hidden || !eligible(item)) continue;
      const d=G.distance(G.player,item);
      if(d<distance){result=item;distance=d;}
    }
    return result;
  };
  const blueprint = kind => nearest(G.blueprints, item=>item.building===kind);
  const maxRim = () => Math.min(D.maxHeight,G.tide.prediction().high+1);
  const delivery = () => G.echoes.list.some(actor=>!actor.temporary);
  function meadowTarget(){
    G.tide.ensureSpill();
    const rim=V.meadowRim.filter(p=>T.height(p.x,p.y)<maxRim());
    return (rim.length?rim:V.meadowRim).reduce((best,p)=>{
      const h=T.height(p.x,p.y),spill=G.tide.spill[T.index(p.x,p.y)];
      const bestH=best?T.height(best.x,best.y):Infinity;
      const bestSpill=best?G.tide.spill[T.index(best.x,best.y)]:Infinity;
      const flood=Math.max(h,spill), earlier=Math.max(bestH,bestSpill);
      return !best||flood<earlier||flood===earlier&&h<bestH?p:best;
    },null);
  }
  // 蓝图已放下时：背上有它缺的料就指蓝图；没有就指最近的料源（木→活树，石→石头，雾珀→结晶）。
  const sources={
    wood:()=>nearest(G.trees,item=>item.kind==='tree'&&item.hits>0),
    stone:()=>nearest(G.rocks,item=>item.hits>0),
    amber:()=>nearest(G.beasts.crystals,item=>item.amount>0)
  };
  function supply(kind){
    const plan=blueprint(kind);
    if(!plan)return null;
    const missing=['wood','stone','amber'].map(k=>[k,(plan.cost[k]||0)-(plan.delivered[k]||0)]).filter(([,n])=>n>0);
    if(!missing.length)return {target:plan,missing};
    const carrying=missing.some(([k])=>G.items.count(G.player,k)>0);
    const source=carrying?null:sources[missing[0][0]]();
    return {target:source||plan,missing,carrying,source:source?missing[0][0]:null};
  }
  // 第 9 步「准备」（§32.2）：退潮最低点是第 6 天 0:40。
  const lowTide=()=>({day:6,t:D.tide.lowAt});
  const reachedLow=()=>G.tide.day>6||G.tide.day===6&&G.tide.t>=D.tide.lowAt-1e-7;
  // 第 7 夜营地会不会被淹；会的话，从家灯往外找最近的一个缺口（低于 N 层、通向营地外的格）。
  function campFlood(){
    const n=G.tide.prediction(7).high;
    G.tide.ensureSpill();
    const home=G.home||G.player.home;
    const start=T.index(home.x,home.y);
    if(!(G.tide.spill[start]<n&&T.h[start]<n))return null;
    const parent=new Map([[start,-1]]);
    const queue=[start];
    let exit=-1;
    for(let read=0;read<queue.length&&exit<0;read++){
      const i=queue[read];
      T.each4(i,j=>{
        if(exit>=0||parent.has(j)||T.h[j]>=n)return;
        parent.set(j,i);
        const p=T.cell(j);
        if(Math.max(Math.abs(p.x-home.x),Math.abs(p.y-home.y))>O.campRadius)exit=j;
        else queue.push(j);
      });
    }
    let target=home;
    if(exit>=0){
      let i=parent.get(exit);
      while(i>=0&&parent.get(i)>=0&&G.distance(T.cell(i),home)>O.campRadius-1)i=parent.get(i);
      target=T.cell(i);
    }
    return {level:n,target};
  }
  let goalCache=null;
  function prepareGoal(){
    const key=G.tide.day+'|'+G.build.capacity+'|'+G.blueprints.length+'|'+G.player.carry.length;
    if(goalCache?.key===key&&G.playClock<goalCache.until)return goalCache.goal;
    const goal=computeGoal();
    goalCache={key,until:G.playClock+.25,goal};
    return goal;
  }
  function computeGoal(){
    const P=O.prepare;
    if(G.tide.day<6){
      if(G.build.capacity<2){
        const need=supply('monument');
        return {key:'monument',name:P.monument.name,count:P.monument.count(G.build.capacity),
          line:need?.missing.length?O.missing(need.missing.map(([k,n])=>G.items.name(k)+' '+n).join('、'),
            need.carrying?O.deliver:O.sources[need.source||'plan']):P.monument.line,
          target:need?.target||G.player.home};
      }
      const camp=G.tide.day>=5&&campFlood();
      if(camp)return {key:'camp',name:P.camp.name,count:'',line:P.camp.line(camp.level),target:camp.target};
    }
    return {key:'wait',name:P.wait.name,count:P.wait.count(Math.max(0,6-G.tide.day)),line:P.wait.line,target:G.player.home};
  }
  function nearbyTrial(){
    let best=null,distance=Infinity;
    for(const site of G.trials?.sites||[]){
      if(site.open||G.tide.day<site.day)continue;
      const d=G.distance(G.player,site);
      if(d<distance){best=site;distance=d;}
    }
    if(!best)return '';
    const angle=Math.atan2(best.y-G.player.gy,best.x-G.player.gx);
    const direction=O.directions[(Math.round(angle/(Math.PI/4))+8)%8];
    return O.nearby(best.name,direction,Math.round(distance),best.reward);
  }
  function objectiveTarget(step){
    switch(step){
      case 1:return nearest(G.trees,item=>item.kind==='tree'&&item.hits>0);
      case 2:return supply('yard')?.target||G.player.home;
      case 3:case 6:return G.player.home;
      case 9:return prepareGoal().target;
      case 4:return nearest(G.beasts.crystals,item=>item.amount>0);
      case 5:return supply('monument')?.target||G.player.home;
      case 7:return meadowTarget();
      case 8:return nearest(G.ancient.list,item=>!G.build.unlocked.has(item.lesson));
      case 10:return D.places.southEntry;
      case 11:return D.places.westEntry;
      case 12:return gates.city||V.gates.north;
      case 13:return V.gates.abyss;
      case 14:case 15:return D.places.heart;
      default:return null;
    }
  }
  function countFor(step){
    if(step===1)return `${Math.min(2,G.items.count(G.player,'wood'))}/2`;
    if(step===2||step===5){
      const kind=step===2?'yard':'monument',plan=blueprint(kind),cost=D.build[kind].cost;
      const needs=Object.keys(cost);
      const have=needs.reduce((n,k)=>n+(plan?.delivered[k]||0),0);
      return `${have}/${needs.reduce((n,k)=>n+cost[k],0)}`;
    }
    if(step===4)return `${Math.min(2,progress.earned)}/2`;
    if(step===6)return '0/1';
    if(step===7)return `${V.meadowRim.filter(p=>T.height(p.x,p.y)>=maxRim()).length}/${V.meadowRim.length}`;
    if(step===8)return `${Math.min(2,progress.learned)}/2`;
    if(step===13)return `${G.keys}/3`;
    return '';
  }
  function description(step){
    if(step===2&&!blueprint('yard'))return O.placeYard;
    if(step===2||step===5){
      const need=supply(step===2?'yard':'monument');
      if(need?.missing.length)return O.missing(need.missing.map(([k,n])=>G.items.name(k)+' '+n).join('、'),
        need.carrying?O.deliver:O.sources[need.source||'plan']);
    }
    if(step===9)return D.story[8][1]+prepareGoal().line;
    return step===6&&delivery()?O.watchDelivery:D.story[step-1][1];
  }
  function guide(reason){
    target=objectiveTarget(lastQuest);
    refreshAt=G.playClock+O.refresh;
    pointerUntil=G.playClock+O.pointer;
    G.emit('objectiveGuide',lastQuest,reason,target);
  }
  function flash(sound){
    pulseUntil=G.playClock+O.flash;
    objective.classList.remove('objective-flash');
    void objective.offsetWidth;
    objective.classList.add('objective-flash');
    if(sound)G.audio.effect('paperOpen');
  }
  function activePlay(){
    return !G.paused&&!G.cinema?.active&&!G.ui.title?.active;
  }
  function display(quiet=false){
    if(!progress)return;
    const value=progress.ending?0:progress.step;
    const changed=value!==lastQuest;
    lastQuest=value;
    if(!value){objective.textContent=lastText='';pointerUntil=0;return;}
    const count=countFor(value);
    if(changed||count!==lastCount){lastCount=count;activityAt=G.playClock;}
    let name=D.story[value-1][0];
    if(value===3&&G.distance(G.player,G.player.home)<=3)name=O.waitAtLamp;
    if(value===6&&delivery())name=O.finishDelivery;
    const keys='●'.repeat(G.keys)+'○'.repeat(3-G.keys);
    const sub=value===9?prepareGoal():null;
    const lines=[keys+'  '+name+(count?' '+count:'')+(objectiveOpen?' · '+(sub?D.story[8][1]:description(value)):'')];
    if(sub){
      lines.push('↳ '+sub.name+(sub.count?' '+sub.count:'')+(objectiveOpen?' · '+sub.line:''));
      const near=objectiveOpen&&nearbyTrial();
      if(near)lines.push(near);
    }
    const text=lines.join('\n');
    if(text!==lastText){
      lastText=text;
      objective.replaceChildren(lines[0],...lines.slice(1).map(line=>{
        const row=document.createElement('span');
        row.className='objective-sub';
        row.textContent=line;
        return row;
      }));
    }
    // 子目标完成：播步骤完成的纸声和纸旗，但不推进主线（§32.2.1）。
    const subKey=sub?.key||'';
    const subDone=!changed&&subKey&&lastSub&&subKey!==lastSub;
    lastSub=subKey;
    // 从第 4 天一路等退潮时，第 5 天营地子目标冒出来就先停下，让玩家看见（v3.5 自主决定）。
    if(subDone&&subKey==='camp'&&G.tide.waitLabel)G.tide.stopWait();
    if((changed||subDone)&&activePlay()&&!quiet){
      reminderAt=0;
      flash(true);
      guide('change');
      if(changed&&value===10&&G.tide.day===6)G.hints.urgent('lowTide',G.player,O.lowTide);
    }
  }
  function guideStep(){
    display();
    if(pulseUntil&&G.playClock>=pulseUntil){objective.classList.remove('objective-flash');pulseUntil=0;}
    if(lastQuest<=0)return;
    if(G.tide.t>=D.tide.riseAt&&G.distance(G.player,G.player.home)<=3)activityAt=G.playClock;
    if(!G.echoes.recording&&G.playClock-activityAt>=O.idle-1e-7&&G.playClock>=reminderAt){
      reminderAt=G.playClock+O.repeat;
      flash(false);
      guide('idle');
    }
  }
  function check(){
    if(progress.ending)return;
    if(G.items.count(G.player,'wood')>=2)progress.wood=true;
    const p=progress;
    const checks=[p.wood,p.built,G.tide.day>=2,p.earned>=2,G.build.capacity>0,p.sent,
      p.meadow||G.tide.day>=3,p.learned>=2,reachedLow(),p.claims.south,p.claims.west,p.claims.north,
      G.boss?.active||p.bossWon,p.bossWon,false];
    while(p.step<15&&checks[p.step-1])p.step++;
    if(p.step>=8&&p.step<=12) {
      if(reachedLow()&&!p.claims.south)p.step=10;
      else if(p.claims.south&&!p.claims.west)p.step=11;
      else if(p.claims.west&&!p.claims.north&&p.claims.south)p.step=12;
    }
    guideStep();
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
  const pointerTarget=()=>activePlay()&&G.playClock<pointerUntil&&!G.player?.dead?target:null;
  G.story={waitsForLowTide:()=>progress&&!progress.ending&&progress.step===9&&!reachedLow()?lowTide():null,blocked,returnZones,closedReturnZones,canUse,plateAt,deliver,trigger,mechanismTargets,claimMechanism,chamber,roomHeart,claim,check,objectiveTarget,pointerTarget,
    get progress(){return progress;},get props(){return props;},get gates(){return gates;},
    jump(step){
      progress.step=G.clamp(step,1,15);
      progress.wood=progress.built=progress.sent=step>6;
      if(step>7)progress.earned=2;
      if(step>9)progress.learned=2;
      display();
    }
  };
  G.on('world',()=>{
    props=[];gates={};progress=newProgress();lastQuest=-1;objectiveOpen=false;lastSub='';goalCache=null;
    objective.setAttribute('aria-expanded','false');
    objective.classList.remove('objective-flash');
    lastCount='';activityAt=G.playClock;reminderAt=pointerUntil=pulseUntil=0;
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
  G.on('playing',()=>{
    activityAt=G.playClock;
    if(lastQuest>0){flash(true);guide('change');}
  });
  for(const event of ['built','blueprintPlaced','echoFormed','recordStarted','demolished']){
    G.on(event,()=>{activityAt=G.playClock;});
  }
  G.on('drawFeedback',g=>{
    if(!activePlay()||G.playClock>=pointerUntil||G.player.dead)return;
    if(G.playClock>=refreshAt){target=objectiveTarget(lastQuest);refreshAt=G.playClock+O.refresh;}
    if(!target)return;
    const C=G.camera;
    const point=C.screen(target.x,target.y,target.h??G.path.height(target.x,target.y));
    const flag={x:point.x,y:point.y-C.cell*1.18-Math.sin(G.playClock*3)*O.float};
    const onScreen=point.x>=0&&point.x<=C.w&&point.y>=0&&point.y<=C.h;
    const pin=G.hints.pin(onScreen?flag:point,C,onScreen);
    g.save();
    g.translate(pin.x,pin.y);
    if(pin.arrow)g.rotate(pin.angle);
    const paper=new Path2D();
    if(pin.arrow){
      paper.moveTo(10,0);paper.lineTo(-8,7);paper.lineTo(-4,0);paper.lineTo(-8,-7);
    }else{
      paper.moveTo(-5,-7);paper.lineTo(8,-6);paper.lineTo(4,-2);paper.lineTo(8,2);paper.lineTo(-5,2);
    }
    paper.closePath();
    g.lineWidth=2;
    g.strokeStyle='#493e36';
    if(!pin.arrow){g.beginPath();g.moveTo(-5,-7);g.lineTo(-5,8);g.stroke();}
    g.stroke(paper);
    g.fillStyle='#f7dda2';
    g.fill(paper);
    g.restore();
  });
  G.on('built',item=>{if(item.kind==='yard')progress.built=true;});
  G.on('learned',kind=>{if(D.world.ancient.some(entry=>entry.kind===kind))progress.learned++;});
  G.on('income',(source,n)=>{if(source==='crystal'||source==='firstNight')progress.earned+=n;});
  G.on('performed',(actor,step)=>{
    if(actor===G.player&&['act','put','take'].includes(step.type))activityAt=G.playClock;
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
    lastSub='';goalCache=null;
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
