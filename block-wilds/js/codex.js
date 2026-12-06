(() => {
  const groups={mobs:'生物',fish:'鱼',plants:'作物与植物',items:'物品'};
  const mobs=()=>Object.keys(G.MOBS).filter(key=>!['gold_bun','false_cap'].includes(key));
  const plants=()=>[...Object.keys(G.CROPS),...G.CODEX_PLANTS];
  const seen=()=>G.quest.codex;
  const discovered=(group,key)=>{
    if(group==='items')return G.player.seen.has(key);
    if(group==='fish')return !!G.player.stats.fish?.[key];
    if(group==='mobs')return Object.hasOwn(seen().mobs,key);
    return seen().plants.includes(key);
  };
  const keys=group=>group==='mobs'?mobs():group==='plants'?plants():
    Object.keys(group==='fish'?G.FISH:G.ITEMS);
  const progressGroup=group=>{
    const all=keys(group);
    return [all.filter(key=>discovered(group,key)).length,all.length];
  };
  G.codexProgress=()=>{
    if(!G.quest?.codex)return 0;
    let count=0,total=0;
    for(const group of Object.keys(groups)){
      const [n,d]=progressGroup(group);count+=n;total+=d;
    }
    return count/Math.max(1,total);
  };
  G.codexDefeat=m=>{
    const seenMob=seen().mobs;
    if(!G.MOBS[m.key]||['gold_bun','false_cap'].includes(m.key))return;
    seenMob[m.key]=(seenMob[m.key]||0)+1;
    const stats=G.player.stats;stats.defeats??={};stats.defeats[m.key]=(stats.defeats[m.key]||0)+1;
  };
  G.discoverCodex=()=>{
    const p=G.player,book=seen(),x=p.x|0,y=p.y|0;
    for(const m of G.mobs)if(G.dist(m,p)<=13)book.mobs[m.key]??=0;
    for(let b=y-8;b<=y+8;b++)for(let a=x-8;a<=x+8;a++){
      if(!G.inside(a,b)||Math.hypot(a-x,b-y)>8)continue;
      const i=G.index(a,b),def=G.OBJECTS[G.world.obj[i]];
      const key=def?.key==='crop'?G.world.objData.get(i)?.crop:def?.key;
      if(!key||!G.CROPS[key]&&!G.CODEX_PLANTS.includes(key))continue;
      if(!book.plants.includes(key))book.plants.push(key);
    }
    const progress=G.codexProgress(),prizes=[['stardust',5],['magnet',1],['lucky_shell',1],null];
    while((book.reward??0)<4&&progress>=((book.reward??0)+1)/4){
      const prize=prizes[book.reward??0];book.reward=(book.reward??0)+1;
      if(prize)G.giveOrDrop(G.stack(...prize));
      else G.grantTitle('博物学家');
      G.note('图鉴完成度奖励 · '+book.reward*25+'%');G.sound('goal');
    }
  };
  function info(group,key){
    if(group==='mobs'){
      const def=G.MOBS[key],count=seen().mobs[key]??0;
      const text=G.CODEX_BLURBS[key]??(def.damage?'它会守住自己熟悉的地盘。':'留点距离，它会继续自己的生活。');
      return [def.name,key+':0',count>=5?text+' · 生命 '+def.hp+'，伤害 '+def.damage+' · '+def.drops
        .map(([id])=>G.ITEMS[id]?.name).filter(Boolean).join('、'):text+(count?' · 已击败 '+count:'')];
    }
    if(group==='fish'){
      const data=G.FISH[key];
      const habitat=G.REGIONS[data.region]?.name??'海水';
      const timing={night:'夜晚',day:'白天',rain:'雨天',fog:'雾天',snow:'下雪',aurora:'极光',
        noon:'晴天正午',lava:'熔岩',lava_night:'夜间熔岩',abyss:'新月夜的深水'};
      return [data.name,G.ITEMS[key].icon,'活动在'+habitat+(timing[data.condition]?' · '+timing[data.condition]:'')+' · 最长 '+G.player.stats.fish[key]+' 厘米'];
    }
    if(group==='plants'){
      const crop=G.CROPS[key],obj=G.OBJECTS[G.objectId[key]];
      return crop?[crop.name,'crop:'+key+':3','成熟需要约 '+crop.days+' 天']:
        [obj.name,'o'+obj.id+':0','在群岛上发现的植物。'];
    }
    const def=G.ITEMS[key];
    return [def.name,def.icon,def.kind==='food'?'饱食 +'+def.food:def.tool?'耐久 '+def.tool.dur:'群岛上的物资。'];
  }
  G.openCodex=(group='mobs',parent=G.panels.closePanel)=>{
    if(G.titleMode||G.dead)return;
    const {element,button,panel}=G.menuUI,node=panel('codex','群岛图鉴',parent),tabs=element('div','tabs');
    if(G.codexProgress()===1)node.classList.add('codex-gold');
    for(const [id,name] of Object.entries(groups)){
      const [count,total]=progressGroup(id),tab=button(name+' '+count+'/'+total,()=>G.openCodex(id,parent),'tab');
      tab.classList.toggle('active',id===group);tabs.append(tab);
    }
    node.append(tabs,element('p','hint','全图鉴完成度 '+Math.floor(G.codexProgress()*100)+'%'));
    const grid=element('div','codex-grid');node.append(grid);
    for(const key of keys(group)){
      const open=discovered(group,key),[name,frame,description]=open?info(group,key):['？？？'];
      const card=element('article','codex-entry'+(open?'':' locked')),illustration=G.canvas(32,32);
      illustration.setAttribute('aria-hidden','true');
      const ctx=illustration.getContext('2d');ctx.imageSmoothingEnabled=false;
      if(frame)G.sprites.draw(ctx,frame,0,0,2);
      else G.sprites.draw(ctx,group==='mobs'?'gloomblob:0':group==='fish'?'item:silverfin':'item:log',0,0,2);
      const text=element('div');text.append(element('strong','',name));
      if(description)text.append(element('p','',description));
      card.append(illustration,text);grid.append(card);
    }
  };
})();
