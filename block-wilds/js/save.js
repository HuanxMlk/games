(() => {
  const {SAVE_KEY,W,H,INV_SIZE}=G.C;
  const N=W*H;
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
    let raw='';
    for(let i=0;i<encoded.length;i+=8192)raw+=String.fromCharCode(...encoded.slice(i,i+8192));
    return btoa(raw);
  }
  function decode(value,max){
    if(typeof value!=='string')throw Error('地图编码无效');
    const raw=atob(value),data=new Uint8Array(N);
    let cursor=0;
    if(raw.length%2)throw Error('地图编码不完整');
    for(let i=0;i<raw.length;i+=2){
      const v=raw.charCodeAt(i),n=raw.charCodeAt(i+1);
      if(!n||v>max||cursor+n>N)throw Error('地图数据越界');
      data.fill(v,cursor,cursor+n);cursor+=n;
    }
    if(cursor!==N)throw Error('地图尺寸无效');
    return data;
  }
  const packed=s=>s?[s.id,s.count,s.dur]:null;
  function unpack(s){
    if(s===null)return null;
    if(!Array.isArray(s)||!Object.hasOwn(G.ITEMS,s[0])||!Number.isInteger(s[1])||s[1]<1||s[1]>G.ITEMS[s[0]].stack)
      throw Error('物品数据无效');
    const d=G.ITEMS[s[0]],max=d.tool?.dur??d.dur;
    return G.stack(s[0],s[1],max?G.clamp(s[2]??max,1,max):null);
  }
  const validPoint=point=>Array.isArray(point)&&point.length===2&&G.inside(...point);
  G.saveSummary=()=>{
    const raw=G.storage.get(SAVE_KEY);if(!raw)return null;
    try{
      const data=JSON.parse(raw);
      if(data?.v===1&&Number.isFinite(data.day)&&Number.isFinite(data.savedAt))return {day:data.day,savedAt:data.savedAt};
    }catch{}
    return {broken:true};
  };
  G.saveGame=()=>{
    if(!G.world||G.titleMode)return false;
    const p=G.player,w=G.world;
    let inv=p.inv, drops=G.drops;
    const carry=G.panels?.carry;
    if(carry){
      inv=p.inv.map(s=>s?{...s}:null);
      const left=G.store(inv,carry);
      if(left)drops=[...drops,{stack:{...carry,count:left},x:p.x,y:p.y,age:0}];
    }
    const snapshot={
      v:1,seed:w.seed,time:G.time,day:G.day,clock:G.clock,savedAt:Date.now(),spawn:w.spawn,
      player:{x:p.x,y:p.y,hp:p.hp,food:p.food,respawn:p.respawn,inv:inv.map(packed),armor:packed(p.armor),
        seen:[...p.seen],tutorial:p.tutorial,stats:p.stats,placed:[...p.placed],crafted:[...p.crafted],
        collected:p.collected,distance:p.distance,selected:p.selected,foodDebt:p.foodDebt},
      ground:encode(w.ground),obj:encode(w.obj),explored:encode(w.explored),bridges:[...w.bridges],
      objData:Object.fromEntries(w.objData),
      drops:drops.map(e=>{
        const entry=[...packed(e.stack),e.x,e.y,e.age];
        if(e.mobDrop)entry.push(true);
        return entry;
      })
    };
    if(G.storage.set(SAVE_KEY,JSON.stringify(snapshot))){G.savedUntil=G.clock+1;return true;}
    return false;
  };
  G.loadGame=()=>{
    const raw=G.storage.get(SAVE_KEY);
    if(!raw)return false;
    try{
      const s=JSON.parse(raw),p=s.player;
      if(s.v!==1||!validPoint(s.spawn)||!validPoint([p.x,p.y])||!validPoint(p.respawn)||
        !Array.isArray(p.inv)||p.inv.length!==INV_SIZE||!Number.isFinite(s.time)||!Number.isInteger(s.day)||
        !Number.isFinite(p.hp)||!Number.isFinite(p.food))throw Error('存档格式无效');
      const world={seed:s.seed,spawn:s.spawn,ground:decode(s.ground,8),obj:decode(s.obj,21),
        explored:decode(s.explored,1),bridges:new Set(s.bridges),objData:new Map()};
      for(const [key,value] of Object.entries(s.objData)){
        const i=Number(key);
        if(!Number.isInteger(i)||i<0||i>=N||!value||typeof value!=='object')throw Error('方块状态无效');
        if(value.items){
          if(!Array.isArray(value.items)||world.obj[i]===17&&value.items.length!==G.C.CHEST_SIZE)throw Error('容器无效');
          value.items=value.items.map(item=>item?unpack(packed(item)):null);
        }
        world.objData.set(i,value);
      }
      const player={...G.makePlayer([p.x,p.y]),hp:G.clamp(p.hp,0,20),food:G.clamp(p.food,0,20),
        respawn:p.respawn,inv:p.inv.map(unpack),armor:unpack(p.armor),seen:new Set(p.seen),tutorial:G.clamp(p.tutorial||0,0,10),
        stats:{playTime:p.stats?.playTime||0,deaths:p.stats?.deaths||0},placed:new Set(p.placed),crafted:new Set(p.crafted),
        collected:p.collected||{},distance:p.distance||0,foodDebt:p.foodDebt||0,selected:G.clamp(p.selected||0,0,8)};
      const drops=s.drops.map(([id,count,dur,x,y,age,mobDrop])=>{
        if(!validPoint([x,y])||!Number.isFinite(age)||age<0)throw Error('掉落物无效');
        return {stack:unpack([id,count,dur]),x,y,age,delay:0,vx:0,vy:0,phase:0,mobDrop:mobDrop===true};
      });
      G.resetGame(world);G.player=player;G.drops=drops;
      G.time=G.clamp(s.time,0,599.999);G.day=Math.max(1,s.day);
      G.clock=Number.isFinite(s.clock)?s.clock:Math.max(0,(G.day-1)*600+G.time-10);
      G.view.x=player.x;G.view.y=player.y;G.resetMobs();
      G.panels.closePanel();
      if(!player.hp){G.dead=true;G.openDeath();}
      return true;
    }catch{
      G.storage.set(SAVE_KEY+'.bak',raw);G.storage.remove(SAVE_KEY);
      G.startWorld('');G.note('存档损坏，已开始新世界');
      return false;
    }
  };
  G.autosave=dt=>{
    G.saveElapsed=(G.saveElapsed||0)+dt;
    if(G.saveElapsed>=30){G.saveElapsed=0;G.saveGame();}
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){G.saveGame();G.pauseTouchOnBackground?.();}
  });
  window.addEventListener('beforeunload',()=>G.saveGame());
})();
