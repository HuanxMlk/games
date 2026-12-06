(() => {
  let at=0;
  G.resetProgress=()=>{at=0;G.activeTip=null;G.awardCard=null;};
  G.grantTitle=name=>{
    if(!G.quest.titles.includes(name)){G.quest.titles.push(name);G.note('称号 · '+name);}
  };
  function rewards(){
    for(const [key,def] of Object.entries(G.relationshipRewards)){
      const npc=G.npcData[key];if(!npc?.met)continue;
      npc.rewards??={};
      for(const [level,reward,count] of [[50,def.gift,def.count??1],[80,def.furniture,1],[100,null,1]]){
        if(npc.points<level||npc.rewards[level])continue;
        npc.rewards[level]=true;
        if(reward)G.giveOrDrop(G.stack(reward,count));else G.grantTitle(def.title);
        G.note(G.NPC_DATA[key].name+'送来了纪念礼');
        G.saveGame();
      }
    }
  }
  G.progressStep=()=>{
    if(G.dead||at>G.clock)return;
    at=G.clock+1;
    G.discoverCodex();rewards();G.locateTreasure();
    const q=G.quest;
    for(const a of G.ACHIEVEMENTS){
      if(q.achievements.includes(a.id)||!a.check())continue;
      q.achievements.push(a.id);G.awardCard={text:a.name,until:G.clock+3};
      G.sound('achievement');
    }
  };
  G.residentChatted=key=>{
    if(G.cleared&&!G.quest.flags['ending:'+key]){
      G.quest.flags['ending:'+key]=true;G.note(G.NPC_DATA[key].name+'聊起了点灯后的日子');G.saveGame();
    }
  };
  const template={
    stock:{name:entry=>'交付 '+G.ITEMS[entry.key].name,ready:entry=>G.count(entry.key),deliver:entry=>G.remove(entry.key,entry.count)},
    hunt:{name:entry=>'击败 '+G.MOBS[entry.key].name,ready:entry=>G.player.stats.defeats?.[entry.key]??0},
    fish:{name:entry=>'钓到 '+G.ITEMS[entry.key].name,ready:entry=>Number(!!G.player.stats.fish?.[entry.key] )},
    cook:{name:entry=>'做出 '+G.ITEMS[entry.key].name,ready:entry=>G.player.stats.dishes?.[entry.key]??0},
    build:{name:entry=>'放置 '+G.ITEMS[entry.key].name,ready:entry=>G.player.stats.constructions?.[entry.key]??0}
  };
  function daily(){
    const p=G.player,q=G.quest;
    if(q.commissions.day===G.day)return q.commissions.list;
    const rng=G.mulberry32(G.seed^G.day*7919),known=[...p.seen],book=q.codex;
    const stock=known.filter(key=>G.ITEMS[key]?.stack>1&&!G.ITEMS[key]?.keyItem);
    const hunts=Object.keys(book.mobs).filter(key=>G.MOBS[key]?.damage&&!G.BOSS_DATA[key]);
    const fish=Object.keys(p.stats.fish??{}),food=Object.keys(p.stats.dishes??{});
    const pools={stock:stock.length?stock:['log','stone','fiber'],hunt:hunts,fish,cook:food,build:['torch','wood_wall','wood_floor']};
    const kinds=Object.keys(pools).filter(key=>pools[key].length);
    const list=[],used=new Set(),count=G.npcData.rin?.home?4:3;
    for(let i=0;i<count;i++){
      const type=i===3&&hunts.length?'hunt':kinds[Math.floor(rng()*kinds.length)];
      const pool=pools[type],key=pool[Math.floor(rng()*pool.length)],mark=type+' '+key;
      const n=['fish','cook'].includes(type)?1:1+Math.floor(rng()*3)+Math.min(4,(G.day/8)|0);
      const entry={type,key,count:n,coins:Math.ceil((20+(type==='hunt'?8:Math.max(2,G.sellPrice(key)))*n*2.5)*(.8+rng()*.4))};
      if(used.has(mark)){entry.key=['log','stone','fiber'][i%3];entry.type='stock';}
      entry.start=template[entry.type].deliver||entry.type==='fish'?0:template[entry.type].ready(entry);
      used.add(mark);list.push(entry);
    }
    q.commissions={day:G.day,list};return list;
  }
  G.commissionPage=(node,redraw=()=>G.openQuest('jobs'))=>{
    const {element,button}=G.menuUI,p=G.player;
    if(Object.values(G.npcData).filter(n=>n.home).length<2){
      node.append(element('p','hint','两位居民搬进来后可以领取委托。'));return;
    }
    for(const entry of daily()){
      const rule=template[entry.type??'stock'];
      if(!entry.key)entry.key=entry.id;
      const progress=()=>Math.max(0,rule.ready(entry)-(entry.start??0));
      const action=button((entry.done?'✓ ':'')+rule.name(entry)+' '+Math.min(entry.count,progress())+'/'+entry.count+' · '+entry.coins+' 金币',()=>{
        if(entry.done||progress()<entry.count)return;
        rule.deliver?.(entry);entry.done=true;p.coins+=entry.coins;
        p.stats.commissions=(p.stats.commissions||0)+1;
        if(p.stats.commissions%10===0)G.giveOrDrop(G.stack(p.stats.commissions===20?'ige_picture':p.stats.commissions===30?'lucky_shell':'stardust',p.stats.commissions===10?3:1));
        G.sound('goal');G.saveGame();redraw();
      });
      action.disabled=entry.done||progress()<entry.count;
      node.append(action);
    }
  };
  G.openCommission=()=>{
    const node=G.menuUI.panel('quest','委托板',G.panels.closePanel);
    G.commissionPage(node,G.openCommission);
  };
  G.locateTreasure=()=>{
    if(!G.count('treasure_chart'))return null;
    const q=G.quest,w=G.world,key=G.currentRegion,state=q.flags.treasure??={};
    let i=state[key];
    if(!Number.isInteger(i)||w.obj[i]!==G.objectId.dig_spot){
      const rng=G.mulberry32(G.seed^(G.player.stats.treasures||0)*3131^w.seed);
      for(let n=0;n<400;n++){
        const j=Math.floor(rng()*w.obj.length),tile=G.GROUNDS[w.ground[j]];
        if(w.obj[j]||![2,3,4,16,26].includes(tile.id))continue;
        G.setObject(j,G.objectId.dig_spot);state[key]=i=j;break;
      }
    }
    return Number.isInteger(i)?[i%w.w+.5,Math.floor(i/w.w)+.5]:null;
  };
  G.digTreasure=t=>{
    if(!t.near||!t.inside||G.world.obj[t.i]!==G.objectId.dig_spot||!G.count('treasure_chart')||
      G.heldItem()?.tool?.type!=='shovel')return false;
    G.remove('treasure_chart',1);G.setObject(t.i,0);G.wearTool();
    G.player.stats.treasures=(G.player.stats.treasures||0)+1;
    const coins=100+Math.floor(Math.random()*101);G.player.coins+=coins;
    for(const stack of G.structureLoot('ancientLoot',8,G.seed^t.i))if(stack)G.giveOrDrop(stack);
    G.note('藏宝点挖出了 '+coins+' 金币');G.sound('goal');G.saveGame();return true;
  };
  G.drawProgress=ctx=>{
    if(G.titleMode)return;
    const {width,height}=G.view,tip=G.activeTip,card=G.awardCard;
    if(tip?.until>G.clock){
      const safe=G.touchMode?G.touchLayout().safe.left:0,x=14+safe,y=Math.round(height*.56);
      ctx.fillStyle='#22374ced';ctx.fillRect(x,y,218,37);
      ctx.font='bold 11px sans-serif';ctx.textAlign='left';ctx.fillStyle='#efe7c8';
      ctx.fillText(tip.text,x+7,y+19,204);
      G.tipRect={x,y,w:218,h:37};
    }else G.tipRect=null;
    if(card?.until>G.clock){
      const x=width-226,y=G.touchMode?151:174;
      ctx.fillStyle='#253449ef';ctx.fillRect(x,y,198,42);
      ctx.fillStyle='#ffe19a';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText('成就 · '+card.text,x+99,y+21);
    }
  };
})();
