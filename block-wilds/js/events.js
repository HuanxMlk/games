(() => {
  const data=G.EVENT_DATA,o=G.objectId,g=G.groundId;
  G.eventsReset=()=>{G.events={cooldowns:{},active:{},meteors:[],merchant:null,log:[],letters:[],nightKills:0,specialSpawned:[]};};
  function announce(key){
    const def=data[key],e=G.events;
    e.log.push({key,day:G.day});if(e.log.length>40)e.log.shift();
    G.eventCard={key,until:G.clock+4};
    G.note(def.text);G.sound(key==='bloodmoon'?'heartbeat':'goal');
  }
  const nightEnd=()=>G.worldTime+Math.max(0,600-G.time);
  const dusk=()=>G.worldTime+Math.max(30,360-G.time);
  function beach(choose,limit=Infinity){
    const w=G.world,p=G.player;
    const options=[];
    for(let i=0;i<w.ground.length;i++)if(w.ground[i]===g.sand&&!w.obj[i]){
      const x=i%w.w+.5,y=Math.floor(i/w.w)+.5;
      if(![i-1,i+1,i-w.w,i+w.w].some(n=>w.ground[n]<g.sand))continue;
      const d=Math.hypot(x-p.x,y-p.y);
      if(d<=limit)options.push({x,y,i,d});
    }
    return choose(options);
  }
  function chooseLand(distance=16){
    const p=G.player;
    for(let k=0;k<100;k++){
      const a=Math.random()*6.283,r=3+Math.random()*(distance-3);
      const x=Math.floor(p.x+Math.cos(a)*r),y=Math.floor(p.y+Math.sin(a)*r);
      if(!G.inside(x,y))continue;
      const i=G.index(x,y);
      if(!G.GROUNDS[G.world.ground[i]].place||G.world.obj[i]||G.occupied(x,y))continue;
      return {x:x+.5,y:y+.5,i};
    }
    return null;
  }
  function blood(){
    if(G.bloodMoon)return false;
    G.bloodMoon=true;G.lastBloodMoon=G.day;G.bloodMoonDeaths=G.player.stats.deaths||0;
    G.events.specialSpawned=[];
    for(const m of G.mobs)if(G.MOBS[m.key].damage&&!m.bloodBoost){m.hp*=1.3;m.maxHp*=1.3;m.bloodBoost=true;}
    announce('bloodmoon');return true;
  }
  const actions={
    meteor(){
      const count=3+Math.floor(Math.random()*3);
      for(let n=0;n<count;n++){
        const point=chooseLand(21);
        if(point)G.events.meteors.push({...point,region:G.currentRegion,at:G.worldTime+3+n*12});
      }
      if(G.events.meteors.length)G.sound('meteor');
      return G.events.meteors.length>0;
    },
    merchant(){
      const point=beach(options=>options.reduce((best,t)=>!best||t.d<best.d?t:best,null));
      if(!point)return false;
      const stock=G.merchantStock.slice();
      for(let i=stock.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[stock[i],stock[j]]=[stock[j],stock[i]];}
      G.events.merchant={...point,key:'aman',region:G.currentRegion,until:dusk(),
        stock:stock.slice(0,6).map(([id,count,price])=>({id,count,price,offers:3}))};
      return true;
    },
    bottles(){
      const sites=beach(points=>points.sort((a,b)=>a.d-b.d).filter((_,i)=>i%7===0).slice(0,3));
      for(const site of sites)G.setObject(site.i,o.bottle);
      return sites.length>0;
    },
    bunnies(){
      const p=G.player,w=G.world;
      let center=null,best=Infinity;
      for(let i=0;i<w.ground.length;i++)if(w.ground[i]===g.meadow&&!w.obj[i]){
        const x=i%w.w+.5,y=Math.floor(i/w.w)+.5,d=Math.hypot(x-p.x,y-p.y);
        if(d>6&&d<best){best=d;center={x,y};}
      }
      center??=chooseLand();if(!center)return false;
      for(let i=0;i<12&&G.mobs.length<60;i++){
        const x=center.x+Math.cos(i)*4,y=center.y+Math.sin(i)*4;
        if(G.canMove(x,y,.26,'mob'))G.createMob(i?'fluffbun':'gold_bun',x,y);
      }
      return true;
    },
    fog_night(){return G.setWeather('fog',Math.max(30,600-G.time),true);},
    fireflies(){return true;},
    tide_surge(){
      const c=G.spawnNear('tide_colossus',17);
      for(let n=0;n<6;n++)G.spawnNear('gloomblob',15+n%3);
      return !!c;
    },
    golden(){G.applyStatus(G.player,'luck',600);return true;},
    quake(){
      G.shake={power:4,until:G.clock+3};
      let count=0;
      for(let i=0;i<G.world.obj.length&&count<8;i++){
        if(G.world.obj[i]!==o.stone||Math.random()>.015)continue;
        G.setObject(i,count<6?o.pebbles:o.crystal_ore);count++;
      }
      return true;
    }
  };
  G.triggerEvent=key=>{
    if(key==='bloodmoon')return blood();
    if(!Object.hasOwn(actions,key)||!actions[key]())return false;
    const def=data[key],e=G.events;
    e.cooldowns[key]=G.day;
    e.active[key]=def.phase==='dusk'?nightEnd():key==='golden'?G.worldTime+600:G.worldTime+30;
    announce(key);return true;
  };
  function pick(phase){
    const e=G.events,roll=Math.random();
    let cursor=0;
    for(const [key,def] of Object.entries(data)){
      if(def.phase!==phase||G.day<(def.day??1)||(def.regions&&!def.regions.includes(G.currentRegion)))continue;
      const since=G.day-(e.cooldowns[key]??-100);
      if(since<def.cooldown||key==='tide_surge'&&((G.litPillarCount?.()??0)<3||G.quest.altarLit||G.cleared))continue;
      const chance=key==='merchant'&&e.cooldowns[key]&&since>=5?.4:def.chance;
      cursor+=chance;
      if(roll<cursor){G.triggerEvent(key);return;}
    }
  }
  G.eventDawn=()=>{
    if(G.bloodMoon&&G.player.hp>0&&(G.player.stats.deaths||0)===G.bloodMoonDeaths){
      G.player.coins+=50;G.player.stats.bloodMoons=(G.player.stats.bloodMoons||0)+1;
      G.note('熬过血月，获得 50 金币');
    }
    G.bloodMoon=false;
    for(const m of G.mobs)if(m.bloodBoost){m.hp/=1.3;m.maxHp/=1.3;m.bloodBoost=false;}
    if(G.events.nightKills>=15)G.triggerEvent('golden');else pick('dawn');
    G.events.nightKills=0;
  };
  G.eventDusk=()=>{
    if(G.raidDusk())return;
    if(G.events.merchant?.region===G.currentRegion)G.events.merchant=null;
    const chance=(G.moonPhase()===4?.20:.08)*(G.difficulty==='hard'?1.5:1)*(G.cleared?.5:1);
    if(G.day>=6&&G.day-G.lastBloodMoon>=4&&Math.random()<chance)blood();
    pick('dusk');
  };
  G.eventMobDefeat=(m,drop)=>{
    if(!drop)return;
    if(m.key==='gold_bun'){G.player.coins+=40;G.note('金毛兔掉了 40 金币');}
    if(G.MOBS[m.key].damage&&G.isNight())G.events.nightKills++;
    if(G.bloodMoon&&G.MOBS[m.key].damage&&Math.random()<.03)G.drop(G.stack('blood_stone'),m.x,m.y);
  };
  G.eventStep=()=>{
    const e=G.events;
    if(e.merchant?.until<=G.worldTime)e.merchant=null;
    for(const key of Object.keys(e.active))if(e.active[key]<=G.worldTime)delete e.active[key];
    if(G.bloodMoon&&G.isNight()&&G.difficultyRules().night&&G.mobs.length<58){
      for(const key of G.day>=10?['tide_colossus','crimson_walker']:['tide_colossus'])
        if(!e.specialSpawned.includes(key)&&G.spawnNear(key,14))e.specialSpawned.push(key);
    }
    for(let i=e.meteors.length-1;i>=0;i--){
      const stone=e.meteors[i];
      if(stone.at>G.worldTime)continue;
      e.meteors.splice(i,1);
      if(stone.region!==G.currentRegion||G.world.obj[stone.i])continue;
      G.setObject(stone.i,o.meteor,{litUntil:G.worldTime+1800});G.sound('blast');
      G.shake={power:5,until:G.clock+.4};G.burst(stone.x,stone.y,'#e9ddff',24);
      if(G.dist(G.player,stone)<=1.5)G.damagePlayer(8,null);
      for(const m of G.mobs.slice())if(G.dist(m,stone)<=1.5)G.attackMob(m,8,{elem:'star'});
    }
  };
  G.eventNPC=(x,y,range=.7)=>{
    const m=G.events.merchant;
    return m?.region===G.currentRegion&&m.until>G.worldTime&&Math.hypot(m.x-x,m.y-y)<=range?m:null;
  };
  G.openMerchant=m=>{
    if(G.dist(G.player,m)>3.5)return false;
    const {element,button,panel}=G.menuUI;
    const show=()=>{
      const node=panel('merchant','阿蔓的商船',G.panels.closePanel),p=G.player;
      node.append(element('p','','金币 '+p.coins+' · 金锭 '+G.count('gold')));
      for(const entry of m.stock){
        const {id,count,price,offers}=entry,gold=Math.ceil(price/12);
        const row=element('div','shop-offer'),name=G.ITEMS[id].name+' ×'+count;
        row.append(element('span','',name));
        const buy=currency=>{
          if(!entry.offers||m!==G.events.merchant)return;
          if(currency==='gold'){
            if(G.count('gold')<gold)return;
            G.remove('gold',gold);
          }else{
            if(p.coins<price)return;
            p.coins-=price;
          }
          entry.offers--;G.giveOrDrop(G.stack(id,count));G.sound('coin');G.saveGame();show();
        };
        const coins=button(price+' 金币',()=>buy('coins')),bar=button(gold+' 金锭',()=>buy('gold'));
        coins.disabled=p.coins<price||!offers;bar.disabled=G.count('gold')<gold||!offers;
        row.append(coins,bar);node.append(row);
      }
    };
    show();return true;
  };
  G.readBottle=()=>{
    const {element,button,panel}=G.menuUI,e=G.events,p=G.player;
    const have=G.STORY.letters.map((_,i)=>i).filter(i=>!e.letters.includes(i));
    G.consumeSelected();
    if(!have.length||Math.random()<.3){
      G.giveOrDrop(G.stack(Math.random()<.6?'treasure_chart':'wheat_seed',2));return;
    }
    const chosen=have[Math.floor(Math.random()*have.length)];
    e.letters.push(chosen);
    const close=()=>{G.panels.closePanel();G.saveGame();};
    panel('reading','海上来信',close).append(element('p','',G.STORY.letters[chosen]),button('收起',close));
    p.stats.letters=e.letters.length;
  };
  G.eventPickup=()=>{
    const p=G.player,i=G.index(Math.floor(p.x),Math.floor(p.y));
    if(G.world.obj[i]===o.bottle&&Number.isInteger(G.world.objData.get(i)?.diary)){
      G.takeDiary(G.cellTarget(p.x|0,p.y|0),false);return;
    }
    if(G.world.obj[i]===o.bottle&&!G.acquire(G.stack('bottle'))){G.setObject(i,0);G.sound('pickup');}
  };
  G.fireflyPoints=()=>{
    if(!G.events.active.fireflies)return [];
    const t=G.visualTime;
    return Array.from({length:24},(_,i)=>({x:(G.view.x|0)+Math.sin(t*.35+i*2.4)*(4+i%9),
      y:(G.view.y|0)+Math.cos(t*.46+i*4.1)*(2+i%6),show:(Math.sin(t*2+i)+1)*.5,i}));
  };
  G.catchFirefly=t=>{
    if(!G.heldItem()?.net||!t.near)return false;
    const bug=G.fireflyPoints().find(e=>Math.hypot(e.x-t.x-.5,e.y-t.y-.5)<=1&&G.events.fireflyCaught?.[e.i]!==G.day);
    if(!bug)return false;
    G.events.fireflyCaught??={};G.events.fireflyCaught[bug.i]=G.day;G.giveOrDrop(G.stack('firefly'));
    G.sound('pickup');G.wearTool();return true;
  };
  G.drawEvents=ctx=>{
    if(G.titleMode)return;
    const {left,top,tile,width,height}=G.view;
    for(const stone of G.events.meteors){
      if(stone.region!==G.currentRegion||stone.at-G.worldTime>3)continue;
      G.drawWarning(ctx,{x:stone.x,y:stone.y,radius:1.5},1-(stone.at-G.worldTime)/3);
      const x=stone.x*tile-left,y=stone.y*tile-top;
      ctx.strokeStyle='#fcddf4';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+80,y-144);
      ctx.lineTo(x+17*(stone.at-G.worldTime),y-36*(stone.at-G.worldTime));ctx.stroke();
    }
    for(const bug of G.fireflyPoints())if(G.events.fireflyCaught?.[bug.i]!==G.day){
      const x=bug.x*tile-left,y=bug.y*tile-top;
      ctx.fillStyle='rgba(179,246,139,'+bug.show+')';ctx.fillRect(x,y,3,3);
    }
    if(G.events.active.golden){ctx.fillStyle='#ffd36b14';ctx.fillRect(0,0,width,height);}
  };
})();
