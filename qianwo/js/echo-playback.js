(() => {
  'use strict';
  const D=G.data,T=G.terrain, E=D.echo;
  const DONE='done', OK='success', NO='failed';
  let command;
  function state(actor,name) {
    if (actor.state===name) return;
    actor.state=name;
    if(name==='sentinel')G.hints.show('sentinel',actor);
    if(name==='lost'){
      G.hints.show('lostRoute',actor);
      const message=actor.name+' 迷惘了';
      G.say(message,G.player,3);
      G.tide.stopWait(message);
    }
  }
  function reset(actor) {
    actor.cursor=0;
    actor.loopAt=G.clock;
    actor.pending=null;
    actor.successes=actor.failures=actor.actions=0;
    actor.returning=false;
    actor.preview=null;
    actor.route.length=0;
    actor.moveTarget=null;
    actor.shelter=null;
    state(actor,'work');
  }
  function restart(actor) {
    actor.missed=0;
    actor.wetFor=0;
    G.actor.teleport(actor,actor.startCell.x,actor.startCell.y);
    reset(actor);
  }
  function advance(actor,result,step) {
    if(step.type!=='move'&&step.type!=='wait'&&step.type!=='hold'){
      actor.actions++;
      if(result===OK)actor.successes++;
      if(result===NO)actor.failures++;
    } else if(result===NO)actor.failures++;
    actor.cursor++;
    actor.pending=null;
    actor.preview=null;
    if(actor.state==='waiting'||actor.state==='ready')state(actor,'work');
  }
  const at=(actor,target,range=0)=>Math.max(Math.abs(actor.gx-target.x),Math.abs(actor.gy-target.y))<=range;
  const cellsNear=(source,radius,callback)=>{
    const seen=[];
    for(let y=source.y-radius;y<=source.y+radius;y++)for(let x=source.x-radius;x<=source.x+radius;x++){
      if(T.inside(x,y)&&Math.hypot(x-source.x,y-source.y)<=radius){
        const cell={x,y};
        if(callback(cell,T.index(x,y)))seen.push(cell);
      }
    }
    return seen;
  };
  const sortNear=(list,point)=>list.sort((a,b)=>G.distance(a,point)-G.distance(b,point)||a.y-b.y||a.x-b.x);
  const result=value=>({result:value});
  const mechanism=step=>step.mechanism||step.type==='hold';
  function futureDig(actor,step,item){
    const later=actor.steps.slice(actor.cursor+1);
    const action=item==='soil'?'raise':'fort';
    const uses=later.filter(s=>s.type==='act'&&s.action===action);
    if(!uses.length)return false;
    const needed=uses.some(s=>action==='raise'?T.height(s.x,s.y)<s.height:!(T.flags[T.index(s.x,s.y)]&D.flags.FORT));
    return !needed||G.items.count(actor,item)>0;
  }
  function terrainJob(actor,step){
    if(step.action==='raise'&&T.height(step.x,step.y)>=step.height)return result(DONE);
    if(step.action==='fort'&&(T.flags[T.index(step.x,step.y)]&D.flags.FORT))return result(DONE);
    const kind=D.terraform.digging[step.material]?.item;
    if(step.action==='dig'&&futureDig(actor,step,kind))return result(DONE);
    let candidates=[step];
    if(step.action==='dig'){
      const flags=D.flags.BUILT|D.flags.FORT|D.flags.STRUCT;
      if(actor.carry.length>=actor.capacity)return result(NO);
      candidates=cellsNear(step,2,(p,i)=>T.h[i]>step.height&&T.mat[i]===step.material&&!(T.flags[i]&flags));
      if(!candidates.length)return result(NO);
    }
    return {candidates, range:1, exclude:step.action==='raise',
      run:target=>G.terraform.transform(actor,step.action,target)?OK:NO};
  }
  function harvest(actor,step) {
    if(actor.carry.length>=actor.capacity)return result(NO);
    const stone=step.action==='strike';
    const radius=stone?12:D.resources.echoRange;
    const candidates=(stone?G.rocks:G.trees)
      .filter(item=>!item.hidden&&item.kind===step.targetKind&&item.hits>0&&
        G.distance(item,step)<=8&&G.distance(item,actor.startCell)<=radius);
    const nearby=candidates.filter(item=>G.distance(item,step)<=4);
    return {candidates:nearby.length?nearby:candidates,range:1,run:item=>G.resources.work(actor,item)?OK:NO};
  }
  function take(actor,step) {
    if (actor.carry.length>=actor.capacity)return result(DONE);
    const candidates=[...G.piles,...G.structs.filter(item=>item.kind==='yard'||item.kind==='mill')].filter(item=>
      !item.hidden&&G.distance(item,step)<=2&&
      ((item.material===step.material&&item.count)||(item.stock?.[step.material]>0)));
    if(!candidates.length)return {waiting:true};
    return {candidates,range:1,run:item=>G.items.take(actor,item,step.material)?OK:NO};
  }
  function put(actor,step) {
    if(!G.items.count(actor,step.material))return result(DONE);
    if(step.targetKind==='altar'){
      const altar=G.story?.props.find(item=>item.kind==='altar');
      return altar?{candidates:[altar],range:1,run:item=>G.story.deliver(actor,item)?OK:NO}:result(NO);
    }
    const target=G.build.occupied(step.x,step.y);
    let options=[];
    if(target?.kind==='yard'&&step.targetKind==='yard'||target?.kind==='blueprint'&&step.targetKind==='blueprint')options=[target];
    if(!options.length&&step.targetKind!=='pile'){
      options=G.structs.filter(item=>item.kind==='yard'&&G.distance(item,step)<=4);
    }
    const candidates=options.length?options:[{x:step.x,y:step.y,kind:'pile'}];
    return {candidates,range:options.length?1:0,run:item=>{
      if(item.kind==='blueprint')return G.build.supply(actor,item,step.material)>0?OK:NO;
      if(item.kind==='yard') {
        if(G.items.store(actor,item,step.material))return OK;
        actor.blockedYard=item.id;
        return NO;
      }
      if(!G.items.use(actor,step.material))return NO;
      G.items.pile(step.material,1,item.x,item.y);
      return OK;
    }};
  }
  function use(actor,step) {
    if(mechanism(step)&&step.targetKind!=='gate'){
      const targets=G.story?.mechanismTargets(step,actor) || [];
      return {candidates:targets,range:1,run:item=>G.story.trigger(item,actor)?OK:NO};
    }
    const item=G.build.occupied(step.x,step.y);
    if(!item||item.kind!==step.targetKind)return result(DONE);
    if(item.kind==='gate'&&item.open===step.open)return result(DONE);
    if(item.kind==='echoBell'&&command)return result(DONE);
    return {candidates:[item],range:1,run:target=>G.build.use(actor,target,step.open)?OK:NO};
  }
  function attack(actor,step){
    const candidates=(G.beasts?.list || []).filter(item=>!item.dead&&G.distance(item,step)<=5);
    if(!candidates.length){actor.lookoutUntil=G.clock+1;return result(DONE);}
    return {candidates,range:1,run:item=>G.combat?.attack(actor,item)?OK:NO};
  }
  function resolve(actor,step){
    switch(step.type){
      case 'move':return {candidates:[step],range:0,run:()=>OK};
      case 'wait':return {delay:step.duration,run:()=>DONE};
      case 'hold':return {candidates:[step],range:0,delay:step.duration,run:()=>DONE};
      case 'take':return take(actor,step);
      case 'put':return put(actor,step);
      case 'use':return use(actor,step);
      case 'act':
        if(step.action==='chop'||step.action==='strike')return harvest(actor,step);
        if(step.action==='hit')return mechanism(step)?use(actor,step):attack(actor,step);
        return terrainJob(actor,step);
      default:return result(NO);
    }
  }
  function sense(actor){
    if(!G.echoes.upgrades.sense)return false;
    if(actor.shelter&&actor.motion)return true;
    if(actor.senseAt>G.clock)return !!actor.shelter;
    actor.senseAt=G.clock+.5;
    const tide=G.tide;
    const t0=tide.t;
    const dangerLevel=Math.max(tide.level,tide.lock??tide.at(Math.min(D.tide.length,t0+10)));
    tide.ensureSpill();
    const endangered=point=>T.inside(point.x,point.y)&&
      ((tide.spill[T.index(point.x,point.y)]<dangerLevel&&G.path.height(point.x,point.y)<dangerLevel)||tide.wet(point.x,point.y,G.path.height(point.x,point.y)));
    const next=actor.shelter?.work || actor.route[0] || actor.steps[actor.cursor] || actor.startCell;
    if(!endangered(actor)&&!endangered(next)){
      if(actor.shelter){actor.shelter=null;actor.pending=null;actor.route.length=0;state(actor,'work');}
      return false;
    }
    if(actor.shelter)return true;
    const high=tide.prediction().high;
    const options=cellsNear({x:actor.gx,y:actor.gy},12,(p)=>!endangered(p));
    options.sort((a,b)=>Number(T.height(b.x,b.y)>high)-Number(T.height(a.x,a.y)>high)||
      G.distance(a,actor)-G.distance(b,actor)||T.height(b.x,b.y)-T.height(a.x,a.y));
    let target=null;
    for(const p of options.slice(0,12))if(G.actor.route(actor,p,false,{dry:true})){target=p;break;}
    actor.shelter={work:next,target};
    actor.pending=null;
    state(actor,'shelter');
    return true;
  }

  function reclaim(actor){
    const buffer=actor.savedLoad;
    if(!buffer)return;
    actor.savedLoad=null;
    for(const {pile,kind} of buffer){
      if(G.piles.includes(pile)&&pile.count>0)G.items.take(actor,pile,kind);
    }
  }
  function completeRound(actor) {
    if(!actor.returning){
      if(actor.guard){
        state(actor,'guard');
        return;
      }
      actor.returning=true;
      if(!G.actor.route(actor,actor.startCell))actor.failures++;
      if(actor.route.length||actor.motion)return;
    }
    if(actor.route.length||actor.motion)return;
    if(!at(actor,actor.startCell)){
      actor.missed=(actor.missed||0)+1;
      if(actor.missed>=E.attempts){state(actor,'lost');return;}
    }else if(actor.failures&&!actor.successes)actor.missed=(actor.missed||0)+1;
    else actor.missed=0;
    if(actor.blockedYard&&actor.carry.length)actor.savedLoad=actor.carry.splice(0).map(kind=>
      ({kind,pile:G.items.pile(kind,1,actor.gx,actor.gy,{source:`cache-${actor.id}`})}));
    else if(actor.carry.length)G.items.drop(actor,true);
    actor.blockedYard=null;
    if(actor.missed>=E.attempts){state(actor,'lost');return;}
    if(actor.actions&&!actor.failures&&!actor.successes){
      actor.retryAt=G.clock+E.sleepRetry;
      state(actor,'sentinel');
      return;
    }
    reset(actor);
  }
  function guard(actor){
    const skill=actor.steps.findLast(step=>step.action==='hit'&&!mechanism(step));
    if(!skill)return;
    if(actor.guardCooldown>G.clock)return;
    if(!actor.pending){
      const job=attack(actor,skill);
      if(job.result){actor.guardCooldown=G.clock+.5;return;}
      actor.pending=job;
      actor.pending.target=sortNear(job.candidates,actor)[0];
      G.actor.route(actor,actor.pending.target,true);
    }
    const p=actor.pending;
    if(!p.target||p.target.hidden||p.target.dead){actor.pending=null;return;}
    if(at(actor,p.target,1)){
      if(!actor.preview){actor.preview={target:p.target,until:G.clock+E.warn};return;}
      if(G.clock<actor.preview.until)return;
      p.run(p.target);
      actor.guardCooldown=G.clock+.45;
      actor.pending=actor.preview=null;
    }else if(!actor.motion&&!actor.route.length) {
      actor.pending=actor.preview=null;
      G.actor.route(actor,actor.endCell);
    }
  }
  function traceMove(actor, step) {
    let x = actor.gx, y = actor.gy;
    if (x !== step.route[0].x - step.dx || y !== step.route[0].y - step.dy) return false;
    for (const point of step.route) {
      if (!G.path.edge(x, y, point.x, point.y, actor) ||
        point.track?.some(leg => !G.path.edge(x, y, leg.x, leg.y, actor))) return false;
      ({ x, y } = point);
    }
    actor.route = step.route.slice();
    actor.moveTarget = { target: step };
    return true;
  }
  function prepare(actor,step){
    const job=resolve(actor,step);
    if(job.waiting){
      actor.waitAt??=G.clock;
      state(actor,'waiting');
      if(G.clock-actor.waitAt>=E.waitMaterial){actor.waitAt=null;advance(actor,NO,step);}
      return null;
    }
    actor.waitAt=null;
    if(job.result){advance(actor,job.result,step);return null;}
    if(job.candidates){
      const targets=sortNear(job.candidates,step);
      job.trace = step.traced && step.route?.length && traceMove(actor, step);
      const match=job.trace ? step : targets.find(target=>at(actor,target,job.range)&&(!job.exclude||!at(actor,target))||
        G.actor.route(actor,{x:Math.round(target.x),y:Math.round(target.y)},!!job.range,{excludeGoal:job.exclude}));
      if(!match){advance(actor,NO,step);return null;}
      job.target=match;
      if(mechanism(step))G.story?.claimMechanism?.(match,actor,command);
    }
    actor.pending=job;
    return job;
  }
  function run(actor){
    const step=actor.steps[actor.cursor];
    if(!step){completeRound(actor);return;}
    if(actor.savedLoad&&actor.cursor===0)reclaim(actor);
    const elapsed=G.clock-actor.loopAt;
    if(elapsed+1e-6<step.t)return;
    const job=actor.pending || prepare(actor,step);
    if(!job)return;
    if(job.target&&(!at(actor,job.target,job.range)||job.exclude&&at(actor,job.target))){
      if(!actor.motion&&!actor.route.length)advance(actor,NO,step);
      return;
    }
    if(actor.motion || job.trace && actor.route.length)return;
    if(command?.actors.has(actor)&&actor.commandIndex===actor.cursor){
      state(actor,'ready');
      actor.raised=true;
      if(!command.release)return;
    }
    const warning=(mechanism(step)||step.action==='hit')&&job.target&&step.type!=='hold';
    if(warning&&!actor.raised){
      if(!actor.preview){actor.preview={target:job.target,until:G.clock+E.warn};return;}
      if(G.clock<actor.preview.until)return;
    }
    job.elapsedAt??=G.clock;
    if(job.delay&&G.clock-job.elapsedAt<job.delay)return;
    advance(actor,job.run(job.target),step);
    actor.raised=false;
  }
  function ring(item,source){
    const participants=G.echoes.list.filter(actor=>actor!==source&&actor.state!=='paused'&&actor.state!=='shattered'&&G.distance(item,actor)<=E.bellRange)
      .map(actor=>({actor,index:actor.steps.findIndex(mechanism)})).filter(entry=>entry.index>=0);
    if(!participants.length)return false;
    command={actors:new Set(participants.map(entry=>entry.actor)),start:G.clock,item,release:false,claims:new Map()};
    for(const {actor,index} of participants){
      restart(actor);
      actor.commandIndex=index;
      actor.raised=false;
    }
    G.emit('command',command);
    G.hints.show('command',item);
    return true;
  }
  function clock(){
    if(!command)return;
    for(const actor of command.actors)if(actor.hidden||actor.state==='shattered')command.actors.delete(actor);
    if(!command.actors.size){command=null;return;}
    if(!command.countdown&&([...command.actors].every(actor=>actor.state==='ready')||G.clock-command.start>=E.bellWait)){
      command.countdown=G.clock+E.bellAction;
      G.audio.effect('bell');
    }
    if(command.countdown&&G.clock+1e-7>=command.countdown){
      command.release=true;
      const ready=[...command.actors].filter(actor=>actor.state==='ready');
      if(ready.length>=2)G.emit('unison',command.item,ready);
    }
  }
  function update(dt){
    clock();
    for(const actor of [...G.echoes.list]){
      if(G.tide.wet(actor.gx,actor.gy,actor.h)){
        actor.wetFor=(actor.wetFor||0)+dt;
        actor.tidewalkDry=0;
        if(actor.abilities.tidewalk)actor.tidewalkLeft=(actor.tidewalkLeft??D.tide.tidewalkTime)-dt;
      }else{
        actor.wetFor=0;
        actor.tidewalkDry=(actor.tidewalkDry||0)+dt;
        if(actor.tidewalkDry>=4)actor.tidewalkLeft=D.tide.tidewalkTime;
      }
      if(actor.wetFor>=E.loseAfter&&![1,3].includes(G.story?.progress.ending)){G.echoes.remove(actor,true);continue;}
      if(actor.state==='paused'||actor.state==='lost')continue;
      if(actor.state==='shattered'){
        if(G.clock>=actor.retryAt)restart(actor);
        continue;
      }
      G.actor.move(actor,dt);
      if(sense(actor))continue;
      if(actor.state==='sentinel'){
        if(G.clock>=actor.retryAt)reset(actor);
        else continue;
      }
      if(actor.state==='guard')guard(actor);
      else run(actor);
      if(!actor.nextTrail||G.clock>=actor.nextTrail){
        actor.trail.unshift({x:actor.x,y:actor.y,h:actor.h});
        actor.trail.length=Math.min(actor.trail.length,4);
        actor.nextTrail=G.clock+.065;
      }
    }
    if(command?.release){
      for(const actor of command.actors)actor.raised=false;
      command=null;
    }
  }
  G.echoPlayback={reset,restart,ring,update,
    shatter(actor){G.items.drop(actor,true);actor.retryAt=G.clock+E.shatter;actor.motion=null;state(actor,'shattered');},
    get command(){return command;}
  };
  G.on('echoBell',ring);
  G.on('world',()=>{command=null;});
  G.on('step',update);
})();
