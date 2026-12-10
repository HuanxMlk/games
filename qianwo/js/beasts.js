(() => {
  'use strict';
  const D=G.data,T=G.terrain,B=D.beasts,C=D.combat;
  let list=[];
  let crystals=[];
  let pit;
  let pitTutorial=3;
  let foundTrap=false;
  let night={day:0,born:{}};
  let spawnAt=0;
  let eroded=new Map();

  const fogDistances=new Float32Array(T.count).fill(-1);
  let fogEpoch=-1;
  const liveTargets=()=>[G.player,...G.echoes.list].filter(item=>!item.hidden&&!item.dead&&item.state!=='shattered');
  function nearestFog(x,y,radius){
    if(!T.inside(x,y))return Infinity;
    if(fogEpoch!==G.tide.floodVersion){
      fogEpoch=G.tide.floodVersion;
      fogDistances.fill(-1);
    }
    const i=T.index(x,y);
    if(fogDistances[i]<0){
      let result=65;
      if(G.tide.wet(x,y))result=0;
      else for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
        const d=dx*dx+dy*dy;
        if(d>=result||d>64)continue;
        if(T.inside(x+dx,y+dy)&&G.tide.wet(x+dx,y+dy))result=d;
      }
      fogDistances[i]=Math.sqrt(result);
    }
    return fogDistances[i]<=radius?fogDistances[i]:Infinity;
  }
  function navigation(item){
    return (x,y,ax,ay)=>{
      const giant=item.species==='giant';
      if(G.build.lightAt(x,y,giant))return false;
      if(giant)return G.tide.wet(x,y);
      if(item.species==='ray')return G.tide.wet(x,y)||T.height(x,y)<G.tide.level+2.0001&&nearestFog(x,y,3)<Infinity;
      if(item.species==='dog')return G.tide.wet(x,y)||nearestFog(x,y,8)<Infinity||!G.tide.wet(ax,ay)&&item.trapped;
      return true;
    };
  }
  const identify=kind=>Object.keys(B).find(key=>B[key].name===kind)||kind;
  function spawn(kind,x,y,extra={}){
    kind=identify(kind);
    const data=B[kind];
    if(!data||!T.inside(x,y))return null;
    const item=G.actor.create('beast',x,y,{
      species:kind,hp:data.hp,maxHp:data.hp,speed:data.speed,hop:kind==='ray'?2:1,
      mode:'wander',bornAt:G.clock,thinkAt:0,attackAt:G.clock+(data.interval||0),...extra
    });
    item.nav=navigation(item);
    list.push(item);
    if(G.distance(item,G.player)<=20)G.hints.show('beast',item);
    G.emit('beastSpawned',item);
    return item;
  }
  function leave(item){
    G.items.remove(list,item);
    G.emit('beastRemoved',item);
  }
  function crystal(kind,x,y,amount,source='crystal',gilt=false){
    const item=G.entity('crystal',x,y,{species:kind,amount,source,gilt,bornAt:G.clock});
    crystals.push(item);
    if(G.distance(item,G.player)<=17)G.hints.show('crystal',item);
    return item;
  }
  function crystallize(item){
    if(item.hidden)return;
    const gilt=G.specialNights.active==='hunt';
    const amount=B[item.species].crystal+(gilt?D.nights.hunt.bonus:0);
    crystal(item.species,item.gx,item.gy,amount,'crystal',gilt);
    G.stats.crystallized=(G.stats.crystallized||0)+1;
    G.audio.effect('crystal');
    leave(item);
  }
  function kill(item){
    if(item.hidden)return;
    const data=B[item.species];
    if(G.hash(item.id,G.tide.day,G.seed+219)<data.drop){
      G.items.pile('amber',item.species==='giant'?6:1,item.gx,item.gy,{fragment:item.species!=='giant',source:item.species==='giant'?'giant':'combat'});
    }
    leave(item);
  }
  function available(item,check){
    const choices=[];
    for(const [dx,dy] of G.path.directions){
      const x=item.gx+dx,y=item.gy+dy;
      const edge=G.path.edge(item.gx,item.gy,x,y,item);
      if(edge&&(!check||check(edge)))choices.push(edge);
    }
    return choices;
  }
  function patrol(item, options=available(item)){
    if(!options.length)return false;
    const ordered=options.slice().sort((a,b)=>{
      const i=G.hash(a.x,a.y,Math.floor(G.clock*2)+item.id);
      const j=G.hash(b.x,b.y,Math.floor(G.clock*2)+item.id);
      return Number(G.tide.wet(b.x,b.y))-Number(G.tide.wet(a.x,a.y))||i-j;
    });
    return G.actor.startStep(item,ordered[0].x,ordered[0].y);
  }
  function outsideLight(item){
    const origin={x:item.gx,y:item.gy};
    const walker={...item,nav:null};
    const options=[];
    for(let r=1;r<=9;r++){
      for(let y=origin.y-r;y<=origin.y+r;y++)for(let x=origin.x-r;x<=origin.x+r;x++){
        if(!T.inside(x,y)||Math.max(Math.abs(x-origin.x),Math.abs(y-origin.y))!==r)continue;
        if(!G.build.lightAt(x,y,item.species==='giant'))options.push({x,y});
      }
      if(options.length)break;
    }
    for(const p of options){
      const route=G.path.find(walker,p,false,{radius:11});
      if(!route?.length)continue;
      const next=route[0];
      const guard=item.nav;
      item.nav=null;
      const moved=G.actor.startStep(item,next.x,next.y,1.15);
      item.nav=guard;
      if(moved)return true;
    }
    return false;
  }
  function detectTrap(item){
    if(item.species==='giant'||G.tide.wet(item.gx,item.gy))return false;
    const start={x:item.gx,y:item.gy};
    const level=T.height(start.x,start.y);
    const seen=new Set([T.index(start.x,start.y)]);
    const queue=[start];
    while(queue.length&&seen.size<40){
      const p=queue.shift();
      for(const [dx,dy]of G.path.directions.slice(0,4)){
        const x=p.x+dx,y=p.y+dy,i=T.index(x,y);
        if(!T.inside(x,y)||seen.has(i)||G.trialTerrain.foothold(x,y))continue;
        const h=T.height(x,y);
        if(h-level>item.hop)continue;
        if(h>level||Math.hypot(x-start.x,y-start.y)>3||G.tide.wet(x,y))return false;
        seen.add(i);queue.push({x,y});
      }
    }
    return seen.size<40;
  }
  function telegraph(item,target,options={}){
    const data=B[item.species];
    const origin=options.center||target;
    item.mode='windup';
    item.route.length=0;
    item.attackAt=G.clock+data.windup+(options.cooldown||1);
    G.combat.warn(item,{x:origin.x,y:origin.y,radius:options.radius||1.2,duration:data.windup},()=>{
      item.mode='wander';
      if(options.wave){
        G.tide.surge(item,data.radius,data.surge,data.waveTime);
        item.weakUntil=G.clock+data.weakTime;
        G.audio.effect('wave');
        G.emit('waveImpact',item);
      }
      if(options.light){
        if(!target.hidden)target.darkUntil=G.clock+20;
        return;
      }
      for(const actor of liveTargets())if(G.distance(actor,origin)<(options.radius||1.2))G.combat.hurt(actor,data.hit);
    });
  }

  function searchWall(item){
    const origin={x:item.gx,y:item.gy};
    const proposals=[];
    const high=G.tide.level;
    if(!G.tide.wet(origin.x,origin.y))return false;
    // 只啃挨着外海雾的地；困雾里的雾蚀不啃墙（§32.4.2）。
    for(let y=origin.y-4;y<=origin.y+4;y++)for(let x=origin.x-4;x<=origin.x+4;x++){
      if(!T.inside(x,y)||!G.tide.wet(x,y)||!G.tide.connected[T.index(x,y)]||G.build.lightAt(x,y))continue;
      for(const [dx,dy]of G.path.directions.slice(0,4)){
        const a=x+dx,b=y+dy;
        if(!T.inside(a,b)||G.tide.wet(a,b)||G.build.lightAt(a,b))continue;
        const i=T.index(a,b);
        if(T.mat[i]===D.materials.ancient||T.flags[i]&D.flags.STRUCT||T.h[i]>high+4||
          (eroded.get(i)||0)>G.clock)continue;
        if(G.path.directions.slice(0,4).some(([u,v])=>(eroded.get(T.index(a+u,b+v))||0)>G.clock))continue;
        proposals.push({x:a,y:b,at:{x,y},fort:(T.flags[i]&D.flags.FORT)!==0,
          score:G.distance(origin,{x,y})-(T.flags[i]&D.flags.BUILT?2:0)});
      }
    }
    proposals.sort((a,b)=>Number(a.fort)-Number(b.fort)||a.score-b.score);
    for(const target of proposals.slice(0,8)){
      if(origin.x!==target.at.x||origin.y!==target.at.y){
        if(G.actor.route(item,target.at,false,{radius:10}))return true;
        continue;
      }
      if(item.gnaw?.x!==target.x||item.gnaw?.y!==target.y)item.gnaw={...target,since:G.clock};
      item.mode='gnaw';
      if(G.terraform.gnaw(target.x,target.y,G.clock-item.gnaw.since)){
        item.gnaw=null;
        G.tide.recalculate();
        if(G.tide.wet(target.x,target.y)) eroded.set(T.index(target.x,target.y),G.clock+32);
      }
      return true;
    }
    item.gnaw=null;
    return false;
  }
  function chase(item,target){
    if(G.distance(item,target)<1.7&&item.attackAt<=G.clock){
      telegraph(item,target,{center:{x:target.x,y:target.y}});
      return;
    }
    if(item.species==='dog'||item.species==='eroder'){
      const downhill=available(item,point=>point.diff<=-2&&G.distance(point,target)+.2<G.distance(item,target))
        .sort((a,b)=>G.distance(a,target)-G.distance(b,target))[0];
      if(downhill&&G.actor.startStep(item,downhill.x,downhill.y))return;
    }
    if(!G.actor.route(item,{x:target.gx,y:target.gy},true,{radius:item.species==='ray'?14:10})){
      const advance=available(item).sort((a,b)=>G.distance(a,target)-G.distance(b,target))[0];
      if(advance&&G.distance(advance,target)<G.distance(item,target))G.actor.startStep(item,advance.x,advance.y);
    }
  }
  function think(item){
    const data=B[item.species];
    if(G.build.lightAt(item.gx,item.gy,item.species==='giant')){
      item.mode='flee';
      item.route.length=0;
      outsideLight(item);
      return;
    }
    if(item.trapped){
      item.mode='trapped';
      if(!item.trapNotified && G.clock-item.trappedAt>=C.notifyTrap){
        item.trapNotified=true;
        G.hints.show('pit',item);
        G.audio.effect('warm');
        G.emit('trapNotice',item);
      }
      return;
    }
    const actors=liveTargets();
    if(item.species==='giant'){
      const by=actors.find(target=>G.distance(item,target)<=data.radius+1);
      if(item.attackAt<=G.clock)telegraph(item,by||item,{center:{x:item.x,y:item.y},wave:true,radius:data.radius,cooldown:data.interval-data.windup});
      else if(!item.route.length)patrol(item);
      return;
    }
    if(item.species==='ray'&&item.attackAt<=G.clock){
      const lamps=G.structs.filter(object=>object.kind==='lamp'&&!(object.darkUntil>G.clock)&&!G.tide.wet(object.x,object.y));
      const lamp=lamps.find(object=>G.distance(item,object)<7&&!G.build.lightAt(object.x,object.y,true));
      if(lamp){telegraph(item,lamp,{light:true,radius:1.4,cooldown:2});return;}
    }
    const sight=data.sight||4;
    const target=item.angerUntil>G.clock&&actors.includes(item.anger)&&G.distance(item.anger,item)<=sight+1?
      item.anger:actors.filter(actor=>item.species!=='eroder'||G.distance(actor,item)<=1.35)
      .filter(actor=>G.distance(actor,item)<=sight&&!G.build.lightAt(actor.gx,actor.gy))
      .sort((a,b)=>G.distance(a,item)-G.distance(b,item))[0];
    if(target){item.mode='hunt';chase(item,target);return;}
    if(item.species==='eroder'&&searchWall(item))return;
    item.mode='wander';
    if(!item.route.length)patrol(item);
  }

  function steps(dt){
    maybeSpawn();
    const night=G.tide.t>=D.tide.riseAt&&G.tide.t<D.tide.fallAt;
    for(const item of [...list]){
      if(G.tide.waitUntil!==null&&G.distance(item,G.player)<8)G.tide.stopWait('有雾兽靠近');
      if(!night && !(item.scripted && G.tide.day===item.scripted)){
        if(nearestFog(item.gx,item.gy,3)===Infinity){
          item.drySince??=G.clock;
          if(G.clock-item.drySince>=C.crystalAfter){crystallize(item);continue;}
        }else item.drySince=null;
      }
      if(item.mode==='windup')continue;
      if(item.motion||item.route.length)G.actor.move(item,dt);
      if(item.motion||item.thinkAt>G.clock)continue;
      item.thinkAt=G.clock+.28+(item.id%4)*.025;
      const trapped=detectTrap(item);
      if(trapped&&!item.trapped){
        item.trappedAt=G.clock;
        if(!item.scripted)foundTrap=true;
        item.route.length=0;
        G.emit('trapped',item);
      }
      item.trapped=trapped;
      think(item);
    }
  }
  function ordinaryQuantity(kind,day){
    const diff=G.tide.diff;
    if(kind==='giant')return diff==='thousand'?2:diff==='wild'&&day>=3&&G.tide.prediction().phase===4?2:
      diff!=='quiet'&&day>=11&&G.tide.prediction().phase===4?1:0;
    const base=kind==='eroder'?2+Math.floor(day/2):kind==='dog'?(day>=3?1+Math.floor((day-3)/2):0):
      day>=6?Math.floor((day-4)/2):0;
    return Math.round(Math.min(base,B[kind].max)*((D.tide.difficulties[diff]||D.tide.difficulties.high).beasts));
  }
  function quantity(kind,day){
    const base=ordinaryQuantity(kind,day);
    const special=G.specialNights.kind(day);
    if(special==='hunt'&&(kind==='dog'||kind==='ray'))return Math.ceil(base*D.nights.hunt.scale);
    if(special!=='firefly')return base;
    const scale=D.nights.firefly.scale;
    const counts=Object.keys(B).map(name=>[name,ordinaryQuantity(name,day)]);
    const total=Math.max(1,Math.floor(counts.reduce((sum,[,n])=>sum+n,0)*scale));
    const whole=counts.reduce((sum,[,n])=>sum+Math.floor(n*scale),0);
    const odd=counts.filter(([,n])=>n%2).slice(0,total-whole);
    return Math.floor(base*scale)+Number(odd.some(([name])=>name===kind));
  }
  // 只算外海潮线：和外海连通、不是潮巨拍出来的局部积潮（§32.4.1）。
  const sea=(x,y)=>{const i=T.index(x,y);return G.tide.connected[i]&&!G.tide.surgeCells.has(i)&&G.tide.wet(x,y);};
  function shore(kind,n,home=G.home) {
    const points=G.structs.map(item=>[item.x,item.y]).concat(G.echoes.list.map(item=>[item.gx,item.gy]));
    const player=G.player;
    const local=home!==G.home;
    const radius=local?12:C.spawnRange;
    const random=G.random(G.seed+G.tide.day*701+n*128+kind.length);
    const picks=[];
    for(let y=Math.max(1,home.y-radius);y<Math.min(T.size-1,home.y+radius+1);y++)
      for(let x=Math.max(1,home.x-radius);x<Math.min(T.size-1,home.x+radius+1);x++){
      const d=Math.hypot(x-home.x,y-home.y);
      if(d>radius||Math.hypot(x-player.x,y-player.y)<C.nearSpawn||!sea(x,y)||G.build.lightAt(x,y,kind==='giant'))continue;
      if(!G.path.directions.slice(0,4).some(([u,v])=>!G.tide.wet(x+u,y+v)))continue;
      const near=Math.min(...points.map(([a,b])=>Math.hypot(x-a,y-b)));
      const score=(local?d*2:near)+random()*13 + (Math.abs(x-player.x)<19&&Math.abs(y-player.y)<10?4:0)-
        (kind==='eroder'&&x>home.x&&Math.abs(y-home.y)<14?5:0);
      picks.push({x,y,score});
    }
    picks.sort((a,b)=>a.score-b.score);
    return picks.find(p=>list.every(item=>G.distance(item,p)>2));
  }
  function maybeSpawn(){
    const tide=G.tide;
    if(tide.t<D.tide.riseAt||tide.t>D.tide.fallAt||G.clock<spawnAt||G.boss?.active)return;
    spawnAt=G.clock+2.7;
    if(night.day!==tide.day)night={day:tide.day,born:{}};
    const gaps={eroder:2,dog:9,ray:22,giant:42};
    for(const kind of Object.keys(B)){
      const current=night.born[kind]||0;
      if(tide.t<D.tide.riseAt+gaps[kind]+current*2||quantity(kind,tide.day)<=current||list.length>=24)continue;
      const habitat=G.trials?.habitat(kind);
      const local=habitat&&!list.some(item=>item.species===kind&&G.distance(item,habitat)<14);
      const point=(local&&shore(kind,current,habitat))||shore(kind,current);
      if(point){
        spawn(kind,point.x,point.y);
        night.born[kind]=current+1;
        return;
      }
    }
  }
  function stampPit(){
    pit=D.places.pit;
    const radius=pit.radius;
    const high=Math.max(4,T.height(pit.x,pit.y));
    T.batch(()=>{
      for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
        const x=pit.x+dx,y=pit.y+dy;
        const edge=Math.max(Math.abs(dx),Math.abs(dy))===radius;
        T.setHeight(x,y,edge?high:high-2,edge?D.materials.rock:D.materials.earth);
        T.setFlag(x,y,D.flags.NOGROW);
      }
    });
    G.trees=G.trees.filter(item=>Math.abs(item.x-pit.x)>radius||Math.abs(item.y-pit.y)>radius);
    G.resources.refresh();
  }
  G.beasts={spawn,crystal,kill,nearestFog,detectTrap,quantity,get list(){return list;},get crystals(){return crystals;},get pit(){return pit;}};
  G.on('world',()=>{
    list=[];crystals=[];night={day:0,born:{}};spawnAt=0;pitTutorial=3;foundTrap=false;eroded=new Map();
    stampPit();
  });
  G.on('interactables',items=>items.push(...list,...crystals));
  G.resources.on('crystal',item=>G.resources.approach(G.player,item,actor=>{
    const got=G.items.add(actor,'amber',item.amount);
    G.emit('income',item.source,item.amount);
    G.items.remove(crystals,item);
    G.audio.effect('crystal');
    G.say(`+${item.amount} 雾珀`,actor,2.5,got?G.build.amberNote():undefined);
  }));
  G.on('step',steps);
  G.on('highTide',day=>{
    if(day>=3&&pitTutorial>0&&!foundTrap&&!list.some(item=>G.distance(item,pit)<2)){
      const actor=spawn('dog',pit.x,pit.y,{scripted:day});
      actor.trapped=true;
      actor.trappedAt=G.clock;
      pitTutorial--;
    }
  });
  G.on('dawn',day=>{
    for(const item of [...list]){
      if(G.tide.wet(item.gx,item.gy))leave(item);
      else crystallize(item);
    }
    if(day===2){
      const c=D.places.camp;
      crystal('eroder',c.x-3,c.y-3,1,'firstNight');
      crystal('eroder',c.x+3,c.y+1,1,'firstNight');
    }
    eroded.clear();
  });
  G.on('pack',state=>{
    state.beasts=list.filter(item=>item.trapped).map(({species,gx:x,gy:y,hp})=>({species,x,y,hp}));
    state.crystals=crystals.map(({bornAt,...item})=>item);
    state.pitTutorial=pitTutorial;
    state.foundTrap=foundTrap;
  });
  G.on('restore',state=>{
    pitTutorial=state.pitTutorial??3;foundTrap=!!state.foundTrap;
    crystals=state.crystals||[];
    for(const item of crystals)G.reserveId(item.id);
    for(const item of state.beasts||[])spawn(item.species,item.x,item.y,{hp:item.hp,trapped:true,trappedAt:G.clock-C.notifyTrap});
  });
})();
