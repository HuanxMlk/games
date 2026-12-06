(() => {
  G.stack=(id,count=1,dur=G.ITEMS[id]?.water?0:G.ITEMS[id]?.tool?.dur??G.ITEMS[id]?.dur??null)=>({id,count,dur});
  G.count=id=>G.player.inv.reduce((sum,s)=>sum+(s?.id===id?s.count:0),0);
  G.sameStack=(a,b)=>a?.id===b?.id&&a?.dur===b?.dur;
  G.store=(slots,stack,start=0,end=slots.length)=>{
    let left=stack.count;
    const max=G.ITEMS[stack.id].stack;
    for(let i=start;i<end&&left;i++)if(slots[i]&&G.sameStack(slots[i],stack)){
      const n=Math.min(left,max-slots[i].count);
      slots[i].count+=n;left-=n;
    }
    for(let i=start;i<end&&left;i++)if(!slots[i]){
      const n=Math.min(left,max);slots[i]={...stack,count:n};left-=n;
    }
    return left;
  };
  G.inventoryChanged=()=>{G.uiDirty=true;};
  G.acquire=(stack,{countCollected=false}={})=>{
    const p=G.player,left=G.store(p.inv,stack),n=stack.count-left;
    if(n){
      const fresh=!p.seen.has(stack.id);
      p.seen.add(stack.id);
      if(fresh&&stack.id==='wood_hoe')G.tip('hoe','用锄头翻地，播种后浇水，作物会长得更快。');
      if(fresh&&stack.id==='raft')G.tip('raft','点岸边的水面放船，再点船上船。');
      if(G.ITEMS[stack.id].ranged?.mp&&!p.maxMana){p.maxMana=20;p.mana=20;}
      if(countCollected)p.collected[stack.id]=(p.collected[stack.id]||0)+n;
      G.inventoryChanged();
    }
    return left;
  };
  G.remove=(id,n)=>{
    for(let i=0;i<G.player.inv.length&&n;i++){
      const s=G.player.inv[i];
      if(s?.id!==id)continue;
      const take=Math.min(n,s.count);
      s.count-=take;n-=take;
      if(!s.count)G.player.inv[i]=null;
    }
    G.inventoryChanged();
  };
  G.consumeSelected=(n=1)=>{
    const p=G.player,s=p.inv[p.selected];
    if(!s)return;
    s.count-=n;
    if(s.count<=0)p.inv[p.selected]=null;
    G.inventoryChanged();
  };
  G.giveOrDrop=(stack,x=G.player.x,y=G.player.y)=>{
    const left=G.acquire(stack);
    if(left)G.drop({...stack,count:left},x,y,{delay:1,persistent:!!G.ITEMS[stack.id].keyItem});
  };
  G.drop=(stack,x,y,{angle=Math.random()*Math.PI*2,force=1.7,delay=.15,age=0,mobDrop=false,laid=false,persistent=false}={})=>{
    for(let left=stack.count;left>0;){
      const limit=G.ITEMS[stack.id].stack;
      if(G.drops.length>=200){
        const options=G.drops.filter(e=>!e.laid&&!laid&&G.sameStack(e.stack,stack)&&e.stack.count<limit&&e.persistent===persistent);
        const matching=options.reduce((nearest,e)=>!nearest||Math.hypot(e.x-x,e.y-y)<Math.hypot(nearest.x-x,nearest.y-y)?e:nearest,null);
        if(matching){
          const n=Math.min(left,limit-matching.stack.count);
          matching.stack.count+=n;left-=n;continue;
        }
        if(!persistent&&!laid)return left;
        const prior=G.drops.findIndex(e=>!e.persistent&&!e.laid);
        if(prior<0)return left;
        G.drops.splice(prior,1);
      }
      const count=Math.min(left,limit);
      G.drops.push({stack:{...stack,count},x,y,age,laid,persistent,expiresAt:persistent?Number.MAX_SAFE_INTEGER:G.worldTime+(laid?660:300)-age,vx:Math.cos(angle)*force,vy:Math.sin(angle)*force,delay,mobDrop,phase:Math.random()*6});
      left-=count;
    }
    return 0;
  };
  G.rollDrops=(table,x,y,options)=>{
    const bonus=options?.bonus??0;
    for(const [id,min,max=min,chance=1] of table){
      if(Math.random()>=Math.min(1,chance*(1+bonus)))continue;
      const count=min+Math.floor(Math.random()*(max-min+1));
      G.drop(G.stack(id,count+(chance===1&&bonus&&Math.random()<bonus?1:0)),x,y,options);
    }
  };
  G.pickupRadius=mob=>(mob?3.2:1.5)*(G.hasAccessory('magnet')?2:1);
  G.updateDrops=dt=>{
    const p=G.player;
    for(let i=G.drops.length-1;i>=0;i--){
      const e=G.drops[i];e.age+=dt;e.delay-=dt;
      if(G.worldTime>=e.expiresAt){G.drops.splice(i,1);continue;}
      if(e.age<.3||e.delay>0){
        G.move(e,e.vx*dt,e.vy*dt,.08,'player');
        continue;
      }
      if(e.laid&&e.expiresAt-G.worldTime<=60&&G.lightAt(e.x,e.y)>.28){
        if(Math.random()<.1&&G.animals.length<30&&G.canAddMob()){
          G.animals.push({key:'peepbird',x:e.x,y:e.y,radius:.34,tame:true,friendly:true,
            grownAt:G.worldTime+600,productDay:G.day});G.drops.splice(i,1);continue;
        }
        e.laid=false;
      }
      if(G.dead)continue;
      const d=G.dist(e,p);
      if(d<=.4){
        const n=e.stack.count,left=G.acquire(e.stack,{countCollected:true});
        if(left<n){G.note('+'+(n-left)+' '+G.ITEMS[e.stack.id].name);G.sound('pickup');}
        if(!left)G.drops.splice(i,1);
        else{
          e.stack.count=left;e.delay=.35;e.vx=e.vy=0;
          if((p.fullAt??-Infinity)<G.clock){G.note('背包满了');p.fullAt=G.clock+3;}
        }
      }else if(d<G.pickupRadius(e.mobDrop)){
        const amount=Math.min(1,dt*11),dx=(p.x-e.x)*amount,dy=(p.y-e.y)*amount;
        if(e.mobDrop){
          const {x,y}=e;
          G.move(e,dx,dy,.08,'player');
          if(e.x===x&&e.y===y)continue;
        }else{e.x+=dx;e.y+=dy;}
        G.pickupTrail?.(e);
      }
    }
  };
  G.hotbarOffset=()=>G.player.hotbarRow*G.C.HOTBAR;
  G.toggleHotbar=()=>{G.player.hotbarRow=1-G.player.hotbarRow;G.select(G.player.selected);};
  G.select=slot=>{
    const p=G.player;
    p.selected=G.hotbarOffset()+(slot+G.C.HOTBAR)%G.C.HOTBAR;p.selectedAt=G.clock;G.inventoryChanged();
  };
  G.wearTool=()=>{
    const p=G.player,s=p.inv[p.selected];
    if(!s||!G.ITEMS[s.id].tool)return;
    if(--s.dur<=0){G.note(G.ITEMS[s.id].name+'损坏了');p.inv[p.selected]=null;}
    G.inventoryChanged();
  };
})();
