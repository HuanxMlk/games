(() => {
  const steps=G.STORY.questSteps,o=G.objectId;
  G.resetQuest=()=>{G.quest={active:false,step:1,done:[],flags:{},steles:[],visited:['main'],bosses:{},pillars:[null,null,null,null],diaries:[],tips:[],commissions:{day:-1,list:[]}};};
  G.loadQuest=s=>{
    if(!s||typeof s!=='object')return;
    const q=G.quest;
    for(const key of ['done','steles','visited','pillars','tips','diaries'])if(Array.isArray(s[key]))q[key]=s[key];
    for(const key of ['flags','bosses','commissions'])if(s[key]&&typeof s[key]==='object')q[key]=s[key];
    q.active=!!s.active;q.step=Number.isInteger(s.step)&&s.step>0?s.step:1;
  };
  G.litPillarCount=()=>G.quest.pillars.filter(Boolean).length;
  const region=()=>G.currentRegion;
  const near=(point,n)=>point&&Math.hypot(G.player.x-point[0],G.player.y-point[1])<=n;
  G.residentReward=key=>{
    if(key==='ige'){G.giveOrDrop(G.stack('wheat_seed',4));G.giveOrDrop(G.stack('carrot',2));}
    if(key==='lin')G.giveOrDrop(G.stack('wood_rod'));
    G.residentExtraReward?.(key);
  };
  const completeAt={
    1:()=>region()==='main'&&near(G.world.structures?.ruin,10),
    2:()=>G.npcData.ige.rescued,
    3:()=>G.npcData.ige.met,
    4:()=>G.quest.steles.length>=3,
    5:()=>!!G.npcData.ige.home,
    6:()=>G.count('raft')||Object.values(G.regions).some(w=>w.boats.some(b=>b.type==='raft')),
    7:()=>G.quest.visited.includes('reef'),
    8:()=>G.npcData.lin.met,
    9:()=>G.player.stats.fishCount>0,
    10:()=>G.quest.bosses.coral_king,
    11:()=>G.quest.pillars.includes('core_tide'),
    12:()=>G.quest.visited.includes('cavern'),13:()=>G.npcData.yue.met,14:()=>G.quest.bosses.worm_king,
    15:()=>G.count('sailboat')||Object.values(G.regions).some(w=>w.boats.some(b=>b.type==='sailboat')),
    16:()=>G.npcData.tai.met,17:()=>G.quest.bosses.mushroom_mother,
    18:()=>G.npcData.rin.met,19:()=>G.quest.bosses.frost_fang,
    20:()=>G.quest.diaries.length>0,21:()=>G.quest.diaries.length===5,22:()=>G.quest.bosses.ember_colossus
  };
  const reward={
    5:()=>G.giveOrDrop(G.stack('chart_reef')),
    11:()=>{G.giveOrDrop(G.stack('stardust',5));G.note('伊格在地图上标记了古矿井');},
    21:()=>G.giveOrDrop(G.stack('keeper_badge'))
  };
  G.questCheck=()=>{
    const q=G.quest;
    if(G.dead||G.titleMode)return;
    if(!q.active&&(G.day>=4||G.player.tutorial>=10))q.active=true;
    if(!q.active)return;
    while(completeAt[q.step]?.()||G.extraQuestReady?.(q.step)){
      const step=q.step++;
      if(q.done.includes(step))continue;
      q.done.push(step);reward[step]?.();G.extraQuestReward?.(step);
      G.note('星海日志已更新');G.sound('goal');G.saveGame();
    }
  };
  G.questReadStele=page=>{
    if(!G.quest.steles.includes(page))G.quest.steles.push(page);
  };
  G.questVisit=(id,first)=>{
    if(!G.quest.visited.includes(id))G.quest.visited.push(id);
    if(first&&id==='reef')G.note('已抵达萤光礁');
    if(first&&id==='cavern')G.tip('cavern','地底一直很暗，把火把装进副手，留出主手战斗。');
  };
  G.pillarInteract=(t,held)=>{
    if(G.world.obj[t.i]!==o.star_pillar||!t.near)return false;
    const q=G.quest,state=G.world.objData.get(t.i);
    if(state?.lit){G.note('星火柱已经点亮');return true;}
    if(held?.kind!=='core'){G.note('这里需要一颗星核');return true;}
    if(q.pillars.includes(held.id)){G.note('这种星核已经装进了另一根柱子');return true;}
    const slot=q.pillars.indexOf(null);
    if(slot<0)return true;
    q.pillars[slot]=held.id;G.setObject(t.i,o.star_pillar,{lit:true,core:held.id});
    G.consumeSelected();G.note('星火柱点亮了');G.sound('parry');G.saveGame();
    return true;
  };
  G.questLine=()=>steps[G.quest.step-1]??G.moreQuestLine?.();
  G.questTarget=()=>{
    const step=G.questLine();
    if(!step)return null;
    const [,id,key]=step,w=G.regions[id];
    if(w&&key){
      const npc=G.npcs.find(n=>n.key===key);
      return {region:id,point:region()===id&&npc?[npc.x,npc.y]:w.structures?.[key]};
    }
    return {region:id};
  };
  G.openQuest=()=>{
    if(G.titleMode||G.dead)return;
    const {element,panel}=G.menuUI,node=panel('quest','星海日志',G.panels.closePanel),q=G.quest,line=G.questLine();
    node.append(element('p','',q.active?(line?.[0]??'伊格指向群岛的下一段旅程。'):'完成新手引导或等到第四天，日志就会开始。'));
    for(const step of q.done.slice(-9)){
      const text=steps[step-1]?.[0];
      if(text)node.append(element('p','hint','✓ '+text));
    }
    if(q.tips.length){
      node.append(element('h3','','提示'));
      for(const t of q.tips.slice(-6))node.append(element('p','hint',t.text));
    }
    if(G.events.log.length){
      node.append(element('h3','','最近事件'));
      for(const event of G.events.log.slice(-6).reverse())
        node.append(element('p','hint','第 '+event.day+' 天 · '+(G.EVENT_DATA[event.key]?.name??'岛上见闻')));
    }
    G.extendQuestPanel?.(node);
  };
  G.tip=(key,text)=>{
    if(G.quest.tips.some(t=>t.key===key))return;
    G.quest.tips.push({key,text});G.note(text);G.sound('pickup');
  };
  G.openCommission=()=>{
    const state=G.quest,player=G.player,{element,button,panel}=G.menuUI;
    if(state.commissions.day!==G.day){
      const found=[...player.seen].filter(id=>G.ITEMS[id]&&!G.ITEMS[id].keyItem&&G.ITEMS[id].stack>1);
      const pool=[...new Set([...found,'log','stone','fiber'])],rng=G.mulberry32(G.seed^G.day*1321);
      state.commissions={day:G.day,list:[]};
      for(let i=0;i<3;i++){
        const id=pool.splice(Math.floor(rng()*pool.length),1)[0],count=1+Math.floor(rng()*3)+Math.floor(G.day/5);
        state.commissions.list.push({id,count,coins:Math.ceil(count*G.sellPrice(id)*2.5+20)});
      }
    }
    const node=panel('quest','今日委托',G.panels.closePanel);
    for(const entry of state.commissions.list){
      const {id,count,coins}=entry;
      const hand=button((entry.done?'已交付 · ':'交付 ')+G.ITEMS[id].name+' ×'+count+' · '+coins+' 金币',()=>{
        if(entry.done||G.count(id)<count)return;
        G.remove(id,count);player.coins+=coins;entry.done=true;
        player.stats.commissions=(player.stats.commissions||0)+1;G.saveGame();G.openCommission();
      });
      hand.disabled=entry.done||G.count(id)<count;node.append(hand);
    }
  };
  G.drawQuestArrow=ctx=>{
    if(!G.quest.active||G.titleMode||G.panels.mode)return;
    const target=G.questTarget();if(!target)return;
    const {width,height,tile,left,top}=G.view;
    const {point}=target;
    if(target.region!==region()){
      ctx.textAlign='center';ctx.fillStyle='#f2d88c';ctx.font='bold 12px sans-serif';
      ctx.fillText('⚓ 在 '+G.REGIONS[target.region].name,width/2,height-87);return;
    }
    if(!point)return;
    const [x,y]=point,p=G.player,d=Math.hypot(x-p.x,y-p.y);if(d<=20)return;
    const a=Math.atan2(y-p.y,x-p.x),px=G.clamp(x*tile-left,32,width-32),py=G.clamp(y*tile-top,42,height-86);
    ctx.save();ctx.translate(px,py);ctx.rotate(a);ctx.fillStyle='#ffc96a';ctx.beginPath();
    ctx.moveTo(9,0);ctx.lineTo(-5,5);ctx.lineTo(-5,-5);ctx.closePath();ctx.fill();ctx.restore();
    ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffe69c';ctx.fillText(Math.round(d)+' 格',px,py+17);
  };
})();
