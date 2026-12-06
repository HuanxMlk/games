(() => {
  const {SAVE_KEY,INV_SIZE,DAY_LENGTH}=G.C;
  const indexKey='blockwilds.slots',legacyKey='blockwilds.save.v1';
  const slotKey=n=>SAVE_KEY+'.s'+n;
  const slotIds=[1,2,3];
  const validSlot=n=>slotIds.includes(n);
  G.storage={
    unavailable:false,
    get(key){try{return localStorage.getItem(key);}catch{this.unavailable=true;return null;}},
    set(key,value){try{localStorage.setItem(key,value);return true;}catch{this.unavailable=true;return false;}},
    remove(key){try{localStorage.removeItem(key);}catch{this.unavailable=true;}}
  };
  function encode(bytes){
    const encoded=[];
    for(let i=0;i<bytes.length;){
      const value=bytes[i];let n=1;
      while(n<255&&bytes[i+n]===value)n++;
      encoded.push(value,n);i+=n;
    }
    return base64(encoded);
  }
  function base64(bytes){
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.slice(i,i+8192));
    return btoa(raw);
  }
  function decode(value,table,size){
    if(typeof value!=='string')throw Error('地图编码无效');
    const raw=atob(value),data=new Uint8Array(size);
    let cursor=0;
    if(raw.length%2)throw Error('地图编码不完整');
    for(let i=0;i<raw.length;i+=2){
      const v=raw.charCodeAt(i),n=raw.charCodeAt(i+1);
      if(!n||!(v in table)||cursor+n>size)throw Error('地图数据越界');
      data.fill(v,cursor,cursor+n);cursor+=n;
    }
    if(cursor!==size)throw Error('地图尺寸无效');
    return data;
  }
  const packed=s=>s?[s.id,s.count,s.dur]:null;
  function unpack(s){
    if(s==null)return null;
    if(!Array.isArray(s)||!Object.hasOwn(G.ITEMS,s[0])||!Number.isInteger(s[1])||s[1]<1||s[1]>G.ITEMS[s[0]].stack)
      throw Error('物品数据无效');
    const d=G.ITEMS[s[0]],max=d.tool?.dur??d.dur;
    if(s[2]!=null&&!Number.isFinite(s[2]))throw Error('耐久数据无效');
    return G.stack(s[0],s[1],max?G.clamp(s[2]??max,d.water?0:1,max):null);
  }
  const number=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
  const array=value=>Array.isArray(value)?value:[];
  const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const validPoint=(point,world)=>Array.isArray(point)&&point.length===2&&G.inside(...point,world);
  const validCell=(i,size)=>Number.isInteger(i)&&i>=0&&i<size;
  function packRegion(w,drops){
    let ground=w.ground;
    if(w===G.world&&G.activeBoss?.lavaEdges){
      ground=ground.slice();for(const [i,id] of G.activeBoss.lavaEdges)ground[i]=id;
    }
    return {w:w.w,h:w.h,seed:w.seed,spawn:w.spawn,ground:encode(ground),obj:encode(w.obj),
      explored:encode(w.explored),bridges:[...w.bridges],bridgeFrom:[...w.bridgeFrom],objData:Object.fromEntries(w.objData),
      drops:drops.map(d=>[...packed(d.stack),d.x,d.y,d.expiresAt,!!d.mobDrop,!!d.laid,!!d.persistent]),
      boats:w.boats,animals:w.animals,lastVisit:w.lastVisit,lastSail:w.lastSail,structures:w.structures,ratNight:w.ratNight,dock:w.dock,arena:w.arena,rubble:w.rubble,springs:w.springs,vines:w.vines,vineDead:w.vineDead};
  }
  function unpackRegion(id,s,time){
    const def=G.REGIONS[id],{w,h}=def;
    if(!s||s.w!==w||s.h!==h||!validPoint(s.spawn,def))throw Error('区域信息无效');
    const size=w*h;
    const world={w,h,seed:number(s.seed),spawn:s.spawn,
      ground:decode(s.ground,G.GROUNDS,size),obj:decode(s.obj,G.OBJECTS,size),
      ...G.regionState(w,h),lastVisit:G.clamp(number(s.lastVisit,time),0,time),
      lastSail:validPoint(s.lastSail,def)?s.lastSail:null,structures:s.structures,ratNight:s.ratNight,dock:s.dock,arena:s.arena,rubble:s.rubble,springs:s.springs,vines:s.vines,vineDead:s.vineDead};
    if(s.explored!=null)world.explored=decode(s.explored,[0,1],size);
    for(const i of array(s.bridges)){
      if(!validCell(i,size))throw Error('桥梁数据无效');
      world.bridges.add(i);
    }
    for(const entry of array(s.bridgeFrom)){
      if(!Array.isArray(entry))continue;
      const [i,ground]=entry;
      if(world.bridges.has(i)&&G.GROUNDS[ground]?.swim)world.bridgeFrom.set(i,ground);
    }
    for(const [key,value] of Object.entries(record(s.objData))){
      const i=Number(key);
      if(!validCell(i,size)||!value||typeof value!=='object'||Array.isArray(value))throw Error('方块状态无效');
      if(value.items!=null){
        const capacity=G.OBJECTS[world.obj[i]]?.capacity??(world.obj[i]===17?G.C.CHEST_SIZE:null);
        if(!Array.isArray(value.items)||capacity!==null&&value.items.length!==capacity)throw Error('容器无效');
        value.items=value.items.map(item=>item==null?null:unpack(packed(item)));
      }
      world.objData.set(i,value);
    }
    for(const [item,count,dur,x,y,expiresAt,mobDrop,laid,persistent] of array(s.drops)){
      if(!validPoint([x,y],def)||!Number.isFinite(expiresAt))throw Error('掉落物无效');
      if(expiresAt>time)world.drops.push({stack:unpack([item,count,dur]),x,y,expiresAt,
        age:G.clamp(300-(expiresAt-time),0,300),delay:0,vx:0,vy:0,phase:0,mobDrop:!!mobDrop,laid:!!laid,persistent:!!persistent});
    }
    world.boats=array(s.boats).filter(b=>b&&Object.hasOwn(G.BOATS,b.type)&&validPoint([b.x,b.y],def));
    for(const b of world.boats)b.inv=array(b.inv);
    for(let i=0;i<world.obj.length;i++)if(world.obj[i]===G.objectId.boss_seal)world.obj[i]=0;world.animals=array(s.animals);
    return world;
  }
  function readSnapshot(s){
    if(s?.v!==2||!Number.isFinite(s.seed)||!Number.isInteger(s.day)||s.day<1||!Number.isFinite(s.time)||
      !s.player||!s.regions?.main||!Object.hasOwn(G.REGIONS,s.current)||!s.regions[s.current])throw Error('存档格式无效');
    const worldTime=Math.max(0,number(s.worldTime,(s.day-1)*DAY_LENGTH+s.time));
    const regions={};
    for(const id of Object.keys(G.REGIONS))if(s.regions[id])regions[id]=unpackRegion(id,s.regions[id],worldTime);
    const p=s.player,world=regions[s.current];
    if(!validPoint([p.x,p.y],world)||!Array.isArray(p.inv)||p.inv.length!==INV_SIZE||
      !Number.isFinite(p.hp)||!Number.isFinite(p.food))throw Error('玩家数据无效');
    const {region,x,y}=p.respawn??{};
    const respawn=Object.hasOwn(regions,region)&&validPoint([x,y],regions[region])?{region,x,y}:
      {region:'main',x:regions.main.spawn[0],y:regions.main.spawn[1]};
    const equip=Object.fromEntries(['head','body','acc1','acc2','off'].map(id=>[id,unpack(p.equip?.[id])]));
    const maxHp=G.clamp(number(p.maxHp,20),1,999),maxMana=Math.max(0,number(p.maxMana));
    const player={...G.makePlayer([p.x,p.y]),maxHp,hp:G.clamp(p.hp,0,maxHp),food:G.clamp(p.food,0,20),
      maxMana,mana:G.clamp(number(p.mana),0,maxMana+(maxMana&&equip.head?.id==='star_helmet'&&equip.body?.id==='star_armor'?10:0)),heat:number(p.heat),coins:Math.max(0,number(p.coins)),
      respawn,inv:p.inv.map(unpack),equip,seen:new Set(array(p.seen)),tutorial:G.clamp(number(p.tutorial),0,10),
      stats:{...record(p.stats),playTime:number(p.stats?.playTime),deaths:number(p.stats?.deaths)},
      placed:new Set(array(p.placed)),crafted:new Set(array(p.crafted)),collected:record(p.collected),
      distance:number(p.distance),foodDebt:number(p.foodDebt),selected:(p.hotbarRow===1?9:0)+G.clamp(number(p.selected)|0,0,17)%9,
      hotbarRow:p.hotbarRow===1?1:0,comfort:p.comfort,charmDay:p.charmDay,foodBuff:p.foodBuff,potionBuff:p.potionBuff,potionAt:p.potionAt,status:G.loadStatuses(array(p.buffs),worldTime),pet:p.pet??null};
    return {regions,player,worldTime};
  }
  function readIndex(){
    try{
      const index=JSON.parse(G.storage.get(indexKey));
      if(index?.v===2&&index.slots?.length===3)return index;
    }catch{}
    return {v:2,last:1,slots:[null,null,null]};
  }
  const summary=s=>({name:s.title,seed:s.seed,difficulty:s.difficulty,day:s.day,playTime:s.player.stats?.playTime||0,
    region:s.current,cleared:!!s.cleared,echo:s.echo||0,echoRecord:s.echoRecord||0,thumb:s.thumb,savedAt:s.savedAt,
    changedDifficulty:!!s.changedDifficulty,tomb:!!s.tomb});
  function writeSlot(slot,s,latest){
    const raw=JSON.stringify(s);
    if(!G.storage.set(slotKey(slot),raw)){
      G.note('存档空间不足或不可用，建议导出备份');return false;
    }
    G.metrics.saveSize=raw.length*2;
    if(raw.length*2>2*1024*1024)G.note('存档快满了，建议导出备份');
    const index=readIndex();index.slots[slot-1]=summary(s);
    if(latest)index.last=slot;
    G.storage.set(indexKey,JSON.stringify(index));
    return true;
  }
  G.lastSlot=()=>{
    const {last}=readIndex();
    return validSlot(last)&&G.saveSummary(last)?last:slotIds.find(n=>G.saveSummary(n))??1;
  };
  G.saveSummary=slot=>{
    slot??=G.lastSlot();
    const raw=G.storage.get(slotKey(slot));
    if(!raw)return null;
    try{
      const s=JSON.parse(raw);
      if(s?.v===2&&s.player&&Number.isFinite(s.day))return summary(s);
    }catch{}
    return {broken:true};
  };
  G.readEchoSource=slot=>{
    if(!validSlot(slot)||!G.saveSummary(slot)?.cleared)return null;
    try{
      const save=JSON.parse(G.storage.get(slotKey(slot)));
      const {player}=readSnapshot(save);
      return {...save,player};
    }catch{return null;}
  };
  G.freeSlot=()=>slotIds.find(n=>!G.saveSummary(n));
  G.deleteSlot=slot=>{
    if(!validSlot(slot))return;
    const index=readIndex();index.slots[slot-1]=null;
    G.storage.set(indexKey,JSON.stringify(index));G.storage.remove(slotKey(slot));
  };
  G.renameSlot=(slot,name)=>{
    if(!validSlot(slot)||!name.trim())return false;
    try{
      const s=JSON.parse(G.storage.get(slotKey(slot)));readSnapshot(s);
      s.title=name.trim().slice(0,32);return writeSlot(slot,s,false);
    }catch{return false;}
  };
  function snapshot(){
    const p=G.player,w=G.world;
    let inv=p.inv,drops=G.drops;
    const carry=G.panels?.carry;
    if(carry){
      inv=p.inv.map(s=>s?{...s}:null);
      const left=G.store(inv,carry);
      if(left)drops=[...drops,{stack:{...carry,count:left},x:p.x,y:p.y,expiresAt:G.worldTime+300}];
    }
    return {v:2,seed:G.seed,difficulty:G.difficulty,changedDifficulty:G.changedDifficulty,
      echo:G.echo||0,echoRecord:G.echoRecord||0,pastClearDay:G.pastClearDay,cleared:!!G.cleared,clearDay:G.clearDay,title:G.worldTitle,tomb:G.tomb,
      time:G.time,day:G.day,worldTime:G.worldTime,savedAt:Date.now(),current:G.currentRegion,
      weather:G.weather,lastBloodMoon:G.lastBloodMoon,bloodMoon:G.bloodMoon,bloodMoonDeaths:G.bloodMoonDeaths,
      events:G.events,npcs:G.npcData,quests:G.quest,pets:G.pets,
      thumb:G.mapThumbnail?.(),migratedNotice:G.migratedNotice,
      regions:Object.fromEntries(Object.entries(G.regions).map(([id,region])=>
        [id,packRegion(region,region===w?drops:region.drops)])),
      player:{x:p.x,y:p.y,hp:p.hp,maxHp:p.maxHp,food:p.food,mana:p.mana,maxMana:p.maxMana,
        heat:p.heat,coins:p.coins,boat:p.boat?.id,respawn:p.respawn,inv:inv.map(packed),
        equip:Object.fromEntries(Object.entries(p.equip).map(([id,item])=>[id,packed(item)])),hotbarRow:p.hotbarRow,
        seen:[...p.seen],tutorial:p.tutorial,stats:p.stats,placed:[...p.placed],crafted:[...p.crafted],
        collected:p.collected,distance:p.distance,selected:p.selected,foodDebt:p.foodDebt,comfort:p.comfort,charmDay:p.charmDay,foodBuff:p.foodBuff,potionBuff:p.potionBuff,potionAt:p.potionAt,buffs:G.storeStatuses(p),pet:p.pet},
      ...G.extraSave?.()
    };
  }
  G.saveGame=()=>{
    if(!G.world||G.titleMode||!validSlot(G.activeSlot))return false;
    const start=performance.now();
    if(!writeSlot(G.activeSlot,snapshot(),true))return false;
    G.metrics.saveMs=performance.now()-start;
    G.savedUntil=G.clock+1;return true;
  };
  G.loadGame=(slot=G.lastSlot())=>{
    if(!validSlot(slot))return false;
    const raw=G.storage.get(slotKey(slot));
    if(!raw)return false;
    let s,state;
    try{s=JSON.parse(raw);state=readSnapshot(s);}
    catch{
      if(G.storage.set(slotKey(slot)+'.bak',raw)){
        G.startWorld('',slot);G.note('存档损坏，已备份并开始新世界');
      }else G.note('存档无法读取，备份空间不足');
      return false;
    }
    if(s.tomb){G.openTomb?.(s);return false;}
    const {regions,player,worldTime}=state;
    G.generateMainStructures(regions.main,s.current==='main'?[player.x,player.y]:null);
    G.resetGame(regions.main);G.regions=regions;G.seed=s.seed;G.activeSlot=slot;
    G.worldTitle=typeof s.title==='string'?s.title.slice(0,32):'世界 '+slot;
    G.difficulty=Object.hasOwn(G.DIFFICULTIES,s.difficulty)?s.difficulty:'normal';
    G.changedDifficulty=!!s.changedDifficulty;G.cleared=!!s.cleared;G.echo=G.clamp(Math.floor(number(s.echo)),0,5);G.echoRecord=number(s.echoRecord);G.pastClearDay=s.pastClearDay??null;G.clearDay=s.clearDay;
    G.worldTime=worldTime;G.day=s.day;G.time=G.clamp(s.time,0,DAY_LENGTH-.001);
    G.bindRegion(s.current,regions[s.current]);G.player=player;
    player.boat=G.boats.find(boat=>boat.id===s.player.boat)??null;
    G.loadQuest(s.quests);G.loadResidents(s.npcs);
    G.pets=array(s.pets).filter(p=>p&&Object.hasOwn(G.PETS,p.key));
    if(Object.hasOwn(G.WEATHER,s.weather?.key)&&Number.isFinite(s.weather.until))G.weather=s.weather;
    G.nextLightning=G.worldTime+10;G.weatherWaterAt=0;
    G.lastBloodMoon=number(s.lastBloodMoon,-10);G.bloodMoon=!!s.bloodMoon;G.bloodMoonDeaths=number(s.bloodMoonDeaths);
    const events=record(s.events);
    G.events={...G.events,cooldowns:record(events.cooldowns),active:record(events.active),log:array(events.log),
      meteors:array(events.meteors),letters:array(events.letters),nightKills:number(events.nightKills),
      fireflyCaught:record(events.fireflyCaught),merchant:events.merchant?.stock?.length?events.merchant:null,
      specialSpawned:array(events.specialSpawned)};
    G.view.x=player.x;G.view.y=player.y;
    G.rebuildRegion();G.restoreTide();G.loadExtra?.(s);G.panels.closePanel();
    const index=readIndex();index.last=slot;G.storage.set(indexKey,JSON.stringify(index));
    if(s.migratedNotice){
      G.note('「星海与暗潮」已更新，完成引导后留意地图上的「？」');G.saveGame();
    }
    if(!player.hp){G.dead=true;G.openDeath();}
    return true;
  };
  G.migrateSave=()=>{
    if(G.storage.get(indexKey)||slotIds.some(n=>G.storage.get(slotKey(n))))return;
    const raw=G.storage.get(legacyKey);
    if(!raw)return;
    try{
      const old=JSON.parse(raw),p=old.player;
      if(old.v!==1)throw Error('旧存档版本无效');
      const worldTime=(old.day-1)*DAY_LENGTH+old.time;
      const offset=worldTime-number(old.clock,Math.max(0,worldTime-10));
      for(const state of Object.values(old.objData)){
        for(const field of ['ripeAt','growAt'])if(Number.isFinite(state[field]))state[field]+=offset;
      }
      const s={v:2,seed:old.seed,title:'第一版世界',difficulty:'normal',current:'main',migratedNotice:true,
        time:old.time,day:old.day,worldTime,savedAt:old.savedAt,regions:{main:{
          w:G.REGIONS.main.w,h:G.REGIONS.main.h,seed:old.seed,spawn:old.spawn,
          ground:old.ground,obj:old.obj,explored:old.explored,bridges:old.bridges,objData:old.objData,
          lastVisit:worldTime,drops:old.drops.map(([id,n,dur,x,y,age,flag])=>[id,n,dur,x,y,worldTime+300-age,flag])
        }},player:{...p,equip:{body:p.armor},respawn:{region:'main',x:p.respawn[0],y:p.respawn[1]}}};
      readSnapshot(s);
      if(!G.storage.set(legacyKey+'.migrated',raw)||!writeSlot(1,s,true))G.migrationMessage='存档空间不足，第一版存档仍可保留';
    }catch{
      G.storage.set(legacyKey+'.bak',raw);
      G.migrationMessage='第一版存档读取失败';
    }
  };
  async function saveText(raw){
    const bytes=new TextEncoder().encode(raw);
    if(typeof CompressionStream!=='function')return 'BW2:'+base64(bytes);
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return 'BW2G:'+base64(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  G.exportSlot=async slot=>{
    const raw=validSlot(slot)?G.storage.get(slotKey(slot)):null;
    if(!raw)throw Error('没有可导出的存档');
    return saveText(raw);
  };
  G.parseImport=async text=>{
    const [prefix,body]=text.trim().split(':');
    if(!['BW2','BW2G'].includes(prefix)||!body||body.length>8*1024*1024)throw Error('存档文本无效');
    let bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
    if(prefix==='BW2G'){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const reader=stream.getReader(),decoder=new TextDecoder();
      let size=0,raw='';
      for(let part=await reader.read();!part.done;part=await reader.read()){
        size+=part.value.length;
        if(size>5*1024*1024){await reader.cancel();throw Error('存档文本过大');}
        raw+=decoder.decode(part.value,{stream:true});
      }
      bytes=null;text=raw+decoder.decode();
    }else text=new TextDecoder().decode(bytes);
    const s=JSON.parse(text);readSnapshot(s);return s;
  };
  G.importSlot=(slot,s)=>validSlot(slot)&&writeSlot(slot,s,false);
  let pendingSave=false;
  G.autosave=dt=>{
    G.saveElapsed+=dt;
    if(G.saveElapsed<G.settings.autosave||pendingSave)return;
    G.saveElapsed=0;
    if(G.metrics.saveSize<240000||!window.requestIdleCallback){G.saveGame();return;}
    const player=G.player;
    pendingSave=true;
    requestIdleCallback(()=>{
      pendingSave=false;
      if(G.player===player)G.saveGame();
    },{timeout:1800});
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){G.saveGame();G.pauseTouchOnBackground?.();}
  });
  window.addEventListener('beforeunload',()=>G.saveGame());
})();
