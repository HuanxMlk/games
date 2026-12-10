(() => {
  'use strict';
  const D=G.data;
  const E=D.echo;
  const T=G.terrain;
  let list=[];
  let remnants=[];
  let ordinals={};
  let upgrades={};
  let recording;
  let undo;
  let dangerCount=0;
  let selectedRoute;
  let routeUntil=0;
  function cell(actor) { return {x:actor.gx,y:actor.gy}; }
  function ordinal(n) { return ['','一','二','三','四','五','六','七','八','九','十','十一','十二'][n] || String(n); }
  const recordingLength=()=>E.length+(upgrades.length||0)*E.upgrades.length.gain+(G.trials?.recordBonus||0);
  function maxRecord() { return G.boss?.recording?20:recordingLength(); }
  function strength() {return 1+(upgrades.speed||0)*.25;}
  function rename(day) {
    const n=ordinals[day]=(ordinals[day]||0)+1;
    return `第 ${day} 日的我${n>1?' · '+ordinal(n):''}`;
  }

  function assemble(spec) {
    const point=spec.startCell;
    const actor=G.actor.create('echo',point.x,point.y,{
      name:spec.name, day:spec.day, steps:spec.steps, startCell:point,
      endCell:spec.endCell||point, guard:!!spec.guard, temporary:!!spec.temporary, abilities:{...spec.abilities},
      capacity:spec.carryCap, recordSpeed:spec.recordSpeed??D.player.legacySpeed, color:`hsl(${175+(spec.day%8)*9} 70% 70%)`,
      cloak:'#a6d8d2', cloakShadow:'#84b3bd', skin:'#d9ede2', formedAt:G.clock, trail:[], state:'work'
    });
    actor.speed=D.player.speed*strength();
    G.echoPlayback.reset(actor);
    list.push(actor);
    G.emit('echoChanged');
    return actor;
  }

  function selectReplacement(then, choices=list) {
    const panel=G.ui.card(D.text.replaceEcho);
    const grid=document.createElement('div');
    grid.className='echo-select';
    for(const echo of choices){
      const button=G.ui.button(echo.name,()=>{
        G.ui.closePanel();
        if(then(echo)!==false)G.emit('echoChanged');
      });
      button.style.setProperty('--echo-color',echo.color);
      grid.append(button);
    }
    panel.append(grid);
    G.ui.panel(panel);
  }
  function begin() {
    if (G.mode==='terraform') G.terraform.toggle();
    G.buildUI.close();
    const p=G.player;
    recording={start:G.clock, mark:G.clock, startCell:cell(p), prev:cell(p), prevH:p.h, steps:[],
      cap:p.capacity, abilities:{...p.abilities}, max:maxRecord(), temporary:!!G.boss?.recording};
    if (p.carry.length) G.hints.show('emptyRecording',p);
    G.audio.effect('record');
    G.emit('recordStarted');
  }
  function recordTime() { return recording?G.clock-recording.start:0; }
  function idle(until) {
    const r=recording;
    if (!r || until-r.mark<=1) return;
    const standing=G.story?.plateAt(r.prev.x,r.prev.y);
    const duration=until-r.mark;
    r.steps.push({ type:standing?'hold':'wait', t:r.mark-r.start, duration:standing?duration:Math.min(duration,E.waitMax),
      ...r.prev, ...(standing?{mechanism:true,targetKind:standing.kind}:{}) });
  }
  function arrived(actor,motion) {
    if (!recording || actor!==G.player) return;
    const r=recording;
    const from=r.prev;
    const here=cell(actor);
    const stamp=Math.max(r.mark,motion.track ? motion.started : G.clock-motion.duration);
    idle(stamp);
    const last=r.steps.at(-1);
    const dx=here.x-from.x,dy=here.y-from.y;
    const traced = !motion.glide && !motion.grapple && !motion.dashing;
    const point = motion.track ? { ...here, track: motion.track, duration: motion.duration } : here;
    if (last?.type==='move'&&last.traced===traced&&!motion.track&&!last.route.at(-1)?.track&&
      dx===last.dx&&dy===last.dy&&r.prevH===actor.h&&last.h===actor.h&&
      stamp-last.lastAt<.38&&!G.story?.plateAt(here.x,here.y)){
      last.x=here.x;last.y=here.y;last.lastAt=G.clock;last.route.push(point);
    } else r.steps.push({type:'move',t:stamp-r.start,...here,dx,dy,h:actor.h,lastAt:G.clock,traced,route:[point]});
    r.prev=here;
    r.prevH=actor.h;
    r.mark=G.clock;
  }
  function performed(actor,action) {
    if (!recording || actor!==G.player) return;
    recording.steps.push({...action, t:recordTime()});
    recording.prev=cell(actor);
    recording.mark=G.clock;
  }
  function finish() {
    const r=recording;
    if (!r) return null;
    idle(G.clock);
    recording=null;
    const good=r.steps.some(step=>step.type!=='wait');
    G.emit('recordFinished');
    if (!good) { G.say(D.text.blankEcho); return null; }
    const end=cell(G.player);
    const guard=G.distance(end,r.startCell)>E.guardRange&&G.clock-G.player.lastStep>=E.guardIdle;
    const day=G.tide.day;
    const actor=assemble({day,name:rename(day),startCell:r.startCell,endCell:end,steps:r.steps,
      guard,temporary:r.temporary,abilities:r.abilities,carryCap:r.cap,recordSpeed:D.player.speed});
    undo={id:actor.id,until:G.clock+3};
    G.stats.echoTotal=(G.stats.echoTotal||0)+1;
    G.audio.effect('formed');
    G.emit('echoFormed',actor);
    G.hints.show('formed',actor);
    G.hints.show(guard?'guard':'circle',actor);
    G.say(`${actor.name} 开始干活了`,actor);
    return actor;
  }
  function toggle() {
    if (G.paused) return;
    if (recording) { finish();return; }
    if(G.boss?.recording){
      const temporary=list.filter(actor=>actor.temporary);
      if(temporary.length>=2)selectReplacement(actor=>{remove(actor);begin();},temporary);
      else begin();
      return;
    }
    if (!G.build.capacity) { G.say(D.text.lockedEcho);return; }
    const regular=list.filter(actor=>!actor.temporary);
    if (regular.length>=G.build.capacity) {
      selectReplacement(actor=>{remove(actor);begin();},regular);
    } else begin();
  }
  function profile(actor) {
    return {name:actor.name,day:actor.day,steps:actor.steps,startCell:actor.startCell,
      endCell:actor.endCell,guard:actor.guard,abilities:actor.abilities,carryCap:actor.capacity,recordSpeed:actor.recordSpeed,
      state:actor.state==='paused'?'paused':'work'};
  }
  function remove(actor, lost=false) {
    if (!list.includes(actor)) return false;
    if (actor.carry.length) G.items.drop(actor,true);
    G.items.remove(list,actor);
    if (lost) {
      remnants.push(G.entity('remnant', actor.gx, actor.gy,{echo:profile(actor), landOn:G.tide.day+1, dawnsLeft:E.remnantDawns, hidden:true}));
      G.tide.stopWait(actor.name+' 被雾带走了');
      G.say(actor.name+' 被雾带走了',G.player,3);
      G.emit('echoLost',actor);
    }
    G.audio.effect('lost');
    G.emit('echoChanged');
    return true;
  }
  function undoLast() {
    const actor=list.find(e=>e.id===undo?.id);
    if (actor && G.clock<=undo.until) remove(actor);
    undo=null;
  }
  function shoreline(remnant) {
    let closest;
    let beach;
    let beachScore=Infinity;
    let score=Infinity;
    for(let i=0;i<T.count;i++){
      const p=T.cell(i);
      if (T.h[i]<-2 || G.tide.wet(p.x,p.y))continue;
      const d=(remnant.x-p.x)**2+(remnant.y-p.y)**2;
      if (d<score){closest=p;score=d;}
      if (T.mat[i]===D.materials.sand && T.h[i]<=2 && d<beachScore){beach=p;beachScore=d;}
    }
    return beach && beachScore < score + 196 ? beach : closest;
  }
  function restoreRemnant(item,replaces) {
    if (!remnants.includes(item)||G.items.count(G.player,'amber')<E.remnantCost) {G.say(D.text.needRemnant);return false;}
    if (!G.build.capacity) {G.say(D.text.lockedEcho);return false;}
    if(replaces)remove(replaces);
    G.items.use(G.player,'amber',E.remnantCost);
    G.emit('expense','remnant',E.remnantCost);
    const echo=assemble(item.echo);
    G.items.remove(remnants,item);
    G.say(`${D.text.learnedEcho}${echo.name}`,echo);
    G.audio.effect('formed');
    return true;
  }
  function revive(item) {
    if (G.items.count(G.player,'amber')<E.remnantCost) {G.say(D.text.needRemnant);return false;}
    if (!G.build.capacity) {G.say(D.text.lockedEcho);return false;}
    const regular=list.filter(actor=>!actor.temporary);
    if(regular.length>=G.build.capacity)selectReplacement(echo=>restoreRemnant(item,echo),regular);
    else restoreRemnant(item);
    return true;
  }

  function updateDanger() {
    if(G.tide.t < D.tide.riseAt || upgrades.sense) {
      for (const echo of list)echo.danger=false;
      dangerCount=0;
      return;
    }
    const {flood}=G.preview.calculate();
    const high=G.tide.prediction().high;
    dangerCount=0;
    for(const actor of list) {
      const route=[actor.startCell,actor.endCell, ...actor.steps.flatMap(step=>step.route || (step.x===undefined?[]:[step]))];
      actor.danger=route.some(({x,y})=>T.inside(x,y)&&G.path.height(x,y)<high&&flood[T.index(x,y)]);
      if(actor.danger)dangerCount++;
    }
    if(dangerCount)G.hints.show('danger',list.find(actor=>actor.danger));
  }
  function upgrade(kind) {
    const data=E.upgrades[kind];
    const i=upgrades[kind]||0;
    const price=data.prices[i];
    if(!price) {G.say(D.text.noUpgrade);return false;}
    if(!G.items.use(G.player,'amber',price)){G.say(D.text.needAmber);return false;}
    upgrades[kind]=i+1;
    if(kind==='health'){G.player.maxHp+=data.gain;G.player.hp+=data.gain;}
    if(kind==='carry')G.player.capacity+=data.gain;
    if(kind==='speed')for(const echo of list)echo.speed=D.player.speed*strength();
    G.emit('expense','upgrade',price);
    G.audio.effect('formed');
    return true;
  }
  function upgradePanel(item) {
    if(recording)return;
    const panel=G.ui.card(D.build.monument.name);
    const row=document.createElement('div');
    row.className='upgrade-cards';
    const messages=document.createElement('p');
    messages.textContent=`雾珀 ${G.items.count(G.player,'amber')}`;
    for(const [kind,data] of Object.entries(E.upgrades)){
      const i=upgrades[kind]||0;
      const price=data.prices[i];
      const button=G.ui.button('',()=>{
        if(upgrade(kind))upgradePanel(item);
        else messages.textContent=G.items.count(G.player,'amber')<price?D.text.needAmber:D.text.noUpgrade;
      });
      const title=document.createElement('strong');
      const detail=document.createElement('span');
      title.textContent=data.name;
      if(kind==='length'){
        const current=recordingLength();
        const cap=current+(data.prices.length-i)*data.gain;
        detail.textContent=price?`${current}/${cap} 秒 · +${data.gain} 秒 · ${price} 雾珀`:`${current}/${cap} 秒`;
      }else detail.textContent=price?`等级 ${i} · ${kind==='sense'?'避开雾潮':'+'+data.gain+data.suffix} · ${price} 雾珀`:D.text.noUpgrade;
      button.append(title,detail);
      button.disabled=!price;
      row.append(button);
    }
    panel.append(messages,row);
    G.ui.panel(panel);
  }
  function inspect(item,x,y) {
    const options=[
      ['看路线',()=>{selectedRoute=item;routeUntil=G.clock+6;}],
      [item.state==='paused'?'继续':'暂停',()=>{
        if(item.state==='paused')item.state=item.previousState||'work';
        else {item.previousState=item.state;item.state='paused';}
      }],
      ['解散',()=>G.ui.confirm(`真的让${item.name}离开吗？`,()=>remove(item))]
    ];
    if(item.state==='lost')options.push(['再试一次',()=>G.echoPlayback.restart(item)]);
    G.ui.openRing(x,y,options);
  }
  G.on('trialOpened',()=>{if(recording&&!recording.temporary)recording.max=maxRecord();});
  G.echoes={
    recordingLength,
    assemble,profile,remove,toggle,begin,finish,undoLast,inspect,upgrade,updateDanger,recordTime,
    get maxRecord(){return recording?.max??maxRecord();},get undo(){return undo;},
    get recording(){return recording;},get list(){return list;},get dangerCount(){return dangerCount;},
    get route(){return routeUntil>G.clock?selectedRoute:null;},get remnants(){return remnants;},
    get upgrades(){return upgrades;},get capacity(){return G.build.capacity;}
  };
  G.resources.on('echo',(item,long,x,y)=>inspect(item,x,y));
  G.resources.on('remnant',item=>G.resources.approach(G.player,item,()=>revive(item)));
  G.on('world',()=>{list=[];remnants=[];recording=null;undo=null;ordinals={};upgrades={};dangerCount=0;});
  G.on('interactables',items=>items.push(...list.filter(item=>item.state!=='shattered'),...remnants));
  G.on('arrive',arrived);
  G.on('performed',performed);
  G.on('upgrade',upgradePanel);
  G.on('dusk',updateDanger);
  G.on('terrain',()=>{if(G.tide.t>=D.tide.riseAt)updateDanger();});
  G.on('echoChanged',updateDanger);
  G.on('built',item=>{if(item.kind==='monument')G.hints.show('record',item);});
  G.on('shortcut',action=>{if(action==='record')toggle();});
  G.on('step',()=>{
    if(recording&&recordTime()>=recording.max)finish();
    if(undo&&G.clock>undo.until)undo=null;
  });
  G.on('dawn',day=>{
    for(const actor of list)if(actor.state==='lost')G.echoPlayback.restart(actor);
    for(const item of [...remnants]){
      if(item.hidden&&item.landOn<=day){
        const p=shoreline(item);
        if(!p)continue;
        Object.assign(item,p,{hidden:false});
        G.hints.show('remnant',item,`这是被雾带走的${item.echo.name}。两个黎明内，用 2 颗雾珀能把它想起来`);
      } else if(!item.hidden&&--item.dawnsLeft<=0) {
        G.items.remove(remnants,item);
        G.say(D.text.remnantFade);
      }
    }
    updateDanger();
    if(list.length)G.hints.show('wait',G.home);
  });
  G.on('pack',state=>{
    state.echoes=list.filter(actor=>!actor.temporary).map(profile);
    state.remnants=remnants;
    state.upgrades=upgrades;
    state.echoOrdinals=ordinals;
  });
  G.on('restore',state=>{
    upgrades=state.upgrades||{};
    ordinals=state.echoOrdinals||{};
    remnants=state.remnants||[];
    for(const remnant of remnants)G.reserveId(remnant.id);
    for(const spec of state.echoes||[]){const actor=assemble(spec);actor.state=spec.state||'work';}
  });
})();
