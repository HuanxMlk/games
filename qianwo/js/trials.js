(() => {
  'use strict';
  const D=G.data,T=G.terrain,R=D.trial,C=G.camera;
  let sites=[];
  let props=[];
  let curbs=[];
  let surveyed=false;
  let dry,steps,bells,lamps,pool,cage;
  let curved;
  let lastFlood=-1;

  function area(site,radius) {
    const cells=[];
    for(let y=site.y-radius;y<=site.y+radius;y++)for(let x=site.x-radius;x<=site.x+radius;x++){
      cells.push(T.index(x,y));
    }
    return cells;
  }
  function found(site) {
    if(site.found)return;
    site.found=true;
    G.emit('discoverTrial',site);
  }
  function open(site) {
    if(site.open)return false;
    site.open=true;
    found(site);
    site.rewardAt=G.clock+R.unfold;
    G.audio.effect('paperOpen');
    G.emit('trialOpened',site);
    G.feedback.vibrate(D.feedback.vibration.trial);
    return true;
  }

  function discover(actor) {
    if(actor!==G.player||actor.dead)return;
    if(actor.gx===D.places.peak.x&&actor.gy===D.places.peak.y&&!surveyed){
      surveyed=true;
      for(const site of sites)if(site!==dry&&!site.found)site.rumor=true;
    }
    for(const site of sites)if(G.distance(actor,site)<=R.discovery)found(site);
    if(actor.gx===steps.x&&actor.gy===steps.y&&G.tide.day>=steps.day&&!actor.motion)open(steps);
  }

  function strike(bell,actor) {
    if(G.tide.wet(bell.x,bell.y))return false;
    bell.struckAt=G.clock;
    G.audio.effect('bell');
    G.emit('performed',actor,{type:'use',action:'trialBell',targetKind:'trialBell',mechanism:true,x:bell.x,y:bell.y});
    if(G.tide.day>=bells.day&&bells.chimes.every(item=>G.clock-(item.struckAt??-Infinity)<=R.bellWindow+1e-7))open(bells);
    return true;
  }

  const litPads=()=>lamps.pads.every(({x,y})=>{
    const lamp=G.build.occupied(x,y);
    return lamp?.kind==='lamp'&&!lamp.hidden&&!(lamp.darkUntil>G.clock)&&!G.tide.wet(x,y);
  });
  const retained=i=>G.tide.pools[i]>T.h[i];
  const wet=i=>G.tide.connected[i]||retained(i);
  function observeWater() {
    if(lastFlood===G.tide.floodVersion)return;
    lastFlood=G.tide.floodVersion;
    if(dry.night?.day===G.tide.day&&dry.cells.some(wet))dry.night.clean=false;
    if(!pool.open&&G.tide.day>=pool.day){
      const flowing=pool.cells.some(i=>G.tide.connected[i]);
      if(flowing&&!pool.flowing)G.emit('trialWater',pool,'flood');
      pool.flowing=flowing;
      if(!pool.captured&&pool.cells.some(retained)){
        pool.captured=true;
        G.emit('trialWater',pool,'retained');
      }
    }
  }

  G.on('world',()=>{
    surveyed=false;
    lastFlood=-1;
    sites=D.world.trials.map(({id,...data})=>G.entity('ancientBox',data.x,data.y,{...data,key:id,open:false,found:false,rumor:false}));
    [dry,steps,bells,lamps,pool,cage]=sites;
    curved=true;
    dry.cells=[...G.trialTerrain.dryCells()];
    pool.cells=area(pool,1);
    cage.cells=new Set(area(cage,1));
    bells.chimes=bells.bells.map(({x,y})=>G.entity('trialBell',x,y));
    const markers=[];
    for(const site of sites){
      const radius=site===pool||site===cage?2:3;
      for(const dx of [-radius,radius])for(const dy of [-radius,radius]){
        markers.push(G.entity('trialMarker',site.x+dx,site.y+dy,{pickable:false}));
      }
    }
    curbs=[];
    for (const site of sites) {
      const radius=site===pool||site===cage?2.45:site===dry?4.8:3.65;
      const count=Math.round(radius*Math.PI*2/.81);
      for(let i=0;i<count;i++){
        const angle=i/count*Math.PI*2;
        const r=radius+(G.hash(i,site.x,51)-.5)*.16;
        const x=site.x+Math.cos(angle)*r,y=site.y+Math.sin(angle)*r;
        curbs.push({kind:'trialCurb',x,y,angle,id:-(curbs.length+1)});
      }
    }
    props=[...sites,...bells.chimes,...markers,...lamps.pads.map(({x,y})=>G.entity('lampPad',x,y,{pickable:false}))];
  });
  G.on('arrive',discover);
  G.on('interactables',items=>items.push(...props));
  G.on('scenery',(items,bounds)=>{
    for(const curb of curbs)if(curb.x>=bounds.x0&&curb.x<=bounds.x1&&curb.y>=bounds.y0&&curb.y<=bounds.y1)items.push(curb);
  });
  G.resources.on('ancientBox',item=>{
    const read=()=>{
      G.say(item.line,item,R.inscription);
      G.emit('readTrial',item);
    };
    if(item===steps&&!item.open&&G.tide.day>=item.day){
      if(G.resources.approach(G.player,item,read,{range:0}))return;
    }
    if(G.distance(item,G.player)<=3)read();
    else G.resources.approach(G.player,item,read);
  });
  G.resources.on('trialBell',item=>G.resources.approach(G.player,item,actor=>strike(item,actor)));
  G.on('dusk',day=>{
    if(!dry.open&&day>=dry.day)dry.night={day,clean:!dry.cells.some(wet),high:G.tide.level};
    if(!lamps.open&&day>=lamps.day)lamps.night={day,clean:litPads()};
  });
  G.on('step',()=>{
    observeWater();
    if(dry.night?.day===G.tide.day)dry.night.high=Math.max(dry.night.high,G.tide.level);
    if(lamps.night?.clean&&lamps.night.day===G.tide.day&&!litPads())lamps.night.clean=false;
    if(!steps.open&&G.player.gx===steps.x&&G.player.gy===steps.y)discover(G.player);
    for(const site of sites){
      if(!(site.rewardAt<=G.clock))continue;
      site.rewardAt=undefined;
      G.items.pile('amber',site.reward,site.x,site.y,{source:'trial'});
    }
  });
  G.on('evaporated',group=>{
    if(!pool.open&&pool.captured&&group.cells.some(i=>pool.cells.includes(i))&&!pool.cells.some(wet))open(pool);
  });
  G.on('dawn',day=>{
    if(dry.night?.day===day-1&&dry.night.clean&&dry.night.high>-1)open(dry);
    if(lamps.night?.day===day-1&&lamps.night.clean)open(lamps);
    dry.night=lamps.night=undefined;
    if(day>=cage.day&&G.beasts.crystals.some(item=>item.source==='crystal'&&cage.cells.has(T.index(item.x,item.y))))open(cage);
  });

  G.on('pack',state=>{
    state.trials={surveyed,curved,sites:Object.fromEntries(sites.map(site=>[site.key,{
      found:site.found, open:site.open, night:site.night, captured:site.captured,
      reward:site.rewardAt===undefined?undefined:Math.max(0,site.rewardAt-G.clock)
    }])),strikes:bells.chimes.map(item=>Number.isFinite(item.struckAt)&&G.clock-item.struckAt<=R.bellWindow?G.clock-item.struckAt:null)};
  });
  G.on('restore',state=>{
    surveyed=!!state.trials?.surveyed;
    curved=!state.trials || state.trials.curved===true;
    if (!curved) dry.cells=area(dry,2);
    for(const site of sites){
      const saved=state.trials?.sites?.[site.key];
      site.found=!!saved?.found;
      site.open=!!saved?.open;
      site.night=saved?.night;
      site.captured=!!saved?.captured;
      site.rewardAt=Number.isFinite(saved?.reward)?G.clock+saved.reward:undefined;
      site.rumor=surveyed&&site!==dry&&!site.found;
    }
    for(const [i,item] of bells.chimes.entries()){
      const elapsed=state.trials?.strikes?.[i];
      if(Number.isFinite(elapsed))item.struckAt=G.clock-elapsed;
    }
    discover(G.player);
  });

  function drawBox(g,item) {
    const opened=item.open;
    const f=opened?(item.rewardAt===undefined?1:1-G.clamp((item.rewardAt-G.clock)/R.unfold,0,1)):0;
    const {polygon,ellipse}=G.render;
    ellipse(g,.09,.08,.8,.24,'#2a2b424a');
    polygon(g,'#514b60',[[-.69,-.45],[.55,-.45],[.68,-.16],[.62,.08],[-.64,.08],[-.74,-.15]]);
    polygon(g,'#918494',[[-.69,-.45],[.55,-.45],[.68,-.16],[-.74,-.15]]);
    if(opened)ellipse(g,0,-.31,.55,.23,'#e1bdff70');
    const lift=f*.56;
    polygon(g,'#c1a9b2',[[-.75,-.54-lift],[.51,-.54-lift],[.72,-.25-lift*(1+f)],[-.67,-.25-lift*(1+f)]]);
    g.fillStyle='#64566e';
    g.font='bold .29px system-ui';
    g.textAlign='center';
    g.fillText('≈',0,-.30-lift*(1+f));
  }
  G.on('drawEntity',(g,item)=>{
    if(item.kind==='trialCurb'){
      const h=T.height(Math.round(item.x),Math.round(item.y));
      const p=C.screen(item.x,item.y,h),s=C.cell;
      g.save();
      g.translate(p.x,p.y);
      g.scale(s,s);
      g.rotate(item.angle+Math.PI/2);
      g.beginPath();
      g.roundRect(-.4,-.12,.8,.26,.075);
      g.fillStyle='#45475b85';
      g.fill();
      g.translate(0,-.085);
      g.fillStyle='#c2b9ac';
      g.beginPath();
      g.roundRect(-.4,-.12,.8,.26,.075);
      g.fill();
      g.restore();
      return;
    }
    if(!['ancientBox','trialBell','lampPad','trialMarker'].includes(item.kind))return;
    const p=C.screen(item.x,item.y);
    const {polygon,ellipse}=G.render;
    g.save();g.translate(p.x,p.y);g.scale(C.cell,C.cell);
    if(item.kind==='ancientBox')drawBox(g,item);
    if(item.kind==='trialMarker'){
      polygon(g,'#746b7f',[[-.27,.02],[-.24,-.25],[-.12,-.40],[.16,-.37],[.27,-.09],[.23,.04]]);
      polygon(g,'#a49ba7',[[-.24,-.25],[-.12,-.40],[.16,-.37],[.27,-.09],[.10,-.13]]);
    }
    if(item.kind==='lampPad'){
      ellipse(g,0,.02,.47,.29,'#736775');
      ellipse(g,0,-.06,.37,.22,'#b6a3a9');
      ellipse(g,0,-.08,.22,.12,'#8e788e');
    }
    if(item.kind==='trialBell'){
      const bright=G.clock-(item.struckAt??-Infinity)<=R.bellWindow;
      polygon(g,'#736775',[[-.58,.1],[-.48,-1.08],[.44,-1.08],[.55,.1],[.38,.1],[.29,-.88],[-.34,-.88],[-.4,.1]]);
      polygon(g,bright?'#fff2bb':'#c6aa78',[[-.32,-.31],[-.18,-.81],[.17,-.81],[.31,-.31]]);
      ellipse(g,0,-.29,.12,.12,'#e7cca1');
    }
    g.restore();
  });

  G.trials={
    get sites(){return sites;},
    get mechanisms(){return bells?.chimes||[];},
    get recordBonus(){return Math.floor(sites.filter(site=>site.open).length/R.sealEvery)*R.sealSeconds;},
    strike,
    habitat(kind){
      if(kind==='dog'&&G.tide.day>=cage.day&&!cage.open&&G.distance(G.player,cage)<=14)return cage;
      if(kind==='ray'&&G.tide.day>=lamps.day&&!lamps.open&&lamps.pads.some(p=>G.build.occupied(p.x,p.y)?.kind==='lamp'))return lamps.pads[0];
      return null;
    }
  };
})();
