(() => {
  'use strict';
  const D=G.data,B=D.boss,C=G.camera,V=D.world;
  let fight=null;
  let props=[];
  let copies=[];
  const active=()=>!!fight;
  function roomPosition(fight,offset=0){
    return {x:fight.root.x+Math.cos(offset)*2,y:fight.root.y+Math.sin(offset)*1.7};
  }
  function start(force=false){
    if(fight||G.story.progress.bossWon&&!force)return false;
    const p=D.places.heart;
    const root=G.entity('heartShadow',p.x,p.y-1,{h:-6,hp:B.bodyHealth,facing:1,color:'#a981cc'});
    props=[root,...V.heartPillars.map((point,i)=>G.entity('pillar',point.x,point.y,{index:i,hidden:true}))];
    const bell=G.build.occupied(p.x,p.y+2) || G.build.install('echoBell',p.x,p.y+2,{fixed:true,heart:true});
    copies=[];
    fight={root,bell,phase:1,arm:0,broken:0,hitAt:{},next:G.clock+1.4,entered:G.clock,opened:0};
    G.tide.setZone(-7,G.story.chamber);
    G.emit('bossStart');
    G.say(D.boss.phases[0],root,3);
    return true;
  }

  function shapeOf(actor){
    const steps=actor.steps.flatMap(step=>step.type==='move'?(step.route || [step]):[]);
    if(steps.length<2)return null;
    const max=Math.max(4,...steps.map(p=>Math.max(Math.abs(p.x-actor.startCell.x),Math.abs(p.y-actor.startCell.y))));
    return steps.map(p=>[(p.x-actor.startCell.x)*4/max,(p.y-actor.startCell.y)*3/max]);
  }
  function summoningCopies(){
    const carried=G.echoes.list.filter(actor=>!actor.temporary).slice(0,4);
    const templates=carried.map((actor,i)=>({name:actor.name,route:shapeOf(actor)||B.routes[i%3]}));
    while(templates.length<3)templates.push({name:'守潮人',route:B.routes[templates.length]});
    copies=templates.map((entry,i)=>{
      const route=entry.route.map(([x,y])=>({x:G.clamp(fight.root.x+x,47.5,56.5),y:G.clamp(fight.root.y+y+(i-1.5)*.6,91.5,99.4)}));
      return {name:entry.name,route,started:G.clock+1,x:route[0].x,y:route[0].y,h:-6,
        kind:'shadeCopy',color:'#6e507e',cloak:'#54405f',cloakShadow:'#42364e',skin:'#bca0c4',facing:1};
    });
  }
  function sweep(){
    const root=fight.root;
    const p=G.player;
    const vector={x:p.x-root.x,y:p.y-root.y};
    const len=Math.max(.01,Math.hypot(vector.x,vector.y));
    root.facing=Math.sign(vector.x)||1;
    fight.wind={x:vector.x/len,y:vector.y/len,until:G.clock+1};
    const center={x:root.x+vector.x/len*1.4,y:root.y+vector.y/len*1.4};
    G.combat.warn(root,{...center,radius:2.5,duration:1},()=>{
      if(!fight||fight.phase!==1)return;
      fight.opened=G.clock+B.armWindow;
      const dx=p.x-root.x,dy=p.y-root.y;
      const r=Math.hypot(dx,dy);
      if(r<=3&&(r<.5||(dx*fight.wind.x+dy*fight.wind.y)/r>.35))G.combat.hurt(p,1);
      fight.wind=null;
    });
    summoningCopies();
  }
  function pillars(){
    for(const prop of props.filter(item=>item.kind==='pillar')){
      prop.hidden=false;
      const i=prop.index;
      const origin=V.heartPillars[i];
      const changed=[
        [origin.x,origin.y],
        [[49,92],[56,94],[53,98]][i],
        [[48,96],[54,93],[56,97]][i]
      ][fight.broken%3];
      prop.x=changed[0];prop.y=changed[1];
      prop.flash=0;
    }
  }
  function stageTwo(){
    fight.phase=2;
    fight.next=G.clock+B.forgetEvery;
    fight.root.hidden=true;
    copies=[];
    pillars();
    G.say(B.phases[1],G.player,3);
    G.emit('bossPhase',2);
  }
  function stageThree(){
    fight.phase=3;
    fight.root.hidden=false;
    fight.root.hp=B.bodyHealth;
    fight.opened=0;
    fight.entered=G.clock;
    fight.next=G.clock+1;
    for(const prop of props.filter(item=>item.kind==='pillar'))prop.hidden=true;
    G.say(B.phases[2],G.player,3);
    G.emit('bossPhase',3);
  }
  function strikePillar(item,actor){
    if(fight?.phase!==2||item.hidden)return false;
    fight.hitAt[item.id]=G.clock;
    item.flash=G.clock+2;
    G.audio.effect('bell');
    G.emit('performed',actor,{type:'act',action:'hit',targetKind:'pillar',mechanism:true,x:item.x,y:item.y});
    const active=props.filter(prop=>prop.kind==='pillar');
    if(active.every(prop=>G.clock-(fight.hitAt[prop.id]??-100)<=B.comboWindow+1e-7)){
      fight.hitAt={};
      fight.broken++;
      G.audio.effect('sealed');
      if(fight.broken>=B.shields)stageThree();
      else pillars();
    }
    return true;
  }
  function end(success){
    if(!fight)return;
    for(const actor of [...G.echoes.list])if(actor.temporary)G.echoes.remove(actor);
    for(const item of [...G.beasts.list])G.items.remove(G.beasts.list,item);
    const here=D.places.abyssGate;
    G.tide.setZone(success?-7:null,success?G.story.chamber:undefined);
    fight=null;props=[];copies=[];
    if(success){
      G.story.progress.bossWon=true;
      G.story.check();
      G.ending.choose();
      G.emit('bossWon');
    }else{
      G.story.progress.bossRetry=G.tide.day+8;
      G.player.hp=G.player.maxHp;
      G.player.dead=null;
      G.actor.teleport(G.player,here.x+1,here.y);
      G.camera.center(G.player.x,G.player.y,G.player.h);
      G.say(D.text.abyssFail);
      G.emit('bossFailed');
    }
  }
  function hit(target,actor,damage){
    if(!fight||target!==fight.root)return false;
    if(fight.opened<=G.clock)return true;
    G.audio.effect('hit');
    target.hitAt=G.clock;
    if(fight.phase===1){
      fight.arm+=damage;
      if(fight.arm>=B.armHits)stageTwo();
    }else if(fight.phase===3){
      target.hp-=damage;
      if(target.hp<=0)end(true);
    }
    return true;
  }
  function runCopies(){
    for(const copy of copies){
      const age=G.clock-copy.started;
      if(age<0||age>3.2)continue;
      const last=copy.route.length-1;
      const f=G.clamp(age/3.2*last,0,last);
      const a=copy.route[Math.floor(f)],b=copy.route[Math.min(last,Math.ceil(f))];
      copy.x=G.mix(a.x,b.x,f%1);copy.y=G.mix(a.y,b.y,f%1);
      copy.facing=Math.sign(b.x-a.x)||copy.facing;
      if(G.distance(copy,G.player)<.60)G.combat.hurt(G.player,1);
    }
  }
  function step(){
    if(!fight)return;
    if(fight.phase===1)runCopies();
    if(fight.phase===3){
      const rise=Math.floor((G.clock-fight.entered)/B.riseEvery);
      if(rise!==fight.rise){
        fight.rise=rise;G.tide.setZone(-7+rise);
        if(rise>=2){end(false);return;}
      }
    }
    if(G.clock<fight.next)return;
    if(fight.phase===1){fight.next=G.clock+B.strikeEvery;sweep();}
    else if(fight.phase===2){
      fight.next=G.clock+B.forgetEvery;
      const origin={x:G.player.x,y:G.player.y};
      // The invisible owner still anchors the telegraph.
      G.combat.warn({hidden:false},{...origin,radius:1.5,duration:B.forgetWindup},()=>{
        if(fight?.phase===2&&G.distance(origin,G.player)<=1.5)G.combat.hurt(G.player,1);
      });
    }else{
      fight.next=G.clock+B.summonEvery;
      fight.opened=G.clock+B.bodyWindow;
      const edge=roomPosition(fight,G.clock);
      G.beasts.spawn('dog',Math.round(edge.x),Math.round(edge.y),{scripted:G.tide.day});
      G.audio.effect('wave');
    }
  }
  G.boss={start,hit,strikePillar,end,get active(){return active();},get recording(){return fight?.phase===2;},
    get props(){return props;},get fight(){return fight;}};
  G.resources.on('heartShadow',item=>{item.gx=item.x;item.gy=item.y;G.combat.aim(item);});
  G.resources.on('pillar',item=>G.resources.approach(G.player,item,actor=>strikePillar(item,actor)));
  G.on('world',()=>{fight=null;props=[];copies=[];});
  G.on('interactables',list=>list.push(...props,...copies.filter(copy=>G.clock>=copy.started&&G.clock-copy.started<=3.2)));
  G.on('step',step);
  G.on('death',actor=>{if(fight&&actor===G.player)end(false);});
  G.on('pack',state=>{state.bossActive=!!fight;});
  G.on('restore',state=>{
    if(G.story.progress.bossWon)G.tide.setZone(-7,G.story.chamber);
    else if(state.bossActive){
      const gate=D.places.abyssGate;
      G.actor.teleport(G.player,gate.x+1,gate.y);
      G.camera.center(G.player.x,G.player.y,G.player.h);
    }
  });

  G.on('drawEntity',(g,item)=>{
    if(item.kind==='heartShadow'){
      const n=C.cell/22;
      const p=C.screen(item.x,item.y,item.h);
      g.save();g.translate(p.x,p.y);g.scale(1.72,1.72);g.translate(-p.x,-p.y);
      for(let j=3;j>=0;j--){
        const point={x:item.x+Math.sin(G.clock*3+j)*j*.15,y:item.y-j*.04,h:item.h};
        G.render.figure(g,{...item,cloak:j?'#655073':fight?.opened>G.clock?'#ded0c6':'#9b82af',
          cloakShadow:'#634e6f',skin:'#d7b8cc'},.5,point);
      }
      g.restore();
      if(fight?.opened>G.clock){
        const length=(fight.phase===1?B.armHits-fight.arm:item.hp)/B.bodyHealth*62*n;
        g.fillStyle='#291e40';g.fillRect(p.x-31*n,p.y-63*n,62*n,3);
        g.fillStyle='#dfaad1';g.fillRect(p.x-31*n,p.y-63*n,length,3);
      }
    }
    if(item.kind==='pillar'){
      const p=C.screen(item.x,item.y),s=C.cell;
      G.render.polygon(g,'#695778',[[p.x-s*.38,p.y],[p.x-s*.24,p.y-s*1.15],[p.x,p.y-s*1.45],[p.x+s*.22,p.y-s*1.19],[p.x+s*.35,p.y]]);
      G.render.ellipse(g,p.x,p.y-s*.93,s*.13,s*.25,item.flash>G.clock?'#ffccc5':'#bb9fe7');
    }
    if(item.kind==='shadeCopy'){
      G.render.figure(g,item,.56);
      const p=C.screen(item.x,item.y,item.h);
      const y=p.y-C.cell*1.5;
      g.font='11px sans-serif';g.textAlign='center';g.fillStyle='#e7cced';g.fillText(item.name,p.x,y);
      G.hints.noteLabel(g,item.name,p.x,y);
    }
  });
  G.on('drawWorld',g=>{
    for(const copy of copies){
      if(G.clock>=copy.started||!copy.route.length)continue;
      g.strokeStyle='#503358ce';g.lineWidth=2;g.setLineDash([4,4]);g.beginPath();
      for(const p of copy.route){const screen=C.screen(p.x,p.y,-6);g.lineTo(screen.x,screen.y);}
      g.stroke();g.setLineDash([]);
    }
  });
})();
