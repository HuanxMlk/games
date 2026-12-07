(() => {
  const steps=G.STORY.questSteps,o=G.objectId;
  G.resetQuest=()=>{G.quest={active:false,step:1,done:[],flags:{},steles:[],visited:['main'],bosses:{},pillars:[null,null,null,null],diaries:[],tips:[],achievements:[],titles:[],codex:{mobs:{},plants:[],reward:0},commissions:{day:-1,list:[]}};};
  G.loadQuest=s=>{
    if(!s||typeof s!=='object')return;
    const q=G.quest;
    for(const key of ['done','steles','visited','pillars','tips','diaries','achievements','titles'])if(Array.isArray(s[key]))q[key]=s[key];
    for(const key of ['flags','bosses','commissions','codex'])if(s[key]&&typeof s[key]==='object')q[key]=s[key];
    q.codex={mobs:{},plants:[],reward:0,...q.codex};
    q.altarLit=!!s.altarLit;q.tideReady=!!s.tideReady;
    q.countdown=G.clamp(Number(s.countdown)||0,0,3);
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
    20:()=>G.quest.diaries.length>0,21:()=>G.quest.diaries.length===5,22:()=>G.quest.bosses.ember_colossus,
    23:()=>G.litPillarCount()===4,24:()=>G.count('keeper_lamp')||G.quest.altarLit,
    25:()=>G.quest.altarLit,26:()=>G.quest.tideReady,27:()=>G.cleared,
    28:()=>Object.keys(G.NPC_DATA).every(key=>G.quest.flags['ending:'+key])
  };
  const reward={
    5:()=>G.giveOrDrop(G.stack('chart_reef')),
    11:()=>G.note('伊格在地图上标记了古矿井'),
    21:()=>G.giveOrDrop(G.stack('keeper_badge'))
  };
  G.questAvailable=()=>{
    const q=G.quest,done=new Set(q.done);
    if(!q.active)return [];
    return steps.map((_,i)=>i+1).filter(step=>!done.has(step)&&
      (G.QUEST_NEEDS[step]??(step>1?[step-1]:[])).every(n=>done.has(n)));
  };
  G.questCheck=()=>{
    const q=G.quest;if(G.dead||G.titleMode)return;
    if(!q.active&&(G.day>=4||G.player.tutorial>=10))q.active=true;
    if(!q.active)return;
    let pending=G.questAvailable(),changed=false;
    for(let i=0;i<steps.length;i++){
      const finished=pending.filter(step=>completeAt[step]?.()||G.extraQuestReady?.(step));
      if(!finished.length)break;
      for(const step of finished){
        q.done.push(step);reward[step]?.();G.extraQuestReward?.(step);
      }
      pending=G.questAvailable();changed=true;
    }
    q.step=pending[0]??(steps.length+1);
    if(changed){G.note('星海日志已更新');G.sound('goal');G.saveGame();}
  };
  G.debugQuest=step=>{
    if(!Number.isInteger(step)||step<1||step>steps.length)return false;
    const q=G.quest;
    q.active=true;q.step=step;q.done=Array.from({length:step-1},(_,i)=>i+1);
    for(const [n,id] of [[5,'chart_reef'],[13,'chart_marsh'],[13,'chart_frost'],[18,'chart_ash'],[14,'ancient_wick'],[24,'keeper_lamp']])
      if(step>n&&!G.count(id))G.giveOrDrop(G.stack(id));
    const cores=['core_tide','core_mist','core_frost','core_ember'],count=step>=24?4:step>=12?1:0;
    G.syncPillars(count);
    for(let k=0;k<4;k++){
      if(!q.pillars[k]&&step>=10&&!G.count(cores[k]))G.giveOrDrop(G.stack(cores[k]));
    }
    q.altarLit=step>=26;q.tideReady=step>=27;
    G.cleared=step>=28;
    return true;
  };
  G.steleText=page=>{
    const extra=[
      [[1,'四颗星核守着四座岛。把它们带回来，柱子就会记得光。']],
      [[2,'影团只是暗潮伸出的指尖。打退指尖，手还在。']],
      [[3,'灯芯埋在地底最深处，被一张永远饥饿的嘴守着。'],[4,'四柱齐明，灯可复燃。点灯的人啊，三夜之后，它会来看你。']]
    ];
    return [G.STORY.steles[page],...(extra[page]??[]).filter(([lit])=>G.litPillarCount()>=lit).map(([,text])=>text)].join('\n\n');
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
    G.consumeSelected();G.giveOrDrop(G.stack('stardust',5));
    G.pillarGlow={x:t.x+.5,y:t.y+.5,until:G.clock+2};
    G.shake={power:2,until:G.clock+.3};G.note('星火柱点亮了，石卫回到了遗迹');G.sound('pillar');G.saveGame();
    return true;
  };
  G.questLine=()=>G.quest.altarLit&&!G.cleared&&!G.raid&&G.quest.countdown>0?['暗潮将在 '+G.quest.countdown+' 晚后来袭','main','ruin']:steps[G.quest.step-1]??G.moreQuestLine?.();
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
  G.openQuest=(tab='main')=>{
    if(G.titleMode||G.dead)return;
    const {element,button,panel}=G.menuUI,node=panel('quest','星海日志',G.panels.closePanel),q=G.quest;
    const tabs=element('div','tabs');
    for(const [key,label] of [['main','主线'],['jobs','委托'],['achievements','成就'],['tips','提示'],['letters','信件'],['events','事件'],['diary','日记'],['stats','统计']]){
      const choose=button(label,()=>G.openQuest(key),'tab');
      choose.classList.toggle('active',key===tab);tabs.append(choose);
    }
    node.append(tabs);
    const row=(text,type='hint')=>node.append(element('p',type,text));
    if(tab==='main'){
      if(!q.active)row('完成新手引导或等到第四天，日志就会开始。');
      else{
        const pending=G.questAvailable();
        if(!pending.length)row('星海长明。');
        if(G.echoRecord)row('暗潮回响 · 最高 '+G.echoRecord+' 波');
        for(const step of pending)row('★ '+(step===G.quest.step?G.questLine():steps[step-1])[0],'');
        for(const step of q.done.slice().sort((a,b)=>a-b))row('✓ '+steps[step-1]?.[0]);
      }
    }else if(tab==='jobs'){
      G.commissionPage(node);
    }else if(tab==='achievements'){
      row('已完成 '+q.achievements.length+' / '+G.ACHIEVEMENTS.length,'');
      for(const a of G.ACHIEVEMENTS){
        const done=q.achievements.includes(a.id);
        row((done?'✓ ':'◇ ')+(a.hidden&&!done?'？？？':a.name),done?'earned':'hint');
      }
    }else if(tab==='tips'){
      for(const t of q.tips)row(t.text);
      if(!q.tips.length)row('还没有读过提示。');
    }else if(tab==='letters'){
      for(const letter of G.events.letters)row(G.STORY.letters[letter]);
      if(!G.events.letters.length)row('还没有读过漂流瓶。');
    }else if(tab==='events'){
      for(const event of G.events.log.slice().reverse())row('第 '+event.day+' 天 · '+(G.EVENT_DATA[event.key]?.name??'岛上见闻'));
      if(!G.events.log.length)row('岛上暂时没有新的见闻。');
    }else if(tab==='stats'){
      for(const line of G.worldStats())row(line);
    }else if(q.diaries.length)G.extendQuestPanel(node);
    else row('还没找到守灯人的日记。');
  };
  G.tip=(key,text)=>{
    if(G.quest.tips.some(t=>t.key===key))return;
    G.quest.tips.push({key,text});G.activeTip={text,until:G.clock+6};G.sound('tip');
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
    const cx=width/2,cy=height/2,dx=x*tile-left-cx,dy=y*tile-top-cy;
    if(cx<=32||cy<=86||!dx&&!dy)return;
    const toSide=dx?(cx-32)/Math.abs(dx):Infinity;
    const toTopOrBottom=dy?(dy<0?42-cy:height-86-cy)/dy:Infinity;
    const scale=Math.min(toSide,toTopOrBottom),a=Math.atan2(dy,dx);
    const px=cx+dx*scale,py=cy+dy*scale;
    ctx.save();ctx.translate(px,py);ctx.rotate(a);ctx.fillStyle='#ffc96a';ctx.beginPath();
    ctx.moveTo(9,0);ctx.lineTo(-5,5);ctx.lineTo(-5,-5);ctx.closePath();ctx.fill();ctx.restore();
    ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffe69c';ctx.fillText(Math.round(d)+' 格',px,py+17);
  };
})();
