(() => {
  const data=G.NPC_DATA,o=G.objectId,g=G.groundId;
  const homes=()=>G.npcData;
  const defaultState=()=>({rescued:false,guards:0,points:0,met:false,home:null,giftDay:-1,talkDay:-1,shop:{day:-1}});
  G.resetResidents=()=>{G.npcData=Object.fromEntries(Object.keys(data).map(key=>[key,defaultState()]));G.npcAt=0;};
  G.loadResidents=s=>{
    for(const key of Object.keys(data)){
      const value=s?.[key];
      if(value&&typeof value==='object')G.npcData[key]={...defaultState(),...value};
    }
  };
  const origin=(key,world)=>{
    if(key==='ige'&&world.structures?.ruin){
      const [x,y]=world.structures.ruin;return [x+4,y+6];
    }
    return world.structures?.[key]??null;
  };
  G.residentAt=(x,y)=>G.npcs.find(npc=>Math.hypot(x-npc.x,y-npc.y)<=.86);
  G.residentGuardDefeat=m=>{
    if(!m.forResident)return;
    const state=homes()[m.forResident],def=data[m.forResident];
    state.guards++;if(state.guards>=def.counts){state.rescued=true;G.note(def.name+'获救了');}
    G.saveGame();
  };
  function guards(key,x,y,state,def){
    if(!def.guard||state.rescued||G.mobs.some(m=>m.forResident===key))return;
    const count=Math.min(def.counts-state.guards,8),w=G.world;
    const [rx,ry]=w.structures.ruin??[x,y];
    for(let i=0;i<count;i++){
      const a=key==='ige'?rx+(i%2?2:-2):x+Math.cos(i*Math.PI/2)*3;
      const b=key==='ige'?ry-3:y+Math.sin(i*Math.PI/2)*3;
      const ix=G.index(a|0,b|0);
      if(w.obj[ix]===o.sentinel)G.setObject(ix,0);
      const coords=G.regionArrival(w,a,b);
      const mob=G.createMob(def.guard,...coords);
      if(mob){mob.story=true;mob.forResident=key;}
    }
  }
  G.updateResidents=()=>{
    if(G.npcAt>G.clock)return;
    G.npcAt=G.clock+.25;
    const list=[],region=G.currentRegion;
    for(const [key,def] of Object.entries(data)){
      const state=homes()[key];
      let point,home=false;
      if(state.home?.region===region){point=[state.home.x,state.home.y];home=true;}
      else if(!state.met&&def.region===region)point=origin(key,G.world);
      else if(state.met&&!state.home&&region==='main'){
        const site=G.world.structures?.ruin;
        if(site){const n=Object.keys(data).indexOf(key);point=[site[0]+4+n*1.1,site[1]+5.9];}
      }
      if(!point)continue;
      const [x,y]=point,entity={key,x,y,state,sleeping:home&&G.isNight()};
      if(home&&!entity.sleeping){
        entity.x+=Math.sin(G.worldTime*.051)*.55;entity.y+=Math.cos(G.worldTime*.066)*.55;
      }
      list.push(entity);
      if(G.dist(entity,G.player)<11&&!state.rescued&&G.quest.active)guards(key,x,y,state,def);
    }
    G.npcs=list;
  };
  const textFor=(npc,state)=>{
    const key=Object.keys(data).find(id=>data[id]===npc);
    const choices=[...npc.chat,...G.RESIDENT_CHAT[key].filter(([hearts])=>state.points>=hearts*10).map(([,line])=>line)];
    return choices[((G.day-1)*7+Math.floor(state.points/10)+(state.chatTurn??0))%choices.length];
  };
  const ui=()=>G.menuUI;
  function tell(node,text,key){
    node.textContent='';
    const start=performance.now();
    let spoken=0;
    const tick=now=>{
      if(!node.isConnected)return;
      const count=Math.floor((now-start)*.03);
      node.textContent=text.slice(0,count);
      if(count>=spoken+4&&count<text.length&&!node.dataset.full){spoken=count;G.sound('npc_'+key);}
      if(count<text.length&&!node.dataset.full)requestAnimationFrame(tick);
      else node.textContent=text;
    };
    node.onclick=()=>{node.dataset.full='1';node.textContent=text;};requestAnimationFrame(tick);
  }
  G.openResident=n=>{
    const {element,button,panel}=ui(),def=data[n.key],state=homes()[n.key];
    if(!def||!state)return false;
    G.residentSpecial?.(n.key,state);
    const first=!state.met&&state.rescued;
    if(first){state.met=true;G.residentReward(n.key);}
    const reopen=text=>{
      const node=panel('dialogue',def.name+' · '+def.role,G.panels.closePanel),speech=element('p','npc-speech');
      speech.tabIndex=0;node.append(speech);tell(speech,text,n.key);
      if(!state.rescued)return;
      const actions=element('div','chest-actions');
      actions.append(button('聊天',()=>{
        if(state.talkDay!==G.day){state.talkDay=G.day;state.points=Math.min(100,state.points+1);}
        state.chatTurn=(state.chatTurn??0)+1;
        G.residentChatted?.(n.key,state);reopen(G.cleared?G.STORY.endingResidents[n.key]:textFor(def,state));
      }),button('送礼',()=>gift(n.key,reopen)),button('商店',()=>shop(n.key,()=>reopen(textFor(def,state)))));
      G.npcServices?.(n.key,state,actions);
      actions.append(button('再见',G.panels.closePanel));
      node.append(element('p','hint','好感 '+Math.floor(state.points/10)+' / 10 ♥'),actions);
    };
    reopen(first?def.rescue:state.rescued?textFor(def,state):def.help);
    if(first)G.saveGame();
    return true;
  };
  function gift(key,reopen){
    const def=data[key],state=homes()[key],{element,button,panel}=ui();
    if(state.giftDay===G.day){reopen('今天已经收过礼物了。');return;}
    const node=panel('dialogue','送礼给'+def.name,()=>reopen(textFor(def,state)));
    const items=new Set(G.player.inv.filter(Boolean).map(s=>s.id));
    for(const id of items){
      const item=G.ITEMS[id];if(item.keyItem)continue;
      node.append(button(item.name,()=>{
        if(!G.count(id))return;
        G.remove(id,1);state.giftDay=G.day;
        const delta=def.liked.includes(id)||def.likesFish&&item.fish?8:def.hated.includes(id)?-5:3;
        state.points=G.clamp(state.points+delta,0,100);G.saveGame();
        reopen(delta>3?'这是我很喜欢的东西，谢谢！':delta<0?'我不太喜欢这个。':'谢谢你！');
      }));
    }
    if(!items.size)node.append(element('p','hint','背包里没有可送的物品'));
  }
  const rawPrices={log:1,plank:1,stick:1,stone:1,iron:8,gold:12,crystal:28,stardust:15,rope:2,cloth:6};
  G.sellPrice=(id,visited=new Set())=>{
    const def=G.ITEMS[id];
    if(!def||def.keyItem)return 0;
    if(def.sell||rawPrices[id])return def.sell??rawPrices[id];
    if(visited.has(id))return 1;
    visited=new Set([...visited,id]);
    const formula=G.RECIPES.find(r=>r.id===id);
    if(!formula)return 2;
    const value=Object.entries(formula.ingredients).reduce((sum,[material,n])=>sum+G.sellPrice(material,visited)*n,0);
    const factor=def.tool||def.kind==='armor'||def.kind==='shield' ? .5 : 1;
    return Math.max(1,Math.ceil(value*1.3/formula.count*factor));
  };
  function shop(key,parent){
    const def=data[key],state=homes()[key],{element,button,panel}=ui();
    const p=G.player;
    if(state.shop?.day!==G.day)state.shop={day:G.day,items:def.stock.map(([id,count,price])=>({id,count,price,remaining:3}))};
    let gold=false;
    const draw=()=>{
      const node=panel('merchant','商店 · '+def.name,parent),cols=element('div','trade-columns');
      const market=element('div'),pack=element('div'),balance=element('p','','金币 '+p.coins+' · 金锭 '+G.count('gold'));
      const toggle=button(gold?'用金锭支付':'用金币支付',()=>{gold=!gold;draw();});
      node.append(balance,toggle,cols);cols.append(market,pack);
      market.append(element('h3','','购买'));pack.append(element('h3','','出售'));
      for(const row of state.shop.items){
        const {id,count,price,remaining}=row;if(!G.ITEMS[id])continue;
        const base=Math.ceil(price*(state.points>=80?.8:state.points>=30?.9:1)),cost=gold?Math.ceil(base/12):base;
        const buy=button(G.ITEMS[id].name+' ×'+count+' · '+cost+(gold?' 金锭':' 金币'),()=>{
          if(gold)G.remove('gold',cost);else p.coins-=cost;
          G.giveOrDrop(G.stack(id,count));row.remaining--;G.sound('coin');draw();
        });
        buy.disabled=!remaining||(gold?G.count('gold'):p.coins)<cost;market.append(buy);
      }
      for(const id of new Set(p.inv.filter(Boolean).map(s=>s.id))){
        const item=G.ITEMS[id],price=Math.round(G.sellPrice(id)*(def.likesFish&&item.fish?1.2:1));
        const sell=button(item.name+' · '+price+' 金币',event=>{
          const n=event.shiftKey?G.count(id):1;
          G.remove(id,n);p.coins+=n*price;G.sound('coin');draw();
        });
        sell.disabled=!price;pack.append(sell);
      }
    };
    draw();
  }
  G.offerHousing=t=>{
    const waiting=Object.entries(homes()).filter(([,s])=>s.met&&!s.home);
    if(G.currentRegion!=='main'||!waiting.length)return false;
    const {element,button,panel}=ui(),node=panel('dialogue','居民住房',G.panels.closePanel);
    const room=G.roomAt(t.x,t.y),floors=new Set([g.wood_floor,g.stone_floor,g.brick_floor,g.carpet_red,g.carpet_blue]);
    const total=room?[...room.inside].filter(i=>!floors.has(G.world.ground[i])).length:0;
    const checks=[
      [!!room,'四周封闭'],[room?.inside.size>=9&&room.inside.size<=80,'面积 9–80 格'],
      [room?.door,'有门'],[room?.light,'有光源'],[room?.bed,'有床'],
      [room&&total===0,total?'剩 '+total+' 格要铺地板':'地板铺满']
    ];
    for(const [passed,label] of checks)node.append(element('p','hint',(passed?'✓ ':'✗ ')+label));
    if(checks.every(([passed])=>passed))for(const [key,state] of waiting){
      const taken=Object.values(homes()).some(s=>s.home&&room.inside.has(G.index(s.home.x|0,s.home.y|0)));
      const btn=button('让'+data[key].name+'住进来',()=>{
        state.home={region:'main',x:t.x+.5,y:t.y+.5};G.panels.closePanel();
        G.note(data[key].name+'住进来了');G.saveGame();
      });
      btn.disabled=taken;node.append(btn);
    }
    node.append(button('使用这张床',()=>{G.panels.closePanel();G.useBed(t,true,true);}));
    return true;
  };
})();
